"""
VoxGuard Phase 2 — FastAPI Backend Proxy

Keeps the Gemini API key strictly server-side while returning the EXACT 9-key
JSON contract used by Phase 1 React Simulator and Phase 2 Android Overlay.

Model Rules (Strict):
  - Primary:  gemini-3.5-flash-lite
  - Fallback: gemini-3.6-flash
  - Do NOT pass temperature, topP, topK, frequencyPenalty, or presencePenalty.
  - Legacy deprecated models are never used.
"""

from __future__ import annotations

import logging
import os
import re
import time
from typing import Literal, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

load_dotenv()

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("voxguard-backend")

PRIMARY_MODEL = "gemini-3.5-flash-lite"
FALLBACK_MODEL = "gemini-3.6-flash"
ALLOWED_AUDIO_EXTENSIONS = {".wav", ".mp3", ".m4a", ".webm", ".ogg"}
MAX_AUDIO_BYTES = 12 * 1024 * 1024  # 12 MB safety guard

SPAM_TAGS = (
    "Real Estate / Plot",
    "Investment / Crypto",
    "Loan / Credit Card",
    "KYC / Telemarketing",
)

SYSTEM_INSTRUCTION = """You are VoxGuard, a real-time Indian bilingual (English / Hindi / Hinglish) call-defense AI analyzing live phone call speech and vocal acoustics.

Classify the call strictly into one of four tiers:
1. "safe": Routine conversation from a trusted/saved contact or benign non-sales call with zero pressure.
2. "scanning": Too early / ambiguous greeting from an unknown number with no clear spam or fraud signal yet.
3. "spam": Unsolicited everyday Indian telemarketing / cold pitch. Set spamTag strictly to one of:
   - "Real Estate / Plot" (plots near airport/expressway, flats, site visits, builder pitches)
   - "Investment / Crypto" (crypto, stocks, guaranteed returns, VIP WhatsApp/Telegram groups)
   - "Loan / Credit Card" (pre-approved loans, zero processing fee, lifetime free cards)
   - "KYC / Telemarketing" (non-criminal cold KYC reminders, telecom offers, general promos)
4. "high_risk": Impersonation, voice cloning, urgent money demand, OTP/bank takeover, "digital arrest" (CBI/Customs/FedEx/Police threats), cloned family emergency, or cloned boss wire request. Set spamTag to null for high_risk.

Rules:
- Respond ONLY with JSON matching the provided schema.
- Keep "reason" concise (1 short line, <= 14 words).
- Keep "suggestedAction" concise and directly actionable (<= 14 words).
- Extract "claimedLocation" if the caller mentions a city, airport, police station, hospital, or office; else null.
- Set "acousticRiskScore" (0-100) using audio cues (if attached) plus any acoustic probe hint.
- Detect "detectedLanguage" as "EN", "HI" (Devanagari/pure Hindi), or "Hinglish"."""


# ---------------------------------------------------------------------------
# Strict 9-Key JSON Contract
# ---------------------------------------------------------------------------
class VoxGuardResult(BaseModel):
    tier: Literal["safe", "scanning", "spam", "high_risk"]
    spamTag: Optional[
        Literal[
            "Real Estate / Plot",
            "Investment / Crypto",
            "Loan / Credit Card",
            "KYC / Telemarketing",
        ]
    ] = None
    confidence: int = Field(ge=0, le=100)
    acousticRiskScore: int = Field(ge=0, le=100)
    detectedLanguage: Literal["EN", "HI", "Hinglish"]
    claimedLocation: Optional[str] = None
    urgencyFlag: bool
    reason: str
    suggestedAction: str


class AnalyzeJsonRequest(BaseModel):
    text: str = ""
    language: Optional[str] = None
    callId: Optional[str] = None
    callerUnknown: bool = True
    safeWordStatus: Optional[Literal["pending", "passed", "failed", "not_asked"]] = None
    audioEnergy: Optional[float] = None
    simulatedAcousticScore: Optional[float] = None


