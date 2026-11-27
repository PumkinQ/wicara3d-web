"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { VADEngine } from "@/lib/audio/vadEngine.js";
import { useMicrophoneCapture } from "@/hooks/useMicrophoneCapture";
import {
  CALIBRATION_STORAGE_KEY,
  type CalibrationSessionData,
} from "@/types/game";
import {
  ArrowLeft,
  CheckCircle2,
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

  const [phase, setPhase] = useState<CalibrationPhase>("intro");
  const [countdownSec, setCountdownSec] = useState<number>(3);
  const [progressPct, setProgressPct] = useState<number>(0);
  const [liveRms, setLiveRms] = useState<number>(0);
  const [liveZcr, setLiveZcr] = useState<number>(0);
  const [measuredThreshold, setMeasuredThreshold] = useState<number>(0.025);
  const [calibrationResult, setCalibrationResult] =
    useState<CalibrationSessionData | null>(null);
  const [vocalWarning, setVocalWarning] = useState<string | null>(null);

  const vadRef = useRef<VADEngine | null>(null);
  const phaseRef = useRef<CalibrationPhase>("intro");
  const vocalSamplesRef = useRef<number[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  // Inisialisasi VADEngine di client-side
  useEffect(() => {
    vadRef.current = new VADEngine({ sampleRate: 16000 });
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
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
  }, []);

  // Step 2: Mengukur baseline loudness vokal selama 3 detik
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
        // Jika suara user terdengar jelas di atas noiseFloor, sesuaikan threshold bila perlu
        let finalThreshold = vad.threshold;
        if (p75Vocal > noiseFloor * 1.4 && p75Vocal < finalThreshold) {
          finalThreshold = Math.max(noiseFloor * 1.8, (noiseFloor + p75Vocal) * 0.52);
        }

        if (p75Vocal <= noiseFloor * 1.15) {
          setVocalWarning(
            "Suara vokal terdengar sangat pelan atau hampir sama dengan suara ruangan. Disarankan ulangi agar deteksi berlari lebih akurat.",
          );
        }

        const result: CalibrationSessionData = {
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
      }
    }, 50);
  }, [clearStepTimer, sampleRate]);

  // Step 1: Mengukur noise floor ruangan dalam kondisi diam selama 3 detik
  const startStep1Silence = useCallback(() => {
    const vad = vadRef.current;
    if (!vad) return;

    clearStepTimer();
    setVocalWarning(null);
    setCalibrationResult(null);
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
        // Lanjut otomatis ke Step 2 dengan jeda singkat siap-siap (1.2 detik) atau langsung Step 2
        setPhase("step2_ready");
        phaseRef.current = "step2_ready";
        setProgressPct(0);
        setTimeout(() => {
          if (phaseRef.current === "step2_ready") {
            startStep2Vocal();
          }
        }, 1200);
      }
    }, 50);
  }, [clearStepTimer, startStep2Vocal]);

  const handleStartCalibration = async () => {
    if (micStatus !== "ready") {
      const ok = await startMic();
      if (!ok) return;
    }
    startStep1Silence();
  };

  const handleContinueToPlay = () => {
    stopMic();
    router.push("/play");
  };

  // Konversi RMS ke persentase visual meter (skala non-linear agar gerakan meter halus)
  const meterPercent = Math.min(100, Math.round(Math.sqrt(liveRms) * 240));
  const thresholdPercent = Math.min(
    95,
    Math.round(Math.sqrt(measuredThreshold) * 240),
  );

  return (
    <main className="min-h-screen w-full bg-gradient-to-b from-[#87e8ff] via-[#bdf2ff] to-[#e9fbff] flex flex-col items-center justify-between p-4 sm:p-6 select-none">
      {/* Header Navigation */}
      <header className="w-full max-w-2xl flex items-center justify-between">
        <Link
          href="/"
          onClick={() => stopMic()}
          className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-white/90 hover:bg-white text-sky-900 font-bold shadow-md border-2 border-sky-200 transition-all hover:scale-105 active:scale-95"
        >
          <ArrowLeft className="w-5 h-5 text-sky-600" />
          <span>Menu Utama</span>
        </Link>

        <div className="px-4 py-2 rounded-2xl bg-white/90 shadow-md border-2 border-amber-300 font-black text-sky-900 tracking-wide">
          WICARA<span className="text-amber-500">3D</span>
        </div>
      </header>

      {/* Main Calibration Card */}
      <section className="w-full max-w-xl my-6 bg-white/95 rounded-3xl p-6 sm:p-8 shadow-2xl border-4 border-sky-200 flex flex-col gap-6">
        <div className="flex flex-col items-center text-center gap-2">
          <div className="w-16 h-16 rounded-2xl bg-sky-100 border-2 border-sky-300 flex items-center justify-center shadow-inner">
            {micStatus === "denied" || micStatus === "error" ? (
              <MicOff className="w-8 h-8 text-rose-500" />
            ) : (
              <Mic
                className={`w-8 h-8 ${
                  phase === "step2_vocal"
                    ? "text-emerald-600 animate-pulse"
                    : "text-sky-600"
                }`}
              />
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-sky-950">
            Kalibrasi Suara & Mikrofon
          </h1>
          <p className="text-sm text-sky-700 font-medium max-w-md">
            Kalibrasi 6 detik membantu AI membedakan suara napas Anda dari kebisingan
            ruangan secara akurat.
          </p>
        </div>

        {/* Step Indicator Pills */}
        <div className="grid grid-cols-2 gap-3">
          <div
            className={`p-3 rounded-2xl border-2 flex items-center gap-2.5 transition-all ${
              phase === "step1_silence"
                ? "bg-amber-50 border-amber-400 shadow-md"
                : phase === "step2_ready" ||
                    phase === "step2_vocal" ||
                    phase === "complete"
                  ? "bg-emerald-50 border-emerald-300"
                  : "bg-slate-50 border-slate-200"
            }`}
          >
            <VolumeX
              className={`w-5 h-5 shrink-0 ${
                phase === "step1_silence"
                  ? "text-amber-600"
                  : phase === "step2_ready" ||
                      phase === "step2_vocal" ||
                      phase === "complete"
                    ? "text-emerald-600"
                    : "text-slate-400"
              }`}
            />
            <div className="text-left">
              <div className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                Langkah 1 (3 Detik)
              </div>
              <div className="text-xs sm:text-sm font-extrabold text-sky-950">
                Diam / Sunyi
              </div>
            </div>
          </div>

          <div
            className={`p-3 rounded-2xl border-2 flex items-center gap-2.5 transition-all ${
              phase === "step2_vocal" || phase === "step2_ready"
                ? "bg-emerald-50 border-emerald-400 shadow-md"
                : phase === "complete"
                  ? "bg-emerald-50 border-emerald-300"
                  : "bg-slate-50 border-slate-200"
            }`}
          >
            <Volume2
              className={`w-5 h-5 shrink-0 ${
                phase === "step2_vocal" ||
                phase === "step2_ready" ||
                phase === "complete"
                  ? "text-emerald-600"
                  : "text-slate-400"
              }`}
            />
            <div className="text-left">
              <div className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                Langkah 2 (3 Detik)
              </div>
              <div className="text-xs sm:text-sm font-extrabold text-sky-950">
                Bersuara &ldquo;Aaaa...&rdquo;
              </div>
            </div>
          </div>
        </div>

        {/* Live Audio Level Meter */}
        <div className="p-4 rounded-2xl bg-sky-50 border-2 border-sky-200 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs font-bold text-sky-900">
            <span>Level Suara Mikrofon (Real-time)</span>
            <span className="font-mono text-sky-700">
              RMS: {liveRms.toFixed(4)} | ZCR: {liveZcr.toFixed(2)}
            </span>
          </div>

          <div className="relative w-full h-6 rounded-xl bg-white border-2 border-sky-200 overflow-hidden">
            <div
              className={`h-full transition-all duration-75 rounded-l-lg ${
                phase === "step2_vocal" && meterPercent >= thresholdPercent
                  ? "bg-gradient-to-r from-emerald-400 to-teal-500"
                  : phase === "step1_silence"
                    ? "bg-gradient-to-r from-amber-300 to-amber-500"
                    : "bg-gradient-to-r from-sky-400 to-cyan-500"
              }`}
              style={{ width: `${meterPercent}%` }}
            />
            {/* Garis batas threshold setelah step 1 */}
            {(phase === "step2_ready" ||
              phase === "step2_vocal" ||
              phase === "complete") && (
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-rose-500 z-10"
                style={{ left: `${thresholdPercent}%` }}
                title="Ambang batas suara (Threshold)"
              />
            )}
          </div>
        </div>

        {/* Error / Denied State */}
        {(micStatus === "denied" || micStatus === "error") && micError && (
          <div className="p-4 rounded-2xl bg-rose-50 border-2 border-rose-300 text-rose-900 text-sm font-semibold flex flex-col gap-2">
            <p className="font-black text-rose-700">Akses Mikrofon Bermasalah</p>
            <p>{micError}</p>
          </div>
        )}

        {/* Active Step Status Card */}
        {phase === "intro" && (
          <div className="p-4 rounded-2xl bg-amber-50 border-2 border-amber-200 text-center flex flex-col gap-1.5">
            <p className="text-sm font-extrabold text-amber-900">
              Cara Kalibrasi:
            </p>
            <p className="text-xs sm:text-sm text-amber-800 font-medium">
              1. Tekan tombol di bawah &amp; izinkan mikrofon.
              <br />
              2. Diam tenang selama <strong>3 detik</strong> (ukur kebisingan).
              <br />
              3. Ucapkan suara stabil <em>&ldquo;Aaaaaa...&rdquo;</em> selama{" "}
              <strong>3 detik</strong>.
            </p>
          </div>
        )}

        {phase === "step1_silence" && (
          <div className="p-5 rounded-2xl bg-amber-100/80 border-2 border-amber-400 text-center flex flex-col gap-3">
            <span className="text-3xl font-black text-amber-900">
              🤫 Harap Diam... ({countdownSec}d)
            </span>
            <p className="text-xs font-bold text-amber-800">
              Sedang mengukur kebisingan latar belakang ruangan...
            </p>
            <div className="w-full h-3 rounded-full bg-white overflow-hidden border border-amber-300">
              <div
                className="h-full bg-amber-500 transition-all duration-75"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {phase === "step2_ready" && (
          <div className="p-5 rounded-2xl bg-sky-100 border-2 border-sky-400 text-center flex flex-col gap-2 animate-pulse">
            <span className="text-xl font-black text-sky-900">
              Bersiap! Sekarang keluarkan suara...
            </span>
          </div>
        )}

        {phase === "step2_vocal" && (
          <div className="p-5 rounded-2xl bg-emerald-100/80 border-2 border-emerald-400 text-center flex flex-col gap-3">
            <span className="text-3xl font-black text-emerald-900">
              🗣️ Bersuara &ldquo;Aaaaa...&rdquo; ({countdownSec}d)
            </span>
            <p className="text-xs font-bold text-emerald-800">
              Pertahankan suara stabil selama 3 detik!
            </p>
            <div className="w-full h-3 rounded-full bg-white overflow-hidden border border-emerald-300">
              <div
                className="h-full bg-emerald-500 transition-all duration-75"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {phase === "complete" && calibrationResult && (
          <div className="p-4 rounded-2xl bg-emerald-50 border-2 border-emerald-300 flex flex-col gap-3">
            <div className="flex items-center gap-2 text-emerald-800 font-black text-base">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
              <span>Kalibrasi Selesai &amp; Tersimpan!</span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="p-2 rounded-xl bg-white border border-emerald-200">
                <div className="text-slate-500 font-semibold">Noise Floor</div>
                <div className="font-mono font-black text-sky-900">
                  {calibrationResult.noiseFloor.toFixed(4)}
                </div>
              </div>
              <div className="p-2 rounded-xl bg-white border border-emerald-200">
                <div className="text-slate-500 font-semibold">Threshold VAD</div>
                <div className="font-mono font-black text-emerald-700">
                  {calibrationResult.threshold.toFixed(4)}
                </div>
              </div>
              <div className="p-2 rounded-xl bg-white border border-emerald-200">
                <div className="text-slate-500 font-semibold">Baseline Vokal</div>
                <div className="font-mono font-black text-amber-600">
                  {calibrationResult.baselineLoudness.toFixed(4)}
                </div>
              </div>
            </div>

            {vocalWarning && (
              <p className="text-xs font-bold text-amber-800 bg-amber-100/80 p-2.5 rounded-xl border border-amber-300">
                ⚠️ {vocalWarning}
              </p>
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
              className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-sky-500 to-cyan-500 hover:brightness-105 active:scale-95 disabled:opacity-60 text-white font-black text-lg shadow-xl border-2 border-sky-300 transition-all flex items-center justify-center gap-2"
            >
              <Mic className="w-5 h-5" />
              <span>
                {micStatus === "requesting"
                  ? "Meminta Izin Mikrofon..."
                  : "Mulai Kalibrasi (6 Detik)"}
              </span>
            </button>
          )}

          {phase === "complete" && (
            <>
              <button
                type="button"
                onClick={handleStartCalibration}
                className="sm:w-1/3 py-3.5 px-4 rounded-2xl bg-white hover:bg-slate-50 active:scale-95 text-sky-900 font-extrabold text-sm border-2 border-sky-200 shadow-md transition-all flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Ulangi</span>
              </button>

              <button
                type="button"
                onClick={handleContinueToPlay}
                className="sm:w-2/3 py-3.5 px-6 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-105 active:scale-95 text-white font-black text-lg shadow-xl border-2 border-emerald-300 transition-all flex items-center justify-center gap-2"
              >
                <Play className="w-5 h-5 fill-white" />
                <span>Lanjut Bermain</span>
              </button>
            </>
          )}
        </div>
      </section>

      <footer className="text-xs font-semibold text-sky-900/70 text-center">
        Semua pemrosesan suara berjalan lokal di browser Anda (Edge AI) — tidak dikirim ke server.
      </footer>
    </main>
  );
}
