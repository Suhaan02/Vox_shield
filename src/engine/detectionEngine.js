/**
 * VoxGuard — Decoupled Detection Engine
 *
 * Manages the rolling transcript window, live acoustic telemetry, request
 * sequencing (prevents stale out-of-order LLM responses from overwriting newer
 * alerts), and emits updates to any host UI (React simulator, Android overlay,
 * or desktop dashboard).
 */

import {
  DEFAULT_SAFE_RESULT,
  DEFAULT_SCANNING_RESULT,
  detectLanguageQuick,
} from '../types/contracts.js';
import { classifyCall } from './geminiClassifier.js';
import { classifyOffline } from './offlineClassifier.js';

export class DetectionEngine {
  constructor(options = {}) {
    this.onUpdate = options.onUpdate ?? (() => {});
    this.config = {
      enableLiveApi: options.enableLiveApi ?? true,
      enableFallbackModel: options.enableFallbackModel ?? true,
      apiKey: options.apiKey ?? '',
      backendUrl: options.backendUrl ?? '',
    };

    this.reset({ isSavedContact: false });
  }

  updateConfig(partial) {
    this.config = { ...this.config, ...partial };
  }

  reset({ isSavedContact = false } = {}) {
    this.requestSeq = (this.requestSeq ?? 0) + 1;
    this.isSavedContact = isSavedContact;
    this.transcriptEntries = [];
    this.latestAudioEnergy = 0;
    this.latestAcousticHint = undefined;
    this.isClassifying = false;
    this.result = isSavedContact ? { ...DEFAULT_SAFE_RESULT } : { ...DEFAULT_SCANNING_RESULT };
    this.meta = {
      source: isSavedContact ? 'contact-allowlist' : 'initializing',
      latencyMs: 0,
      updatedAt: Date.now(),
      usedFallback: false,
      error: null,
    };
    this.emit();
  }

  getFullTranscript() {
    const finalized = this.transcriptEntries
      .filter((e) => e.isFinal)
      .map((e) => e.text.trim())
      .filter(Boolean);
    const interim = this.transcriptEntries
      .filter((e) => !e.isFinal)
      .slice(-1)
      .map((e) => e.text.trim())
      .filter(Boolean);
    return [...finalized, ...interim].join(' ').trim();
  }

  /**
   * Process an incoming event from ANY pluggable audio/transcript adapter.
   * @param {import('../types/contracts.js').AdapterEvent} event
   */
  async ingest(event) {
    if (!event) return;

    if (typeof event.audioEnergy === 'number') {
      this.latestAudioEnergy = event.audioEnergy;
    }
    if (typeof event.simulatedAcousticScore === 'number') {
      this.latestAcousticHint = event.simulatedAcousticScore;
    }

    const text = (event.text || '').trim();
    const detectedLang = event.language || detectLanguageQuick(text);

    if (text) {
      if (event.isFinal) {
        // Clear previous interim entries before appending final utterance
        this.transcriptEntries = this.transcriptEntries.filter((e) => e.isFinal);
        this.transcriptEntries.push({
          id: `${event.timestamp}-${Math.random().toString(36).slice(2, 6)}`,
          text,
          language: detectedLang,
          timestamp: event.timestamp || Date.now(),
          isFinal: true,
        });
        // Cap rolling window to last 14 utterances
        if (this.transcriptEntries.length > 14) {
          this.transcriptEntries = this.transcriptEntries.slice(-14);
        }
      } else {
        // Replace single interim slot
        this.transcriptEntries = this.transcriptEntries.filter((e) => e.isFinal);
        this.transcriptEntries.push({
          id: 'interim-live',
          text,
          language: detectedLang,
          timestamp: event.timestamp || Date.now(),
          isFinal: false,
        });
      }
    }

    const rollingTranscript = this.getFullTranscript();

    // Instant optimistic local baseline so UI responds in <5ms while LLM runs
    const optimistic = classifyOffline({
      transcript: rollingTranscript,
      isSavedContact: this.isSavedContact,
      audioEnergy: this.latestAudioEnergy,
      simulatedAcousticScore: this.latestAcousticHint,
      hasAudioInline: Boolean(event.audioInline?.data),
    });

    // Never downgrade an already confirmed high_risk alert due to an empty/short interim chunk
    if (
      this.result.tier === 'high_risk' &&
      optimistic.tier === 'scanning' &&
      !event.audioInline?.data
    ) {
      this.emit();
      return;
    }

    // Show immediate language/baseline update if transitioning or scanning
    if (event.isFinal || event.audioInline?.data || optimistic.tier !== 'scanning') {
      this.result = optimistic;
      this.meta = {
        ...this.meta,
        source: this.meta.source === 'initializing' ? 'offline-rules' : this.meta.source,
        updatedAt: Date.now(),
      };
    } else {
      this.result = {
        ...this.result,
        detectedLanguage: detectedLang,
      };
    }

    // Only invoke Gemini on final chunks or uploaded audio clips (keeps latency & cost minimal)
    const shouldCallClassifier = event.isFinal || Boolean(event.audioInline?.data);
    if (!shouldCallClassifier) {
      this.emit();
      return;
    }

    const seq = ++this.requestSeq;
    this.isClassifying = true;
    this.emit();

    const { result, meta } = await classifyCall({
      transcript: rollingTranscript,
      isSavedContact: this.isSavedContact,
      audioEnergy: this.latestAudioEnergy,
      simulatedAcousticScore: this.latestAcousticHint,
      audioInline: event.audioInline,
      enableLiveApi: this.config.enableLiveApi,
      enableFallbackModel: this.config.enableFallbackModel,
      apiKey: this.config.apiKey,
      backendUrl: this.config.backendUrl,
    });

    // Ignore stale response if a newer event or reset occurred
    if (seq !== this.requestSeq) return;

    // Monotonic safety guard: keep high_risk sticky within the same call unless explicitly reset
    if (this.result.tier === 'high_risk' && result.tier === 'scanning' && !event.audioInline?.data) {
      this.isClassifying = false;
      this.meta = meta;
      this.emit();
      return;
    }

    this.result = result;
    this.meta = meta;
    this.isClassifying = false;
    this.emit();
  }

  emit() {
    this.onUpdate({
      result: this.result,
      meta: this.meta,
      transcriptEntries: [...this.transcriptEntries],
      rollingTranscript: this.getFullTranscript(),
      audioEnergy: this.latestAudioEnergy,
      isClassifying: this.isClassifying,
    });
  }
}
