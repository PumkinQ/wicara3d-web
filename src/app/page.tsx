"use client";

import React, { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useGameState } from "@/hooks/useGameState";
import {
  getAudioMuted,
  playClickSfx,
  playSyllableGuide,
  subscribeAudioMute,
  toggleAudioMuted,
  unlockAudio,
} from "@/lib/soundManager";
import { MAX_LIVES } from "@/types/game";
import {
  SYLLABLE_GUIDE_DATA,
  TARGET_SYLLABLES_LIST,
  type TargetSyllable,
} from "@/types/gameplay";
import {
  ArrowRight,
  BookOpen,
  Clock,
  Heart,
  Lock,
  Play,
  Trophy,
  Volume2,
  VolumeX,
} from "lucide-react";

const InfinityRunCanvas = dynamic(
  () => import("@/components/3d/InfinityRunCanvas").then((mod) => mod.InfinityRunCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full bg-gradient-to-b from-[#BAE6FD] via-[#E0F2FE] to-[#F6F3EB]" />
    ),
  },
);

const SYLLABLE_CUE: Record<TargetSyllable, string> = {
  BU: "Rapatkan kedua bibir, lalu ucapkan 'BU' dengan suara bulat.",
  MA: "Rapatkan bibir lembut, lalu buka mulut lebar untuk bunyi 'MA'.",
  PA: "Katupkan bibir sebentar, lalu lepaskan bunyi 'PA' dengan jelas.",
  TI: "Sentuhkan ujung lidah ke gusi atas, lalu ucapkan 'TI' sambil tersenyum.",
};