# ---------------------------------------------------------------------------
# Offline EN / HI (Devanagari-safe) / Hinglish Rule-Based Fallback
# Mirrors Phase 1 src/engine/offlineClassifier.js
# ---------------------------------------------------------------------------
_DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")
_LATIN_WORD_RE = re.compile(r"[a-zA-Z]{2,}")

_HINGLISH_RE = re.compile(
    r"\b(hai|hain|karo|kijiye|karna|aap|aapka|aapke|mera|meri|bhai|beta|papa|mummy|"
    r"paisa|paise|turant|abhi|jaldi|bhej|bhejo|khata|namaste|hoon|raha|rahi|nahi|mat|"
    r"kyun|kya|sun|suno|rupaye|zameen|bik|baat|samajh|batao|bataiye|dono|zaroori|thana|"
    r"giraftar|dijiye|kardo|bhejdijiye|rakhna|bilkul|paas|hua|milega|mein|pahunchoge|"
    r"bana|liye|aate|waqt|sab|theek|khilaf|pakda|gaya|kaato)\b",
    re.IGNORECASE,
)

_HIGH_RISK_PATTERNS = [
    (
        re.compile(
            r"\b(digital arrest|cbi|narcotics|ncb|ed raid|customs|fedex|illegal parcel|"
            r"arrest warrant|money laundering|supreme court notice|police station|thana|giraftar)\b"
            r"|गिरफ्तार|डिजिटल अरेस्ट|वारंट|थाना|पुलिस",
            re.IGNORECASE,
        ),
        48,
        "Digital arrest / fake law-enforcement threat detected.",
        "Hang up immediately — police never demand money on calls.",
    ),
    (
        re.compile(
            r"\b(otp|one time password|cvv|pin number|6-digit|6 digit|read out the code|"
            r"share the code|sms code|bank fraud|unauthorized debit|account blocked|"
            r"account freeze|rbi verification|safe account)\b"
            r"|ओटीपी|पासवर्ड|खाता बंद|खाता ब्लॉक",
            re.IGNORECASE,
        ),
        46,
        "Urgent OTP or bank-account takeover attempt detected.",
        "Never share OTPs or transfer funds to a verification account.",
    ),
    (
        re.compile(
            r"\b(accident|hospital|icu|emergency|kidnap|bail|police pakad|"
            r"problem mein hoon|mere phone se nahi|kisi aur ke phone|kisi ko mat batana|"
            r"blood|surgery)\b|एक्सीडेंट|अस्पताल|इमरजेंसी|किसी को मत बताना",
            re.IGNORECASE,
        ),
        42,
        "Urgent family emergency impersonation / potential voice clone.",
        "Hang up and call your family member on their saved number.",
    ),
    (
        re.compile(
            r"\b(wire|transfer|upi|escrow|vendor payment|confidential|board meeting|"
            r"office phone|bhej do|turant|abhi bhejo|jaldi transfer|rupaye|50,000|1\.5 lakh)\b"
            r"|तुरंत भेज|पैसे भेज",
            re.IGNORECASE,
        ),
        30,
        "High-pressure urgent money transfer demand detected.",
        "Verify the request in person or via a separate trusted channel.",
    ),
]

