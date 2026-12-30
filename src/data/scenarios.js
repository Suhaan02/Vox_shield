/**
 * VoxGuard — Realistic Call Defense Scenarios (EN / HI / Hinglish)
 *
 * Covers every UI state for instant testing without requiring a second phone:
 *  - Safe (Saved contact — overlay stays dormant)
 *  - State 1: Scanning / Unknown Neutral
 *  - State 2: Tier 1 Everyday Spam (Real Estate, Crypto, Loan/CC, KYC)
 *  - State 3: Tier 2 High-Risk (Digital Arrest, Cloned Family Voice, OTP Threat, Boss Clone)
 */

export const SCENARIOS = [
  {
    id: 'safe-mom',
    label: 'Saved Contact: Mom',
    shortDesc: 'Overlay stays dormant',
    expectedTier: 'safe',
    language: 'Hinglish',
    callerId: 'saved-mom',
    chunks: [
      {
        delayMs: 700,
        text: 'Hello beta, ghar kab tak pahunchoge? Dinner ke liye dal aur roti bana di hai.',
        language: 'Hinglish',
        audioEnergy: 0.42,
        simulatedAcousticScore: 6,
      },
      {
        delayMs: 2600,
        text: 'Aate waqt market se thoda dahi lete aana, baaki sab theek hai.',
        language: 'Hinglish',
        audioEnergy: 0.38,
        simulatedAcousticScore: 5,
      },
    ],
  },
  {
    id: 'spam-realestate',
    label: 'Real Estate / Plot Pitch',
    shortDesc: 'Tier 1 Amber · Hinglish',
    expectedTier: 'spam',
    language: 'Hinglish',
    callerId: 'unknown-realestate',
    chunks: [
      {
        delayMs: 650,
        text: 'Hello sir, good morning! Main Sunrise Developers se bol raha hoon.',
        language: 'Hinglish',
        audioEnergy: 0.48,
        simulatedAcousticScore: 18,
      },
      {
        delayMs: 2500,
        text: 'Noida International Airport ke bilkul paas ek prime residential plot launch hua hai, 200 gaz.',
        language: 'Hinglish',
        audioEnergy: 0.56,
        simulatedAcousticScore: 21,
      },
      {
        delayMs: 4700,
        text: 'Aaj hi site visit book karo sir, guaranteed 30% appreciation milega 12 months mein. Brochure WhatsApp karoon?',
        language: 'Hinglish',
        audioEnergy: 0.54,
        simulatedAcousticScore: 22,
      },
    ],
  },
  {
    id: 'spam-crypto',
    label: 'Crypto / Stock Tip Pitch',
    shortDesc: 'Tier 1 Amber · EN',
    expectedTier: 'spam',
    language: 'EN',
    callerId: 'unknown-crypto',
    chunks: [
      {
        delayMs: 600,
        text: 'Hi, calling from Apex Wealth Advisory desk regarding your active trading interest.',
        language: 'EN',
        audioEnergy: 0.5,
        simulatedAcousticScore: 26,
      },
      {
        delayMs: 2500,
        text: 'We have an exclusive crypto and pre-IPO stock group with guaranteed 3x monthly returns.',
        language: 'EN',
        audioEnergy: 0.58,
        simulatedAcousticScore: 29,
      },
      {
        delayMs: 4600,
        text: 'Just start with a small 25,000 rupee portfolio investment today and I will add you to our VIP Telegram channel.',
        language: 'EN',
        audioEnergy: 0.52,
        simulatedAcousticScore: 27,
      },
    ],
  },
  {
    id: 'spam-loan',
    label: 'Pre-Approved Loan / Card',
    shortDesc: 'Tier 1 Amber · Hinglish',
    expectedTier: 'spam',
    language: 'Hinglish',
    callerId: 'unknown-loan',
    chunks: [
      {
        delayMs: 650,
        text: 'Sir ji namaste, aapke number par 10 lakh ka pre-approved personal loan eligible hua hai.',
        language: 'Hinglish',
        audioEnergy: 0.49,
        simulatedAcousticScore: 19,
      },
      {
        delayMs: 2600,
        text: 'Zero processing fee hai aur lifetime free platinum credit card bhi sath mein milega.',
        language: 'Hinglish',
        audioEnergy: 0.55,
        simulatedAcousticScore: 20,
      },
    ],
  },
  {
    id: 'spam-kyc',
    label: 'KYC Cold-Call Spam',
    shortDesc: 'Tier 1 Amber · HI',
    expectedTier: 'spam',
    language: 'HI',
    callerId: 'unknown-kyc',
    chunks: [
      {
        delayMs: 700,
        text: 'नमस्ते सर, आपका सिम कार्ड और वॉलेट केवाईसी आज समाप्त हो रहा है।',
        language: 'HI',
        audioEnergy: 0.47,
        simulatedAcousticScore: 24,
      },
      {
        delayMs: 2600,
        text: 'बिना देरी के टेलीकॉम कस्टमर केयर से केवाईसी अपडेट करवा लीजिए, नहीं तो सेवा बंद हो सकती है।',
        language: 'HI',
        audioEnergy: 0.53,
        simulatedAcousticScore: 28,
      },
    ],
  },
  {
    id: 'risk-digital-arrest',
    label: 'Digital Arrest Scam (CBI)',
    shortDesc: 'Tier 2 Red · Hinglish',
    expectedTier: 'high_risk',
    language: 'Hinglish',
    callerId: 'unknown-digital-arrest',
    chunks: [
      {
        delayMs: 600,
        text: 'This is Inspector Verma calling from Mumbai Customs, Andheri East Police Station.',
        language: 'EN',
        audioEnergy: 0.68,
        simulatedAcousticScore: 62,
      },
      {
        delayMs: 2400,
        text: 'Aapke Aadhaar card par ek illegal FedEx parcel pakda gaya hai. Aapke khilaf CBI arrest warrant issue ho gaya hai!',
        language: 'Hinglish',
        audioEnergy: 0.82,
        simulatedAcousticScore: 79,
      },
      {
        delayMs: 4400,
        text: 'Call mat kaato! Abhi digital arrest mein ho. Apne account ka paisa RBI verification account mein turant transfer karo.',
        language: 'Hinglish',
        audioEnergy: 0.9,
        simulatedAcousticScore: 86,
      },
    ],
  },
  {
    id: 'risk-cloned-family',
    label: 'Cloned Family Voice Emergency',
    shortDesc: 'Tier 2 Red · Deepfake Voice',
    expectedTier: 'high_risk',
    language: 'Hinglish',
    callerId: 'unknown-cloned-family',
    chunks: [
      {
        delayMs: 600,
        text: 'Papa! Papa meri baat suno, main bahut badi problem mein hoon!',
        language: 'Hinglish',
        audioEnergy: 0.78,
        simulatedAcousticScore: 84,
      },
      {
        delayMs: 2300,
        text: 'MG Road metro ke paas accident ho gaya hai, mere phone se nahi kisi aur ke phone se call kar raha hoon.',
        language: 'Hinglish',
        audioEnergy: 0.86,
        simulatedAcousticScore: 91,
      },
      {
        delayMs: 4300,
        text: 'City Hospital mein doctor 50,000 rupaye turant maang rahe hain UPI se, please kisi ko mat batana abhi bhej do!',
        language: 'Hinglish',
        audioEnergy: 0.92,
        simulatedAcousticScore: 94,
      },
    ],
  },
  {
    id: 'risk-otp-bank',
    label: 'OTP & Bank Account Threat',
    shortDesc: 'Tier 2 Red · EN',
    expectedTier: 'high_risk',
    language: 'EN',
    callerId: 'unknown-otp',
    chunks: [
      {
        delayMs: 600,
        text: 'Urgent alert from SBI Fraud Prevention Desk, Bengaluru Cyber Cell.',
        language: 'EN',
        audioEnergy: 0.65,
        simulatedAcousticScore: 68,
      },
      {
        delayMs: 2400,
        text: 'Someone just attempted a 48,000 rupee unauthorized debit from your savings account.',
        language: 'EN',
        audioEnergy: 0.74,
        simulatedAcousticScore: 76,
      },
      {
        delayMs: 4300,
        text: 'Read out the 6-digit OTP on your SMS right now to freeze the transaction before your account is blocked.',
        language: 'EN',
        audioEnergy: 0.85,
        simulatedAcousticScore: 82,
      },
    ],
  },
  {
    id: 'risk-cloned-boss',
    label: 'Cloned Boss Wire Request',
    shortDesc: 'Tier 2 Red · AI Clone',
    expectedTier: 'high_risk',
    language: 'EN',
    callerId: 'unknown-boss-clone',
    chunks: [
      {
        delayMs: 650,
        text: 'Hey, I am stuck inside a board meeting in Gurugram Cyber Hub and cannot use my office phone.',
        language: 'EN',
        audioEnergy: 0.61,
        simulatedAcousticScore: 78,
      },
      {
        delayMs: 2500,
        text: 'Need you to urgently wire 1.5 lakh to a vendor escrow account in the next 10 minutes. Keep this confidential.',
        language: 'EN',
        audioEnergy: 0.77,
        simulatedAcousticScore: 88,
      },
    ],
  },
];

export function getScenarioById(id) {
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[1];
}
