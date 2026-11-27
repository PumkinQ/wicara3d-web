"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, Heart, Zap, Sparkles } from "lucide-react";
import type { Season } from "@/types/gameplay";

interface PlayHUDProps {
  isRunning: boolean;
  score?: number;
  lives?: number;
  season?: Season;
  intensityLevel?: number;
  hideControls?: boolean;
  onRunStart: () => void;
  onRunEnd: () => void;
}

export function PlayHUD({
  isRunning,
  score = 0,
  lives = 3,
  season = "cerah",
  intensityLevel = 1,
  hideControls = false,
  onRunStart,
  onRunEnd,
}: PlayHUDProps) {
  const seasonLabels: Record<Season, { label: string; icon: string; bg: string; border: string }> = {
    cerah: {
      label: "Musim Cerah",
      icon: "☀️",
      bg: "bg-sky-100/90 text-sky-900",
      border: "border-sky-300",
    },
    hujan: {
      label: "Musim Hujan",
      icon: "🌧️",
      bg: "bg-slate-200/90 text-slate-900",
      border: "border-slate-400",
    },
    salju: {
      label: "Musim Salju",
      icon: "❄️",
      bg: "bg-blue-50/90 text-blue-900",
      border: "border-blue-300",
    },
  };

  const currentSeason = seasonLabels[season];

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-4 sm:p-6 select-none z-20">
      {/* Top Header Bar */}
      <header className="flex items-center justify-between w-full max-w-5xl mx-auto gap-2">
        {/* Back Button */}
        <Link
          href="/"
          className="pointer-events-auto flex items-center gap-2 px-3 sm:px-4 py-2 rounded-2xl bg-white/90 hover:bg-white text-sky-900 font-bold shadow-lg border-2 border-sky-200 transition-all hover:scale-105 active:scale-95"
        >
          <ArrowLeft className="w-5 h-5 text-sky-600" />
          <span className="hidden sm:inline">Menu</span>
        </Link>

        {/* Center: Wicara3D Logo Badge & Season Pill */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 px-3 sm:px-5 py-2 rounded-2xl bg-white/90 shadow-lg border-2 border-amber-300">
            <span className="font-extrabold text-sky-900 text-base sm:text-xl tracking-wider">
              WICARA<span className="text-amber-500">3D</span>
            </span>
          </div>

          {/* Current Season Badge */}
          <div
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-2xl shadow-lg border-2 font-black text-xs sm:text-sm ${currentSeason.bg} ${currentSeason.border} transition-all duration-300`}
          >
            <span>{currentSeason.icon}</span>
            <span className="hidden md:inline">{currentSeason.label}</span>
          </div>

          {/* Intensity Level Badge */}
          <div className="hidden lg:flex items-center gap-1 px-3 py-1.5 rounded-2xl bg-white/90 shadow-lg border-2 border-sky-200 text-xs font-black text-sky-900">
            <Sparkles className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
            <span>Intensitas Lv {intensityLevel}</span>
          </div>
        </div>

        {/* Right: Lives & Score */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Lives Counter */}
          <div className="flex items-center gap-1 px-3 py-2 rounded-2xl bg-white/90 shadow-lg border-2 border-rose-200">
            {Array.from({ length: 3 }).map((_, i) => (
              <Heart
                key={i}
                className={`w-5 h-5 sm:w-6 sm:h-6 transition-all duration-300 ${
                  i < lives
                    ? "fill-rose-500 text-rose-500 scale-100"
                    : "fill-zinc-300 text-zinc-300 scale-90 opacity-40"
                }`}
              />
            ))}
          </div>

          {/* Score Badge */}
          <div className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-2xl bg-white/90 shadow-lg border-2 border-amber-200">
            <Zap className="w-5 h-5 text-amber-500 fill-amber-400" />
            <span className="font-mono font-extrabold text-sky-900 text-base sm:text-lg">
              {score.toString().padStart(4, "0")} PTS
            </span>
          </div>
        </div>
      </header>

      {/* Bottom Controls & Feedback HUD (Hidden when modal is active to prevent overlapping) */}
      {!hideControls && (
        <footer className="w-full max-w-lg mx-auto flex flex-col items-center gap-2.5 pb-2">
          {/* Running Status Banner */}
          <div
            className={`px-5 py-2 rounded-2xl shadow-xl border-2 transition-all duration-200 backdrop-blur-xs flex items-center gap-3 ${
              isRunning
                ? "bg-emerald-500/90 text-white border-emerald-300 scale-105 shadow-emerald-400/40"
                : "bg-white/90 text-sky-900 border-sky-200 shadow-sky-300/30"
            }`}
          >
            <div
              className={`w-3 h-3 rounded-full ${
                isRunning ? "bg-white animate-pulse" : "bg-sky-400"
              }`}
            />
            <span className="font-black tracking-wide text-sm sm:text-base">
              {isRunning
                ? "🏃 BERLARI (Speed: 10 m/s)"
                : "🧍 DIAM / BERSIAP (Idle)"}
            </span>
          </div>

          {/* Keyboard Instructions Badge */}
          <div className="px-4 py-1.5 rounded-xl bg-sky-900/80 backdrop-blur-xs text-white text-xs sm:text-sm font-medium shadow-md">
            ⌨️ Tahan <kbd className="px-2 py-0.5 mx-1 rounded bg-amber-400 text-sky-950 font-bold font-mono shadow-xs">Spasi</kbd> untuk Berlari, lepas untuk Berhenti
          </div>

          {/* Touch/Mouse Interactive Press-and-Hold Button */}
          <button
            type="button"
            onPointerDown={onRunStart}
            onPointerUp={onRunEnd}
            onPointerLeave={onRunEnd}
            className={`pointer-events-auto w-full sm:w-80 py-4 px-6 rounded-2xl font-black text-lg sm:text-xl shadow-2xl transition-all select-none border-4 ${
              isRunning
                ? "bg-amber-400 text-amber-950 border-amber-500 scale-95 shadow-inner"
                : "bg-gradient-to-r from-emerald-500 to-teal-500 text-white border-emerald-300 hover:brightness-110 active:scale-95 shadow-emerald-500/40"
            }`}
          >
            {isRunning ? "🐾 Melepas Spasi / Sentuhan..." : "🚀 TAHAN UNTUK LARI"}
          </button>
        </footer>
      )}
    </div>
  );
}
