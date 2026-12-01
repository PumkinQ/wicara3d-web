"use client";

import React, { useEffect, useRef, useState } from "react";
import { Heart, Sparkles, Square, Volume2, VolumeX, Zap } from "lucide-react";
import type { Season } from "@/types/gameplay";
import { clampVadThreshold, rmsToNormalized } from "@/lib/vadMeter";

export interface VadMeterSnapshot {
  rms: number;
  normalizedLevel?: number;
  breathSec: number;
  isRunning: boolean;
}

export interface GameplayHUDProps {
  isRunning: boolean;
  score?: number;
  lives?: number;
  season?: Season;
  intensityLevel?: number;
  hideControls?: boolean;
  liveRms?: number;
  vadThreshold?: number;
  currentBreathSec?: number;
  /** Ref berkecepatan tinggi agar bar volume & durasi napas update mulus tanpa re-render parent. */
  meterDataRef?: React.RefObject<VadMeterSnapshot>;
  isMuted?: boolean;
  onToggleMute?: () => void;
  onStopSession: () => void;
}

const SEASON_LABELS: Record<
  Season,
  { label: string; shortLabel: string; icon: string; bg: string; border: string }
> = {
  cerah: {
    label: "Musim Cerah",
    shortLabel: "Cerah",
    icon: "☀️",
    bg: "bg-sky-100/90 text-sky-900",
    border: "border-white/80",
  },
  hujan: {
    label: "Musim Hujan",
    shortLabel: "Hujan",
    icon: "🌧️",
    bg: "bg-slate-200/90 text-slate-900",
    border: "border-white/70",
  },
  salju: {
    label: "Musim Salju",
    shortLabel: "Salju",
    icon: "❄️",
    bg: "bg-blue-50/90 text-blue-900",
    border: "border-white/80",
  },
};

