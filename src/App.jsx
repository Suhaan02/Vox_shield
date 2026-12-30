import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ShieldCheck, Sparkles } from 'lucide-react';
import {
  DEFAULT_SCANNING_RESULT,
  FALLBACK_MODEL,
  PRIMARY_MODEL,
} from './types/contracts.js';
import { getCallerById } from './data/contacts.js';
import { DetectionEngine } from './engine/detectionEngine.js';
import { resolveApiKey, resolveBackendUrl } from './engine/geminiClassifier.js';
import {
  appendCallLog,
  loadBlockedNumbers,
  removeBlockedNumber,
  saveBlockedNumber,
} from './engine/callHistory.js';
import { ADAPTER_MODES } from './adapters/audioAdapter.js';
import { SimulationAdapter } from './adapters/simulationAdapter.js';
import { MicrophoneAdapter } from './adapters/micAdapter.js';
import { FileUploadAdapter } from './adapters/fileUploadAdapter.js';
import PhoneFrame from './components/PhoneFrame.jsx';
import CallScreen from './components/CallScreen.jsx';
import FloatingOverlayHUD from './components/FloatingOverlayHUD.jsx';
import ControlPanel from './components/ControlPanel.jsx';
import ClassifierInspector from './components/ClassifierInspector.jsx';

