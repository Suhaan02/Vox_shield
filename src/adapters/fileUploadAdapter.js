/**
 * VoxGuard — Uploaded Audio Clip Adapter
 *
 * Reads local MP3 / WAV / M4A / WebM / OGG clips, computes a lightweight
 * energy envelope for the waveform UI, and emits an AdapterEvent with
 * `audioInline: { mimeType, data }` for direct multimodal Gemini analysis
 * (gemini-3.5-flash-lite).
 */

import { BaseAudioAdapter, blobToBase64 } from './audioAdapter.js';
import { detectLanguageQuick } from '../types/contracts.js';

const MAX_INLINE_BYTES = 8 * 1024 * 1024; // 8 MB Phase 1 browser inline limit

export class FileUploadAdapter extends BaseAudioAdapter {
  constructor(handlers = {}) {
    super(handlers);
    this.audioEl = null;
    this.objectUrl = null;
    this.energyTimer = null;
  }

  async analyzeFile(file, optionalTranscriptHint = '') {
    this.stop();
    if (!file) {
      this.onError('Select an audio file first.');
      return false;
    }

    if (file.size > MAX_INLINE_BYTES) {
      this.onError('File exceeds 8 MB inline limit. Trim clip to under 8 MB for Phase 1.');
      return false;
    }

    this.running = true;
    this.onStatus(`Loading audio: ${file.name}`);

    try {
      const base64Data = await blobToBase64(file);
      const mimeType = file.type || inferMimeType(file.name);

      // Visual playback pulse while clip plays or gets analyzed
      this.objectUrl = URL.createObjectURL(file);
      this.audioEl = new Audio(this.objectUrl);
      this.audioEl.addEventListener('ended', () => {
        this.stopEnergyPulse();
        this.onStatus(`Finished playing ${file.name}`);
      });

      this.startEnergyPulse();
      this.audioEl.play().catch(() => {
        // Autoplay might be blocked; still proceed with classification
      });

      const hint = optionalTranscriptHint.trim();
      this.onStatus(`Sending ${file.name} to VoxGuard engine…`);

      this.onEvent({
        text: hint || `[Uploaded audio clip: ${file.name}]`,
        language: detectLanguageQuick(hint),
        timestamp: Date.now(),
        isFinal: true,
        audioEnergy: 0.6,
        audioInline: {
          mimeType,
          data: base64Data,
        },
      });

      return true;
    } catch (err) {
      this.onError(err?.message || 'Failed to process uploaded audio file.');
      this.stop();
      return false;
    }
  }

  startEnergyPulse() {
    let t = 0;
    this.stopEnergyPulse();
    this.energyTimer = window.setInterval(() => {
      t += 1;
      const energy = Math.max(0.18, Math.min(0.88, 0.5 + Math.sin(t * 0.9) * 0.25 + Math.cos(t * 2.1) * 0.1));
      this.onEnergy(energy);
    }, 100);
  }

  stopEnergyPulse() {
    if (this.energyTimer !== null) {
      window.clearInterval(this.energyTimer);
      this.energyTimer = null;
    }
    this.onEnergy(0);
  }

  stop() {
    super.stop();
    this.stopEnergyPulse();
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.src = '';
      this.audioEl = null;
    }
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
  }
}

function inferMimeType(filename) {
  const lower = (filename || '').toLowerCase();
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.m4a') || lower.endsWith('.mp4')) return 'audio/mp4';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  if (lower.endsWith('.webm')) return 'audio/webm';
  return 'audio/mpeg';
}
