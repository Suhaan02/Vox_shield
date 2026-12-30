/**
 * VoxGuard — Primary Gemini AI Classifier (@google/genai)
 *
 * Model Constraints (strict):
 *  - Primary:  gemini-3.5-flash-lite (fast, low-latency, audio + JSON schema)
 *  - Fallback: gemini-3.6-flash (optional fallback if primary fails)
 *  - DO NOT pass temperature, topP, topK, frequencyPenalty, or presencePenalty.
 *  - DO NOT use deprecated models.
 *
 * Security Note (Phase 1):
 *  Reads VITE_GEMINI_API_KEY from .env (or an optional in-session key) for local
 *  simulator prototyping. In Phase 2, proxy this module behind a FastAPI backend
 *  so API credentials never ship to client browsers or mobile APKs.
 */

import { GoogleGenAI, Type } from '@google/genai';
import {
  FALLBACK_MODEL,
  PRIMARY_MODEL,
  normalizeClassification,
} from '../types/contracts.js';
import { classifyOffline } from './offlineClassifier.js';

const SYSTEM_INSTRUCTION = `You are VoxGuard, a real-time Indian bilingual (English / Hindi / Hinglish) call-defense AI analyzing live phone call speech and vocal acoustics.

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
- Set "acousticRiskScore" (0-100) using both audio cues (if audio is attached) and any provided acoustic hint. Never ignore high synthetic/deepfake hints.
- Detect "detectedLanguage" as "EN", "HI" (Devanagari/pure Hindi), or "Hinglish".`;

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    tier: {
      type: Type.STRING,
      enum: ['safe', 'scanning', 'spam', 'high_risk'],
      description: 'Overall risk classification tier for the call.',
    },
    spamTag: {
      type: Type.STRING,
      nullable: true,
      description:
        'For tier="spam", exactly one of: "Real Estate / Plot", "Investment / Crypto", "Loan / Credit Card", "KYC / Telemarketing". Otherwise null.',
    },
    confidence: {
      type: Type.INTEGER,
      description: 'Classification confidence score from 0 to 100.',
    },
    acousticRiskScore: {
      type: Type.INTEGER,
      description: 'Voice cloning / synthetic audio / stress anomaly risk score from 0 to 100.',
    },
    detectedLanguage: {
      type: Type.STRING,
      enum: ['EN', 'HI', 'Hinglish'],
      description: 'Primary language of the caller speech.',
    },
    claimedLocation: {
      type: Type.STRING,
      nullable: true,
      description: 'Any location/landmark/station claimed by the caller, or null.',
    },
    urgencyFlag: {
      type: Type.BOOLEAN,
      description: 'True if caller uses high-pressure urgency, secrecy, or immediate deadlines.',
    },
    reason: {
      type: Type.STRING,
      description: 'Short 1-line explanation of the classification.',
    },
    suggestedAction: {
      type: Type.STRING,
      description: 'Short actionable instruction for the user.',
    },
  },
  required: [
    'tier',
    'spamTag',
    'confidence',
    'acousticRiskScore',
    'detectedLanguage',
    'claimedLocation',
    'urgencyFlag',
    'reason',
    'suggestedAction',
  ],
};

let cachedClient = null;
let cachedKey = '';

function getGenAIClient(apiKey) {
  if (!apiKey) return null;
  if (cachedClient && cachedKey === apiKey) {
    return cachedClient;
  }
  cachedClient = new GoogleGenAI({ apiKey });
  cachedKey = apiKey;
  return cachedClient;
}

export function resolveApiKey(sessionOverrideKey = '') {
  const override = (sessionOverrideKey || '').trim();
  if (override) return override;
  const envKey = (import.meta.env?.VITE_GEMINI_API_KEY || '').trim();
  if (envKey && envKey !== 'your_gemini_api_key_here') return envKey;
  return '';
}

export function resolveBackendUrl(sessionOverrideUrl = '') {
  const raw = (sessionOverrideUrl || import.meta.env?.VITE_BACKEND_URL || '').trim();
  if (!raw) return '';
  return raw.replace(/\/+$/, '');
}

/**
 * Call the optional Phase 2 FastAPI backend proxy (POST {BACKEND_URL}/analyze).
 * Supports both JSON transcript payloads and multipart audio uploads.
 */