export default function App() {
  const hasEnvKey = useMemo(() => Boolean(resolveApiKey('')), []);

  const [selectedCallerId, setSelectedCallerId] = useState('unknown-realestate');
  const [callState, setCallState] = useState('idle'); // 'idle' | 'incoming' | 'active' | 'ended'
  const [callDuration, setCallDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(false);
  const [endedReason, setEndedReason] = useState('');

  // Floating overlay HUD visual mode: 'dormant' | 'pill' | 'expanded'
  const [hudMode, setHudMode] = useState('expanded');

  // Adapter states
  const [activeMode, setActiveMode] = useState(ADAPTER_MODES.SIMULATION);
  const [activeScenarioId, setActiveScenarioId] = useState(null);
  const [adapterStatus, setAdapterStatus] = useState('Ready');
  const [adapterError, setAdapterError] = useState('');
  const [micRunning, setMicRunning] = useState(false);
  const [micLang, setMicLang] = useState('en-IN');

  // Detection engine snapshot
  const [engineSnap, setEngineSnap] = useState({
    result: { ...DEFAULT_SCANNING_RESULT },
    meta: {
      source: hasEnvKey ? PRIMARY_MODEL : 'offline-rules',
      latencyMs: 0,
      updatedAt: Date.now(),
      usedFallback: false,
      error: null,
    },
    transcriptEntries: [],
    audioEnergy: 0,
    isClassifying: false,
  });

  const [liveEnergy, setLiveEnergy] = useState(0);
  const [blockedNumbers, setBlockedNumbers] = useState(() => loadBlockedNumbers());
  const [engineConfig, setEngineConfig] = useState({
    enableLiveApi: true,
    enableFallbackModel: true,
    apiKey: '',
    backendUrl: resolveBackendUrl(''),
  });

  const caller = useMemo(() => getCallerById(selectedCallerId), [selectedCallerId]);
  const isBlockedCaller = useMemo(
    () => blockedNumbers.some((b) => b.number === caller.number),
    [blockedNumbers, caller.number]
  );

  // Toast banner for Polite Decline / Actions
  const [toast, setToast] = useState(null);
  const showToast = useCallback((message, tone = 'info') => {
    setToast({ message, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3200);
  }, []);

  // Stable refs for engine & adapters
  const engineRef = useRef(null);
  const simAdapterRef = useRef(null);
  const micAdapterRef = useRef(null);
  const fileAdapterRef = useRef(null);

  // Instantiate decoupled DetectionEngine & Adapters once
  useEffect(() => {
    const engine = new DetectionEngine({
      enableLiveApi: true,
      enableFallbackModel: true,
      apiKey: '',
      onUpdate: (snap) => {
        setEngineSnap(snap);
        // Auto-expand overlay when Tier 1 or Tier 2 alert escalates!
        if (snap.result.tier === 'high_risk' || snap.result.tier === 'spam') {
          setHudMode((prev) => (prev === 'dormant' || prev === 'pill' ? 'expanded' : prev));
        }
      },
    });
    engineRef.current = engine;

    const handlers = {
      onEvent: (event) => engine.ingest(event),
      onEnergy: (val) => setLiveEnergy(val),
      onStatus: (status) => setAdapterStatus(status),
      onError: (err) => {
        setAdapterError(err);
        setMicRunning(false);
      },
    };

    simAdapterRef.current = new SimulationAdapter(handlers);
    micAdapterRef.current = new MicrophoneAdapter(handlers);
    fileAdapterRef.current = new FileUploadAdapter(handlers);

    return () => {
      simAdapterRef.current?.stop();
      micAdapterRef.current?.stop();
      fileAdapterRef.current?.stop();
    };
  }, []);

  // Sync runtime config changes to engine
  useEffect(() => {
    engineRef.current?.updateConfig(engineConfig);
  }, [engineConfig]);

  // Call duration timer
  useEffect(() => {
    if (callState !== 'active') return undefined;
    const id = window.setInterval(() => {
      setCallDuration((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [callState]);

  const stopAllAdapters = useCallback(() => {
    simAdapterRef.current?.stop();
    micAdapterRef.current?.stop();
    fileAdapterRef.current?.stop();
    setMicRunning(false);
    setLiveEnergy(0);
  }, []);

  const beginIncomingCall = useCallback(
    (callerIdOverride) => {
      stopAllAdapters();
      setAdapterError('');
      const targetCaller = getCallerById(callerIdOverride || selectedCallerId);
      setSelectedCallerId(targetCaller.id);
      setCallDuration(0);
      setMuted(false);
      setEndedReason('');
      setCallState('incoming');
      // Saved contact -> dormant; Unknown -> auto slide in expanded HUD immediately
      setHudMode(targetCaller.isSaved ? 'dormant' : 'expanded');
      engineRef.current?.reset({ isSavedContact: targetCaller.isSaved });
      setAdapterStatus(
        targetCaller.isSaved
          ? 'Saved contact — overlay dormant'
          : 'Unknown caller — VoxGuard auto-triggered'
      );
    },
    [selectedCallerId, stopAllAdapters]
  );

  const handleAcceptCall = useCallback(() => {
    setCallState('active');
    setCallDuration(0);
    if (!caller.isSaved) {
      setHudMode('expanded');
      setAdapterStatus('Call connected — listening for speech');
    } else {
      setAdapterStatus('Connected (saved contact)');
    }
  }, [caller.isSaved]);

  const endCallWithReason = useCallback(
    (reason, shouldBlock = false) => {
      stopAllAdapters();
      setEndedReason(reason);
      setCallState('ended');
      setActiveScenarioId(null);

      appendCallLog({
        callerName: caller.name,
        number: caller.number,
        tier: engineSnap.result.tier,
        durationSec: callDuration,
        reason,
        timestamp: Date.now(),
      });

      if (shouldBlock && !caller.isSaved) {
        const nextList = saveBlockedNumber({
          number: caller.number,
          reason:
            engineSnap.result.spamTag ||
            (engineSnap.result.tier === 'high_risk'
              ? 'High-Risk Impersonation / Scam'
              : 'Blocked by user'),
          blockedAt: Date.now(),
        });
        setBlockedNumbers(nextList);
      }
    },
    [callDuration, caller, engineSnap.result, stopAllAdapters]
  );

  const handlePoliteDeclineBlock = useCallback(() => {
    endCallWithReason('Polite Decline & Blocked', true);
    showToast(`Polite decline sent. ${caller.number} added to blocklist.`, 'amber');
  }, [caller.number, endCallWithReason, showToast]);

  const handleEndAndBlockHighRisk = useCallback(() => {
    endCallWithReason('High-Risk Call Blocked', true);
    showToast(`Alert! ${caller.number} disconnected & blocked.`, 'red');
  }, [caller.number, endCallWithReason, showToast]);

  const handleVerifyCallback = useCallback(() => {
    endCallWithReason('Ended — Verify via Callback', false);
    showToast('Call ended safely. Dial your contact directly from Phonebook.', 'info');
  }, [endCallWithReason, showToast]);

  // One-click realistic scenario trigger
  const handleRunScenario = useCallback(
    (scenario) => {
      stopAllAdapters();
      setAdapterError('');
      setActiveMode(ADAPTER_MODES.SIMULATION);
      setActiveScenarioId(scenario.id);

      const targetCaller = getCallerById(scenario.callerId);
      setSelectedCallerId(targetCaller.id);
      setCallDuration(0);
      setMuted(false);
      setEndedReason('');
      setCallState('active');
      setHudMode(targetCaller.isSaved ? 'dormant' : 'expanded');
      engineRef.current?.reset({ isSavedContact: targetCaller.isSaved });

      simAdapterRef.current?.start(scenario);
    },
    [stopAllAdapters]
  );

  // Live microphone toggle
  const handleToggleMic = useCallback(async () => {
    setAdapterError('');
    if (micRunning) {
      micAdapterRef.current?.stop();
      setMicRunning(false);
      setAdapterStatus('Mic stopped');
      return;
    }

    stopAllAdapters();
    // Auto-connect an unknown call screen so the user sees the overlay live immediately
    const targetCaller = caller.isSaved ? getCallerById('unknown-digital-arrest') : caller;
    if (caller.isSaved) setSelectedCallerId(targetCaller.id);
    if (callState !== 'active') {
      setCallState('active');
      setCallDuration(0);
      setHudMode('expanded');
      engineRef.current?.reset({ isSavedContact: false });
    }

    const ok = await micAdapterRef.current?.start({ langCode: micLang });
    setMicRunning(Boolean(ok));
  }, [callState, caller, micLang, micRunning, stopAllAdapters]);

  // Uploaded audio clip analysis
  const handleUploadAudio = useCallback(
    async (file, hintText) => {
      stopAllAdapters();
      setAdapterError('');
      const targetCaller = caller.isSaved ? getCallerById('unknown-cloned-family') : caller;
      if (caller.isSaved) setSelectedCallerId(targetCaller.id);

      setCallState('active');
      setCallDuration(0);
      setHudMode('expanded');
      engineRef.current?.reset({ isSavedContact: false });

      await fileAdapterRef.current?.analyzeFile(file, hintText);
    },
    [caller, stopAllAdapters]
  );

  // Ad-hoc custom utterance injection
  const handleInjectCustomText = useCallback(
    (text, acousticScore) => {
      setAdapterError('');
      if (callState === 'idle' || callState === 'ended') {
        setCallState('active');
        setCallDuration(0);
        setHudMode(caller.isSaved ? 'dormant' : 'expanded');
        engineRef.current?.reset({ isSavedContact: caller.isSaved });
      }
      simAdapterRef.current?.injectUtterance(text, acousticScore);
    },
    [callState, caller.isSaved]
  );

  const handleResetAll = useCallback(() => {
    stopAllAdapters();
    setAdapterError('');
    setActiveScenarioId(null);
    setCallState('idle');
    setCallDuration(0);
    setEndedReason('');
    setHudMode('expanded');
    engineRef.current?.reset({ isSavedContact: caller.isSaved });
    setAdapterStatus('Ready');
  }, [caller.isSaved, stopAllAdapters]);

  const handleChangeMode = useCallback(
    (mode) => {
      if (mode === activeMode) return;
      stopAllAdapters();
      setAdapterError('');
      setActiveMode(mode);
      setAdapterStatus('Ready');
    },
    [activeMode, stopAllAdapters]
  );

  const handleUpdateEngineConfig = useCallback((partial) => {
    setEngineConfig((prev) => ({ ...prev, ...partial }));
  }, []);

  const handleRemoveBlocked = useCallback((number) => {
    setBlockedNumbers(removeBlockedNumber(number));
  }, []);

  return (
    <div className="min-h-screen">
      {/* Crisp Light Top Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-sky-500 text-white shadow-md shadow-blue-600/20">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight text-slate-900">
                  VoxGuard
                </h1>
                <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                  Phase 1 Simulator
                </span>
              </div>
              <p className="text-[11px] font-medium text-slate-500">
                Real-Time Bilingual Voice Cloning & Spam Call Defense
              </p>
            </div>
          </div>

          <div className="hidden items-center gap-2 sm:flex">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-mono text-[11px] font-semibold text-slate-700">
              <Sparkles className="h-3.5 w-3.5 text-blue-600" />
              {PRIMARY_MODEL}
            </span>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[10px] font-medium text-slate-500">
              fallback: {FALLBACK_MODEL}
            </span>
          </div>
        </div>
      </header>

      {/* Main Split Layout: Realistic Android Viewport + Simulator Workbench */}
      <main className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-7 px-4 py-6 sm:px-6 lg:grid-cols-[400px_1fr] lg:py-8">
        {/* Left Column: Android Phone Viewport */}
        <section className="flex flex-col items-center">
          <PhoneFrame shieldActive={callState === 'incoming' || callState === 'active'}>
            <CallScreen
              caller={caller}
              callState={callState}
              callDuration={callDuration}
              muted={muted}
              speaker={speaker}
              onToggleMute={() => setMuted((v) => !v)}
              onToggleSpeaker={() => setSpeaker((v) => !v)}
              onAccept={handleAcceptCall}
              onDecline={() => endCallWithReason('Call Declined', false)}
              onEndCall={() => endCallWithReason('Call Ended', false)}
              onResetCall={handleResetAll}
              onStartDemoCall={() => beginIncomingCall(selectedCallerId)}
              endedReason={endedReason}
              audioEnergy={liveEnergy}
              result={engineSnap.result}
              isBlockedCaller={isBlockedCaller}
              overlayNode={
                <FloatingOverlayHUD
                  caller={caller}
                  callState={callState}
                  result={engineSnap.result}
                  audioEnergy={liveEnergy}
                  isClassifying={engineSnap.isClassifying}
                  hudMode={hudMode}
                  onToggleHudMode={setHudMode}
                  onPoliteDeclineBlock={handlePoliteDeclineBlock}
                  onEndAndBlock={handleEndAndBlockHighRisk}
                  onVerifyCallback={handleVerifyCallback}
                  metaSource={engineSnap.meta.source}
                />
              }
            />
          </PhoneFrame>

          {/* Compact Visual Legend under Phone */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-slate-500">
            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 shadow-xs ring-1 ring-slate-200">
              <span className="h-2 w-2 rounded-full bg-blue-500" /> Scanning
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 shadow-xs ring-1 ring-slate-200">
              <span className="h-2 w-2 rounded-full bg-amber-500" /> Tier 1 Spam
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 shadow-xs ring-1 ring-slate-200">
              <span className="h-2 w-2 rounded-full bg-red-600" /> Tier 2 Alert
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 shadow-xs ring-1 ring-slate-200">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> Saved Dormant
            </span>
          </div>
        </section>

        {/* Right Column: Pluggable Adapters, Scenarios, Transcript, & Strict JSON Contract */}
        <section className="space-y-4">
          <ControlPanel
            activeMode={activeMode}
            onChangeMode={handleChangeMode}
            selectedCallerId={selectedCallerId}
            onSelectCaller={(id) => {
              setSelectedCallerId(id);
              if (callState === 'idle') {
                const c = getCallerById(id);
                engineRef.current?.reset({ isSavedContact: c.isSaved });
              }
            }}
            onRunScenario={handleRunScenario}
            activeScenarioId={activeScenarioId}
            callState={callState}
            onRingIncoming={() => beginIncomingCall(selectedCallerId)}
            onResetAll={handleResetAll}
            micRunning={micRunning}
            micLang={micLang}
            onChangeMicLang={setMicLang}
            onToggleMic={handleToggleMic}
            onUploadAudio={handleUploadAudio}
            adapterStatus={adapterStatus}
            adapterError={adapterError}
            transcriptEntries={engineSnap.transcriptEntries}
            onInjectCustomText={handleInjectCustomText}
            engineConfig={engineConfig}
            onUpdateEngineConfig={handleUpdateEngineConfig}
            hasEnvKey={hasEnvKey}
            blockedNumbers={blockedNumbers}
            onRemoveBlocked={handleRemoveBlocked}
          />

          <ClassifierInspector
            result={engineSnap.result}
            meta={engineSnap.meta}
            isClassifying={engineSnap.isClassifying}
          />
        </section>
      </main>

      {/* Lightweight Toast Notification */}
      {toast && (
        <div
          className={`fixed right-5 bottom-5 z-50 rounded-2xl border px-4 py-2.5 text-xs font-bold shadow-lg backdrop-blur-md transition ${
            toast.tone === 'red'
              ? 'border-red-300 bg-red-600 text-white'
              : toast.tone === 'amber'
                ? 'border-amber-300 bg-slate-900 text-amber-300'
                : 'border-slate-200 bg-white text-slate-800'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
