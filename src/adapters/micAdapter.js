/**
 * VoxGuard — Live Browser / Laptop Microphone Adapter
 *
 * Uses Web Speech API (continuous interim + final recognition) alongside Web
 * Audio API RMS energy metering and MediaRecorder audio buffering. Emits the
 * exact same AdapterEvent contract as SimulationAdapter and FileUploadAdapter.
 */

import { BaseAudioAdapter, blobToBase64 } from './audioAdapter.js';
import { detectLanguageQuick } from '../types/contracts.js';

export class MicrophoneAdapter extends BaseAudioAdapter {
  constructor(handlers = {}) {
    super(handlers);
    this.stream = null;
    this.audioCtx = null;
    this.analyser = null;
    this.rafId = null;
    this.recognition = null;
    this.mediaRecorder = null;
    this.currentEnergy = 0;
    this.langCode = 'en-IN';
  }

  static isSupported() {
    return Boolean(navigator?.mediaDevices?.getUserMedia);
  }

  static isSpeechRecognitionSupported() {
    return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  async start({ langCode = 'en-IN' } = {}) {
    this.stop();
    this.langCode = langCode;

    if (!MicrophoneAdapter.isSupported()) {
      this.onError('Microphone capture is not supported in this browser.');
      return false;
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      this.onError(
        err?.name === 'NotAllowedError'
          ? 'Microphone permission denied. Allow mic access or switch to Scenarios.'
          : `Could not open microphone: ${err?.message || 'unknown error'}`
      );
      return false;
    }

    this.running = true;
    this.startEnergyMeter(this.stream);

    const hasSpeech = MicrophoneAdapter.isSpeechRecognitionSupported();
    if (hasSpeech) {
      this.startSpeechRecognition(langCode);
      this.onStatus(`Mic live (${langCode}) — speak naturally`);
    } else {
      // Fallback: record short audio clips directly for multimodal Gemini analysis
      this.startClipRecorder(this.stream);
      this.onStatus('Mic live (audio clip mode — no Web Speech API)');
    }

    return true;
  }

  startEnergyMeter(stream) {
    try {
      const AudioContextCls = window.AudioContext || window.webkitAudioContext;
      this.audioCtx = new AudioContextCls();
      const source = this.audioCtx.createMediaStreamSource(stream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 256;
      source.connect(this.analyser);

      const data = new Uint8Array(this.analyser.frequencyBinCount);
      const tick = () => {
        if (!this.running || !this.analyser) return;
        this.analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i += 1) {
          sum += data[i];
        }
        const avg = sum / data.length / 255;
        this.currentEnergy = Math.min(1, avg * 2.4);
        this.onEnergy(this.currentEnergy);
        this.rafId = window.requestAnimationFrame(tick);
      };
      this.rafId = window.requestAnimationFrame(tick);
    } catch {
      // Non-fatal: continue without live meter
    }
  }

  startSpeechRecognition(langCode) {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) return;

    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = langCode;

    rec.onresult = (event) => {
      if (!this.running) return;
      let interimText = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const transcript = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) {
          const clean = transcript.trim();
          if (clean) {
            this.onEvent({
              text: clean,
              language:
                langCode === 'hi-IN'
                  ? detectLanguageQuick(clean) === 'EN'
                    ? 'HI'
                    : detectLanguageQuick(clean)
                  : detectLanguageQuick(clean),
              timestamp: Date.now(),
              isFinal: true,
              audioEnergy: this.currentEnergy,
            });
          }
        } else {
          interimText += transcript;
        }
      }

      if (interimText.trim()) {
        const cleanInterim = interimText.trim();
        this.onEvent({
          text: cleanInterim,
          language: detectLanguageQuick(cleanInterim),
          timestamp: Date.now(),
          isFinal: false,
          audioEnergy: this.currentEnergy,
        });
      }
    };

    rec.onerror = (evt) => {
      if (!this.running) return;
      if (evt.error === 'no-speech' || evt.error === 'aborted') return;
      if (evt.error === 'not-allowed') {
        this.onError('Speech recognition permission blocked.');
        this.stop();
        return;
      }
      this.onStatus(`Mic notice: ${evt.error}`);
    };

    rec.onend = () => {
      if (this.running) {
        try {
          rec.start();
        } catch {
          // Ignore rapid restart race
        }
      }
    };

    this.recognition = rec;
    try {
      rec.start();
    } catch {
      this.onError('Unable to start live speech recognition.');
    }
  }

  startClipRecorder(stream) {
    if (typeof MediaRecorder === 'undefined') return;
    try {
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      recorder.ondataavailable = async (event) => {
        if (!this.running || !event.data || event.data.size < 1024) return;
        try {
          const base64 = await blobToBase64(event.data);
          this.onEvent({
            text: '',
            language: this.langCode === 'hi-IN' ? 'HI' : 'EN',
            timestamp: Date.now(),
            isFinal: true,
            audioEnergy: this.currentEnergy,
            audioInline: {
              mimeType: event.data.type || 'audio/webm',
              data: base64,
            },
          });
        } catch {
          // Ignore encoding glitch
        }
      };
      recorder.start(4500);
      this.mediaRecorder = recorder;
    } catch {
      this.onError('Audio clip recording unavailable in this browser.');
    }
  }

  stop() {
    super.stop();

    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    if (this.recognition) {
      try {
        this.recognition.onend = null;
        this.recognition.stop();
      } catch {
        // Ignore stop race
      }
      this.recognition = null;
    }

    if (this.mediaRecorder) {
      try {
        if (this.mediaRecorder.state !== 'inactive') {
          this.mediaRecorder.stop();
        }
      } catch {
        // Ignore stop error
      }
      this.mediaRecorder = null;
    }

    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }

    if (this.audioCtx) {
      try {
        this.audioCtx.close();
      } catch {
        // Ignore close error
      }
      this.audioCtx = null;
    }

    this.analyser = null;
    this.currentEnergy = 0;
    this.onEnergy(0);
  }
}
