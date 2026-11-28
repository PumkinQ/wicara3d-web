"use client";

import React from "react";
import { Heart, Mic, Square, Zap, Sparkles, Volume2, VolumeX } from "lucide-react";
import type { Season } from "@/types/gameplay";

interface PlayHUDProps {
  isRunning: boolean;
  score?: number;
  lives?: number;
  season?: Season;
  intensityLevel?: number;
  hideControls?: boolean;
  liveRms?: number;
  vadThreshold?: number;
  currentBreathSec?: number;
  isMuted?: boolean;
  onToggleMute?: () => void;
  onStopSession: () => void;
}

export function PlayHUD({
  isRunning,
  score = 0,
  lives = 3,
  season = "cerah",
  intensityLevel = 1,
  hideControls = false,
  liveRms = 0,
  vadThreshold = 0.025,
  currentBreathSec = 0,
  isMuted = false,
  onToggleMute,
  onStopSession,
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

  // Skala non-linear meter suara & garis threshold agar visual jelas
  const meterPercent = Math.min(100, Math.round(Math.sqrt(liveRms) * 240));
  const thresholdPercent = Math.min(95, Math.round(Math.sqrt(vadThreshold) * 240));

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-4 sm:p-6 select-none z-20">
      {/* Top Header Bar */}
      <header className="flex items-center justify-between w-full max-w-5xl mx-auto gap-2">
        {/* Stop / Finish & Audio Mute Buttons */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onStopSession}
            className="pointer-events-auto flex items-center gap-2 px-3 sm:px-4 py-2 rounded-2xl bg-white/90 hover:bg-rose-50 text-rose-700 font-extrabold shadow-lg border-2 border-rose-200 transition-all hover:scale-105 active:scale-95 text-xs sm:text-sm"
          >
            <Square className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-rose-600 text-rose-600" />
            <span className="sm:hidden">Selesai</span>
            <span className="hidden sm:inline">Berhenti / Selesai</span>
          </button>

          {onToggleMute && (
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? "Aktifkan suara game" : "Bisukan suara game"}
              title={isMuted ? "Aktifkan suara game" : "Bisukan suara game"}
              className="pointer-events-auto p-2 rounded-2xl bg-white/90 hover:bg-sky-50 text-sky-800 shadow-lg border-2 border-sky-200 transition-all hover:scale-105 active:scale-95"
            >
              {isMuted ? (
                <VolumeX className="w-4 h-4 sm:w-5 sm:h-5 text-rose-500" />
              ) : (
                <Volume2 className="w-4 h-4 sm:w-5 sm:h-5 text-sky-600" />
              )}
            </button>
          )}
        </div>

        {/* Center: Wicara3D Logo Badge & Season Pill */}
        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-2xl bg-white/90 shadow-lg border-2 border-amber-300">
            <span className="font-extrabold text-sky-900 text-lg tracking-wider">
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

      {/* Bottom Live VAD Voice Volume Meter & Status (Hidden when modal is active) */}
      {!hideControls && (
        <footer className="w-full max-w-md mx-auto flex flex-col items-center gap-2.5 pb-2">
          {/* Running Status Banner */}
          <div
            className={`px-5 py-2 rounded-2xl shadow-xl border-2 transition-all duration-200 backdrop-blur-xs flex items-center gap-3 ${
              isRunning
                ? "bg-emerald-500/95 text-white border-emerald-300 scale-105 shadow-emerald-400/40"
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
                ? `🏃 BERLARI • Napas ${currentBreathSec.toFixed(1)}d`
                : "🧍 DIAM • Bersuara stabil untuk berlari"}
            </span>
          </div>

          {/* Live VAD Voice Volume Meter */}
          <div
            className={`w-full p-3 rounded-2xl shadow-xl border-2 backdrop-blur-xs transition-all duration-200 ${
              isRunning
                ? "bg-emerald-50/95 border-emerald-400"
                : "bg-white/90 border-sky-200"
            }`}
          >
            <div className="flex items-center justify-between text-xs font-extrabold mb-1.5">
              <div className="flex items-center gap-1.5 text-sky-950">
                <Mic
                  className={`w-4 h-4 ${
                    isRunning ? "text-emerald-600 animate-pulse" : "text-sky-600"
                  }`}
                />
                <span>
                  {isRunning
                    ? "Suara Stabil Terdeteksi!"
                    : "Volume Suara (VAD Real-time)"}
                </span>
              </div>
              <span className="font-mono text-[11px] text-sky-700">
                RMS {liveRms.toFixed(3)} / {vadThreshold.toFixed(3)}
              </span>
            </div>

            <div className="relative w-full h-4 rounded-xl bg-slate-200/80 overflow-hidden border border-slate-300">
              <div
                className={`h-full transition-all duration-75 rounded-l-lg ${
                  isRunning
                    ? "bg-gradient-to-r from-emerald-400 to-emerald-600"
                    : "bg-gradient-to-r from-sky-400 to-cyan-500"
                }`}
                style={{ width: `${meterPercent}%` }}
              />
              {/* Threshold marker */}
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-rose-500 z-10"
                style={{ left: `${thresholdPercent}%` }}
                title="Ambang Batas VAD"
              />
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