export default function HomePage() {
  const {
    ready,
    lives,
    highScore,
    canPlay,
    isRegenerating,
    cooldownLabel,
    fullLivesLabel,
  } = useGameState();

  const [selectedSyllable, setSelectedSyllable] = useState<TargetSyllable>("BU");
  const isMuted = useSyncExternalStore(subscribeAudioMute, getAudioMuted, () => false);

  const handleToggleMute = () => {
    unlockAudio();
    const nextMuted = toggleAudioMuted();
    if (!nextMuted) {
      playClickSfx();
    }
  };

  const handleSelectSyllable = (syllable: TargetSyllable) => {
    setSelectedSyllable(syllable);
    unlockAudio();
    playClickSfx();
    void playSyllableGuide(syllable);
  };

  return (
    <main className="relative min-h-screen w-full overflow-x-hidden flex flex-col justify-between px-4 py-5 sm:px-8 sm:py-8 select-none">
      {/* Live 3D World Background (Showcase Mode: tanpa mic/VAD atau pengurangan nyawa) */}
      <div className="fixed inset-0 -z-10">
        <InfinityRunCanvas
          isVoiceActive={true}
          showcaseMode={true}
          season="cerah"
          trackSpeed={4.5}
          className="w-full h-full"
        />
        {/* Soft depth-of-field / vignette hangat di tepi layar */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_35%,rgba(28,25,23,0.38)_100%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#1C1917]/40 via-[#1C1917]/10 to-[#1C1917]/20"
        />
      </div>

      {/* Top Status Bar */}
      <header className="w-full max-w-6xl mx-auto flex flex-wrap items-center justify-end gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Tombol Status & Toggle Audio */}
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={isMuted ? "Aktifkan suara game" : "Bisukan suara game"}
            aria-pressed={!isMuted}
            className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-[#FFFDF9]/85 hover:bg-[#FFFDF9] backdrop-blur-md border border-white/60 shadow-[0_10px_25px_rgba(28,25,23,0.12)] hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
          >
            {isMuted ? (
              <VolumeX className="w-4 h-4 sm:w-5 sm:h-5 text-rose-500" />
            ) : (
              <Volume2 className="w-4 h-4 sm:w-5 sm:h-5 text-[#059669]" />
            )}
            <span className="font-bold text-xs sm:text-sm text-[#1C1917]">
              {isMuted ? "Suara Mati" : "Suara Aktif"}
            </span>
          </button>
          {/* Nyawa */}
          <div className="flex items-center gap-2.5 px-4 py-2 rounded-2xl bg-[#FFFDF9]/85 backdrop-blur-md border border-white/60 shadow-[0_10px_25px_rgba(28,25,23,0.12)]">
            <div className="flex items-center gap-1" aria-label="Sisa nyawa">
              {Array.from({ length: MAX_LIVES }).map((_, i) => (
                <Heart
                  key={i}
                  className={`w-4 h-4 sm:w-5 sm:h-5 transition-colors ${
                    ready && i < lives
                      ? "fill-rose-500 text-rose-500"
                      : "fill-stone-300/60 text-stone-400/60"
                  }`}
                />
              ))}
            </div>
            <span className="font-mono font-bold text-xs sm:text-sm text-[#1C1917]">
              {ready ? `${lives}/${MAX_LIVES}` : "-/-"}
            </span>
            {ready && isRegenerating && (
              <div className="flex items-center gap-1 pl-2.5 border-l border-stone-300/70 text-xs font-semibold text-stone-700">
                <Clock className="w-3.5 h-3.5 text-[#0284C7]" />
                <span className="font-mono">+1 dlm {cooldownLabel}</span>
              </div>
            )}
          </div>

          {/* Rekor PTS */}
          <div className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-[#FFFDF9]/85 backdrop-blur-md border border-white/60 shadow-[0_10px_25px_rgba(28,25,23,0.12)]">
            <Trophy className="w-4 h-4 sm:w-5 sm:h-5 text-amber-500 fill-amber-400" />
            <span className="font-mono font-bold text-xs sm:text-sm text-[#1C1917]">
              {ready ? `${highScore.toLocaleString("id-ID")} PTS` : "--- PTS"}
            </span>
          </div>
        </div>
      </header>

      {/* Main 2-Column Cozy Showcase */}
      <section className="w-full max-w-6xl mx-auto my-8 sm:my-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Kolom Kiri: Hero Typography + Subjudul + Tombol Zamrud */}
        <div className="lg:col-span-6 flex flex-col items-start gap-6">
          <div className="flex flex-col gap-3">
            <h1 className="font-[family-name:var(--font-fredoka)] text-6xl sm:text-7xl lg:text-[5.25rem] font-bold tracking-tight leading-[0.98] drop-shadow-[0_6px_18px_rgba(28,25,23,0.45)]">
              <span className="bg-gradient-to-b from-[#FFFDF9] to-[#FDE68A] bg-clip-text text-transparent">
                WICARA
              </span>
              <span className="bg-gradient-to-b from-[#BAE6FD] to-[#38BDF8] bg-clip-text text-transparent">
                3D
              </span>
            </h1>

            <p className="text-xl sm:text-2xl font-bold text-[#FFFDF9] tracking-tight drop-shadow-[0_2px_8px_rgba(28,25,23,0.55)]">
              Petualangan Latihan Napas &amp; Bicara
            </p>

            <p className="text-sm sm:text-base text-[#FFFDF9]/90 font-medium max-w-lg leading-relaxed drop-shadow-[0_2px_6px_rgba(28,25,23,0.5)]">
              Ajak karaktermu berlari menyusuri jalur pedesaan dengan suara yang
              stabil, lalu buka setiap gerbang dengan melafalkan suku kata secara
              jelas.
            </p>
          </div>

          {/* Tombol Aksi */}
          <div className="w-full max-w-md flex flex-col gap-3.5 pt-1">
            {!ready ? (
              <button
                type="button"
                disabled
                aria-disabled="true"
                className="w-full py-4 px-6 rounded-2xl bg-[#FFFDF9]/75 backdrop-blur-md text-stone-600 font-bold text-base sm:text-lg border border-white/60 cursor-wait flex items-center justify-center gap-2.5"
              >
                <span>Menyiapkan Dunia 3D...</span>
              </button>
            ) : !canPlay ? (
              <div className="w-full flex flex-col gap-3">
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="w-full py-4 px-6 rounded-2xl bg-stone-200/85 backdrop-blur-md text-stone-600 font-bold text-base sm:text-lg border border-white/60 cursor-not-allowed flex items-center justify-center gap-2.5 shadow-[0_12px_28px_rgba(28,25,23,0.16)]"
                >
                  <Lock className="w-5 h-5" />
                  <span>Istirahat Vokal (Terkunci)</span>
                </button>
                <div className="w-full px-4 py-3 rounded-2xl bg-[#FFFDF9]/85 backdrop-blur-md border border-white/60 shadow-[0_12px_30px_rgba(28,25,23,0.12)] text-xs font-semibold text-stone-700 flex items-center gap-2.5">
                  <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    Nyawa sedang pulih agar pita suara tetap nyaman. +1 nyawa
                    siap dalam{" "}
                    <strong className="font-mono text-[#1C1917]">
                      {cooldownLabel}
                    </strong>
                    {lives < MAX_LIVES - 1 && (
                      <span className="text-stone-500">
                        {" "}
                        (penuh dlm{" "}
                        <span className="font-mono">{fullLivesLabel}</span>)
                      </span>
                    )}
                    .
                  </span>
                </div>
              </div>
            ) : (
              <Link
                href="/calibrate"
                onClick={() => {
                  unlockAudio();
                  playClickSfx();
                }}
                className="group w-full py-4 px-7 rounded-2xl bg-gradient-to-b from-[#34D399] to-[#059669] text-white font-extrabold text-lg shadow-[inset_0_2px_1px_rgba(255,255,255,0.4),0_8px_20px_rgba(5,150,105,0.35)] hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 flex items-center justify-between"
              >
                <span className="flex items-center gap-3">
                  <Play className="w-5 h-5 fill-white" />
                  <span>Mulai Petualangan</span>
                </span>
                <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-1" />
              </Link>
            )}

            <Link
              href="/statistics"
              onClick={() => {
                unlockAudio();
                playClickSfx();
              }}
              className="w-full py-3.5 px-6 rounded-2xl bg-[#FFFDF9]/85 hover:bg-[#FFFDF9]/95 backdrop-blur-md text-[#1C1917] font-bold text-base border border-white/60 shadow-[0_12px_30px_rgba(28,25,23,0.12)] hover:scale-[1.01] active:scale-[0.99] transition-all duration-200 flex items-center justify-center gap-2"
            >
              <BookOpen className="w-4 h-4 text-[#059669]" />
              <span>Catatan Latihan</span>
            </Link>
          </div>
        </div>

        {/* Kolom Kanan: Panel Frosted Cream Glass Target Suku Kata */}
        <div className="lg:col-span-6">
          <div className="bg-[#FFFDF9]/85 backdrop-blur-md border border-white/60 shadow-[0_20px_50px_rgba(28,25,23,0.12)] rounded-[28px] p-6 sm:p-8 flex flex-col gap-5">
            <div className="flex items-center justify-between pb-3.5 border-b border-stone-200/70">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#059669]">
                  Gerbang Latihan
                </span>
                <h2 className="font-[family-name:var(--font-fredoka)] text-xl sm:text-2xl font-bold text-[#1C1917]">
                  Target Suku Kata
                </h2>
              </div>
              <div className="px-3.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/25 text-xs font-extrabold text-amber-800">
                +50 PTS / Gerbang
              </div>
            </div>

            {/* 4 Ubin Batu/Kayu Halus Semi-Transparan */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {TARGET_SYLLABLES_LIST.map((syllable) => {
                const isSelected = selectedSyllable === syllable;
                return (
                  <button
                    key={syllable}
                    type="button"
                    onMouseEnter={() => setSelectedSyllable(syllable)}
                    onClick={() => handleSelectSyllable(syllable)}
                    className={`py-4 px-3 rounded-2xl border transition-all duration-200 cursor-pointer flex flex-col items-center justify-center gap-1 ${
                      isSelected
                        ? "bg-[#78350F]/90 text-[#FFFDF9] border-[#78350F] shadow-[0_10px_24px_rgba(120,53,15,0.28)] -translate-y-1"
                        : "bg-stone-100/70 hover:bg-white/90 text-[#1C1917] border-white/80 hover:-translate-y-0.5 shadow-sm"
                    }`}
                  >
                    <span className="font-[family-name:var(--font-fredoka)] text-2xl sm:text-3xl font-bold tracking-wide">
                      {syllable}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider ${
                        isSelected ? "text-amber-200" : "text-stone-500"
                      }`}
                    >
                      {SYLLABLE_GUIDE_DATA[syllable].mouthClip}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Petunjuk Pelafalan Interaktif */}
            <div className="p-4 rounded-2xl bg-white/70 border border-white/80 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#059669]">
                  Cara Ucap &ldquo;{selectedSyllable}&rdquo;
                </span>
                <button
                  type="button"
                  onClick={() => handleSelectSyllable(selectedSyllable)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 text-[#059669] text-[11px] font-bold border border-emerald-200/80 transition-colors cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Dengar</span>
                </button>
              </div>
              <p className="text-xs sm:text-sm font-medium text-stone-700 leading-snug">
                {SYLLABLE_CUE[selectedSyllable]}
              </p>
            </div>

            <p className="text-center text-xs font-semibold text-stone-600">
              1. Tahan suara untuk berlari &bull; 2. Ucapkan suku kata di gerbang
            </p>
          </div>
        </div>
      </section>

      {/* Footer Minimal */}
      <footer className="w-full max-w-6xl mx-auto pt-3 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs font-medium text-[#FFFDF9]/85 drop-shadow-[0_1px_4px_rgba(28,25,23,0.45)]">
        <span>Wicara3D &bull; Terapi Wicara Interaktif</span>
        <span>Pemulihan energi: +1 nyawa per 1 jam (maks. 3 nyawa)</span>
      </footer>
    </main>
  );
}
