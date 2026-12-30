/**
 * VoxGuard — Core Contracts & Schema Validators
 *
 * Shared across the Detection Engine, Gemini Classifier, Offline Fallback,
 * Pluggable Audio Adapters, and UI Simulator. Keeping these decoupled makes
 * Phase 2 migration (Android APK overlay or FastAPI/VoIP stream) drop-in.
 */

export const PRIMARY_MODEL = 'gemini-3.5-flash-lite';
export const FALLBACK_MODEL = 'gemini-3.6-flash';

export const TIERS = Object.freeze(['safe', 'scanning', 'spam', 'high_risk']);

export const SPAM_TAGS = Object.freeze([
  'Real Estate / Plot',
  'Investment / Crypto',
  'Loan / Credit Card',
  'KYC / Telemarketing',
]);

export const LANGUAGES = Object.freeze(['EN', 'HI', 'Hinglish']);

/**
 * @typedef {'safe' | 'scanning' | 'spam' | 'high_risk'} ThreatTier
 * @typedef {'Real Estate / Plot' | 'Investment / Crypto' | 'Loan / Credit Card' | 'KYC / Telemarketing' | null} SpamTag
 * @typedef {'EN' | 'HI' | 'Hinglish'} DetectedLanguage
 *
 * @typedef {Object} ClassifierResult
 * @property {ThreatTier} tier
 * @property {SpamTag} spamTag
 * @property {number} confidence - 0 to 100
 * @property {number} acousticRiskScore - 0 to 100
 * @property {DetectedLanguage} detectedLanguage
 * @property {string | null} claimedLocation
 * @property {boolean} urgencyFlag
 * @property {string} reason - short 1-line explanation
 * @property {string} suggestedAction - short actionable instruction
 *
 * @typedef {Object} AdapterEvent
 * @property {string} text - transcript chunk (may be empty for pure audio chunk)
 * @property {DetectedLanguage} language
 * @property {number} timestamp - epoch ms
 * @property {boolean} isFinal
 * @property {number} [audioEnergy] - normalized 0..1 amplitude estimate
 * @property {number} [simulatedAcousticScore] - optional 0..100 acoustic deepfake hint
 * @property {{ mimeType: string, data: string }} [audioInline] - optional base64 audio payload
 *
 * @typedef {Object} ClassificationMeta
 * @property {string} source - 'gemini-3.5-flash-lite' | 'gemini-3.6-flash' | 'offline-rules'
 * @property {number} latencyMs
 * @property {number} updatedAt
 * @property {boolean} usedFallback
 * @property {string | null} [error]
 */

export const DEFAULT_SCANNING_RESULT = Object.freeze({
  tier: 'scanning',
  spamTag: null,
  confidence: 0,
  acousticRiskScore: 12,
  detectedLanguage: 'EN',
  claimedLocation: null,
  urgencyFlag: false,
  reason: 'Monitoring live speech patterns & vocal acoustics.',
  suggestedAction: 'Keep talking naturally — VoxGuard is listening.',
});

export const DEFAULT_SAFE_RESULT = Object.freeze({
  tier: 'safe',
  spamTag: null,
  confidence: 98,
  acousticRiskScore: 6,
  detectedLanguage: 'EN',
  claimedLocation: null,
  urgencyFlag: false,
  reason: 'Verified saved contact. Protection overlay dormant.',
  suggestedAction: 'No action needed.',
});

/**
 * Clamp a numeric value cleanly into [0, 100].
 * @param {unknown} value
 * @param {number} fallback
 * @returns {number}
 */
function clampPercent(value, fallback = 0) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(100, Math.round(num)));
}

/**
 * Truncate to a crisp single line.
 * @param {unknown} value
 * @param {string} fallback
 * @param {number} maxLen
 * @returns {string}
 */
function cleanLine(value, fallback, maxLen = 140) {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.replace(/\s+/g, ' ').trim();
  if (!trimmed) return fallback;
  return trimmed.length > maxLen ? `${trimmed.slice(0, maxLen - 1).trim()}…` : trimmed;
}

/**
 * Normalize any classifier response (Gemini JSON or offline rule output)
 * strictly into the exact VoxGuard JSON contract.
 * @param {unknown} raw
 * @returns {ClassifierResult}
 */
