import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Minimize2,
  Maximize2,
  PhoneOff,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Tag,
  Loader2,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { formatSpamTagLabel } from '../types/contracts.js';
import WaveformVisualizer from './WaveformVisualizer.jsx';
import VerificationModules from './VerificationModules.jsx';

/**
 * FloatingOverlayHUD — VoxGuard Auto-Trigger Side Pop-Up
 *
 * Positioned cleanly along the upper-right edge of the Android viewport so it
 * NEVER obscures the standard Accept / Decline / Mute / Speaker / End Call controls.
 *
 * Modes:
 *  - dormant: saved contact incoming call (tiny edge chip, unobtrusive)
 *  - pill: compact status pill docked on the right edge
 *  - expanded: full verification card
 */
export default function FloatingOverlayHUD({
  caller,
  callState,
  result,
  audioEnergy,
  isClassifying,
  hudMode,
  onToggleHudMode,
  onPoliteDeclineBlock,
  onEndAndBlock,
  onVerifyCallback,
  metaSource,
}) {
  // Hide overlay when call is idle or ended
  if (callState === 'idle' || callState === 'ended') return null;

  const isSaved = Boolean(caller?.isSaved);
  const tier = result?.tier || 'scanning';

  // DORMANT MODE for saved contacts (unless user manually expands)
  if (isSaved && tier !== 'high_risk' && hudMode === 'dormant') {
    return (
      <button
        type="button"
        onClick={() => onToggleHudMode('pill')}
        className="animate-hud-in absolute top-[118px] right-0 z-30 flex items-center gap-1.5 rounded-l-full border border-r-0 border-emerald-200/90 bg-white/92 py-1.5 pl-2.5 pr-2 text-[10px] font-semibold text-emerald-700 shadow-sm backdrop-blur-md transition hover:bg-emerald-50"
        title="Saved contact — VoxGuard overlay is dormant"
      >
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
        <span>Dormant</span>
      </button>
    );
  }

  // Visual theme tokens per tier
  const theme =
    tier === 'high_risk'
      ? {
          shell: 'border-red-400 bg-red-50/97 shadow-red-900/20 animate-hud-alert',
          pill: 'border-red-400 bg-red-600 text-white shadow-lg shadow-red-600/30',
          headerText: 'text-red-900',
          subText: 'text-red-700',
          badge: 'bg-red-600 text-white',
          langBadge: 'border-red-200 bg-white text-red-700',
          icon: <ShieldAlert className="h-4 w-4 text-red-600" />,
          label: 'High-Risk Alert',
          dot: 'bg-red-500',
          waveTone: 'red',
        }
      : tier === 'spam'
        ? {
            shell: 'border-amber-300 bg-amber-50/96 shadow-amber-900/15',
            pill: 'border-amber-400 bg-amber-500 text-white shadow-lg shadow-amber-500/30',
            headerText: 'text-slate-900',
            subText: 'text-amber-800',
            badge: 'bg-amber-100 text-amber-900 border border-amber-300',
            langBadge: 'border-slate-200 bg-white text-slate-700',
            icon: <AlertTriangle className="h-4 w-4 text-amber-600" />,
            label: 'Likely Spam',
            dot: 'bg-amber-500',
            waveTone: 'amber',
          }
        : tier === 'safe'
          ? {
              shell: 'border-emerald-200 bg-emerald-50/95 shadow-emerald-900/10',
              pill: 'border-emerald-300 bg-emerald-600 text-white shadow-md shadow-emerald-600/20',
              headerText: 'text-emerald-900',
              subText: 'text-emerald-700',
              badge: 'bg-emerald-100 text-emerald-800 border border-emerald-200',
              langBadge: 'border-emerald-200 bg-white text-emerald-700',
              icon: <ShieldCheck className="h-4 w-4 text-emerald-600" />,
              label: 'Trusted Caller',
              dot: 'bg-emerald-500',
              waveTone: 'emerald',
            }
          : {
              shell: 'border-blue-200 bg-white/95 shadow-slate-900/12',
              pill: 'border-blue-300 bg-white/95 text-slate-800 shadow-lg shadow-blue-900/12',
              headerText: 'text-slate-900',
              subText: 'text-blue-700',
              badge: 'bg-blue-50 text-blue-700 border border-blue-200',
              langBadge: 'border-blue-200 bg-blue-50 text-blue-700',
              icon: <Shield className="h-4 w-4 text-blue-600" />,
              label: 'Scanning…',
              dot: 'bg-blue-500',
              waveTone: 'blue',
            };

  // COMPACT STATUS PILL
  if (hudMode === 'pill') {
    return (
      <div className="animate-hud-in absolute top-[116px] right-0 z-30">
        <button
          type="button"
          onClick={() => onToggleHudMode('expanded')}
          className={`flex items-center gap-2 rounded-l-2xl border border-r-0 py-2 pl-2.5 pr-2.5 backdrop-blur-md transition active:scale-[0.98] ${theme.pill}`}
          title="Expand VoxGuard Verification Card"
        >
          <ChevronLeft className="h-3.5 w-3.5 opacity-80" />
          <div className="flex flex-col items-start leading-tight">
            <span className="flex items-center gap-1.5 text-[10px] font-bold tracking-tight">
              <span
                className={`h-2 w-2 rounded-full ${
                  tier === 'scanning' ? 'animate-pulse bg-blue-500' : 'bg-white'
                }`}
              />
              {tier === 'high_risk'
                ? 'HIGH RISK'
                : tier === 'spam'
                  ? 'SPAM'
                  : tier === 'safe'
                    ? 'SAFE'
                    : 'SCANNING'}
            </span>
            <span className="text-[9px] font-medium opacity-85">
              {tier === 'scanning'
                ? `${result.detectedLanguage} · Tap`
                : `${result.confidence}% · ${result.detectedLanguage}`}
            </span>
          </div>
          {tier === 'scanning' ? (
            <WaveformVisualizer energy={audioEnergy} tone="blue" bars={4} height={16} />
          ) : (
            <Maximize2 className="h-3 w-3 opacity-80" />
          )}
        </button>
      </div>
    );
  }

  // FULL EXPANDED VERIFICATION CARD (edge-docked right, constrained above call controls!)
  return (
    <aside
      className={`animate-hud-in absolute top-[96px] right-2.5 z-30 w-[262px] max-w-[82%] overflow-hidden rounded-2xl border shadow-xl backdrop-blur-md transition-colors duration-300 ${theme.shell}`}
      aria-label="VoxGuard Live Call Defense Overlay"
    >
      {/* Top Strip: Shield State + Language Badge + Collapse Control */}
      <div className="flex items-center justify-between gap-2 border-b border-black/5 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-black/5">
            {theme.icon}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className={`truncate text-[11px] font-extrabold leading-none ${theme.headerText}`}>
                {theme.label}
              </p>
              {isClassifying && <Loader2 className="h-3 w-3 animate-spin text-blue-500" />}
            </div>
            <p className={`mt-0.5 text-[9px] font-medium leading-none ${theme.subText}`}>
              VoxGuard · {metaSource === 'offline-rules' ? 'Edge Rules' : metaSource === 'gemini-3.6-flash' ? '3.6 Flash' : metaSource === 'gemini-3.5-flash-lite' ? '3.5 Flash-Lite' : 'Live'}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <span
            className={`rounded-md border px-1.5 py-0.5 font-mono text-[9px] font-bold ${theme.langBadge}`}
            title="Auto-detected speech language"
          >
            {result.detectedLanguage}
          </span>
          <button
            type="button"
            onClick={() => onToggleHudMode(isSaved && tier === 'safe' ? 'dormant' : 'pill')}
            className="rounded-lg p-1 text-slate-500 transition hover:bg-black/5 hover:text-slate-800"
            title="Collapse to compact pill"
            aria-label="Collapse overlay"
          >
            {isSaved && tier === 'safe' ? (
              <ChevronRight className="h-3.5 w-3.5" />
            ) : (
              <Minimize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Card Body (scrollable only if very tall, never pushes down into call controls) */}
      <div className="vg-scroll max-h-[300px] overflow-y-auto px-3 py-2.5">
        {/* STATE 1: Scanning / Neutral */}
        {tier === 'scanning' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between rounded-xl border border-blue-100 bg-blue-50/75 px-2.5 py-2">
              <div className="flex items-center gap-2">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-60" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-blue-500" />
                </span>
                <div>
                  <p className="text-[11px] font-bold text-slate-800">
                    {callState === 'incoming' ? 'Unknown Caller Detected' : 'Listening…'}
                  </p>
                  <p className="text-[9px] font-medium text-slate-500">
                    Screening voice & intent
                  </p>
                </div>
              </div>
              <WaveformVisualizer
                energy={audioEnergy}
                tone="blue"
                bars={7}
                active={callState === 'active'}
                height={20}
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              <div className="rounded-lg border border-slate-200/80 bg-slate-50 px-2 py-1.5">
                <span className="text-[9px] font-semibold uppercase text-slate-400">Confidence</span>
                <p className="font-mono text-[11px] font-bold text-slate-700">{result.confidence}%</p>
              </div>
              <div className="rounded-lg border border-slate-200/80 bg-slate-50 px-2 py-1.5">
                <span className="text-[9px] font-semibold uppercase text-slate-400">Acoustic Risk</span>
                <p className="font-mono text-[11px] font-bold text-slate-700">
                  {result.acousticRiskScore}/100
                </p>
              </div>
            </div>

            <p className="text-[10px] leading-relaxed text-slate-600">{result.reason}</p>
          </div>
        )}

        {/* SAFE STATE (if user manually expanded on a saved contact) */}
        {tier === 'safe' && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-white/90 px-2.5 py-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-emerald-900">Verified Saved Contact</p>
                <p className="truncate text-[9px] text-emerald-700">{result.reason}</p>
              </div>
            </div>
            <p className="text-[10px] text-slate-600">
              Overlay stays dormant for trusted numbers to keep calls distraction-free.
            </p>
          </div>
        )}

        {/* STATE 2: Tier 1 Everyday Spam / Cold Pitch (Amber / Grey-Blue) */}
        {tier === 'spam' && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-800 shadow-sm">
                <Tag className="h-3 w-3 text-amber-600" />
                Tag: {formatSpamTagLabel(result.spamTag)}
              </span>
              <span className="font-mono text-[11px] font-extrabold text-amber-800">
                {result.confidence}%
              </span>
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
              <div
                className="h-full rounded-full bg-gradient-to-r from-slate-500 to-amber-500 transition-all duration-300"
                style={{ width: `${Math.max(10, result.confidence)}%` }}
              />
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-white/90 px-2.5 py-2">
              <p className="text-[11px] font-semibold leading-snug text-slate-800">
                {result.reason}
              </p>
              <p className="mt-1 text-[10px] leading-snug text-slate-500">
                {result.suggestedAction}
              </p>
            </div>

            <button
              type="button"
              onClick={onPoliteDeclineBlock}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-800 px-3 py-2 text-[11px] font-bold text-white shadow-sm transition hover:bg-slate-900 active:scale-[0.98]"
            >
              <PhoneOff className="h-3.5 w-3.5 text-amber-400" />
              Polite Decline & Block
            </button>
          </div>
        )}

        {/* STATE 3: Tier 2 High-Risk Impersonation & Voice Cloning (Crisp Red) */}
        {tier === 'high_risk' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 rounded-md bg-red-600 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-white">
                Tier 2 · Impersonation
              </span>
              <span className="font-mono text-[11px] font-extrabold text-red-700">
                {result.confidence}% match
              </span>
            </div>
            <VerificationModules
              result={result}
              onEndAndBlock={onEndAndBlock}
              onSafeVerify={onVerifyCallback}
            />
          </div>
        )}
      </div>
    </aside>
  );
}
