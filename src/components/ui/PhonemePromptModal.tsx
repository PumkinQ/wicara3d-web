"use client";

import React from "react";
import type { TargetSyllable } from "@/types/gameplay";
import { Mic, Volume2 } from "lucide-react";

interface PhonemePromptModalProps {
  isOpen: boolean;
  syllable: TargetSyllable;
  failCount: number;
  onSimulateCorrect: () => void;
  onSimulateIncorrect: () => void;
}

const SYLLABLE_COLORS: Record<TargetSyllable, { bg: string; text: string; border: string }> = {
  BU: { bg: "bg-sky-500", text: "text-white", border: "border-sky-300" },
  MA: { bg: "bg-amber-500", text: "text-white", border: "border-amber-300" },
  PA: { bg: "bg-emerald-500", text: "text-white", border: "border-emerald-300" },
  TI: { bg: "bg-rose-500", text: "text-white", border: "border-rose-300" },
};

export function PhonemePromptModal({
  isOpen,
  syllable,
  failCount,
  onSimulateCorrect,
  onSimulateIncorrect,
}: PhonemePromptModalProps) {
  if (!isOpen) return null;

  const color = SYLLABLE_COLORS[syllable];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-sky-950/40 backdrop-blur-xs select-none animate-in zoom-in-95 duration-200">
      <div className="w-full max-w-sm bg-white/95 rounded-3xl p-6 sm:p-7 shadow-2xl border-4 border-amber-300 flex flex-col items-center gap-4 text-center">
        {/* Instruction badge */}
        <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-sky-100 text-sky-800 text-xs font-extrabold uppercase tracking-wider">
          <Volume2 className="w-4 h-4 text-sky-600" />
          <span>Tantangan Rintangan</span>
        </div>

        <p className="text-sm font-bold text-sky-900">
          Ucapkan suku kata target berikut dengan lantang dan stabil:
        </p>

        {/* Large Syllable Target Card */}
        <div
          className={`w-36 h-36 rounded-3xl ${color.bg} ${color.text} border-4 ${color.border} shadow-2xl flex flex-col items-center justify-center transition-all animate-bounce`}
          style={{ animationDuration: "2s" }}
        >
          <span className="text-6xl font-black tracking-widest drop-shadow-md">
            {syllable}
          </span>
          <span className="text-xs font-semibold uppercase tracking-wider opacity-90 mt-1">
            Lafalkan
          </span>
        </div>

        {/* Live Mic Listening Status */}
        <div className="flex items-center gap-3 px-4 py-2 rounded-2xl bg-sky-50 border border-sky-200 w-full justify-center">
          <div className="relative flex items-center justify-center">
            <span className="absolute w-5 h-5 rounded-full bg-rose-400 animate-ping opacity-75" />
            <Mic className="w-5 h-5 text-rose-500 relative z-10" />
          </div>
          <span className="text-xs sm:text-sm font-extrabold text-sky-900">
            Mikrofon Aktif — Mendengarkan...
          </span>
        </div>

        {failCount > 0 && (
          <p className="text-xs font-bold text-amber-700 bg-amber-50 px-3 py-1 rounded-xl border border-amber-200">
            Percobaan kedua: Jika gagal lagi, nyawa berkurang 1!
          </p>
        )}

        {/* Quick Testing Simulation Buttons inside Modal */}
        <div className="grid grid-cols-2 gap-2.5 w-full pt-1">
          <button
            type="button"
            onClick={onSimulateCorrect}
            className="py-3 px-3 rounded-2xl bg-emerald-500 hover:bg-emerald-600 active:scale-95 text-white font-extrabold text-sm shadow-md transition-all flex items-center justify-center gap-1.5 border-2 border-emerald-300"
          >
            <span>✅ Benar</span>
          </button>
          <button
            type="button"
            onClick={onSimulateIncorrect}
            className="py-3 px-3 rounded-2xl bg-rose-500 hover:bg-rose-600 active:scale-95 text-white font-extrabold text-sm shadow-md transition-all flex items-center justify-center gap-1.5 border-2 border-rose-300"
          >
            <span>❌ Salah</span>
          </button>
        </div>
      </div>
    </div>
  );
}
