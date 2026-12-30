/**
 * VoxGuard — Pluggable Audio / Transcript Adapter Interface
 *
 * Every input source (live mic, uploaded audio clip, scenario simulator, or
 * future Phase 2 Android AudioSource.UNPROCESSED / Cloud VoIP WebSocket stream)
 * implements this minimal contract and emits standardized AdapterEvent objects:
 *
 *   {
 *     text: string,
 *     language: 'EN' | 'HI' | 'Hinglish',
 *     timestamp: number,
 *     isFinal: boolean,
 *     audioEnergy?: number,            // 0..1 normalized amplitude
 *     simulatedAcousticScore?: number, // 0..100 synthetic voice hint
 *     audioInline?: { mimeType: string, data: string }
 *   }
 */

export const ADAPTER_MODES = Object.freeze({
  SIMULATION: 'simulation',
  MICROPHONE: 'microphone',
  FILE_UPLOAD: 'file_upload',
});

/**
 * Base class / reference contract for Phase 1 & Phase 2 adapters.
 */
export class BaseAudioAdapter {
  /**
   * @param {Object} handlers
   * @param {(event: import('../types/contracts.js').AdapterEvent) => void} handlers.onEvent
   * @param {(energy: number) => void} [handlers.onEnergy]
   * @param {(status: string) => void} [handlers.onStatus]
   * @param {(error: string) => void} [handlers.onError]
   */
  constructor(handlers = {}) {
    this.onEvent = handlers.onEvent ?? (() => {});
    this.onEnergy = handlers.onEnergy ?? (() => {});
    this.onStatus = handlers.onStatus ?? (() => {});
    this.onError = handlers.onError ?? (() => {});
    this.running = false;
  }

  async start() {
    this.running = true;
  }

  stop() {
    this.running = false;
  }
}

/**
 * Utility: convert a File or Blob to raw base64 string (without data URL prefix).
 * @param {Blob} blob
 * @returns {Promise<string>}
 */
export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = dataUrl.indexOf(',');
      resolve(commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl);
    };
    reader.onerror = () => reject(new Error('Failed to read audio bytes.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Phase 2 Placeholder Notes:
 * - AndroidMicAdapter: bridges native WebView/ReactNative event stream from
 *   AudioRecord(AudioSource.UNPROCESSED) + CallScreeningService caller metadata.
 * - VoipWebSocketAdapter: consumes PCM/Opus frames from Twilio/Exotel/SIP fork.
 */
