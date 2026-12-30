import React, { useEffect, useState } from 'react';
import { Wifi, Signal, BatteryFull, ShieldCheck } from 'lucide-react';

export default function PhoneFrame({ children, shieldActive = false }) {
  const [timeStr, setTimeStr] = useState(() =>
    new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setTimeStr(
        new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        })
      );
    }, 15000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="relative mx-auto w-[364px] max-w-full select-none">
      {/* Outer Android titanium bezel */}
      <div className="rounded-[46px] bg-gradient-to-b from-slate-800 via-slate-900 to-slate-800 p-[10px] shadow-[0_32px_70px_-20px_rgba(15,23,42,0.38)] ring-1 ring-white/15">
        {/* Subtle side hardware buttons */}
        <div className="pointer-events-none absolute top-[128px] -right-[2px] h-12 w-[3px] rounded-r bg-slate-700" />
        <div className="pointer-events-none absolute top-[192px] -right-[2px] h-20 w-[3px] rounded-r bg-slate-700" />

        {/* Screen surface (light theme) */}
        <div className="relative flex h-[732px] w-full flex-col overflow-hidden rounded-[36px] bg-gradient-to-b from-slate-50 via-white to-slate-100">
          {/* Android Status Bar */}
          <div className="relative z-40 flex h-10 shrink-0 items-center justify-between px-6 pt-1 text-[12px] font-semibold text-slate-800">
            <div className="flex items-center gap-1.5">
              <span className="font-mono tracking-tight">{timeStr}</span>
              {shieldActive && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-blue-100 px-1.5 py-[1px] text-[9px] font-bold text-blue-700">
                  <ShieldCheck className="h-2.5 w-2.5" />
                  VG
                </span>
              )}
            </div>

            {/* Punch-hole front camera */}
            <div className="absolute top-2.5 left-1/2 h-[18px] w-[18px] -translate-x-1/2 rounded-full bg-slate-950 ring-2 ring-slate-800/40">
              <div className="absolute top-[5px] left-[5px] h-[5px] w-[5px] rounded-full bg-slate-700/80" />
            </div>

            <div className="flex items-center gap-1.5 text-slate-700">
              <span className="text-[10px] font-bold tracking-tight">5G</span>
              <Signal className="h-3.5 w-3.5" />
              <Wifi className="h-3.5 w-3.5" />
              <BatteryFull className="h-4 w-4" />
            </div>
          </div>

          {/* Screen Content */}
          <div className="relative flex-1 overflow-hidden">{children}</div>

          {/* Android Gesture Navigation Bar */}
          <div className="flex h-6 shrink-0 items-center justify-center bg-transparent">
            <div className="h-[4px] w-28 rounded-full bg-slate-400/50" />
          </div>
        </div>
      </div>
    </div>
  );
}
