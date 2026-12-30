import React, { useState } from 'react';
import { Code2, Copy, Check, ChevronDown, ChevronUp, Cpu, Clock, AlertCircle } from 'lucide-react';

export default function ClassifierInspector({ result, meta, isClassifying }) {
  const [open, setOpen] = useState(true);
  const [copied, setCopied] = useState(false);

  const jsonPayload = JSON.stringify(
    {
      tier: result.tier,
      spamTag: result.spamTag,
      confidence: result.confidence,
      acousticRiskScore: result.acousticRiskScore,
      detectedLanguage: result.detectedLanguage,
      claimedLocation: result.claimedLocation,
      urgencyFlag: result.urgencyFlag,
      reason: result.reason,
      suggestedAction: result.suggestedAction,
    },
    null,
    2
  );

  const handleCopy = () => {
    navigator.clipboard?.writeText(jsonPayload).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const sourceBadge =
    meta.source === 'gemini-3.5-flash-lite'
      ? 'bg-blue-100 text-blue-800 border-blue-200'
      : meta.source === 'gemini-3.6-flash'
        ? 'bg-indigo-100 text-indigo-800 border-indigo-200'
        : 'bg-slate-100 text-slate-700 border-slate-200';

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left"
      >
        <div className="flex items-center gap-2">
          <Code2 className="h-4 w-4 text-slate-500" />
          <span className="text-xs font-bold text-slate-900">
            Strict AI Classifier JSON Contract
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${sourceBadge}`}>
            <Cpu className="h-3 w-3" />
            {isClassifying ? 'running…' : meta.source}
          </span>
          {meta.latencyMs > 0 && (
            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-medium text-slate-500">
              <Clock className="h-3 w-3" />
              {meta.latencyMs}ms
            </span>
          )}
          {open ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </div>
      </button>

      {open && (
        <div className="border-t border-slate-100 px-4 pb-3.5 pt-2.5">
          {meta.error && (
            <div className="mb-2.5 flex items-start gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span>{meta.error}</span>
            </div>
          )}

          <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-950 p-3">
            <button
              type="button"
              onClick={handleCopy}
              className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-[10px] font-medium text-slate-200 transition hover:bg-white/20"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <pre className="vg-scroll overflow-x-auto font-mono text-[11px] leading-relaxed text-sky-200">
              {jsonPayload}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
