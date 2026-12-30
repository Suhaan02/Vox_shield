# VoxGuard — Standalone Real-Time Voice Cloning & Spam Call Defense

Evolved from the bilingual (Hindi / English) Fraud Shield MVP (`Suhaan02/QuadAi`).  
**Single source of truth:** `C:\projetcs\Vox_shield`

VoxGuard runs the **exact same 9-key JSON contract** across:
- **Phase 1:** React + Vite + Tailwind CSS floating call overlay simulator (root folder)
- **Phase 2A:** FastAPI backend proxy keeping `GEMINI_API_KEY` server-side (`backend/`)
- **Phase 2B:** Native Android Kotlin overlay starter targeted at **Motorola Moto G86 Power / Android 15** (`android-overlay/`)

---

## Model Rules & Strict 9-Key JSON Contract

| Role | Model ID | Notes |
| --- | --- | --- |
| Primary | `gemini-3.5-flash-lite` | Low-latency multimodal (audio + text) with strict JSON schema output |
| Fallback | `gemini-3.6-flash` | Automatic retry/backoff failover for 503/rate limits |
| Offline Fallback | `offlineClassifier.js` / `classify_offline()` | Deterministic bilingual `EN` / `HI` (Devanagari-safe) / `Hinglish` engine |

- Legacy `gemini-2.5-flash` is **not** used anywhere.
- `temperature`, `topP`, `topK`, `frequencyPenalty`, and `presencePenalty` are intentionally **omitted**.

```json
{
  "tier": "safe | scanning | spam | high_risk",
  "spamTag": "Real Estate / Plot | Investment / Crypto | Loan / Credit Card | KYC / Telemarketing | null",
  "confidence": 0,
  "acousticRiskScore": 0,
  "detectedLanguage": "EN | HI | Hinglish",
  "claimedLocation": "string | null",
  "urgencyFlag": false,
  "reason": "short 1-line explanation",
  "suggestedAction": "short actionable instruction"
}
```

---

## 1. Run Phase 1 — React Call Overlay Simulator (Git Bash)

```bash
cd /c/projetcs/Vox_shield
cp .env.example .env   # optional: set VITE_GEMINI_API_KEY or VITE_BACKEND_URL
npm run dev
```

- Works out of the box without any key using the offline rule engine.
- To route Phase 1 through the Phase 2 FastAPI backend, set `VITE_BACKEND_URL=http://127.0.0.1:8000` in `.env` (or enter it in the **AI Engine** drawer inside the UI).

---

## 2. Run Phase 2A — FastAPI Backend Proxy (Git Bash)

```bash
cd /c/projetcs/Vox_shield/backend
python -m venv .venv
source .venv/Scripts/activate
pip install -r requirements.txt
cp .env.example .env   # add GEMINI_API_KEY=your_key_here
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

### Endpoints
- `GET /health` — returns service status, active model names, and whether `GEMINI_API_KEY` is loaded.
- `POST /analyze` — accepts either:
  - JSON: `{ "text": "...", "language": "Hinglish", "callId": "1", "callerUnknown": true, "safeWordStatus": "pending" }`
  - Multipart audio upload (`file`: `.wav`, `.mp3`, `.m4a`, `.webm`, `.ogg`, up to 12 MB)
- CORS allows `http://localhost:5173`, `http://127.0.0.1:5173`, and local Wi-Fi LAN IPs (`192.168.x.x`, `10.x.x.x`, `172.16–31.x.x`) for Moto G86 Power testing.

---

## 3. Build Phase 2B — Android Overlay Starter (`android-overlay/`)

Targeted at **Motorola Moto G86 Power (Android 15, `minSdk = 26`, `targetSdk = 35`)**:

1. Open `C:\projetcs\Vox_shield\android-overlay` in **Android Studio**.
2. Let Gradle sync (AGP `8.7.3`, Kotlin `2.0.21`, `compileSdk = 35`).
3. Connect your Moto G86 Power over USB (with USB Debugging enabled) and click **Run** to install the debug APK.
4. On the phone:
   - Tap **1. Grant Overlay Permission** (`SYSTEM_ALERT_WINDOW`).
   - Tap **2. Grant Permissions & Set Screening App** (`RECORD_AUDIO`, `READ_CONTACTS`, `READ_PHONE_STATE`, `CallScreeningService` role).
   - Enter your laptop's Wi-Fi LAN IP (e.g. `http://192.168.1.42:8000`) and tap **Save**.
   - Tap **Test Floating Pop-Up Now** to see the real side pop-up immediately and cycle between **Scanning**, **Tier 1 Spam**, and **Tier 2 High-Risk** states (including Acoustic Risk, Location Mismatch, Safe Word Pass/Fail, and Call-Back prompt).

### Audio Pipe Note
`SpeakerphoneAudioCapture.kt` opens `AudioRecord` with `MediaRecorder.AudioSource.UNPROCESSED` so Android 15's acoustic echo cancellation does not suppress the caller's speakerphone voice, and automatically falls back to `AudioSource.VOICE_RECOGNITION` if the MediaTek HAL rejects `UNPROCESSED`.

---

## Repo Layout

```
C:\projetcs\Vox_shield/
├── src/                      # Phase 1 React + Vite simulator & pluggable adapters
├── backend/                  # Phase 2A FastAPI proxy + offline EN/HI/Hinglish fallback
│   ├── main.py
│   ├── requirements.txt
│   └── .env.example
├── android-overlay/          # Phase 2B Kotlin Android Studio starter (API 26–35)
│   ├── settings.gradle.kts
│   ├── build.gradle.kts
│   └── app/src/main/
│       ├── AndroidManifest.xml
│       ├── java/com/voxguard/overlay/
│       └── res/
├── .env.example
├── .gitignore
└── README.md
```