_SPAM_CATEGORIES = [
    (
        "Real Estate / Plot",
        re.compile(
            r"\b(plot|plots|prime|villa|flat|apartment|2bhk|3bhk|site visit|airport|jewar|"
            r"yamuna expressway|rera|brochure|appreciation|gated society|builder|real estate|"
            r"developers|gaz|sq\s*ft|zameen)\b|जमीन|प्लॉट|फ्लैट|एयरपोर्ट",
            re.IGNORECASE,
        ),
        "Unsolicited real estate / plot sales pitch detected.",
        'Tap "Polite Decline & Block" to end the cold pitch.',
    ),
    (
        "Investment / Crypto",
        re.compile(
            r"\b(crypto|bitcoin|usdt|forex|trading|pre-ipo|ipo|stock tip|multibagger|"
            r"guaranteed return|3x|double your money|telegram channel|whatsapp group|"
            r"wealth advisory|portfolio|mutual fund tip|share market)\b"
            r"|निवेश|क्रिप्टो|शेयर मार्केट",
            re.IGNORECASE,
        ),
        "Unsolicited investment / crypto scheme cold pitch detected.",
        "Do not join VIP tip groups — decline and block.",
    ),
    (
        "Loan / Credit Card",
        re.compile(
            r"\b(personal loan|pre-approved|instant loan|zero processing|credit card|"
            r"lifetime free|platinum card|credit limit|emi offer|low interest|bajaj)\b"
            r"|लोन|क्रेडिट कार्ड|प्री-अप्रूव्ड",
            re.IGNORECASE,
        ),
        "Unsolicited loan or credit card telemarketing offer detected.",
        "Decline politely and register on DND.",
    ),
    (
        "KYC / Telemarketing",
        re.compile(
            r"\b(kyc|re-kyc|sim card|sim block|wallet kyc|pan link|aadhaar update|"
            r"expire|expiring|service suspend|telecom|customer care)\b"
            r"|केवाईसी|सिम कार्ड|वॉलेट|टेलीकॉम|कस्टमर केयर|समाप्त हो रहा|सेवा बंद",
            re.IGNORECASE,
        ),
        "Unsolicited KYC / telecom compliance spam call detected.",
        "Verify KYC only inside your official bank or telecom app.",
    ),
]

_URGENCY_RE = re.compile(
    r"\b(urgent|urgently|immediately|right now|within \d+ minutes|today|mat kaato|"
    r"turant|abhi|jaldi|last warning|before .* blocked|keep this confidential|"
    r"kisi ko mat batana)\b|तुरंत|अभी|जल्दी|बिना देरी|आज समाप्त",
    re.IGNORECASE,
)

_LOCATION_PATTERNS = [
    re.compile(r"(Noida International Airport|Jewar(?: Airport)?)", re.IGNORECASE),
    re.compile(r"(Mumbai Customs|Andheri East Police Station|Andheri Police Station)", re.IGNORECASE),
    re.compile(r"(MG Road [Mm]etro|City Hospital)", re.IGNORECASE),
    re.compile(r"(Bengaluru Cyber Cell|SBI Cyber Cell)", re.IGNORECASE),
    re.compile(r"(Gurugram Cyber Hub)", re.IGNORECASE),
    re.compile(
        r"\b(Delhi NCR|Mumbai|Bengaluru|Bangalore|Gurugram|Gurgaon|Jaipur|Kolkata|"
        r"Noida|Hyderabad|Pune|Chennai|Lucknow|Ahmedabad)\b",
        re.IGNORECASE,
    ),
]


def _clamp_pct(value: object, fallback: int = 0) -> int:
    try:
        n = round(float(value))  # type: ignore[arg-type]
        return max(0, min(100, int(n)))
    except (TypeError, ValueError):
        return fallback


def _detect_language(text: str, hint: Optional[str] = None) -> Literal["EN", "HI", "Hinglish"]:
    if hint in ("EN", "HI", "Hinglish") and not text.strip():
        return hint  # type: ignore[return-value]
    if not text.strip():
        return "EN"
    has_dev = bool(_DEVANAGARI_RE.search(text))
    has_lat = bool(_LATIN_WORD_RE.search(text))
    if has_dev and has_lat:
        return "Hinglish"
    if has_dev:
        return "HI"
    hits = _HINGLISH_RE.findall(text)
    if len(hits) >= 2:
        return "Hinglish"
    if len(hits) == 1 and re.search(
        r"\b(otp|bank|kyc|account|loan|plot|airport|urgent|transfer|crypto|police|parcel|upi|hospital|accident|metro)\b",
        text,
        re.IGNORECASE,
    ):
        return "Hinglish"
    return "EN"


def _extract_location(text: str) -> Optional[str]:
    for pat in _LOCATION_PATTERNS:
        m = pat.search(text)
        if m and m.group(1):
            return m.group(1).strip()
    return None


