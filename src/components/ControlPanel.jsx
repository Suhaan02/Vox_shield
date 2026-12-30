import React, { useRef, useState } from 'react';
import {
  Play,
  Mic,
  MicOff,
  UploadCloud,
  Sparkles,
  PhoneIncoming,
  Send,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  Settings2,
  Trash2,
  Ban,
  FileAudio,
  KeyRound,
  RotateCcw,
} from 'lucide-react';
import { ADAPTER_MODES } from '../adapters/audioAdapter.js';
import { CALLER_PROFILES } from '../data/contacts.js';
import { SCENARIOS } from '../data/scenarios.js';
import { FALLBACK_MODEL, PRIMARY_MODEL } from '../types/contracts.js';

export default function ControlPanel({
  activeMode,
  onChangeMode,
  selectedCallerId,
  onSelectCaller,
  onRunScenario,
  activeScenarioId,
  callState,
  onRingIncoming,
  onResetAll,
  micRunning,
  micLang,
  onChangeMicLang,
  onToggleMic,
  onUploadAudio,
  adapterStatus,
  adapterError,
  transcriptEntries,
  onInjectCustomText,
  engineConfig,
  onUpdateEngineConfig,
  hasEnvKey,
  blockedNumbers,
  onRemoveBlocked,
}) {
  const [customText, setCustomText] = useState('');
  const [customAcoustic, setCustomAcoustic] = useState(25);
  const [uploadHint, setUploadHint] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showBlocklist, setShowBlocklist] = useState(false);
  const fileInputRef = useRef(null);

  const handleSendCustom = (e) => {
    e.preventDefault();
    if (!customText.trim()) return;
    onInjectCustomText(customText.trim(), Number(customAcoustic));
    setCustomText('');
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
    }
  };

  const handleAnalyzeFile = () => {
    if (!selectedFile) return;
    onUploadAudio(selectedFile, uploadHint);
  };

  const modeTabs = [
    { id: ADAPTER_MODES.SIMULATION, label: 'Scenarios', icon: Sparkles },
    { id: ADAPTER_MODES.MICROPHONE, label: 'Live Mic', icon: Mic },
    { id: ADAPTER_MODES.FILE_UPLOAD, label: 'Audio Clip', icon: UploadCloud },
  ];

  const tierStyle = {
    safe: {
      chip: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      icon: ShieldCheck,
      border: 'hover:border-emerald-300',
    },
    spam: {
      chip: 'bg-amber-100 text-amber-800 border-amber-200',
      icon: AlertTriangle,
      border: 'hover:border-amber-300',
    },
    high_risk: {
      chip: 'bg-red-100 text-red-800 border-red-200',
      icon: ShieldAlert,
      border: 'hover:border-red-300',
    },
  };

  return (
    <div className="space-y-4">
      {/* Top Toolbar Card: Caller Profile + Quick Actions */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              Phase 1 Simulator Controls
            </h2>
            <p className="text-xs text-slate-500">
              Pluggable input adapters feeding the decoupled VoxGuard detection engine
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowBlocklist((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                showBlocklist
                  ? 'border-red-300 bg-red-50 text-red-700'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Ban className="h-3.5 w-3.5" />
              Blocked ({blockedNumbers.length})
            </button>
            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                showSettings
                  ? 'border-blue-300 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Settings2 className="h-3.5 w-3.5" />
              AI Engine
            </button>
            <button
              type="button"
              onClick={onResetAll}
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-1.5 text-slate-600 transition hover:bg-slate-100"
              title="Reset simulator"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Collapsible Engine Settings Drawer */}
        {showSettings && (
          <div className="mt-3 rounded-xl border border-blue-100 bg-blue-50/50 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div>
                <p className="font-bold text-slate-800">
                  Primary: <span className="font-mono text-blue-700">{PRIMARY_MODEL}</span>
                  {' · '}
                  Fallback: <span className="font-mono text-indigo-700">{FALLBACK_MODEL}</span>
                </p>
                <p className="text-[10px] text-slate-500">
                  Strict structured JSON · no temperature/topP/topK overrides passed
                </p>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  hasEnvKey || engineConfig.apiKey
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {hasEnvKey ? '.env Key Loaded' : engineConfig.apiKey ? 'Session Key Set' : 'Offline Fallback'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={engineConfig.enableLiveApi}
                  onChange={(e) => onUpdateEngineConfig({ enableLiveApi: e.target.checked })}
                  className="h-3.5 w-3.5 rounded accent-blue-600"
                />
                Enable Gemini Live API
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={engineConfig.enableFallbackModel}
                  onChange={(e) => onUpdateEngineConfig({ enableFallbackModel: e.target.checked })}
                  className="h-3.5 w-3.5 rounded accent-indigo-600"
                />
                Use {FALLBACK_MODEL} fallback
              </label>
            </div>

            {!hasEnvKey && (
              <div className="flex items-center gap-2">
                <KeyRound className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                <input
                  type="password"
                  value={engineConfig.apiKey}
                  onChange={(e) => onUpdateEngineConfig({ apiKey: e.target.value })}
                  placeholder="Optional session Gemini API key (or set VITE_GEMINI_API_KEY in .env)"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-blue-400 focus:outline-none"
                />
              </div>
            )}

            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                Optional Phase 2 Backend Proxy URL (VITE_BACKEND_URL)
              </label>
              <input
                type="text"
                value={engineConfig.backendUrl || ''}
                onChange={(e) => onUpdateEngineConfig({ backendUrl: e.target.value })}
                placeholder="http://127.0.0.1:8000  (leave blank for direct browser SDK / offline)"
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-blue-400 focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* Collapsible Blocklist Drawer */}
        {showBlocklist && (
          <div className="mt-3 rounded-xl border border-red-100 bg-red-50/40 p-3">
            <p className="mb-2 text-[11px] font-bold text-slate-800">Local Blocklist</p>
            {blockedNumbers.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                No numbers blocked yet. Trigger a Spam or High-Risk call and tap Block.
              </p>
            ) : (
              <ul className="vg-scroll max-h-36 space-y-1.5 overflow-y-auto">
                {blockedNumbers.map((entry) => (
                  <li
                    key={entry.number}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-mono font-bold text-slate-800">{entry.number}</p>
                      <p className="truncate text-[10px] text-slate-500">{entry.reason}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveBlocked(entry.number)}
                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-red-600"
                      title="Unblock number"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Incoming Caller Selector */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <span className="text-[11px] font-semibold text-slate-500">Caller:</span>
          <select
            value={selectedCallerId}
            onChange={(e) => onSelectCaller(e.target.value)}
            className="min-w-[200px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-blue-400 focus:outline-none"
          >
            <optgroup label="Saved Contacts (Overlay Dormant)">
              {CALLER_PROFILES.filter((c) => c.isSaved).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.number}) — Saved
                </option>
              ))}
            </optgroup>
            <optgroup label="Unknown Numbers (Auto-Trigger HUD)">
              {CALLER_PROFILES.filter((c) => !c.isSaved).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.number} · {c.location}
                </option>
              ))}
            </optgroup>
          </select>

          <button
            type="button"
            onClick={onRingIncoming}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700 active:scale-[0.98]"
          >
            <PhoneIncoming className="h-3.5 w-3.5" />
            Ring Call
          </button>
        </div>
      </div>

      {/* Pluggable Input Adapter Deck */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            {modeTabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onChangeMode(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <span className="text-[11px] font-medium text-slate-500">
            {adapterStatus || 'Idle'}
          </span>
        </div>

        {adapterError && (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {adapterError}
          </div>
        )}

        {/* TAB 1: One-Click Realistic Scenarios */}
        {activeMode === ADAPTER_MODES.SIMULATION && (
          <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {SCENARIOS.map((sc) => {
              const style = tierStyle[sc.expectedTier] || tierStyle.spam;
              const Icon = style.icon;
              const isSelected = activeScenarioId === sc.id && callState === 'active';
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => onRunScenario(sc)}
                  className={`group flex items-start justify-between gap-2 rounded-xl border p-2.5 text-left transition active:scale-[0.99] ${
                    isSelected
                      ? 'border-blue-400 bg-blue-50/70 ring-1 ring-blue-200'
                      : `border-slate-200 bg-slate-50/60 hover:bg-white ${style.border}`
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Icon className="h-3.5 w-3.5 shrink-0 text-slate-600" />
                      <span className="truncate text-xs font-bold text-slate-900">
                        {sc.label}
                      </span>
                    </div>
                    <p className="mt-1 text-[10px] font-medium text-slate-500">{sc.shortDesc}</p>
                  </div>
                  <span
                    className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border text-slate-600 transition group-hover:scale-105 ${style.chip}`}
                  >
                    <Play className="h-3 w-3 fill-current" />
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* TAB 2: Live Laptop / Browser Microphone */}
        {activeMode === ADAPTER_MODES.MICROPHONE && (
          <div className="mt-3.5 space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-slate-900">Live Microphone Capture</p>
                <p className="text-[11px] text-slate-500">
                  Streams Web Speech API transcript + audio energy meter to VoxGuard
                </p>
              </div>
              <select
                value={micLang}
                onChange={(e) => onChangeMicLang(e.target.value)}
                disabled={micRunning}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
              >
                <option value="en-IN">English (India) · en-IN</option>
                <option value="hi-IN">Hindi · hi-IN</option>
              </select>
            </div>

            <button
              type="button"
              onClick={onToggleMic}
              className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold shadow-sm transition active:scale-[0.99] ${
                micRunning
                  ? 'bg-red-600 text-white hover:bg-red-700'
                  : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              {micRunning ? (
                <>
                  <MicOff className="h-4 w-4" />
                  Stop Live Mic Stream
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" />
                  Start Listening on Mic (Auto-Connects Unknown Call)
                </>
              )}
            </button>
          </div>
        )}

        {/* TAB 3: Upload Audio Clip */}
        {activeMode === ADAPTER_MODES.FILE_UPLOAD && (
          <div className="mt-3.5 space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-300 bg-white px-4 py-5 text-center transition hover:border-blue-400 hover:bg-blue-50/30"
            >
              <FileAudio className="h-6 w-6 text-blue-600" />
              <span className="text-xs font-bold text-slate-800">
                {selectedFile ? selectedFile.name : 'Choose an audio clip (.mp3, .wav, .m4a, .webm)'}
              </span>
              <span className="text-[10px] text-slate-500">
                Sent directly via inlineData to gemini-3.5-flash-lite (max 8 MB)
              </span>
            </button>

            <input
              type="text"
              value={uploadHint}
              onChange={(e) => setUploadHint(e.target.value)}
              placeholder="Optional transcript hint (helps when running offline rule fallback)"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-400 focus:outline-none"
            />

            <button
              type="button"
              disabled={!selectedFile}
              onClick={handleAnalyzeFile}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              <UploadCloud className="h-4 w-4" />
              Play & Analyze Audio Clip
            </button>
          </div>
        )}

        {/* Custom Utterance Injector (works alongside any mode) */}
        <form onSubmit={handleSendCustom} className="mt-3.5 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5">
            <label className="text-[11px] font-bold text-slate-700">
              Inject Custom Line (EN / HI / Hinglish)
            </label>
            <div className="flex items-center gap-2 text-[10px] font-medium text-slate-500">
              <span>Acoustic Probe:</span>
              <input
                type="range"
                min={0}
                max={98}
                value={customAcoustic}
                onChange={(e) => setCustomAcoustic(e.target.value)}
                className="h-1 w-20 accent-red-500"
              />
              <span className="w-7 font-mono font-bold text-slate-700">{customAcoustic}</span>
            </div>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              placeholder='e.g. "Sir Noida airport ke paas plot hai" or "Read your OTP now"'
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-400 focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-slate-800"
            >
              <Send className="h-3.5 w-3.5" />
              Test
            </button>
          </div>
        </form>
      </div>

      {/* Live Rolling Transcript Stream */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-900">Live Transcript Stream</h3>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
            {transcriptEntries.length} chunks
          </span>
        </div>

        <div className="vg-scroll max-h-40 space-y-1.5 overflow-y-auto pr-1">
          {transcriptEntries.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-4 text-center text-[11px] text-slate-400">
              Start a scenario, speak into the mic, or upload an audio clip to see live speech chunks.
            </p>
          ) : (
            transcriptEntries.map((entry) => (
              <div
                key={entry.id}
                className={`rounded-xl border px-3 py-2 text-xs leading-relaxed ${
                  entry.isFinal
                    ? 'border-slate-200 bg-slate-50 text-slate-800'
                    : 'border-blue-100 bg-blue-50/60 italic text-blue-800'
                }`}
              >
                <div className="mb-0.5 flex items-center justify-between text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                  <span>{entry.isFinal ? 'Caller · Final' : 'Caller · Interim'}</span>
                  <span className="font-mono text-blue-600">{entry.language}</span>
                </div>
                {entry.text}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
