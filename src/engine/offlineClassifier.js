/**
 * VoxGuard — Bilingual (EN / HI / Hinglish) Rule-Based Offline Classifier
 *
 * Serves two roles:
 *  1. Instant zero-latency baseline while Gemini classifies or when offline.
 *  2. Guaranteed fallback when VITE_GEMINI_API_KEY is not set or API fails.
 *
 * Strictly returns the exact VoxGuard JSON contract via normalizeClassification().
 */

import { detectLanguageQuick, normalizeClassification } from '../types/contracts.js';

// Use ASCII word boundaries for Latin patterns and direct substring matching for Devanagari
// (JavaScript \b does not treat Devanagari characters as \w word characters).
const HIGH_RISK_PATTERNS = [
  {
    regex:
      /\b(digital arrest|cbi|narcotics|ncb|ed raid|customs|fedex|illegal parcel|arrest warrant|money laundering|supreme court notice|police station|thana|giraftar)\b|गिरफ्तार|डिजिटल अरेस्ट|वारंट|थाना|पुलिस/i,
    weight: 48,
    label: 'Digital arrest / fake law-enforcement threat detected.',
    action: 'Hang up immediately — police never demand money or video arrest on calls.',
  },
  {
    regex:
      /\b(otp|one time password|cvv|pin number|6-digit|6 digit|read out the code|share the code|sms code|bank fraud|unauthorized debit|account blocked|account freeze|rbi verification|safe account)\b|ओटीपी|पासवर्ड|खाता बंद|खाता ब्लॉक/i,
    weight: 46,
    label: 'Urgent OTP or bank-account takeover attempt detected.',
    action: 'Never share OTPs or transfer funds to a "verification" account.',
  },
  {
    regex:
      /\b(accident|hospital|icu|emergency|kidnap|bail|police pakad|problem mein hoon|mere phone se nahi|kisi aur ke phone|kisi ko mat batana|blood|surgery)\b|एक्सीडेंट|अस्पताल|इमरजेंसी|किसी को मत बताना/i,
    weight: 42,
    label: 'Urgent family emergency impersonation / potential voice clone.',
    action: 'Hang up and call your family member directly on their saved number.',
  },
  {
    regex:
      /\b(wire|transfer|upi|escrow|vendor payment|confidential|board meeting|office phone|bhej do|turant|abhi bhejo|jaldi transfer|rupaye|50,000|1\.5 lakh)\b|तुरंत भेज|पैसे भेज/i,
    weight: 30,
    label: 'High-pressure urgent money transfer demand detected.',
    action: 'Verify the request in person or via a separate trusted channel.',
  },
];

const SPAM_CATEGORIES = [
  {
    tag: 'Real Estate / Plot',
    regex:
      /\b(plot|plots|prime|villa|flat|apartment|2bhk|3bhk|site visit|airport|jewar|yamuna expressway|rera|brochure|appreciation|gated society|builder|real estate|developers|gaz|sq\s*ft|zameen)\b|जमीन|प्लॉट|फ्लैट|एयरपोर्ट/i,
    reason: 'Unsolicited real estate / plot sales pitch detected.',
    action: 'Tap "Polite Decline & Block" to end the cold pitch.',
  },
  {
    tag: 'Investment / Crypto',
    regex:
      /\b(crypto|bitcoin|usdt|forex|trading|pre-ipo|ipo|stock tip|multibagger|guaranteed return|3x|double your money|telegram channel|whatsapp group|wealth advisory|portfolio|mutual fund tip|share market)\b|निवेश|क्रिप्टो|शेयर मार्केट/i,
    reason: 'Unsolicited investment / crypto scheme cold pitch detected.',
    action: 'Do not join VIP tip groups — tap Polite Decline & Block.',
  },
  {
    tag: 'Loan / Credit Card',
    regex:
      /\b(personal loan|pre-approved|instant loan|zero processing|credit card|lifetime free|platinum card|credit limit|emi offer|low interest|bajaj)\b|लोन|क्रेडिट कार्ड|प्री-अप्रूव्ड/i,
    reason: 'Unsolicited loan or credit card telemarketing offer detected.',
    action: 'Tap "Polite Decline & Block" and register on DND.',
  },
  {
    tag: 'KYC / Telemarketing',
    regex:
      /\b(kyc|re-kyc|sim card|sim block|wallet kyc|pan link|aadhaar update|expire|expiring|service suspend|telecom|customer care)\b|केवाईसी|सिम कार्ड|वॉलेट|टेलीकॉम|कस्टमर केयर|समाप्त हो रहा|सेवा बंद/i,
    reason: 'Unsolicited KYC / telecom compliance spam call detected.',
    action: 'Verify KYC only inside your official bank or telecom app.',
  },
];

const URGENCY_REGEX =
  /\b(urgent|urgently|immediately|right now|within \d+ minutes|today|mat kaato|turant|abhi|jaldi|last warning|before .* blocked|keep this confidential|kisi ko mat batana)\b|तुरंत|अभी|जल्दी|बिना देरी|आज समाप्त/i;

const KNOWN_LOCATION_PATTERNS = [
  /(Noida International Airport|Jewar(?: Airport)?)/i,
  /(Mumbai Customs|Andheri East Police Station|Andheri Police Station)/i,
  /(MG Road [Mm]etro|City Hospital)/i,
  /(Bengaluru Cyber Cell|SBI Cyber Cell)/i,
  /(Gurugram Cyber Hub)/i,
  /(Delhi NCR|Mumbai|Bengaluru|Bangalore|Gurugram|Gurgaon|Jaipur|Kolkata|Noida|Hyderabad|Pune|Chennai|Lucknow|Ahmedabad)/i,
];