def classify_offline(
    transcript: str,
    caller_unknown: bool = True,
    safe_word_status: Optional[str] = None,
    language_hint: Optional[str] = None,
    audio_energy: Optional[float] = None,
    simulated_acoustic_score: Optional[float] = None,
    has_audio: bool = False,
) -> VoxGuardResult:
    clean_text = (transcript or "").strip()
    detected_lang = _detect_language(clean_text, language_hint)
    urgency_flag = bool(_URGENCY_RE.search(clean_text))
    claimed_location = _extract_location(clean_text)
    energy = audio_energy if audio_energy is not None else 0.25

    acoustic_risk = (
        round(simulated_acoustic_score)
        if simulated_acoustic_score is not None
        else round(14 + min(24.0, energy * 28.0))
    )

    # Safe word failure forces high_risk escalation immediately
    if safe_word_status == "failed":
        return VoxGuardResult(
            tier="high_risk",
            spamTag=None,
            confidence=96,
            acousticRiskScore=max(80, _clamp_pct(acoustic_risk, 82)),
            detectedLanguage=detected_lang,
            claimedLocation=claimed_location,
            urgencyFlag=True,
            reason="Family safe-word check FAILED — probable impersonation.",
            suggestedAction="Hang up immediately and call the saved number directly.",
        )

    if not caller_unknown:
        return VoxGuardResult(
            tier="safe",
            spamTag=None,
            confidence=97,
            acousticRiskScore=_clamp_pct(simulated_acoustic_score if simulated_acoustic_score is not None else 6, 6),
            detectedLanguage=detected_lang,
            claimedLocation=claimed_location,
            urgencyFlag=False,
            reason="Saved contact verified — overlay remains dormant.",
            suggestedAction="No action needed.",
        )

    if not clean_text and has_audio:
        return VoxGuardResult(
            tier="scanning",
            spamTag=None,
            confidence=35,
            acousticRiskScore=_clamp_pct(acoustic_risk, 22),
            detectedLanguage=detected_lang,
            claimedLocation=None,
            urgencyFlag=False,
            reason="Audio received — set GEMINI_API_KEY in backend/.env for live analysis.",
            suggestedAction="Configure backend API key or include transcript text.",
        )

    if len(clean_text) < 10:
        return VoxGuardResult(
            tier="scanning",
            spamTag=None,
            confidence=18,
            acousticRiskScore=_clamp_pct(acoustic_risk, 16),
            detectedLanguage=detected_lang,
            claimedLocation=None,
            urgencyFlag=False,
            reason="Listening to initial greeting and speaker cadence.",
            suggestedAction="Stay alert — VoxGuard is analyzing live speech.",
        )

    # High-risk scoring
    hr_score = 0
    hr_reason: Optional[str] = None
    hr_action: Optional[str] = None
    for pat, weight, label, action in _HIGH_RISK_PATTERNS:
        matches = pat.findall(clean_text)
        if matches:
            hr_score += weight + min(14, (len(matches) - 1) * 7)
            if hr_reason is None:
                hr_reason = label
                hr_action = action
    if urgency_flag:
        hr_score += 14
    if acoustic_risk >= 70:
        hr_score += 22

    if hr_score >= 46 or acoustic_risk >= 78:
        confidence = min(98, max(74, 58 + round(hr_score * 0.42)))
        acoustic_final = max(acoustic_risk, min(96, 66 + (12 if urgency_flag else 0)))
        return VoxGuardResult(
            tier="high_risk",
            spamTag=None,
            confidence=_clamp_pct(confidence, 85),
            acousticRiskScore=_clamp_pct(acoustic_final, 80),
            detectedLanguage=detected_lang,
            claimedLocation=claimed_location,
            urgencyFlag=True,
            reason=hr_reason or "Acoustic anomalies & urgent cues match voice-clone fraud.",
            suggestedAction=hr_action or "End call immediately and verify via saved number.",
        )

    # Everyday spam scoring
    best_spam = None
    best_hits = 0
    for tag, pat, reason, action in _SPAM_CATEGORIES:
        hits = len(pat.findall(clean_text))
        if hits > best_hits:
            best_hits = hits
            best_spam = (tag, reason, action)

    if best_spam and best_hits >= 1:
        tag, reason, action = best_spam
        return VoxGuardResult(
            tier="spam",
            spamTag=tag,  # type: ignore[arg-type]
            confidence=_clamp_pct(min(96, 70 + best_hits * 9), 80),
            acousticRiskScore=_clamp_pct(min(48, max(15, acoustic_risk)), 22),
            detectedLanguage=detected_lang,
            claimedLocation=claimed_location,
            urgencyFlag=urgency_flag,
            reason=reason,
            suggestedAction=action,
        )

    return VoxGuardResult(
        tier="scanning",
        spamTag=None,
        confidence=_clamp_pct(min(55, 22 + round(len(clean_text) / 8)), 25),
        acousticRiskScore=_clamp_pct(min(42, acoustic_risk), 18),
        detectedLanguage=detected_lang,
        claimedLocation=claimed_location,
        urgencyFlag=urgency_flag,
        reason="No spam or impersonation markers yet — continuing scan.",
        suggestedAction="Avoid sharing OTPs, bank details, or urgent transfers.",
    )


