import React from 'react';

const BAR_WEIGHTS = [0.35, 0.7, 0.5, 0.95, 0.65, 1.0, 0.55, 0.85, 0.45, 0.72, 0.4];

export default function WaveformVisualizer({
  energy = 0,
  tone = 'blue',
  bars = 9,
  active = true,
  height = 22,
}) {
  const colorClass =
    tone === 'red'
      ? 'bg-red-500'
      : tone === 'amber'
        ? 'bg-amber-500'
        : tone === 'emerald'
          ? 'bg-emerald-500'
          : 'bg-blue-500';

  const count = Math.min(bars, BAR_WEIGHTS.length);
  const clampedEnergy = Math.max(0.12, Math.min(1, energy || (active ? 0.24 : 0.08)));

  return (
    <div
      className="flex items-center gap-[3px]"
      style={{ height: `${height}px` }}
      aria-label="Live audio waveform"
    >
      {Array.from({ length: count }).map((_, idx) => {
        const weight = BAR_WEIGHTS[idx];
        const barPct = active
          ? Math.max(18, Math.min(100, Math.round(clampedEnergy * weight * 115)))
          : 18;
        return (
          <span
            key={idx}
            className={`w-[3px] rounded-full transition-all duration-150 ease-out ${colorClass}`}
            style={{
              height: `${barPct}%`,
              opacity: active ? 0.55 + weight * 0.45 : 0.25,
              animation: active
                ? `waveBar ${0.75 + (idx % 4) * 0.16}s ease-in-out ${idx * 0.07}s infinite`
                : 'none',
            }}
          />
        );
      })}
    </div>
  );
}
