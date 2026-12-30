/**
 * VoxGuard — Realistic Scenario Simulation Adapter
 *
 * Streams scripted EN / HI / Hinglish call utterances with realistic pacing,
 * animated audio energy envelopes, and optional acoustic/deepfake probe hints.
 */

import { BaseAudioAdapter } from './audioAdapter.js';
import { detectLanguageQuick } from '../types/contracts.js';

export class SimulationAdapter extends BaseAudioAdapter {
  constructor(handlers = {}) {
    super(handlers);
    this.timers = [];
    this.energyInterval = null;
    this.currentScenario = null;
  }

  async start(scenario) {
    this.stop();
    if (!scenario || !Array.isArray(scenario.chunks)) {
      this.onError('No scenario selected.');
      return;
    }

    this.running = true;
    this.currentScenario = scenario;
    this.onStatus(`Simulating: ${scenario.label}`);

    // Smooth energy pulse between chunks so the waveform feels alive
    let targetEnergy = 0.25;
    let tick = 0;
    this.energyInterval = window.setInterval(() => {
      tick += 1;
      const jitter = Math.sin(tick * 0.85) * 0.14 + Math.cos(tick * 1.9) * 0.08;
      const value = Math.max(0.08, Math.min(0.98, targetEnergy + jitter));
      this.onEnergy(value);
    }, 110);

    scenario.chunks.forEach((chunk, index) => {
      const words = chunk.text.split(' ');
      const interimDelay = Math.max(220, chunk.delayMs - 480);

      // Emit a realistic partial/interim chunk right before finalizing
      if (words.length >= 4) {
        const previewTimer = window.setTimeout(() => {
          if (!this.running) return;
          const partialText = words.slice(0, Math.ceil(words.length * 0.52)).join(' ');
          targetEnergy = Math.max(0.32, (chunk.audioEnergy ?? 0.5) * 0.88);
          this.onEvent({
            text: partialText,
            language: chunk.language || detectLanguageQuick(partialText),
            timestamp: Date.now(),
            isFinal: false,
            audioEnergy: targetEnergy,
            simulatedAcousticScore: chunk.simulatedAcousticScore,
          });
        }, interimDelay);
        this.timers.push(previewTimer);
      }

      const finalTimer = window.setTimeout(() => {
        if (!this.running) return;
        targetEnergy = chunk.audioEnergy ?? 0.55;
        this.onEvent({
          text: chunk.text,
          language: chunk.language || detectLanguageQuick(chunk.text),
          timestamp: Date.now(),
          isFinal: true,
          audioEnergy: targetEnergy,
          simulatedAcousticScore: chunk.simulatedAcousticScore,
        });

        if (index === scenario.chunks.length - 1) {
          this.onStatus('Scenario complete — call remains active');
          const settleTimer = window.setTimeout(() => {
            targetEnergy = 0.16;
          }, 900);
          this.timers.push(settleTimer);
        }
      }, chunk.delayMs);

      this.timers.push(finalTimer);
    });
  }

  /**
   * Manually push a custom ad-hoc utterance (useful for testing custom Hindi/EN phrases).
   */
  injectUtterance(text, simulatedAcousticScore) {
    const clean = (text || '').trim();
    if (!clean) return;
    this.onEvent({
      text: clean,
      language: detectLanguageQuick(clean),
      timestamp: Date.now(),
      isFinal: true,
      audioEnergy: 0.62,
      simulatedAcousticScore,
    });
  }

  stop() {
    super.stop();
    this.timers.forEach((id) => window.clearTimeout(id));
    this.timers = [];
    if (this.energyInterval !== null) {
      window.clearInterval(this.energyInterval);
      this.energyInterval = null;
    }
    this.onEnergy(0);
    this.currentScenario = null;
  }
}