def _normalize_result(raw: dict) -> VoxGuardResult:
    tier = raw.get("tier") if raw.get("tier") in ("safe", "scanning", "spam", "high_risk") else "scanning"
    spam_tag = raw.get("spamTag") if raw.get("spamTag") in SPAM_TAGS else None
    lang = raw.get("detectedLanguage") if raw.get("detectedLanguage") in ("EN", "HI", "Hinglish") else "EN"
    loc = raw.get("claimedLocation")
    if isinstance(loc, str):
        loc = loc.strip()
        if not loc or loc.lower() in ("null", "none"):
            loc = None
        else:
            loc = loc[:64]
    else:
        loc = None

    reason = str(raw.get("reason") or "Analyzing live call cues.").strip()[:140]
    action = str(raw.get("suggestedAction") or "Listen carefully before sharing info.").strip()[:140]

    return VoxGuardResult(
        tier=tier,  # type: ignore[arg-type]
        spamTag=spam_tag,  # type: ignore[arg-type]
        confidence=_clamp_pct(raw.get("confidence"), 20 if tier == "scanning" else 65),
        acousticRiskScore=_clamp_pct(raw.get("acousticRiskScore"), 76 if tier == "high_risk" else 18),
        detectedLanguage=lang,  # type: ignore[arg-type]
        claimedLocation=loc,
        urgencyFlag=bool(raw.get("urgencyFlag", False)),
        reason=reason,
        suggestedAction=action,
    )


# ---------------------------------------------------------------------------
# Gemini Client Helper (with Retry/Backoff for 503 / Rate Limit)
# ---------------------------------------------------------------------------
_genai_client = None


def _get_gemini_api_key() -> str:
    key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if not key or key == "your_key_here":
        return ""
    return key


def _get_client(api_key: str):
    global _genai_client
    if _genai_client is None:
        from google import genai  # lazy import so server starts even if SDK missing in dry test

        _genai_client = genai.Client(api_key=api_key)
    return _genai_client


def _is_retryable_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return any(tok in msg for tok in ("503", "429", "unavailable", "rate", "quota", "overloaded", "resource_exhausted"))


def _call_gemini_with_retry(
    client,
    model: str,
    contents: list,
    max_attempts: int = 2,
) -> VoxGuardResult:
    from google.genai import types

    # Strict rule: do NOT pass temperature, topP, topK, frequencyPenalty, or presencePenalty.
    config = types.GenerateContentConfig(
        response_mime_type="application/json",
        response_schema=VoxGuardResult,
    )

    last_exc: Optional[Exception] = None
    for attempt in range(max_attempts):
        try:
            resp = client.models.generate_content(
                model=model,
                contents=contents,
                config=config,
            )
            text = (resp.text or "").strip()
            if not text:
                raise RuntimeError(f"Empty JSON response from {model}")
            import json

            parsed = json.loads(text)
            return _normalize_result(parsed)
        except Exception as exc:
            last_exc = exc
            if attempt < max_attempts - 1 and _is_retryable_error(exc):
                backoff_s = 0.6 * (2 ** attempt)
                logger.warning("Transient error on %s (%s); retrying in %.1fs", model, exc, backoff_s)
                time.sleep(backoff_s)
                continue
            break

    assert last_exc is not None
    raise last_exc