async function callBackendProxy({
  backendUrl,
  transcript,
  isSavedContact,
  audioEnergy,
  simulatedAcousticScore,
  audioInline,
}) {
  const endpoint = backendUrl.endsWith('/analyze') ? backendUrl : `${backendUrl}/analyze`;
  let res;

  if (audioInline?.data && audioInline?.mimeType) {
    const bin = atob(audioInline.data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    const ext = audioInline.mimeType.includes('wav')
      ? 'wav'
      : audioInline.mimeType.includes('webm')
        ? 'webm'
        : audioInline.mimeType.includes('ogg')
          ? 'ogg'
          : audioInline.mimeType.includes('mp4')
            ? 'm4a'
            : 'mp3';
    const blob = new Blob([bytes], { type: audioInline.mimeType });
    const form = new FormData();
    form.append('file', blob, `upload.${ext}`);
    form.append('text', transcript || '');
    form.append('callerUnknown', String(!isSavedContact));
    if (typeof audioEnergy === 'number') form.append('audioEnergy', String(audioEnergy));
    if (typeof simulatedAcousticScore === 'number') {
      form.append('simulatedAcousticScore', String(simulatedAcousticScore));
    }
    res = await fetch(endpoint, { method: 'POST', body: form });
  } else {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: transcript || '',
        callerUnknown: !isSavedContact,
        audioEnergy: typeof audioEnergy === 'number' ? audioEnergy : undefined,
        simulatedAcousticScore:
          typeof simulatedAcousticScore === 'number' ? simulatedAcousticScore : undefined,
      }),
    });
  }

  if (!res.ok) {
    throw new Error(`Backend HTTP ${res.status}`);
  }
  const sourceHeader = res.headers.get('X-VoxGuard-Source') || 'fastapi-proxy';
  const json = await res.json();
  return {
    result: normalizeClassification(json),
    source: `proxy:${sourceHeader}`,
  };
}

/**
 * Invoke a specific Gemini model with strict VoxGuard structured output config.
 * Deliberately omits temperature, topP, topK, frequencyPenalty, presencePenalty.
 */
async function callGeminiModel({
  client,
  model,
  transcript,
  isSavedContact,
  audioEnergy,
  simulatedAcousticScore,
  audioInline,
}) {
  const contextLines = [
    `Caller status: ${isSavedContact ? 'Saved contact in phonebook' : 'Unknown / unsaved number'}`,
    `Measured audio energy (0..1): ${typeof audioEnergy === 'number' ? audioEnergy.toFixed(2) : 'n/a'}`,
    typeof simulatedAcousticScore === 'number'
      ? `Edge acoustic/deepfake probe hint (0..100): ${Math.round(simulatedAcousticScore)}`
      : 'Edge acoustic/deepfake probe hint: none (infer from audio/context)',
    transcript.trim()
      ? `Rolling call transcript:\n"""\n${transcript.trim()}\n"""`
      : 'Rolling call transcript: (no transcript yet — analyze attached audio directly)',
  ];

  const contents = [];
  if (audioInline?.data && audioInline?.mimeType) {
    contents.push({
      inlineData: {
        mimeType: audioInline.mimeType,
        data: audioInline.data,
      },
    });
  }
  contents.push({
    text: `${SYSTEM_INSTRUCTION}\n\n${contextLines.join('\n')}\n\nAnalyze this call and return the strict JSON classification.`,
  });

  const response = await client.models.generateContent({
    model,
    contents,
    config: {
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
    },
  });

  const rawText = typeof response?.text === 'string' ? response.text : '';
  if (!rawText) {
    throw new Error(`Empty response from ${model}`);
  }

  const parsed = JSON.parse(rawText);
  return normalizeClassification(parsed);
}

/**
 * Classify a call snippet using Gemini primary -> Gemini fallback -> Offline rules.
 *
 * @param {Object} params
 * @param {string} params.transcript
 * @param {boolean} [params.isSavedContact]
 * @param {number} [params.audioEnergy]
 * @param {number} [params.simulatedAcousticScore]
 * @param {{ mimeType: string, data: string }} [params.audioInline]
 * @param {boolean} [params.enableLiveApi]
 * @param {boolean} [params.enableFallbackModel]
 * @param {string} [params.apiKey]
 * @returns {Promise<{ result: import('../types/contracts.js').ClassifierResult, meta: import('../types/contracts.js').ClassificationMeta }>}
 */
