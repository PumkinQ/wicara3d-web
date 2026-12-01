"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { VADEngine } from "@/lib/audio/vadEngine.js";
import { useGameState } from "@/hooks/useGameState";
import { useMicrophoneCapture } from "@/hooks/useMicrophoneCapture";
import {
  playClickSfx,
  preloadAllGameSounds,
  unlockAudio,
} from "@/lib/soundManager";
import {
  CALIBRATION_STORAGE_KEY,
  type CalibrationData,
} from "@/types/game";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Clock,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from "lucide-react";

type CalibrationPhase =
  | "intro"
  | "step1_silence"
  | "step2_ready"
  | "step2_vocal"
  | "complete";

const STEP_DURATION_MS = 3000;

export default function CalibratePage() {
  const router = useRouter();
  const { ready: stateReady, canPlay, cooldownLabel } = useGameState();

  const [phase, setPhase] = useState<CalibrationPhase>("intro");
  const [countdownSec, setCountdownSec] = useState<number>(3);
  const [progressPct, setProgressPct] = useState<number>(0);
  const [liveRms, setLiveRms] = useState<number>(0);
  const [liveZcr, setLiveZcr] = useState<number>(0);
  const [measuredThreshold, setMeasuredThreshold] = useState<number>(0.025);
  const [calibrationResult, setCalibrationResult] =
    useState<CalibrationData | null>(null);
  const [vocalWarning, setVocalWarning] = useState<string | null>(null);
  const [showSensorInfo, setShowSensorInfo] = useState(false);

  const vadRef = useRef<VADEngine | null>(null);
  const phaseRef = useRef<CalibrationPhase>("intro");
  const vocalSamplesRef = useRef<number[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const readyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    vadRef.current = new VADEngine({ sampleRate: 16000 });
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (readyTimeoutRef.current) clearTimeout(readyTimeoutRef.current);
    };
  }, []);

  const handleAudioFrame = useCallback((samples16k: Float32Array, nowMs: number) => {
    const vad = vadRef.current;
    if (!vad) return;

    const currentPhase = phaseRef.current;
    if (currentPhase === "step1_silence") {
      const res = vad.processFrame(samples16k, nowMs);
      setLiveRms(res.rms);
      setLiveZcr(res.zcr);
    } else {
      const { rms, zcr } = VADEngine.analyzeFrame(samples16k);
      setLiveRms(rms);
      setLiveZcr(zcr);
      if (currentPhase === "step2_vocal") {
        vocalSamplesRef.current.push(rms);
      }
    }
  }, []);

  const { status: micStatus, errorMessage: micError, sampleRate, startMic, stopMic } =
    useMicrophoneCapture({
      onAudioFrame: handleAudioFrame,
    });

  const clearStepTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (readyTimeoutRef.current) {
      clearTimeout(readyTimeoutRef.current);
      readyTimeoutRef.current = null;
    }
  }, []);

  const startStep2Vocal = useCallback(() => {
    const vad = vadRef.current;
    if (!vad) return;

    clearStepTimer();
    vocalSamplesRef.current = [];
    setVocalWarning(null);
    setPhase("step2_vocal");
    phaseRef.current = "step2_vocal";
    setProgressPct(0);
    setCountdownSec(3);

    const startTime = performance.now();
    timerRef.current = setInterval(() => {
      const elapsed = performance.now() - startTime;
      const pct = Math.min(100, Math.round((elapsed / STEP_DURATION_MS) * 100));
      const remSec = Math.max(1, Math.ceil((STEP_DURATION_MS - elapsed) / 1000));
      setProgressPct(pct);
      setCountdownSec(remSec);

      if (elapsed >= STEP_DURATION_MS) {
        clearStepTimer();
        const samples = vocalSamplesRef.current;
        const sorted = [...samples].sort((a, b) => a - b);
        const p75Vocal =
          sorted.length > 0 ? sorted[Math.floor(sorted.length * 0.75)] : 0;

        const noiseFloor = vad.noiseFloor;
        let finalThreshold = vad.threshold;
        if (p75Vocal > noiseFloor * 1.4 && p75Vocal < finalThreshold) {
          finalThreshold = Math.max(noiseFloor * 1.8, (noiseFloor + p75Vocal) * 0.52);
        }

        if (p75Vocal <= noiseFloor * 1.15) {
          setVocalWarning(
            "Suara terdengar masih terlalu pelan atau menyatu dengan suara ruangan. Disarankan tekan Ulangi agar langkah lari lebih responsif.",
          );
        }

        const result: CalibrationData = {
          noiseFloor: Number(noiseFloor.toFixed(5)),
          threshold: Number(finalThreshold.toFixed(5)),
          baselineLoudness: Number(Math.max(p75Vocal, finalThreshold).toFixed(5)),
          sampleRate,
          calibratedAt: new Date().toISOString(),
        };

        try {
          sessionStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(result));
        } catch {
          // Abaikan jika sessionStorage penuh
        }

        setCalibrationResult(result);
        setPhase("complete");
        phaseRef.current = "complete";
        setProgressPct(100);
        preloadAllGameSounds();
      }
    }, 50);
  }, [clearStepTimer, sampleRate]);

  const startStep1Silence = useCallback(() => {
    const vad = vadRef.current;
    if (!vad) return;

    clearStepTimer();
    setVocalWarning(null);
    setCalibrationResult(null);
    setMeasuredThreshold(0.025);
    vad.startCalibration();
    setPhase("step1_silence");
    phaseRef.current = "step1_silence";
    setProgressPct(0);
    setCountdownSec(3);

    const startTime = performance.now();
    timerRef.current = setInterval(() => {
      const elapsed = performance.now() - startTime;
      const pct = Math.min(100, Math.round((elapsed / STEP_DURATION_MS) * 100));
      const remSec = Math.max(1, Math.ceil((STEP_DURATION_MS - elapsed) / 1000));
      setProgressPct(pct);
      setCountdownSec(remSec);

      if (elapsed >= STEP_DURATION_MS) {
        clearStepTimer();
        const cal = vad.finishCalibration();
        if (typeof cal.threshold === "number") {
          setMeasuredThreshold(cal.threshold);
        }
        setPhase("step2_ready");
        phaseRef.current = "step2_ready";
        setProgressPct(0);
        readyTimeoutRef.current = setTimeout(() => {
          readyTimeoutRef.current = null;
          if (phaseRef.current === "step2_ready") {
            startStep2Vocal();
          }
        }, 1200);
      }
    }, 50);
  }, [clearStepTimer, startStep2Vocal]);

  const handleStartCalibration = async () => {
    unlockAudio();
    playClickSfx();
    if (micStatus !== "ready") {
      const ok = await startMic();
      if (!ok) return;
    }
    startStep1Silence();
  };

  const handleContinueToPlay = () => {
    unlockAudio();
    playClickSfx();
    stopMic();
    router.push("/play");
  };

  const meterPercent = Math.min(100, Math.round(Math.sqrt(liveRms) * 240));
  const thresholdPercent = Math.min(
    95,
    Math.round(Math.sqrt(measuredThreshold) * 240),
  );
  const isOverThreshold =
    (phase === "step2_vocal" || phase === "complete") &&
    meterPercent >= thresholdPercent;

  const waveScale = 1 + (meterPercent / 100) * 0.65;
  const outerWaveScale = 1 + (meterPercent / 100) * 1.1;

  return (
    <main className="relative min-h-screen w-full bg-[#F6F3EB] text-[#1C1917] flex flex-col items-center justify-between p-4 sm:p-8 select-none overflow-hidden">
      {/* Pencahayaan radial atmosferik hangat */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,#E0F2FE_0%,transparent_55%),radial-gradient(ellipse_at_bottom_right,#FDE68A_0%,transparent_50%)] opacity-60"
      />

      {/* Header */}
      <header className="w-full max-w-2xl flex items-center justify-between gap-3">
        <Link
          href="/"
          onClick={() => stopMic()}
          className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-[#FFFDF9]/85 hover:bg-[#FFFDF9] backdrop-blur-md text-[#1C1917] font-bold text-sm border border-white/60 shadow-[0_8px_20px_rgba(28,25,23,0.08)] hover:scale-[1.02] active:scale-[0.98] transition-all"
        >
          <ArrowLeft className="w-4 h-4 text-[#059669]" />
          <span>Menu Utama</span>
        </Link>

        <span className="font-[family-name:var(--font-fredoka)] font-bold text-xl sm:text-2xl tracking-tight text-[#1C1917]">
          WICARA<span className="text-[#0284C7]">3D</span>
        </span>
      </header>

      {/* Main Cozy Glass Calibration Card */}
      <section className="w-full max-w-xl my-6 bg-[#FFFDF9]/85 backdrop-blur-md border border-white/60 shadow-[0_20px_50px_rgba(28,25,23,0.12)] rounded-[28px] p-6 sm:p-8 flex flex-col gap-5">
        {/* Organic Audio Visualizer Orb */}
        <div className="flex flex-col items-center text-center gap-3">
          <div className="relative w-28 h-28 flex items-center justify-center">
            <div
              className={`absolute inset-2 rounded-full transition-transform duration-75 ${phase === "step1_silence"
                  ? "bg-amber-400/20"
                  : isOverThreshold
                    ? "bg-emerald-400/25"
                    : "bg-sky-400/20"
                }`}
              style={{ transform: `scale(${outerWaveScale})` }}
            />
            <div
              className={`absolute inset-4 rounded-full transition-transform duration-75 ${phase === "step1_silence"
                  ? "bg-amber-400/35"
                  : isOverThreshold
                    ? "bg-emerald-400/40"
                    : "bg-sky-400/30"
                }`}
              style={{ transform: `scale(${waveScale})` }}
            />
            <div
              className={`relative z-10 w-16 h-16 rounded-full border border-white/80 shadow-md flex items-center justify-center transition-colors ${micStatus === "denied" || micStatus === "error"
                  ? "bg-rose-50"
                  : phase === "step2_vocal"
                    ? "bg-gradient-to-b from-[#34D399] to-[#059669] text-white"
                    : "bg-white text-[#0284C7]"
                }`}
            >
              {micStatus === "denied" || micStatus === "error" ? (
                <MicOff className="w-7 h-7 text-rose-500" />
              ) : (
                <Mic className="w-7 h-7" />
              )}
            </div>
          </div>

          <div>
            <h1 className="font-[family-name:var(--font-fredoka)] text-2xl sm:text-3xl font-bold text-[#1C1917]">
              Persiapan Suara Sebelum Berlari
            </h1>
            <p className="text-sm text-stone-600 font-medium max-w-md mt-1">
              Luangkan 6 detik agar jalur lari mengenali suasana ruangan dan suara
              asli Anda dengan nyaman.
            </p>
          </div>
        </div>

        {/* 2 Tahap Langkah */}
        <div className="grid grid-cols-2 gap-3">
          <div
            className={`p-3.5 rounded-2xl border transition-all flex items-center gap-2.5 ${phase === "step1_silence"
                ? "bg-amber-50/90 border-amber-300 shadow-sm"
                : phase === "step2_ready" ||
                  phase === "step2_vocal" ||
                  phase === "complete"
                  ? "bg-emerald-50/80 border-emerald-200"
                  : "bg-stone-100/60 border-white/80"
              }`}
          >
            <VolumeX
              className={`w-5 h-5 shrink-0 ${phase === "step1_silence"
                  ? "text-amber-600"
                  : phase === "step2_ready" ||
                    phase === "step2_vocal" ||
                    phase === "complete"
                    ? "text-[#059669]"
                    : "text-stone-400"
                }`}
            />
            <div className="text-left">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                Tahap 1 &bull; 3 Detik
              </div>
              <div className="text-xs sm:text-sm font-bold text-[#1C1917]">
                Diam Tenang
              </div>
            </div>
          </div>

          <div
            className={`p-3.5 rounded-2xl border transition-all flex items-center gap-2.5 ${phase === "step2_vocal" || phase === "step2_ready"
                ? "bg-emerald-50/90 border-emerald-300 shadow-sm"
                : phase === "complete"
                  ? "bg-emerald-50/80 border-emerald-200"
                  : "bg-stone-100/60 border-white/80"
              }`}
          >
            <Volume2
              className={`w-5 h-5 shrink-0 ${phase === "step2_vocal" ||
                  phase === "step2_ready" ||
                  phase === "complete"
                  ? "text-[#059669]"
                  : "text-stone-400"
                }`}
            />
            <div className="text-left">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                Tahap 2 &bull; 3 Detik
              </div>
              <div className="text-xs sm:text-sm font-bold text-[#1C1917]">
                Bersuara &ldquo;Aaaa...&rdquo;
              </div>
            </div>
          </div>
        </div>

        {/* Meteran Suara Real-time + Toggle Info Sensor */}
        <div className="p-4 rounded-2xl bg-white/70 border border-white/80 flex flex-col gap-2.5">
          <div className="flex items-center justify-between text-xs font-bold text-[#1C1917]">
            <span>
              {isOverThreshold
                ? "Suara Terdeteksi Baik"
                : "Respons Suara Mikrofon"}
            </span>

            <button
              type="button"
              onClick={() => {
                playClickSfx();
                setShowSensorInfo((prev) => !prev);
              }}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-600 hover:text-[#1C1917] px-2.5 py-1 rounded-xl bg-stone-100/80 border border-stone-200/70 cursor-pointer"
            >
              <span>Info Sensor</span>
              <ChevronDown
                className={`w-3 h-3 transition-transform ${showSensorInfo ? "rotate-180" : ""
                  }`}
              />
            </button>
          </div>

          <div className="relative w-full h-4 rounded-xl bg-stone-200/70 overflow-hidden">
            <div
              className={`h-full transition-all duration-75 rounded-l-xl ${phase === "step1_silence"
                  ? "bg-gradient-to-r from-amber-300 to-amber-500"
                  : "bg-gradient-to-r from-[#34D399] to-[#059669]"
                }`}
              style={{ width: `${meterPercent}%` }}
            />
            {(phase === "step2_ready" ||
              phase === "step2_vocal" ||
              phase === "complete") && (
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-rose-500 z-10"
                  style={{ left: `${thresholdPercent}%` }}
                  title="Garis batas suara"
                />
              )}
          </div>

          {showSensorInfo && (
            <div className="pt-2 border-t border-stone-200/70 flex flex-col gap-2 text-[11px] font-mono text-stone-600">
              <div className="flex items-center justify-between">
                <span>RMS: {liveRms.toFixed(4)}</span>
                <span>ZCR: {liveZcr.toFixed(2)}</span>
                <span>Threshold: {measuredThreshold.toFixed(4)}</span>
              </div>
              {calibrationResult && (
                <div className="grid grid-cols-3 gap-2 text-center pt-1">
                  <div className="p-1.5 rounded-xl bg-white/90 border border-stone-200/60">
                    <div className="text-[10px] font-sans text-stone-500">
                      Noise Floor
                    </div>
                    <div className="font-bold text-[#1C1917]">
                      {calibrationResult.noiseFloor.toFixed(4)}
                    </div>
                  </div>
                  <div className="p-1.5 rounded-xl bg-white/90 border border-stone-200/60">
                    <div className="text-[10px] font-sans text-stone-500">
                      Threshold
                    </div>
                    <div className="font-bold text-[#059669]">
                      {calibrationResult.threshold.toFixed(4)}
                    </div>
                  </div>
                  <div className="p-1.5 rounded-xl bg-white/90 border border-stone-200/60">
                    <div className="text-[10px] font-sans text-stone-500">
                      Vokal
                    </div>
                    <div className="font-bold text-amber-600">
                      {calibrationResult.baselineLoudness.toFixed(4)}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Error / Denied State */}
        {(micStatus === "denied" || micStatus === "error") && micError && (
          <div className="p-4 rounded-2xl bg-rose-50/90 border border-rose-200 text-rose-900 text-sm font-medium flex flex-col gap-1">
            <p className="font-bold text-rose-700">Akses Mikrofon Diperlukan</p>
            <p className="text-xs">{micError}</p>
          </div>
        )}

        {/* Cooldown Notice when 0 lives */}
        {stateReady && !canPlay && (
          <div className="p-3.5 rounded-2xl bg-rose-50/90 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
            <Clock className="w-4 h-4 shrink-0 text-rose-600" />
            <span>
              Nyawa sedang habis (0/3). Anda tetap bisa menguji mikrofon, namun
              bermain dibuka kembali setelah +1 nyawa pulih dalam{" "}
              <span className="font-mono font-bold">{cooldownLabel}</span>.
            </span>
          </div>
        )}

        {/* Active Step Status */}
        {phase === "intro" && (
          <div className="p-4 rounded-2xl bg-white/60 border border-white/80 text-center flex flex-col gap-1">
            <p className="text-sm font-bold text-[#1C1917]">
              Langkah Persiapan Singkat:
            </p>
            <p className="text-xs sm:text-sm text-stone-600 font-medium leading-relaxed">
              1. Diam tenang selama <strong>3 detik</strong> untuk mengukur
              keheningan ruangan.
              <br />
              2. Lalu bersuara stabil <em>&ldquo;Aaaaaa...&rdquo;</em> selama{" "}
              <strong>3 detik</strong>.
            </p>
          </div>
        )}

        {phase === "step1_silence" && (
          <div className="p-5 rounded-2xl bg-amber-50/90 border border-amber-200 text-center flex flex-col gap-2.5">
            <span className="font-[family-name:var(--font-fredoka)] text-2xl sm:text-3xl font-bold text-amber-900">
              Harap Diam... ({countdownSec}d)
            </span>
            <p className="text-xs font-semibold text-amber-800">
              Mengukur suara ruangan agar lari karakter tidak terganggu...
            </p>
            <div className="w-full h-2.5 rounded-full bg-white overflow-hidden">
              <div
                className="h-full bg-amber-500 transition-all duration-75"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {phase === "step2_ready" && (
          <div className="p-5 rounded-2xl bg-sky-50/90 border border-sky-200 text-center animate-pulse">
            <span className="font-[family-name:var(--font-fredoka)] text-xl font-bold text-sky-900">
              Bagus! Bersiap keluarkan suara...
            </span>
          </div>
        )}

        {phase === "step2_vocal" && (
          <div className="p-5 rounded-2xl bg-emerald-50/90 border border-emerald-200 text-center flex flex-col gap-2.5">
            <span className="font-[family-name:var(--font-fredoka)] text-2xl sm:text-3xl font-bold text-emerald-900">
              Bersuara &ldquo;Aaaaa...&rdquo; ({countdownSec}d)
            </span>
            <p className="text-xs font-semibold text-emerald-700">
              Pertahankan suara stabil sampai hitungan selesai!
            </p>
            <div className="w-full h-2.5 rounded-full bg-white overflow-hidden">
              <div
                className="h-full bg-[#059669] transition-all duration-75"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {phase === "complete" && calibrationResult && (
          <div className="p-4 rounded-2xl bg-emerald-50/90 border border-emerald-200 flex flex-col gap-2.5">
            <div className="flex items-center gap-2 text-emerald-900 font-bold text-base">
              <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
              <span>Suara Siap! Anda siap berlari di jalur 3D.</span>
            </div>

            {vocalWarning && (
              <div className="flex items-start gap-2 text-xs font-semibold text-amber-900 bg-amber-50 p-3 rounded-xl border border-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <span>{vocalWarning}</span>
              </div>
            )}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-3">
          {phase === "intro" && (
            <button
              type="button"
              onClick={handleStartCalibration}
              disabled={micStatus === "requesting"}
              className="w-full py-4 px-6 rounded-2xl bg-gradient-to-b from-[#34D399] to-[#059669] disabled:opacity-60 text-white font-extrabold text-lg shadow-[inset_0_2px_1px_rgba(255,255,255,0.4),0_8px_20px_rgba(5,150,105,0.35)] hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Mic className="w-5 h-5" />
              <span>
                {micStatus === "requesting"
                  ? "Meminta Izin Mikrofon..."
                  : micStatus === "denied" || micStatus === "error"
                    ? "Coba Lagi & Mulai Persiapan"
                    : "Mulai Persiapan (6 Detik)"}
              </span>
            </button>
          )}

          {phase === "complete" && (
            <>
              <button
                type="button"
                onClick={handleStartCalibration}
                className="sm:w-1/3 py-3.5 px-4 rounded-2xl bg-white/80 hover:bg-white text-[#1C1917] font-bold text-sm border border-stone-200/80 shadow-sm hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Ulangi</span>
              </button>

              <button
                type="button"
                onClick={handleContinueToPlay}
                className="sm:w-2/3 py-3.5 px-6 rounded-2xl bg-gradient-to-b from-[#34D399] to-[#059669] text-white font-extrabold text-lg shadow-[inset_0_2px_1px_rgba(255,255,255,0.4),0_8px_20px_rgba(5,150,105,0.35)] hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-5 h-5 fill-white" />
                <span>Lanjut Bermain</span>
              </button>
            </>
          )}
        </div>
      </section>

      <footer className="text-xs font-medium text-stone-500 text-center">
        Suara diproses langsung di perangkat Anda dan tidak dikirim ke server.
      </footer>
    </main>
  );
}