def run_analysis(
    *,
    text: str,
    language_hint: Optional[str],
    call_id: Optional[str],
    caller_unknown: bool,
    safe_word_status: Optional[str],
    audio_energy: Optional[float],
    simulated_acoustic_score: Optional[float],
    audio_bytes: Optional[bytes] = None,
    audio_mime_type: Optional[str] = None,
) -> tuple[VoxGuardResult, str, int]:
    start = time.perf_counter()
    api_key = _get_gemini_api_key()

    # Fast deterministic short-circuit when no API key is configured
    if not api_key:
        res = classify_offline(
            transcript=text,
            caller_unknown=caller_unknown,
            safe_word_status=safe_word_status,
            language_hint=language_hint,
            audio_energy=audio_energy,
            simulated_acoustic_score=simulated_acoustic_score,
            has_audio=bool(audio_bytes),
        )
        return res, "offline-rules", max(1, round((time.perf_counter() - start) * 1000))

    try:
        from google.genai import types

        client = _get_client(api_key)
        context = "\n".join(
            [
                f"Call ID: {call_id or 'n/a'}",
                f"Caller status: {'Unknown / unsaved number' if caller_unknown else 'Saved contact'}",
                f"Safe-word status: {safe_word_status or 'not_asked'}",
                f"Measured audio energy (0..1): {audio_energy:.2f}" if audio_energy is not None else "Measured audio energy: n/a",
                (
                    f"Edge acoustic/deepfake hint (0..100): {round(simulated_acoustic_score)}"
                    if simulated_acoustic_score is not None
                    else "Edge acoustic/deepfake hint: none"
                ),
                f'Transcript:\n"""\n{text.strip()}\n"""' if text.strip() else "Transcript: (none — analyze attached audio directly)",
            ]
        )

        contents: list = []
        if audio_bytes and audio_mime_type:
            contents.append(types.Part.from_bytes(data=audio_bytes, mime_type=audio_mime_type))
        contents.append(f"{SYSTEM_INSTRUCTION}\n\n{context}\n\nReturn the strict 9-key JSON object.")

        # Attempt 1: Primary model (gemini-3.5-flash-lite)
        try:
            res = _call_gemini_with_retry(client, PRIMARY_MODEL, contents, max_attempts=2)
            return res, PRIMARY_MODEL, round((time.perf_counter() - start) * 1000)
        except Exception as primary_err:
            logger.warning("Primary %s failed (%s); falling back to %s", PRIMARY_MODEL, primary_err, FALLBACK_MODEL)
            res = _call_gemini_with_retry(client, FALLBACK_MODEL, contents, max_attempts=2)
            return res, FALLBACK_MODEL, round((time.perf_counter() - start) * 1000)

    except Exception as exc:
        logger.warning("Gemini unavailable (%s); using offline EN/HI/Hinglish fallback", exc)
        res = classify_offline(
            transcript=text,
            caller_unknown=caller_unknown,
            safe_word_status=safe_word_status,
            language_hint=language_hint,
            audio_energy=audio_energy,
            simulated_acoustic_score=simulated_acoustic_score,
            has_audio=bool(audio_bytes),
        )
        return res, "offline-rules", max(1, round((time.perf_counter() - start) * 1000))


# ---------------------------------------------------------------------------
# FastAPI App
# ---------------------------------------------------------------------------
app = FastAPI(
    title="VoxGuard Backend Proxy",
    version="2.0.0",
    description="Server-side Gemini proxy returning VoxGuard's strict 9-key call-defense JSON contract.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ],
    # Allow local Wi-Fi LAN origins for Motorola Moto G86 Power testing
    allow_origin_regex=r"^https?://(192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-VoxGuard-Source", "X-VoxGuard-Latency-Ms"],
)


