import React, { useState } from 'react';
import {
  Activity,
  AlertOctagon,
  MapPin,
  PhoneOff,
  ShieldAlert,
  HelpCircle,
  Check,
  Zap,
} from 'lucide-react';

const CHALLENGE_PROMPTS = [
  'Ask: "What was the last place we had dinner together?"',
  'Ask: "Tell me my childhood nickname / pet’s name."',
  'Ask: "Hang up — I will call you back on your saved number."',
];

export default function VerificationModules({
  result,
  onEndAndBlock,
  onSafeVerify,
}) {
  const [challengeIdx, setChallengeIdx] = useState(0);
  const [copiedChallenge, setCopiedChallenge] = useState(false);

  const acoustic = result.acousticRiskScore ?? 0;
  const acousticLabel =
    acoustic >= 75
      ? 'Synthetic / Clone Suspect'
      : acoustic >= 45
        ? 'Anomalous Cadence'
        : 'Natural Signal';

  const handleChallengeClick = () => {
    const prompt = CHALLENGE_PROMPTS[challengeIdx];
    navigator.clipboard?.writeText(prompt).catch(() => {});
    setCopiedChallenge(true);
    setChallengeIdx((prev) => (prev + 1) % CHALLENGE_PROMPTS.length);
    window.setTimeout(() => setCopiedChallenge(false), 1800);
  };

  return (
    <div className="space-y-2.5 pt-1">
      {/* Simultaneous Module Grid: Acoustic Deepfake Meter + Urgency + Location */}
      <div className="grid grid-cols-2 gap-1.5">
        {/* Module 1: Acoustic Risk Meter */}
        <div className="rounded-xl border border-red-200/90 bg-white/90 p-2">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-red-700">
            <span className="flex items-center gap-1">
              <Activity className="h-3 w-3" />
              Acoustic
            </span>
            <span className="font-mono text-[11px] font-bold">{acoustic}%</span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-red-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 via-red-500 to-red-700 transition-all duration-300"
              style={{ width: `${Math.max(6, acoustic)}%` }}
            />
          </div>
          <p className="mt-1 truncate text-[10px] font-medium text-slate-600">{acousticLabel}</p>
        </div>

        {/* Module 2: Urgency / Pressure Flag */}
        <div
          className={`rounded-xl border p-2 ${
            result.urgencyFlag
              ? 'border-red-300 bg-red-100/70'
              : 'border-slate-200 bg-white/90'
          }`}
        >
          <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-red-700">
            <Zap className="h-3 w-3" />
            Pressure
          </div>
          <p className="mt-1 text-[11px] font-bold leading-tight text-red-800">
            {result.urgencyFlag ? 'High Urgency' : 'Low Pressure'}
          </p>
          <p className="mt-0.5 text-[10px] leading-tight text-red-700/80">
            {result.urgencyFlag ? 'Panic / secrecy cues' : 'No deadline forced'}
          </p>
        </div>
      </div>

      {/* Module 3: Claimed Location Cross-Check */}
      <div className="flex items-start gap-2 rounded-xl border border-red-200/90 bg-white/90 px-2.5 py-2">
        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Claimed Location
            </span>
            <span className="rounded-full bg-red-100 px-1.5 py-0.5 text-[9px] font-bold text-red-700">
              {result.claimedLocation ? 'UNVERIFIED' : 'NONE STATED'}
            </span>
          </div>
          <p className="mt-0.5 truncate text-[11px] font-semibold text-slate-800">
            {result.claimedLocation || 'No physical location mentioned'}
          </p>
        </div>
      </div>

      {/* Module 4: Reason & Action Guidance */}
      <div className="rounded-xl border border-red-200 bg-red-100/55 px-2.5 py-2">
        <p className="flex items-start gap-1.5 text-[11px] font-semibold leading-snug text-red-900">
          <AlertOctagon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
          <span>{result.reason}</span>
        </p>
        <p className="mt-1 pl-5 text-[10px] font-medium leading-snug text-red-800">
          {result.suggestedAction}
        </p>
      </div>

      {/* Module 5: Quick Verify Challenge Prompt */}
      <button
        type="button"
        onClick={handleChallengeClick}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-left text-[10px] font-medium text-slate-700 transition hover:border-red-300 hover:bg-red-50/40"
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {copiedChallenge ? (
            <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
          ) : (
            <HelpCircle className="h-3.5 w-3.5 shrink-0 text-red-500" />
          )}
          <span className="truncate">{CHALLENGE_PROMPTS[challengeIdx]}</span>
        </span>
        <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-600">
          {copiedChallenge ? 'Copied' : 'Next'}
        </span>
      </button>

      {/* Primary Defense Actions */}
      <div className="grid grid-cols-5 gap-1.5 pt-0.5">
        <button
          type="button"
          onClick={onEndAndBlock}
          className="col-span-3 flex items-center justify-center gap-1.5 rounded-xl bg-red-600 px-2.5 py-2 text-[11px] font-bold text-white shadow-sm shadow-red-600/25 transition hover:bg-red-700 active:scale-[0.98]"
        >
          <PhoneOff className="h-3.5 w-3.5" />
          End & Block
        </button>
        <button
          type="button"
          onClick={onSafeVerify}
          className="col-span-2 flex items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-2 py-2 text-[10px] font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-[0.98]"
          title="Mark this caller as verified safe"
        >
          <ShieldAlert className="h-3 w-3 text-slate-500" />
          Callback
        </button>
      </div>
    </div>
  );
}
