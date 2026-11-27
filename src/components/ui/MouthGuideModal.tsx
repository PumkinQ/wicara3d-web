"use client";

import React from "react";
import { MouthGuide3D } from "@/components/3d/MouthGuide3D";
import { SYLLABLE_GUIDE_DATA, type TargetSyllable } from "@/types/gameplay";
import { AlertCircle, RotateCcw, Sparkles } from "lucide-react";

interface MouthGuideModalProps {
  isOpen: boolean;
  syllable: TargetSyllable;
  onRetry: () => void;
}

export function MouthGuideModal({
  isOpen,
  syllable,
  onRetry,
}: MouthGuideModalProps) {
  if (!isOpen) return null;

  const info = SYLLABLE_GUIDE_DATA[syllable];

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 p-4 bg-slate-900/25 backdrop-blur-[2px] animate-in fade-in duration-200 select-none">
      {/* Area Atas: 3D Mulut Mengambang Bebas Tanpa Background */}
      <MouthGuide3D
        syllable={syllable}
        className="w-full max-w-[380px] h-[220px] sm:h-[260px]"
      />

      {/* Area Bawah: Kartu Teks Kompak */}
      <div className="w-full max-w-md rounded-2xl border-2 border-amber-400 bg-white/95 p-4 shadow-2xl flex flex-col gap-3">
        {/* Baris Header Kompak */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-100 flex items-center justify-center border border-amber-300 shrink-0">
              <AlertCircle className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 bg-amber-100/90 px-2 py-0.5 rounded-full border border-amber-300">
                Peringatan Pertama
              </span>
              <h3 className="text-base font-black text-sky-950 leading-tight mt-0.5">
                Yuk Perbaiki Artikulasi!
              </h3>
            </div>
          </div>

          <span className="text-xs font-black px-2.5 py-1 rounded-xl bg-amber-100 text-amber-800 border border-amber-300 uppercase shrink-0 shadow-xs">
            Klip: {syllable}
          </span>
        </div>

        {/* Kotak Panduan Posisi Bibir & Lidah */}
        <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200 flex flex-col gap-1 text-xs">
          <div className="flex items-center gap-1.5 font-extrabold text-amber-800 uppercase tracking-wide">
            <Sparkles className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
            <span>Panduan Posisi Bibir & Lidah ({info.label})</span>
          </div>
          <p className="font-medium text-sky-950 leading-snug">
            {info.articulationTip}
          </p>
          <p className="text-[11px] text-sky-700 italic border-t border-amber-200/60 pt-1 mt-0.5">
            {info.phoneticDescription}
          </p>
        </div>

        {/* Teks Pengingat Nyawa Aman */}
        <p className="text-center text-[11px] font-bold text-sky-700">
          🛡️ Nyawa Anda belum berkurang. Perhatikan contoh lalu coba lagi!
        </p>

        {/* Tombol Coba Lagi */}
        <button
          type="button"
          onClick={onRetry}
          className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600 text-sky-950 font-black text-sm sm:text-base shadow-md shadow-amber-400/30 hover:brightness-105 active:scale-95 transition-all flex items-center justify-center gap-2 border border-amber-400"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Coba Lagi</span>
        </button>
      </div>
    </div>
  );
}
