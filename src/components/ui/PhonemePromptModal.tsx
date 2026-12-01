"use client";

import React from "react";
import type { TargetSyllable } from "@/types/gameplay";
import { Mic, Volume2 } from "lucide-react";

interface PhonemePromptModalProps {
  isOpen: boolean;
  syllable: TargetSyllable;
  failCount: number;
  isGracePeriod?: boolean;
  aiStatusText?: string | null;
  onHearExample?: () => void;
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
  isGracePeriod = false,
  aiStatusText = null,
  onHearExample,
}: PhonemePromptModalProps) {
  if (!isOpen) return null;

  const color = SYLLABLE_COLORS[syllable];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-sky-950/35 backdrop-blur-xs select-none animate-in zoom-in-95 duration-200">
      <div className="w-full max-w-sm bg-white/95 rounded-3xl p-6 sm:p-7 shadow-2xl border-4 border-amber-300 flex flex-col items-center gap-4 text-center">
        {/* Instruction badge */}
        <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-sky-100 text-sky-800 text-xs font-extrabold uppercase tracking-wider">
          <Volume2 className="w-4 h-4 text-sky-600" />
          <span>Tantangan Artikulasi</span>
        </div>

        <p className="text-sm font-bold text-sky-900">
          {isGracePeriod
            ? "Tarik napas sebentar, bersiap ucapkan suku kata..."
            : "Ucapkan suku kata target berikut dengan jelas:"}
        </p>

        {/* Large Syllable Target Card */}
        <div
          className={`w-36 h-36 rounded-3xl ${color.bg} ${color.text} border-4 ${color.border} shadow-2xl flex flex-col items-center justify-center transition-all ${
            !isGracePeriod ? "animate-bounce" : "opacity-85 scale-95"
          }`}
          style={{ animationDuration: "2s" }}
        >
          <span className="text-6xl font-black tracking-widest drop-shadow-md">
            {syllable}
          </span>
          <span className="text-xs font-semibold uppercase tracking-wider opacity-90 mt-1">
            {isGracePeriod ? "Bersiap..." : "Lafalkan"}
          </span>
        </div>

        {/* Optional Audio Guide Trigger (jeda mic sementara agar suara contoh tidak bocor ke AI) */}
        {onHearExample && (
          <button
            type="button"
            onClick={onHearExample}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-bold border border-slate-200/80 transition-colors cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>Dengar Contoh &ldquo;{syllable}&rdquo;</span>
          </button>
        )}

        {/* Live Mic Listening Status */}
        <div
          className={`flex items-center gap-3 px-4 py-2.5 rounded-2xl border w-full justify-center transition-colors ${
            isGracePeriod
              ? "bg-amber-50 border-amber-200"
              : "bg-sky-50 border-sky-200"
          }`}
        >
          <div className="relative flex items-center justify-center">
            {!isGracePeriod && (
              <span className="absolute w-5 h-5 rounded-full bg-rose-400 animate-ping opacity-75" />
            )}
            <Mic
              className={`w-5 h-5 relative z-10 ${
                isGracePeriod ? "text-amber-500" : "text-rose-500"
              }`}
            />
          </div>
          <span className="text-xs sm:text-sm font-extrabold text-sky-900">
            {isGracePeriod
              ? "Jeda sejenak..."
              : "Mikrofon Aktif — Silakan Ucapkan!"}
          </span>
        </div>

        {aiStatusText && (
          <p className="text-xs font-bold text-sky-700 bg-sky-50 px-3 py-1.5 rounded-xl border border-sky-200 w-full">
            {aiStatusText}
          </p>
        )}

        {failCount > 0 && (
          <p className="text-xs font-bold text-amber-700 bg-amber-50 px-3 py-1.5 rounded-xl border border-amber-200 w-full">
            Percobaan kedua: Jika masih salah, nyawa berkurang 1!
          </p>
        )}
      </div>
    </div>
  );
}