export function normalizeClassification(raw) {
  const obj = raw && typeof raw === 'object' ? raw : {};

  const tier = TIERS.includes(obj.tier) ? obj.tier : 'scanning';

  let spamTag = null;
  if (typeof obj.spamTag === 'string' && SPAM_TAGS.includes(obj.spamTag)) {
    spamTag = obj.spamTag;
  } else if (tier === 'spam' && typeof obj.spamTag === 'string') {
    const lower = obj.spamTag.toLowerCase();
    if (lower.includes('plot') || lower.includes('estate') || lower.includes('property')) {
      spamTag = 'Real Estate / Plot';
    } else if (lower.includes('crypto') || lower.includes('invest') || lower.includes('stock')) {
      spamTag = 'Investment / Crypto';
    } else if (lower.includes('loan') || lower.includes('credit') || lower.includes('card')) {
      spamTag = 'Loan / Credit Card';
    } else if (lower.includes('kyc') || lower.includes('tele')) {
      spamTag = 'KYC / Telemarketing';
    }
  }

  const detectedLanguage = LANGUAGES.includes(obj.detectedLanguage) ? obj.detectedLanguage : 'EN';

  let claimedLocation = null;
  if (typeof obj.claimedLocation === 'string') {
    const loc = obj.claimedLocation.replace(/\s+/g, ' ').trim();
    if (loc && loc.toLowerCase() !== 'null' && loc.toLowerCase() !== 'none') {
      claimedLocation = loc.slice(0, 64);
    }
  }

  const urgencyFlag = Boolean(obj.urgencyFlag);

  const defaultReason =
    tier === 'high_risk'
      ? 'High-risk impersonation or urgent fraud pattern detected.'
      : tier === 'spam'
        ? 'Unsolicited sales pitch or telemarketing script detected.'
        : tier === 'safe'
          ? 'Normal conversation with no fraud indicators.'
          : 'Analyzing live conversation cues.';

  const defaultAction =
    tier === 'high_risk'
      ? 'Hang up immediately and verify on a known number.'
      : tier === 'spam'
        ? 'Use Polite Decline & Block to end this call.'
        : tier === 'safe'
          ? 'Continue call normally.'
          : 'Listen briefly before sharing any personal info.';

  return {
    tier,
    spamTag,
    confidence: clampPercent(obj.confidence, tier === 'scanning' ? 20 : 65),
    acousticRiskScore: clampPercent(obj.acousticRiskScore, tier === 'high_risk' ? 76 : 18),
    detectedLanguage,
    claimedLocation,
    urgencyFlag,
    reason: cleanLine(obj.reason, defaultReason),
    suggestedAction: cleanLine(obj.suggestedAction, defaultAction),
  };
}

/**
 * Fast client-side language detection for immediate badge updates before LLM returns.
 * @param {string} text
 * @returns {DetectedLanguage}
 */
export function detectLanguageQuick(text) {
  if (!text || !text.trim()) return 'EN';

  // Devanagari Unicode block
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  const hasLatin = /[a-zA-Z]{2,}/.test(text);
  if (hasDevanagari && hasLatin) return 'Hinglish';
  if (hasDevanagari) return 'HI';

  // Common Romanized Hindi / Hinglish markers (exclude Indian-English loanwords like lakh/crore/sir/ji alone)
  const hinglishRegex =
    /\b(hai|hain|karo|kijiye|karna|aap|aapka|aapke|mera|meri|bhai|beta|papa|mummy|paisa|paise|turant|abhi|jaldi|bhej|bhejo|khata|namaste|hoon|raha|rahi|nahi|mat|kyun|kya|sun|suno|rupaye|zameen|bik|baat|samajh|batao|bataiye|dono|zaroori|thana|giraftar|dijiye|kardo|bhejdijiye|rakhna|bilkul|paas|hua|milega|mein|pahunchoge|bana|liye|aate|waqt|sab|theek|khilaf|pakda|gaya|kaato)\b/i;

  const matches = text.match(new RegExp(hinglishRegex.source, 'gi'));
  if (matches && matches.length >= 2) return 'Hinglish';
  if (
    matches &&
    matches.length === 1 &&
    /\b(otp|bank|kyc|account|loan|plot|airport|urgent|transfer|crypto|police|parcel|upi|hospital|accident|metro)\b/i.test(
      text
    )
  ) {
    return 'Hinglish';
  }
  return 'EN';
}

/**
 * Pretty label for UI display of spam category tags.
 * @param {SpamTag} tag
 * @returns {string}
 */
export function formatSpamTagLabel(tag) {
  switch (tag) {
    case 'Real Estate / Plot':
      return 'Real Estate / Plot Pitch';
    case 'Investment / Crypto':
      return 'Investment / Crypto Pitch';
    case 'Loan / Credit Card':
      return 'Loan / Credit Card Offer';
    case 'KYC / Telemarketing':
      return 'KYC / Telemarketing Spam';
    default:
      return 'Spam / Cold Pitch';
  }
}
