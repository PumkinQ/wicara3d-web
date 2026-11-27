"use client";

import React from "react";
import Link from "next/link";
import { useGameState } from "@/hooks/useGameState";
import { MAX_LIVES } from "@/types/game";
import {
  BarChart3,
  Clock,
  Heart,
  Lock,
  Mic,
  Play,
  Sparkles,
  Trophy,
  Wind,
} from "lucide-react";

export default function HomePage() {
  const {
    ready,
    lives,
    highScore,
    canPlay,
    isRegenerating,
    cooldownLabel,
  } = useGameState();

  return (
    <main className="min-h-screen w-full bg-gradient-to-b from-[#87e8ff] via-[#b8f0ff] to-[#e9fbff] flex flex-col items-center justify-between p-4 sm:p-8 select-none">
      {/* Top Bar: High Score & Lives */}
      <header className="w-full max-w-4xl flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-white/95 shadow-lg border-2 border-amber-300">
          <Trophy className="w-5 h-5 text-amber-500 fill-amber-400" />
          <span className="text-xs sm:text-sm font-bold text-sky-900">
            Rekor Terbaik:
          </span>
          <span className="font-mono font-black text-amber-600 text-base sm:text-lg">
            {ready ? `${highScore} PTS` : "---"}
          </span>
        </div>

        {/* Lives & Regeneration Countdown Badge */}
        <div className="flex items-center gap-3 px-4 py-2 rounded-2xl bg-white/95 shadow-lg border-2 border-rose-200">
          <div className="flex items-center gap-1">
            {Array.from({ length: MAX_LIVES }).map((_, i) => (
              <Heart
                key={i}
                className={`w-5 h-5 sm:w-6 sm:h-6 transition-all ${
                  ready && i < lives
                    ? "fill-rose-500 text-rose-500"
                    : "fill-zinc-200 text-zinc-300"
                }`}
              />
            ))}
          </div>
          <span className="font-mono font-black text-sky-950 text-sm">
            {ready ? `${lives}/${MAX_LIVES}` : "-/-"}
          </span>

          {ready && isRegenerating && (
            <div className="flex items-center gap-1 pl-2 border-l border-rose-200 text-xs font-bold text-rose-600">
              <Clock className="w-3.5 h-3.5" />
              <span className="font-mono">+1 dlm {cooldownLabel}</span>
            </div>
          )}
        </div>
      </header>

      {/* Hero Section */}
      <section className="w-full max-w-2xl my-8 bg-white/95 rounded-3xl p-6 sm:p-10 shadow-2xl border-4 border-sky-200 flex flex-col items-center text-center gap-6">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-100 border border-amber-300 text-amber-800 text-xs font-black uppercase tracking-wider">
          <Sparkles className="w-4 h-4 text-amber-500 fill-amber-400" />
          <span>Terapi Wicara &amp; Pernapasan Interaktif 3D</span>
        </div>

        <div className="flex flex-col items-center gap-2">
          <h1 className="text-4xl sm:text-6xl font-black tracking-tight text-sky-950">
            WICARA<span className="text-amber-500">3D</span>
          </h1>
          <p className="text-sm sm:text-base text-sky-700 font-medium max-w-lg leading-relaxed">
            Latih ketahanan napas dan ketepatan artikulasi suku kata{" "}
            <strong className="text-sky-950">BU, MA, PA, TI</strong> lewat
            petualangan <em>Infinity Run</em> 3D berbasis Edge AI langsung di
            browser — tanpa login.
          </p>
        </div>

        {/* Highlight Pillars */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full text-left">
          <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 flex items-start gap-2.5">
            <Wind className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-black text-sky-950">Kontrol Napas</div>
              <p className="text-[11px] text-sky-700 font-medium">
                Suara stabil menggerakkan karakter berlari maju.
              </p>
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-2.5">
            <Mic className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-black text-amber-950">Validasi AI</div>
              <p className="text-[11px] text-amber-800 font-medium">
                Klasifikasi fonem real-time + panduan 3D mulut.
              </p>
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-2.5">
            <BarChart3 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-black text-emerald-950">Laporan PDF</div>
              <p className="text-[11px] text-emerald-800 font-medium">
                Statistik klinis per sesi siap unduh untuk terapis.
              </p>
            </div>
          </div>
        </div>

        {/* Primary Action Buttons */}
        <div className="w-full flex flex-col gap-3 pt-2">
          {ready && !canPlay ? (
            <div className="w-full flex flex-col items-center gap-2">
              <button
                type="button"
                disabled
                aria-disabled="true"
                className="w-full py-4 px-6 rounded-2xl bg-slate-200 text-slate-500 font-black text-lg sm:text-xl border-2 border-slate-300 cursor-not-allowed flex items-center justify-center gap-2.5 shadow-inner"
              >
                <Lock className="w-5 h-5" />
                <span>Mulai Bermain (Terkunci)</span>
              </button>
              <div className="w-full px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-center text-xs font-bold text-rose-700 flex items-center justify-center gap-1.5">
                <Clock className="w-4 h-4 shrink-0" />
                <span>
                  Nyawa habis — +1 nyawa pulih dalam{" "}
                  <span className="font-mono font-black text-rose-800">
                    {cooldownLabel}
                  </span>
                </span>
              </div>
            </div>
          ) : (
            <Link
              href="/calibrate"
              className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-105 active:scale-95 text-white font-black text-lg sm:text-xl shadow-xl shadow-emerald-500/30 border-2 border-emerald-300 transition-all flex items-center justify-center gap-2.5"
            >
              <Play className="w-6 h-6 fill-white" />
              <span>Mulai Bermain</span>
            </Link>
          )}

          <Link
            href="/statistics"
            className="w-full py-3.5 px-6 rounded-2xl bg-white hover:bg-sky-50 active:scale-95 text-sky-900 font-extrabold text-base shadow-md border-2 border-sky-200 transition-all flex items-center justify-center gap-2"
          >
            <BarChart3 className="w-5 h-5 text-sky-600" />
            <span>Statistik Sesi Terakhir</span>
          </Link>
        </div>
      </section>

      <footer className="text-xs font-semibold text-sky-900/70 text-center">
        Wicara3D • Manajemen Kelelahan Vokal: Maksimal 3 Nyawa (Pemulihan 1 Nyawa / 1 Jam)
      </footer>
    </main>
  );
}