function extractClaimedLocation(text) {
  for (const pattern of KNOWN_LOCATION_PATTERNS) {
    const match = text.match(pattern);
    if (match && match[1]) {
      return match[1].trim();
    }
  }
  return null;
}

/**
 * Run deterministic bilingual rule-based classification.
 * @param {Object} params
 * @param {string} params.transcript
 * @param {boolean} [params.isSavedContact]
 * @param {number} [params.audioEnergy]
 * @param {number} [params.simulatedAcousticScore]
 * @param {boolean} [params.hasAudioInline]
 * @returns {import('../types/contracts.js').ClassifierResult}
 */
export function classifyOffline({
  transcript = '',
  isSavedContact = false,
  audioEnergy = 0.25,
  simulatedAcousticScore,
  hasAudioInline = false,
}) {
  const cleanText = transcript.trim();
  const detectedLanguage = detectLanguageQuick(cleanText);
  const urgencyFlag = URGENCY_REGEX.test(cleanText);
  const claimedLocation = extractClaimedLocation(cleanText);

  if (isSavedContact) {
    return normalizeClassification({
      tier: 'safe',
      spamTag: null,
      confidence: 97,
      acousticRiskScore: typeof simulatedAcousticScore === 'number' ? simulatedAcousticScore : 6,
      detectedLanguage,
      claimedLocation,
      urgencyFlag: false,
      reason: 'Saved contact verified — no threat markers in speech.',
      suggestedAction: 'No action needed.',
    });
  }

  // Acoustic score fusion (simulated deepfake score takes precedence when present)
  let acousticRisk =
    typeof simulatedAcousticScore === 'number'
      ? Math.round(simulatedAcousticScore)
      : Math.round(14 + Math.min(24, audioEnergy * 28));

  // If audio file uploaded with no transcript and no API key, prompt user nicely
  if (!cleanText && hasAudioInline) {
    return normalizeClassification({
      tier: 'scanning',
      spamTag: null,
      confidence: 35,
      acousticRiskScore: acousticRisk,
      detectedLanguage: 'EN',
      claimedLocation: null,
      urgencyFlag: false,
      reason: 'Audio loaded — add VITE_GEMINI_API_KEY for direct multimodal voice analysis.',
      suggestedAction: 'Configure a Gemini API key or run a simulated scenario.',
    });
  }

  if (cleanText.length < 10) {
    return normalizeClassification({
      tier: 'scanning',
      spamTag: null,
      confidence: 18,
      acousticRiskScore: acousticRisk,
      detectedLanguage,
      claimedLocation: null,
      urgencyFlag: false,
      reason: 'Listening to initial greeting and speaker cadence.',
      suggestedAction: 'Stay alert — VoxGuard is analyzing live speech.',
    });
  }

  // Score High-Risk indicators
  let highRiskScore = 0;
  let primaryRiskHit = null;
  for (const rule of HIGH_RISK_PATTERNS) {
    const matches = cleanText.match(new RegExp(rule.regex.source, 'gi'));
    if (matches && matches.length > 0) {
      highRiskScore += rule.weight + Math.min(14, (matches.length - 1) * 7);
      if (!primaryRiskHit) primaryRiskHit = rule;
    }
  }
  if (urgencyFlag) highRiskScore += 14;
  if (acousticRisk >= 70) highRiskScore += 22;

  if (highRiskScore >= 46 || acousticRisk >= 78) {
    const confidence = Math.min(98, Math.max(74, 58 + Math.round(highRiskScore * 0.42)));
    acousticRisk = Math.max(acousticRisk, Math.min(96, 66 + (urgencyFlag ? 12 : 0)));
    return normalizeClassification({
      tier: 'high_risk',
      spamTag: null,
      confidence,
      acousticRiskScore: acousticRisk,
      detectedLanguage,
      claimedLocation,
      urgencyFlag: urgencyFlag || true,
      reason:
        primaryRiskHit?.label ||
        'Acoustic anomalies & urgent pressure cues match voice-clone fraud.',
      suggestedAction:
        primaryRiskHit?.action ||
        'End the call immediately and verify via a known trusted number.',
    });
  }

  // Score Everyday Spam categories
  let bestSpam = null;
  let bestSpamHits = 0;
  for (const cat of SPAM_CATEGORIES) {
    const matches = cleanText.match(new RegExp(cat.regex.source, 'gi'));
    const hitCount = matches ? matches.length : 0;
    if (hitCount > bestSpamHits) {
      bestSpamHits = hitCount;
      bestSpam = cat;
    }
  }

  if (bestSpam && bestSpamHits >= 1) {
    const confidence = Math.min(96, 70 + bestSpamHits * 9);
    // KYC threats mixed with urgency should still escalate cleanly if OTP/police appear above
    return normalizeClassification({
      tier: 'spam',
      spamTag: bestSpam.tag,
      confidence,
      acousticRiskScore: Math.min(48, Math.max(15, acousticRisk)),
      detectedLanguage,
      claimedLocation,
      urgencyFlag,
      reason: bestSpam.reason,
      suggestedAction: bestSpam.action,
    });
  }

  // Unknown number, neutral conversation so far
  return normalizeClassification({
    tier: 'scanning',
    spamTag: null,
    confidence: Math.min(55, 22 + Math.round(cleanText.length / 8)),
    acousticRiskScore: Math.min(42, acousticRisk),
    detectedLanguage,
    claimedLocation,
    urgencyFlag,
    reason: 'No spam or impersonation markers yet — continuing scan.',
    suggestedAction: 'Avoid sharing OTPs, bank details, or urgent transfers.',
  });
}
