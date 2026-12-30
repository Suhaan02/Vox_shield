import React from 'react';
import {
  Phone,
  PhoneOff,
  Mic,
  MicOff,
  Volume2,
  Grid3X3,
  Pause,
  UserPlus,
  ShieldCheck,
  ShieldAlert,
  RotateCcw,
  Ban,
} from 'lucide-react';
import WaveformVisualizer from './WaveformVisualizer.jsx';

function formatDuration(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function CallScreen({
  caller,
  callState,
  callDuration,
  muted,
  speaker,
  onToggleMute,
  onToggleSpeaker,
  onAccept,
  onDecline,
  onEndCall,
  onResetCall,
  onStartDemoCall,
  endedReason,
  audioEnergy,
  result,
  isBlockedCaller,
  overlayNode,
}) {
  const tier = result?.tier || 'scanning';

  // Soft contextual background tint based on call state / tier (still crisp light theme)
  const bgTint =
    callState === 'ended'
      ? 'from-slate-100 via-white to-slate-100'
      : tier === 'high_risk' && callState !== 'idle'
        ? 'from-red-50/70 via-white to-slate-100'
        : tier === 'spam' && callState !== 'idle'
          ? 'from-amber-50/60 via-white to-slate-100'
          : 'from-blue-50/50 via-white to-slate-100';

  return (
    <div className={`relative flex h-full flex-col justify-between bg-gradient-to-b ${bgTint} px-6 pt-3 pb-4 transition-colors duration-500`}>
      {/* Floating Side Pop-Up (Overlay HUD) anchored cleanly above call controls */}
      {overlayNode}

      {/* IDLE / STANDBY HOME CALL SCREEN */}
      {callState === 'idle' && (
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-blue-600 to-sky-500 text-white shadow-xl shadow-blue-500/25">
            <ShieldCheck className="h-10 w-10" />
          </div>
          <h2 className="text-xl font-extrabold tracking-tight text-slate-900">VoxGuard Shield</h2>
          <p className="mt-1.5 max-w-[230px] text-xs leading-relaxed text-slate-500">
            Real-time Hindi / English voice cloning & spam call defense is armed and monitoring.
          </p>

          <div className="mt-6 w-full rounded-2xl border border-slate-200 bg-white/90 p-3 text-left shadow-sm">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-600">Unknown Caller HUD</span>
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                AUTO
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-600">Saved Contacts</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                DORMANT
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onStartDemoCall}
            className="mt-7 flex items-center gap-2 rounded-full bg-blue-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:bg-blue-700 active:scale-[0.98]"
          >
            <Phone className="h-4 w-4" />
            Trigger Incoming Call
          </button>
          <p className="mt-2.5 text-[10px] text-slate-400">
            Or pick any scenario from the simulator panel
          </p>
        </div>
      )}

      {/* INCOMING OR ACTIVE CALL */}
      {(callState === 'incoming' || callState === 'active') && (
        <>
          {/* Caller Identity Header (left-aligned slightly when overlay is expanded on right? No, keep crisp top-left/centered above y=96px so nothing overlaps!) */}
          <div className="relative z-10 flex flex-col items-start pt-1 pr-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                {callState === 'incoming' ? (
                  <>
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                    Incoming Call
                  </>
                ) : (
                  <>
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    {formatDuration(callDuration)}
                  </>
                )}
              </span>

              {caller.isSaved ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                  Saved
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                  Unknown
                </span>
              )}

              {isBlockedCaller && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                  <Ban className="h-2.5 w-2.5" />
                  Blocked
                </span>
              )}
            </div>

            <div className="mt-2.5 flex items-center gap-3">
              <div className="relative">
                {callState === 'incoming' && (
                  <span className="animate-ring-ripple absolute inset-0 rounded-full border-2 border-blue-400" />
                )}
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br ${caller.avatarColor} text-base font-extrabold text-white shadow-md`}
                >
                  {caller.avatarInitials}
                </div>
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-[19px] font-extrabold tracking-tight text-slate-900">
                  {caller.name}
                </h2>
                <p className="truncate text-[11px] font-medium text-slate-500">
                  {caller.isSaved ? caller.number : caller.location}
                </p>
              </div>
            </div>
          </div>

          {/* Middle Quiet Zone — holds live subtle waveform on left side if call is active */}
          <div className="relative z-10 my-auto flex flex-col items-start justify-end pt-36">
            {callState === 'active' && (
              <div className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-white/80 px-3 py-1.5 shadow-sm backdrop-blur-sm">
                <WaveformVisualizer
                  energy={audioEnergy}
                  tone={tier === 'high_risk' ? 'red' : tier === 'spam' ? 'amber' : caller.isSaved ? 'emerald' : 'blue'}
                  bars={6}
                  active={!muted}
                  height={16}
                />
                <span className="text-[10px] font-semibold text-slate-600">
                  {muted ? 'Mic muted' : 'HD Voice'}
                </span>
              </div>
            )}
          </div>

          {/* Standard Android Call Controls — ALWAYS CLEAR & UNOBSTRUCTED */}
          <div className="relative z-20 pt-2">
            {callState === 'incoming' ? (
              <div className="flex items-center justify-around pb-4">
                <div className="flex flex-col items-center gap-2">
                  <button
                    type="button"
                    onClick={onDecline}
                    className="flex h-16 w-16 items-center justify-center rounded-full bg-red-500 text-white shadow-lg shadow-red-500/30 transition hover:bg-red-600 active:scale-95"
                    aria-label="Decline call"
                  >
                    <PhoneOff className="h-7 w-7" />
                  </button>
                  <span className="text-xs font-semibold text-slate-600">Decline</span>
                </div>

                <div className="flex flex-col items-center gap-2">
                  <button
                    type="button"
                    onClick={onAccept}
                    className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-500/30 transition hover:bg-emerald-600 active:scale-95"
                    aria-label="Accept call"
                  >
                    <Phone className="h-7 w-7" />
                  </button>
                  <span className="text-xs font-semibold text-slate-600">Answer</span>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Active Call Control Grid */}
                <div className="grid grid-cols-3 gap-y-3 rounded-3xl border border-slate-200/80 bg-white/90 px-3 py-4 shadow-sm backdrop-blur-md">
                  <CallControlBtn
                    icon={muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                    label={muted ? 'Unmute' : 'Mute'}
                    active={muted}
                    onClick={onToggleMute}
                  />
                  <CallControlBtn icon={<Grid3X3 className="h-5 w-5" />} label="Keypad" />
                  <CallControlBtn
                    icon={<Volume2 className="h-5 w-5" />}
                    label="Speaker"
                    active={speaker}
                    onClick={onToggleSpeaker}
                  />
                  <CallControlBtn icon={<UserPlus className="h-5 w-5" />} label="Add call" />
                  <CallControlBtn icon={<Pause className="h-5 w-5" />} label="Hold" />
                  <CallControlBtn
                    icon={<ShieldCheck className="h-5 w-5" />}
                    label="Protected"
                    active={!caller.isSaved}
                    accent="blue"
                  />
                </div>

                {/* Big End Call Button */}
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={onEndCall}
                    className="flex h-15 w-15 items-center justify-center rounded-full bg-red-600 text-white shadow-lg shadow-red-600/30 transition hover:bg-red-700 active:scale-95"
                    aria-label="End call"
                  >
                    <PhoneOff className="h-6 w-6" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* ENDED / BLOCKED SUMMARY */}
      {callState === 'ended' && (
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <div
            className={`mb-4 flex h-18 w-18 items-center justify-center rounded-full shadow-lg ${
              endedReason?.includes('Block')
                ? 'bg-red-100 text-red-600 ring-4 ring-red-50'
                : 'bg-slate-200 text-slate-600 ring-4 ring-slate-100'
            }`}
          >
            {endedReason?.includes('Block') ? (
              <ShieldAlert className="h-8 w-8" />
            ) : (
              <PhoneOff className="h-8 w-8" />
            )}
          </div>
          <h3 className="text-lg font-extrabold text-slate-900">
            {endedReason || 'Call Ended'}
          </h3>
          <p className="mt-1 font-mono text-xs font-medium text-slate-500">
            {caller.name} · {formatDuration(callDuration)}
          </p>

          {result?.tier === 'spam' && (
            <p className="mt-3 max-w-[240px] rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900">
              Polite decline played & number added to VoxGuard local blocklist.
            </p>
          )}
          {result?.tier === 'high_risk' && (
            <p className="mt-3 max-w-[240px] rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-medium text-red-900">
              High-risk impersonation call terminated. Verify via official saved number if needed.
            </p>
          )}

          <button
            type="button"
            onClick={onResetCall}
            className="mt-6 flex items-center gap-2 rounded-full bg-slate-900 px-5 py-2.5 text-xs font-bold text-white shadow-md transition hover:bg-slate-800 active:scale-[0.98]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Ready for Next Call
          </button>
        </div>
      )}
    </div>
  );
}

function CallControlBtn({ icon, label, active = false, accent = 'slate', onClick }) {
  const activeStyle =
    accent === 'blue'
      ? 'bg-blue-100 text-blue-700 ring-1 ring-blue-200'
      : 'bg-slate-900 text-white';

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center gap-1.5"
    >
      <span
        className={`flex h-11 w-11 items-center justify-center rounded-full transition ${
          active ? activeStyle : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
        }`}
      >
        {icon}
      </span>
      <span className="text-[10px] font-semibold text-slate-600">{label}</span>
    </button>
  );
}