export async function classifyCall({
  transcript = '',
  isSavedContact = false,
  audioEnergy = 0.25,
  simulatedAcousticScore,
  audioInline,
  enableLiveApi = true,
  enableFallbackModel = true,
  apiKey = '',
  backendUrl = '',
}) {
  const start = performance.now();
  const resolvedBackend = resolveBackendUrl(backendUrl);

  // Optional Phase 2 FastAPI Backend Proxy path (keeps Gemini API key server-side)
  if (enableLiveApi && resolvedBackend) {
    try {
      const { result, source } = await callBackendProxy({
        backendUrl: resolvedBackend,
        transcript,
        isSavedContact,
        audioEnergy,
        simulatedAcousticScore,
        audioInline,
      });
      return {
        result,
        meta: {
          source,
          latencyMs: Math.round(performance.now() - start),
          updatedAt: Date.now(),
          usedFallback: false,
          error: null,
        },
      };
    } catch (proxyErr) {
      const offlineResult = classifyOffline({
        transcript,
        isSavedContact,
        audioEnergy,
        simulatedAcousticScore,
        hasAudioInline: Boolean(audioInline?.data),
      });
      return {
        result: offlineResult,
        meta: {
          source: 'offline-rules',
          latencyMs: Math.round(performance.now() - start),
          updatedAt: Date.now(),
          usedFallback: true,
          error: `Backend proxy unreachable (${proxyErr?.message || 'error'}); using offline rules`,
        },
      };
    }
  }

  const resolvedKey = resolveApiKey(apiKey);

  // Offline mode if live API disabled or no key present
  if (!enableLiveApi || !resolvedKey) {
    const result = classifyOffline({
      transcript,
      isSavedContact,
      audioEnergy,
      simulatedAcousticScore,
      hasAudioInline: Boolean(audioInline?.data),
    });
    return {
      result,
      meta: {
        source: 'offline-rules',
        latencyMs: Math.max(1, Math.round(performance.now() - start)),
        updatedAt: Date.now(),
        usedFallback: !enableLiveApi ? false : true,
        error: !resolvedKey && enableLiveApi ? 'No VITE_GEMINI_API_KEY configured' : null,
      },
    };
  }

  const client = getGenAIClient(resolvedKey);

  // Attempt 1: Primary model (gemini-3.5-flash-lite)
  try {
    const result = await callGeminiModel({
      client,
      model: PRIMARY_MODEL,
      transcript,
      isSavedContact,
      audioEnergy,
      simulatedAcousticScore,
      audioInline,
    });
    return {
      result,
      meta: {
        source: PRIMARY_MODEL,
        latencyMs: Math.round(performance.now() - start),
        updatedAt: Date.now(),
        usedFallback: false,
        error: null,
      },
    };
  } catch (primaryError) {
    const primaryMsg = primaryError?.message || String(primaryError);

    // Attempt 2: Optional fallback model (gemini-3.6-flash)
    if (enableFallbackModel) {
      try {
        const result = await callGeminiModel({
          client,
          model: FALLBACK_MODEL,
          transcript,
          isSavedContact,
          audioEnergy,
          simulatedAcousticScore,
          audioInline,
        });
        return {
          result,
          meta: {
            source: FALLBACK_MODEL,
            latencyMs: Math.round(performance.now() - start),
            updatedAt: Date.now(),
            usedFallback: true,
            error: `Primary failed (${primaryMsg.slice(0, 72)}); served by ${FALLBACK_MODEL}`,
          },
        };
      } catch (fallbackError) {
        const fallbackMsg = fallbackError?.message || String(fallbackError);
        const offlineResult = classifyOffline({
          transcript,
          isSavedContact,
          audioEnergy,
          simulatedAcousticScore,
          hasAudioInline: Boolean(audioInline?.data),
        });
        return {
          result: offlineResult,
          meta: {
            source: 'offline-rules',
            latencyMs: Math.round(performance.now() - start),
            updatedAt: Date.now(),
            usedFallback: true,
            error: `Gemini unavailable (${fallbackMsg.slice(0, 72)}); using offline rules`,
          },
        };
      }
    }

    // Fallback model disabled -> deterministic offline fallback
    const offlineResult = classifyOffline({
      transcript,
      isSavedContact,
      audioEnergy,
      simulatedAcousticScore,
      hasAudioInline: Boolean(audioInline?.data),
    });
    return {
      result: offlineResult,
      meta: {
        source: 'offline-rules',
        latencyMs: Math.round(performance.now() - start),
        updatedAt: Date.now(),
        usedFallback: true,
        error: `Primary failed (${primaryMsg.slice(0, 72)}); using offline rules`,
      },
    };
  }
}