function DiegeticVadOverlay({
  isRunning,
  score,
  lives,
  liveRms,
  vadThreshold,
  currentBreathSec,
  meterDataRef,
}: {
  isRunning: boolean;
  score: number;
  lives: number;
  liveRms: number;
  vadThreshold: number;
  currentBreathSec: number;
  meterDataRef?: React.RefObject<VadMeterSnapshot>;
}) {
  const [snapshot, setSnapshot] = useState<VadMeterSnapshot>({
    rms: liveRms,
    normalizedLevel: rmsToNormalized(liveRms),
    breathSec: currentBreathSec,
    isRunning,
  });
  const lastUiCommitRef = useRef(0);

  useEffect(() => {
    if (!meterDataRef) return;

    let rafId = 0;
    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      if (now - lastUiCommitRef.current < 50) return;
      lastUiCommitRef.current = now;
      const cur = meterDataRef.current;
      setSnapshot((prev) => {
        const curNorm = cur.normalizedLevel ?? rmsToNormalized(cur.rms);
        const prevNorm = prev.normalizedLevel ?? rmsToNormalized(prev.rms);
        if (
          prev.isRunning === cur.isRunning &&
          Math.abs(prev.rms - cur.rms) < 0.0005 &&
          Math.abs(prevNorm - curNorm) < 0.005 &&
          Math.abs(prev.breathSec - cur.breathSec) < 0.05
        ) {
          return prev;
        }
        return { ...cur, normalizedLevel: curNorm };
      });
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [meterDataRef]);

  const effectiveRunning = meterDataRef ? snapshot.isRunning : isRunning;
  const effectiveNorm = meterDataRef
    ? (snapshot.normalizedLevel ?? rmsToNormalized(snapshot.rms))
    : rmsToNormalized(liveRms);
  const effectiveBreathSec = meterDataRef ? snapshot.breathSec : currentBreathSec;

  const safeThreshold = clampVadThreshold(vadThreshold);
  const thresholdNorm = rmsToNormalized(safeThreshold);
  const meterPercent = Number((effectiveNorm * 100).toFixed(2));
  const thresholdPercent = Number((thresholdNorm * 100).toFixed(2));

  return (
    <>
      {/* Anchored HUD Group di Kanan Karakter 3D: Bar Volume Vertikal + Skor PTS Transparan */}
      <div className="fixed left-[calc(50%+60px)] sm:left-[calc(50%+84px)] bottom-[22%] flex items-start gap-2.5">
        {/* Bar Volume VAD Vertikal (tumbuh dari bawah ke atas) */}
        <div
          className="w-4 sm:w-5 h-44 sm:h-52 rounded-full bg-slate-900/35 backdrop-blur-sm border border-white/60 p-0.5 relative overflow-hidden shadow-lg flex flex-col justify-end"
          aria-label="Meter volume suara vertikal"
        >
          <div
            className={`w-full rounded-full transition-all duration-75 ${
              effectiveRunning
                ? "bg-gradient-to-t from-emerald-500 to-teal-300 shadow-[0_0_12px_rgba(16,185,129,0.65)]"
                : "bg-gradient-to-t from-sky-500 to-cyan-300"
            }`}
            style={{ height: `${meterPercent}%` }}
          />
          {/* Garis ambang batas VAD (anchored dari bawah) */}
          <div
            className="pointer-events-none absolute inset-x-0 h-[2.5px] bg-rose-500 ring-1 ring-white/85 shadow-[0_0_4px_rgba(255,255,255,0.95)] z-10"
            style={{ bottom: `${thresholdPercent}%` }}
            title="Ambang Batas VAD"
          />
        </div>

        {/* Penghitung PTS Transparan tepat di sebelah atas bar vertikal */}
        <div className="-mt-1.5 flex items-center gap-1.5">
          <Zap className="w-4 h-4 sm:w-5 sm:h-5 text-amber-300 fill-amber-300 drop-shadow-[0_2px_6px_rgba(15,23,42,0.75)] shrink-0" />
          <span className="font-mono font-extrabold text-sm sm:text-base text-white tracking-tight drop-shadow-[0_2px_6px_rgba(15,23,42,0.75)] whitespace-nowrap">
            {score.toString().padStart(4, "0")}{" "}
            <span className="text-amber-300">PTS</span>
          </span>
        </div>
      </div>

      {/* Bawah Tengah: 3 Hati Transparan + Pil Status Minimalis (tersembunyi saat modal terbuka) */}
      <div className="fixed bottom-5 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2">
        {/* 3 Hati Transparan tanpa kartu latar */}
        <div
          className="flex items-center gap-1.5"
          aria-label={`Sisa nyawa ${lives} dari 3`}
        >
          {Array.from({ length: 3 }).map((_, i) => (
            <Heart
              key={i}
              className={`w-5 h-5 sm:w-6 sm:h-6 transition-all duration-300 drop-shadow-[0_2px_4px_rgba(15,23,42,0.55)] ${
                i < lives
                  ? "fill-rose-500 text-rose-500 scale-100"
                  : "fill-slate-900/25 text-white/75 scale-90"
              }`}
            />
          ))}
        </div>

        {/* Pil Status Ringkas */}
        <div
          className={`px-3.5 py-1.5 rounded-full backdrop-blur-sm border text-[11px] sm:text-xs font-bold tracking-wide shadow-md transition-all duration-200 flex items-center gap-2 whitespace-nowrap ${
            effectiveRunning
              ? "bg-emerald-500/90 text-white border-emerald-300/80"
              : "bg-slate-900/45 text-white/95 border-white/40"
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              effectiveRunning ? "bg-white animate-pulse" : "bg-sky-300"
            }`}
          />
          {effectiveRunning ? (
            <span>BERLARI &bull; {effectiveBreathSec.toFixed(1)}d</span>
          ) : (
            <>
              <span className="sm:hidden">DIAM &bull; Bersuara</span>
              <span className="hidden sm:inline">
                DIAM &bull; Bersuara untuk berlari
              </span>
            </>
          )}
        </div>
      </div>
    </>
  );
}

/**
 * Overlay HUD diegetic di atas kanvas 3D:
 * - Kiri atas: Logo transparan WICARA3D
 * - Tengah atas: Pil Musim & Level + 3 Hati transparan di bawahnya
 * - Kanan atas: Tombol mute/unmute melingkar ringkas
 * - Kanan karakter: Bar VAD vertikal + penghitung PTS transparan
 * - Kiri bawah: Tombol Berhenti / Selesai taktil
 * - Bawah tengah: Pil status ringkas (tersembunyi saat modal aktif)
 */
export function GameplayHUD({
  isRunning,
  score = 0,
  lives = 3,
  season = "cerah",
  intensityLevel = 1,
  hideControls = false,
  liveRms = 0,
  vadThreshold = 0.025,
  currentBreathSec = 0,
  meterDataRef,
  isMuted = false,
  onToggleMute,
  onStopSession,
}: GameplayHUDProps) {
  const currentSeason = SEASON_LABELS[season];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* 1. Pojok Kiri Atas: Logo Transparan WICARA3D (selaras homepage) */}
      <div className="fixed top-4 left-5">
        <span className="font-[family-name:var(--font-fredoka)] font-bold text-xl sm:text-2xl tracking-tight text-[#FFFDF9] drop-shadow-[0_3px_8px_rgba(15,23,42,0.55)]">
          WICARA<span className="text-[#7DD3FC]">3D</span>
        </span>
      </div>

      {/* 2. Tengah Atas: Pil Musim & Lv */}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 flex items-center gap-1.5">
        <div
          className={`flex items-center gap-1.5 px-3 py-1 rounded-full backdrop-blur-md border shadow-md font-extrabold text-xs ${currentSeason.bg} ${currentSeason.border} transition-all duration-300`}
        >
          <span>{currentSeason.icon}</span>
          <span className="sm:hidden">{currentSeason.shortLabel}</span>
          <span className="hidden sm:inline">{currentSeason.label}</span>
        </div>

        <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/85 backdrop-blur-md border border-white/70 shadow-md text-xs font-extrabold text-slate-800">
          <Sparkles className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
          <span>Lv {intensityLevel}</span>
        </div>
      </div>

      {/* 3. Pojok Kanan Atas: Tombol Mute/Unmute Audio Ringkas */}
      {onToggleMute && (
        <div className="fixed top-4 right-5">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? "Aktifkan suara game" : "Bisukan suara game"}
            title={isMuted ? "Aktifkan suara game" : "Bisukan suara game"}
            className="pointer-events-auto w-10 h-10 rounded-full bg-white/85 hover:bg-white backdrop-blur-md text-slate-800 shadow-lg border border-white/75 transition-all hover:scale-105 active:scale-95 flex items-center justify-center cursor-pointer"
          >
            {isMuted ? (
              <VolumeX className="w-4 h-4 sm:w-5 sm:h-5 text-rose-500" />
            ) : (
              <Volume2 className="w-4 h-4 sm:w-5 sm:h-5 text-sky-600" />
            )}
          </button>
        </div>
      )}

      {/* 4 & 6. Bar VAD Vertikal + PTS Transparan + 3 Hati & Pil Status */}
      {!hideControls && (
        <DiegeticVadOverlay
          isRunning={isRunning}
          score={score}
          lives={lives}
          liveRms={liveRms}
          vadThreshold={vadThreshold}
          currentBreathSec={currentBreathSec}
          meterDataRef={meterDataRef}
        />
      )}

      {/* 5. Pojok Kiri Bawah: Tombol Berhenti / Selesai Taktil */}
      <div className="fixed bottom-5 left-5 sm:bottom-6 sm:left-6">
        <button
          type="button"
          onClick={onStopSession}
          className="pointer-events-auto flex items-center gap-2 px-3.5 sm:px-4 py-2.5 rounded-2xl bg-white/90 hover:bg-white text-rose-600 font-extrabold text-xs sm:text-sm border border-white/80 border-b-4 border-b-rose-200/90 shadow-[0_8px_20px_rgba(15,23,42,0.16)] active:border-b active:translate-y-0.5 transition-all cursor-pointer"
        >
          <Square className="w-3.5 h-3.5 fill-rose-600 text-rose-600" />
          <span className="sm:hidden">Selesai</span>
          <span className="hidden sm:inline">Berhenti / Selesai</span>
        </button>
      </div>
    </div>
  );
}