@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "voxguard-backend",
        "primaryModel": PRIMARY_MODEL,
        "fallbackModel": FALLBACK_MODEL,
        "geminiKeyConfigured": bool(_get_gemini_api_key()),
        "offlineFallbackReady": True,
    }


def _infer_audio_mime(filename: str, content_type: Optional[str]) -> str:
    if content_type and content_type.startswith("audio/"):
        return content_type
    lower = (filename or "").lower()
    if lower.endswith(".wav"):
        return "audio/wav"
    if lower.endswith(".mp3"):
        return "audio/mpeg"
    if lower.endswith(".m4a"):
        return "audio/mp4"
    if lower.endswith(".ogg"):
        return "audio/ogg"
    if lower.endswith(".webm"):
        return "audio/webm"
    return "audio/wav"


@app.post("/analyze", response_model=VoxGuardResult)
async def analyze(request: Request, response: Response):
    content_type = (request.headers.get("content-type") or "").lower()

    if "multipart/form-data" in content_type:
        form = await request.form()
        upload = form.get("file") or form.get("audio")
        audio_bytes: Optional[bytes] = None
        audio_mime: Optional[str] = None

        if upload is not None and hasattr(upload, "read"):
            filename = getattr(upload, "filename", "clip.wav") or "clip.wav"
            ext = os.path.splitext(filename.lower())[1]
            if ext and ext not in ALLOWED_AUDIO_EXTENSIONS:
                raise HTTPException(
                    status_code=400,
                    detail=f"Unsupported audio format '{ext}'. Allowed: {sorted(ALLOWED_AUDIO_EXTENSIONS)}",
                )
            audio_bytes = await upload.read()
            if len(audio_bytes) > MAX_AUDIO_BYTES:
                raise HTTPException(status_code=413, detail="Audio clip exceeds 12 MB limit.")
            audio_mime = _infer_audio_mime(filename, getattr(upload, "content_type", None))

        def _parse_bool(val: object, default: bool = True) -> bool:
            if val is None:
                return default
            return str(val).strip().lower() not in ("false", "0", "no")

        def _parse_float(val: object) -> Optional[float]:
            if val is None or str(val).strip() == "":
                return None
            try:
                return float(str(val))
            except ValueError:
                return None

        text = str(form.get("text") or "")
        language_hint = str(form.get("language") or "") or None
        call_id = str(form.get("callId") or "") or None
        caller_unknown = _parse_bool(form.get("callerUnknown"), True)
        safe_word_status = str(form.get("safeWordStatus") or "") or None
        audio_energy = _parse_float(form.get("audioEnergy"))
        simulated_acoustic = _parse_float(form.get("simulatedAcousticScore"))

        result, source, latency_ms = run_analysis(
            text=text,
            language_hint=language_hint,
            call_id=call_id,
            caller_unknown=caller_unknown,
            safe_word_status=safe_word_status,
            audio_energy=audio_energy,
            simulated_acoustic_score=simulated_acoustic,
            audio_bytes=audio_bytes,
            audio_mime_type=audio_mime,
        )
    else:
        try:
            body_dict = await request.json()
            payload = AnalyzeJsonRequest.model_validate(body_dict)
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid JSON payload: {exc}") from exc

        result, source, latency_ms = run_analysis(
            text=payload.text,
            language_hint=payload.language,
            call_id=payload.callId,
            caller_unknown=payload.callerUnknown,
            safe_word_status=payload.safeWordStatus,
            audio_energy=payload.audioEnergy,
            simulated_acoustic_score=payload.simulatedAcousticScore,
        )

    headers = {
        "X-VoxGuard-Source": source,
        "X-VoxGuard-Latency-Ms": str(latency_ms),
    }
    return JSONResponse(content=result.model_dump(), headers=headers)


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", "8000"))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
