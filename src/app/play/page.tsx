"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { VADEngine } from "@/lib/audio/vadEngine.js";
import { SyllableClassifier } from "@/lib/ai/syllableClassifier.js";
import { useMicrophoneCapture } from "@/hooks/useMicrophoneCapture";
import { useGameState } from "@/hooks/useGameState";
import { useGameAudio } from "@/hooks/useGameAudio";
import {
  playClickSfx,
  playSyllableGuide,
  stopVoiceClips,
  unlockAudio,
} from "@/lib/soundManager";
import { clampVadThreshold, rmsToNormalized } from "@/lib/vadMeter";
import { GameplayHUD, type VadMeterSnapshot } from "@/components/ui/GameplayHUD";
import { PhonemePromptModal } from "@/components/ui/PhonemePromptModal";
import { MouthGuideModal } from "@/components/ui/MouthGuideModal";
import type { CharacterAnimation } from "@/components/3d/Character";
import {
  CALIBRATION_STORAGE_KEY,
  type CalibrationData,
  type SyllablePredictionResult,
} from "@/types/game";
import {
  POINTS_PER_OBSTACLE,
  getIntensityLevel,
  getSeasonFromScore,
  type TargetSyllable,
} from "@/types/gameplay";
import { BarChart3, Clock, Lock, Mic, MicOff } from "lucide-react";

const InfinityRunCanvas = dynamic(
  () => import("@/components/3d/InfinityRunCanvas").then((mod) => mod.InfinityRunCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#87e8ff]">
        <div className="flex flex-col items-center gap-4 p-6 rounded-2xl bg-white/90 shadow-xl border-4 border-amber-300">
          <div className="w-12 h-12 border-4 border-sky-400 border-t-amber-400 rounded-full animate-spin" />
          <p className="text-lg font-bold text-sky-900 tracking-wide">
            Menyiapkan Arena 3D...
          </p>
        </div>
      </div>
    ),
  },
);

const PRE_ROLL_MAX_SAMPLES = 5600; // ~350ms di 16kHz agar konsonan awal (terutama /m/) tidak terpotong
const GRACE_PERIOD_MS = 600; // Jeda 600ms setelah berhenti agar sisa napas lari tidak langsung dinilai
const GRACE_AFTER_GUIDE_MS = 500; // Jeda 500ms setelah modal panduan ditutup agar gema suara contoh tidak bocor ke AI

interface QueuedAudioFrame {
  samples: Float32Array;
  nowMs: number;
}

export default function PlayPage() {
  const router = useRouter();
  const {
    ready: storageReady,
    lives,
    canPlay,
    cooldownLabel,
    startNewSession,
    loseLife,
    recordPhoneme,
    recordBreath,
    recordObstacleCleared,
    finalizeSession,
  } = useGameState();

  // Kalibrasi & Inisialisasi AI/Mikrofon
  const [calibration, setCalibration] = useState<CalibrationData | null>(null);
  const [calibrationChecked, setCalibrationChecked] = useState(false);
  const [aiReady, setAiReady] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // State Gameplay
  const [score, setScore] = useState(0);
  const [isVadRunning, setIsVadRunning] = useState(false);

  // State Tantangan Rintangan & Panduan Mulut
  const [isPromptOpen, setIsPromptOpen] = useState(false);
  const [isGracePeriod, setIsGracePeriod] = useState(false);
  const [activeSyllable, setActiveSyllable] = useState<TargetSyllable>("BU");
  const [failCount, setFailCount] = useState(0);
  const [isMouthGuideOpen, setIsMouthGuideOpen] = useState(false);
  const [aiStatusText, setAiStatusText] = useState<string | null>(null);
  const [gameOverInSession, setGameOverInSession] = useState(false);

  // Audio BGM & SFX (otomatis duck volume ke 0.05 saat prompt/modal aktif & lembut saat mic mendengar)
  const isAudioEnabled = aiReady && calibration !== null && canPlay && lives > 0;
  const {
    isMuted,
    toggleMute,
    stopBgm,
    stopFailSfx,
    playGateSfx,
    playClearSfx,
    playFailSfx,
    playFinishSfx,
    ensureBgmActive,
  } = useGameAudio({
    enabled: isAudioEnabled,
    isDucked: isMouthGuideOpen || isPromptOpen,
    isMicListening: isAudioEnabled,
  });

  // Animasi override karakter (Cheer / Hurt)
  const [animOverride, setAnimOverride] = useState<CharacterAnimation | null>(null);

  // Refs berkecepatan tinggi untuk RAF loop, kontrol 3D, dan meter HUD tanpa re-render
  const vadRef = useRef<VADEngine | null>(null);
  const classifierRef = useRef<SyllableClassifier | null>(null);
  const audioQueueRef = useRef<QueuedAudioFrame[]>([]);
  const isVoiceActiveRef = useRef(false);
  const meterDataRef = useRef<VadMeterSnapshot>({
    rms: 0,
    normalizedLevel: 0,
    breathSec: 0,
    isRunning: false,
  });

  const hasResetSessionRef = useRef(false);
  const sessionFinalizedRef = useRef(false);
  const playStartMsRef = useRef<number | null>(null);
  const breathStartMsRef = useRef<number | null>(null);

  const animTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const graceTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gameOverRedirectRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopMicRef = useRef<() => void>(() => {});
  const triggerCorrectAnswerRef = useRef<(() => void) | null>(null);
  const triggerSkipObstacleRef = useRef<(() => void) | null>(null);
  const instantSpawnRef = useRef<(() => void) | null>(null);

  // Buffer audio utterance untuk klasifikasi suku kata
  const preRollRef = useRef<Float32Array[]>([]);
  const preRollSamplesRef = useRef(0);
  const uttActiveRef = useRef(false);
  const uttChunksRef = useRef<Float32Array[]>([]);
  const uttTotalSamplesRef = useRef(0);
  const uttStartMsRef = useRef(0);
  const uttLastVoiceMsRef = useRef(0);

  // State mirror untuk diakses oleh requestAnimationFrame 60fps
  const stateRef = useRef({
    aiReady: false,
    micReady: false,
    isPromptOpen: false,
    isGracePeriod: false,
    isMouthGuideOpen: false,
    animOverride: null as CharacterAnimation | null,
    lives: 3,
    score: 0,
    activeSyllable: "BU" as TargetSyllable,
    failCount: 0,
  });

  // 1. Baca parameter kalibrasi dari sessionStorage saat mount
  useEffect(() => {
    let alive = true;
    void Promise.resolve().then(() => {
      if (!alive) return;
      try {
        const raw = sessionStorage.getItem(CALIBRATION_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as CalibrationData;
          if (
            typeof parsed.noiseFloor === "number" &&
            typeof parsed.threshold === "number"
          ) {
            setCalibration(parsed);
          }
        }
      } catch {
        // Abaikan jika gagal parse
      } finally {
        if (alive) setCalibrationChecked(true);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  // 2. Reset statistik sesi baru (current_session_statistics) saat /play siap & punya nyawa
  useEffect(() => {
    if (!storageReady || !calibration || !canPlay || hasResetSessionRef.current) return;
    hasResetSessionRef.current = true;
    sessionFinalizedRef.current = false;
    playStartMsRef.current = performance.now();
    startNewSession();
  }, [storageReady, calibration, canPlay, startNewSession]);

  // Helper: Akhiri & catat segmen durasi napas stabil ke breath_segments_seconds
  const flushActiveBreath = useCallback(
    (nowMs = performance.now()) => {
      if (breathStartMsRef.current !== null) {
        const durationSec = (nowMs - breathStartMsRef.current) / 1000;
        breathStartMsRef.current = null;
        if (durationSec >= 0.25) {
          recordBreath(durationSec);
        }
      }
      isVoiceActiveRef.current = false;
      meterDataRef.current.breathSec = 0;
      meterDataRef.current.isRunning = false;
      setIsVadRunning(false);
    },
    [recordBreath],
  );

  // Helper: Reset buffer penangkap suku kata
  const resetUtteranceBuffer = useCallback(() => {
    preRollRef.current = [];
    preRollSamplesRef.current = 0;
    uttActiveRef.current = false;
    uttChunksRef.current = [];
    uttTotalSamplesRef.current = 0;
  }, []);

  // Aksi Jawaban Benar -> Rintangan dilewati, skor +50, lanjut berlari
  const handleCorrectAnswer = useCallback(() => {
    const target = stateRef.current.activeSyllable.toLowerCase();
    const nextScore = stateRef.current.score + POINTS_PER_OBSTACLE;

    setIsPromptOpen(false);
    setIsMouthGuideOpen(false);
    setIsGracePeriod(false);
    setFailCount(0);
    setAiStatusText(null);
    resetUtteranceBuffer();

    recordPhoneme(target, true);
    recordObstacleCleared(nextScore);
    setScore(nextScore);
    playClearSfx();

    triggerCorrectAnswerRef.current?.();

    if (animTimeoutRef.current) clearTimeout(animTimeoutRef.current);
    setAnimOverride("Cheer");
    animTimeoutRef.current = setTimeout(() => {
      setAnimOverride(null);
    }, 1500);
  }, [playClearSfx, recordObstacleCleared, recordPhoneme, resetUtteranceBuffer]);

  // Aksi Jawaban Salah -> Gagal 1: MouthGuideModal (nyawa tetap); Gagal 2: -1 nyawa + cooldown
  const handleIncorrectAnswer = useCallback(() => {
    const curFailCount = stateRef.current.failCount;
    const target = stateRef.current.activeSyllable.toLowerCase();

    resetUtteranceBuffer();
    recordPhoneme(target, false);

    if (curFailCount === 0) {
      // Kegagalan Pertama: Putar Fail.mp3 (0.5), tampilkan MouthGuideModal, nyawa belum berkurang
      playFailSfx(0.5);
      setFailCount(1);
      setIsPromptOpen(false);
      setIsGracePeriod(false);
      setAiStatusText(null);
      setIsMouthGuideOpen(true);
    } else {
      // Kegagalan Kedua setelah panduan: putar Fail.mp3 (0.55), kurangi 1 nyawa, Hurt, & lewati rintangan
      const remainingAfterLoss = Math.max(0, stateRef.current.lives - 1);
      playFailSfx(0.55);
      loseLife();

      setIsPromptOpen(false);
      setIsMouthGuideOpen(false);
      setIsGracePeriod(false);
      setFailCount(0);
      setAiStatusText(null);

      triggerSkipObstacleRef.current?.();

      if (animTimeoutRef.current) clearTimeout(animTimeoutRef.current);
      setAnimOverride("Hurt");
      animTimeoutRef.current = setTimeout(() => {
        setAnimOverride(null);
      }, 1300);

      if (remainingAfterLoss === 0 && !sessionFinalizedRef.current) {
        sessionFinalizedRef.current = true;
        setGameOverInSession(true);
        flushActiveBreath(performance.now());
        stopMicRef.current();
        stopBgm();
        const elapsedSec = playStartMsRef.current
          ? (performance.now() - playStartMsRef.current) / 1000
          : 0;
        finalizeSession({
          score: stateRef.current.score,
          playTimeSeconds: elapsedSec,
          endReason: "game_over",
        });

        // Arahkan otomatis ke /statistics setelah animasi Hurt & Fail.mp3 singkat selesai
        if (gameOverRedirectRef.current) clearTimeout(gameOverRedirectRef.current);
        gameOverRedirectRef.current = setTimeout(() => {
          playFinishSfx();
          router.push("/statistics");
        }, 1600);
      }
    }
  }, [
    finalizeSession,
    flushActiveBreath,
    loseLife,
    playFailSfx,
    playFinishSfx,
    recordPhoneme,
    resetUtteranceBuffer,
    router,
    stopBgm,
  ]);

  // Antrikan frame 16kHz dari AudioWorklet untuk diproses di loop requestAnimationFrame
  const handleAudioFrame = useCallback((samples16k: Float32Array, nowMs: number) => {
    const queue = audioQueueRef.current;
    queue.push({ samples: samples16k, nowMs });
    if (queue.length > 24) {
      queue.shift();
    }
  }, []);

  const {
    status: micStatus,
    errorMessage: micError,
    startMic,
    stopMic,
  } = useMicrophoneCapture({
    onAudioFrame: handleAudioFrame,
  });

  useEffect(() => {
    stopMicRef.current = stopMic;
  }, [stopMic]);

  // Pastikan pemutaran BGM tetap aktif setelah getUserMedia mikrofon selesai diambil
  useEffect(() => {
    if (micStatus === "ready") {
      ensureBgmActive();
    }
  }, [micStatus, ensureBgmActive]);

  useEffect(() => {
    stateRef.current = {
      aiReady,
      micReady: micStatus === "ready",
      isPromptOpen,
      isGracePeriod,
      isMouthGuideOpen,
      animOverride,
      lives,
      score,
      activeSyllable,
      failCount,
    };
  }, [
    aiReady,
    micStatus,
    isPromptOpen,
    isGracePeriod,
    isMouthGuideOpen,
    animOverride,
    lives,
    score,
    activeSyllable,
    failCount,
  ]);

  const handleCorrectRef = useRef(handleCorrectAnswer);
  const handleIncorrectRef = useRef(handleIncorrectAnswer);
  const flushBreathRef = useRef(flushActiveBreath);
  useEffect(() => {
    handleCorrectRef.current = handleCorrectAnswer;
    handleIncorrectRef.current = handleIncorrectAnswer;
    flushBreathRef.current = flushActiveBreath;
  }, [handleCorrectAnswer, handleIncorrectAnswer, flushActiveBreath]);

  // 3. Loop requestAnimationFrame: proses VAD saat berlari & SyllableClassifier saat rintangan
  useEffect(() => {
    if (!aiReady || micStatus !== "ready") return;

    let rafId = 0;

    const processAudioChunk = (samples16k: Float32Array, nowMs: number) => {
      const vad = vadRef.current;
      const s = stateRef.current;
      if (!vad || !s.aiReady || !s.micReady || s.lives <= 0) return;

      // A. Mode Tantangan Rintangan (SyllableClassifier hanya saat prompt aktif)
      if (s.isPromptOpen && !s.isMouthGuideOpen) {
        const { rms, zcr } = VADEngine.analyzeFrame(samples16k);
        meterDataRef.current.rms = rms;
        meterDataRef.current.isRunning = false;
        isVoiceActiveRef.current = false;

        if (s.isGracePeriod) return;

        const isVocal = rms >= vad.threshold && zcr <= vad.maxVocalZcr;

        if (!uttActiveRef.current) {
          preRollRef.current.push(samples16k);
          preRollSamplesRef.current += samples16k.length;
          while (
            preRollSamplesRef.current > PRE_ROLL_MAX_SAMPLES &&
            preRollRef.current.length > 1
          ) {
            const removed = preRollRef.current.shift();
            if (removed) preRollSamplesRef.current -= removed.length;
          }

          if (isVocal) {
            uttActiveRef.current = true;
            uttStartMsRef.current = nowMs;
            uttLastVoiceMsRef.current = nowMs;
            uttChunksRef.current = [...preRollRef.current];
            uttTotalSamplesRef.current = preRollSamplesRef.current;
            preRollRef.current = [];
            preRollSamplesRef.current = 0;
          }
        } else {
          uttChunksRef.current.push(samples16k);
          uttTotalSamplesRef.current += samples16k.length;
          if (isVocal) {
            uttLastVoiceMsRef.current = nowMs;
          }

          const speechElapsed = nowMs - uttStartMsRef.current;
          const silenceElapsed = nowMs - uttLastVoiceMsRef.current;
          const reachedMaxLen = uttTotalSamplesRef.current >= 16000;
          const finishedWord = speechElapsed >= 200 && silenceElapsed >= 260;

          if (reachedMaxLen || finishedWord) {
            const totalLen = uttTotalSamplesRef.current;
            const merged = new Float32Array(totalLen);
            let offset = 0;
            for (const chunk of uttChunksRef.current) {
              merged.set(chunk, offset);
              offset += chunk.length;
            }
            resetUtteranceBuffer();

            const classifier = classifierRef.current;
            if (!classifier) return;

            const centered = SyllableClassifier.centerAroundPeak(merged, 16000);
            const result = classifier.predictWaveform(
              centered,
            ) as unknown as SyllablePredictionResult;

            if (result.predictedClass === "lainnya" || !result.passedThreshold) {
              setAiStatusText("Suara latar / kurang jelas, coba ucapkan lagi...");
              return;
            }

            const confPct = Math.round(result.confidence * 100);
            setAiStatusText(
              `AI Mendengar: "${result.predictedClass.toUpperCase()}" (${confPct}%)`,
            );

            if (result.predictedClass === s.activeSyllable.toLowerCase()) {
              handleCorrectRef.current();
            } else {
              handleIncorrectRef.current();
            }
          }
        }
        return;
      }

      // B. Mode Movement (hanya VADEngine agar GPU fokus di 3D 60 FPS)
      if (!s.isPromptOpen && !s.isMouthGuideOpen && s.animOverride === null) {
        const res = vad.processFrame(samples16k, nowMs);
        meterDataRef.current.rms = res.rms;
        meterDataRef.current.normalizedLevel = rmsToNormalized(res.rms);
        meterDataRef.current.isRunning = res.isRunning;

        if (res.isRunning !== isVoiceActiveRef.current) {
          isVoiceActiveRef.current = res.isRunning;
          setIsVadRunning(res.isRunning);
        }

        if (res.isRunning) {
          if (breathStartMsRef.current === null) {
            breathStartMsRef.current = nowMs;
          }
          meterDataRef.current.breathSec = (nowMs - breathStartMsRef.current) / 1000;
        } else if (breathStartMsRef.current !== null) {
          flushBreathRef.current(nowMs);
        }
      }
    };

    const rafLoop = () => {
      rafId = requestAnimationFrame(rafLoop);
      const queue = audioQueueRef.current;
      while (queue.length > 0) {
        const frame = queue.shift();
        if (frame) {
          processAudioChunk(frame.samples, frame.nowMs);
        }
      }
    };

    rafId = requestAnimationFrame(rafLoop);
    return () => {
      cancelAnimationFrame(rafId);
      audioQueueRef.current = [];
    };
  }, [aiReady, micStatus, resetUtteranceBuffer]);

  // 4. Inisialisasi TensorFlow.js, SyllableClassifier, VADEngine & Stream Mikrofon
  useEffect(() => {
    if (!calibration || !storageReady || !canPlay) return;

    let cancelled = false;

    const initEngines = async () => {
      try {
        setAiError(null);
        const vad = new VADEngine({ sampleRate: 16000 });
        vad.noiseFloor = calibration.noiseFloor;
        vad.threshold = clampVadThreshold(calibration.threshold);
        vadRef.current = vad;

        const tf = await import("@tensorflow/tfjs");
        await tf.ready();
        if (cancelled) return;

        const classifier = new SyllableClassifier(tf);
        await classifier.load("/ai-models");
        if (cancelled) return;

        classifierRef.current = classifier;
        setAiReady(true);
        await startMic();
      } catch (err) {
        if (!cancelled) {
          setAiError(
            (err as Error)?.message || "Gagal memuat model AI artikulasi.",
          );
        }
      }
    };

    void initEngines();

    return () => {
      cancelled = true;
      if (graceTimeoutRef.current) clearTimeout(graceTimeoutRef.current);
      if (animTimeoutRef.current) clearTimeout(animTimeoutRef.current);
      if (gameOverRedirectRef.current) clearTimeout(gameOverRedirectRef.current);
      stopBgm();
      stopMic();
    };
  }, [calibration, storageReady, canPlay, startMic, stopBgm, stopMic]);

  // Saat karakter berhenti ~3m di depan rintangan
  const handleReachObstacle = useCallback(
    (syllable: TargetSyllable) => {
      flushActiveBreath(performance.now());
      resetUtteranceBuffer();
      playGateSfx();

      setActiveSyllable(syllable);
      setFailCount(0);
      setAiStatusText(null);
      setIsMouthGuideOpen(false);
      setIsGracePeriod(true);
      setIsPromptOpen(true);

      if (graceTimeoutRef.current) clearTimeout(graceTimeoutRef.current);
      graceTimeoutRef.current = setTimeout(() => {
        resetUtteranceBuffer();
        setIsGracePeriod(false);
      }, GRACE_PERIOD_MS);
    },
    [flushActiveBreath, playGateSfx, resetUtteranceBuffer],
  );

  // Putar panduan suara di gerbang secara aman (beri jeda agar gema speaker tidak memicu AI)
  const handleHearSyllableAtGate = useCallback(() => {
    unlockAudio();
    playClickSfx();
    resetUtteranceBuffer();
    setIsGracePeriod(true);
    if (graceTimeoutRef.current) {
      clearTimeout(graceTimeoutRef.current);
      graceTimeoutRef.current = null;
    }

    const endGrace = () => {
      if (graceTimeoutRef.current) clearTimeout(graceTimeoutRef.current);
      graceTimeoutRef.current = setTimeout(() => {
        resetUtteranceBuffer();
        setIsGracePeriod(false);
      }, GRACE_AFTER_GUIDE_MS);
    };

    void playSyllableGuide(stateRef.current.activeSyllable, {
      volume: 0.9,
      onEnded: endGrace,
    });
  }, [resetUtteranceBuffer]);

  // Kembali mencoba dari MouthGuideModal (jeda 500ms agar sisa gema audio panduan tidak bocor ke AI)
  const handleRetryFromGuide = useCallback(() => {
    resetUtteranceBuffer();
    setIsMouthGuideOpen(false);
    setAiStatusText(null);
    setIsGracePeriod(true);
    setIsPromptOpen(true);

    if (graceTimeoutRef.current) clearTimeout(graceTimeoutRef.current);
    graceTimeoutRef.current = setTimeout(() => {
      resetUtteranceBuffer();
      setIsGracePeriod(false);
    }, GRACE_AFTER_GUIDE_MS);
  }, [resetUtteranceBuffer]);

  // Tombol Berhenti / Selesai di HUD -> simpan statistik akhir & arahkan ke /statistics
  const handleStopSession = useCallback(() => {
    unlockAudio();
    playClickSfx();
    stopVoiceClips();
    flushActiveBreath(performance.now());
    stopMic();
    playFinishSfx();
    if (!sessionFinalizedRef.current) {
      sessionFinalizedRef.current = true;
      const elapsedSec = playStartMsRef.current
        ? (performance.now() - playStartMsRef.current) / 1000
        : 0;
      finalizeSession({
        score: stateRef.current.score,
        playTimeSeconds: elapsedSec,
        endReason: "stopped",
      });
    }
    router.push("/statistics");
  }, [finalizeSession, flushActiveBreath, playFinishSfx, router, stopMic]);

  // Matikan mic saat lives mencapai 0 (Game Over)
  useEffect(() => {
    if (lives === 0 && micStatus === "ready") {
      stopMic();
    }
  }, [lives, micStatus, stopMic]);

  const season = getSeasonFromScore(score);
  const intensityLevel = getIntensityLevel(score);

  const isRunning =
    aiReady &&
    micStatus === "ready" &&
    isVadRunning &&
    !isPromptOpen &&
    !isMouthGuideOpen &&
    animOverride === null &&
    lives > 0;

  const isPaused =
    !aiReady ||
    micStatus !== "ready" ||
    isPromptOpen ||
    isMouthGuideOpen ||
    lives === 0;

  // Guard 1: Belum kalibrasi
  if (calibrationChecked && !calibration) {
    return (
      <main className="min-h-screen w-full bg-gradient-to-b from-[#87e8ff] to-[#e9fbff] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl p-7 shadow-2xl border-4 border-amber-300 flex flex-col items-center text-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-amber-100 border-2 border-amber-300 flex items-center justify-center">
            <Mic className="w-8 h-8 text-amber-600" />
          </div>
          <h1 className="text-2xl font-black text-sky-950">
            Kalibrasi Suara Diperlukan
          </h1>
          <p className="text-sm text-sky-700 font-medium leading-relaxed">
            Sebelum memasuki arena lari, lakukan kalibrasi mikrofon 6 detik agar
            AI mengenali kebisingan ruangan dan level suara Anda.
          </p>
          <Link
            href="/calibrate"
            className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-black text-base shadow-lg border-2 border-emerald-300 hover:brightness-105 transition-all"
          >
            Lakukan Kalibrasi Sekarang
          </Link>
          <Link
            href="/"
            className="text-xs font-bold text-sky-600 hover:underline"
          >
            Kembali ke Menu Utama
          </Link>
        </div>
      </main>
    );
  }

  // Guard 2: Nyawa habis saat membuka /play
  if (storageReady && !canPlay && !gameOverInSession) {
    return (
      <main className="min-h-screen w-full bg-gradient-to-b from-[#87e8ff] to-[#e9fbff] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl p-7 shadow-2xl border-4 border-rose-300 flex flex-col items-center text-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-rose-100 border-2 border-rose-300 flex items-center justify-center">
            <Lock className="w-8 h-8 text-rose-600" />
          </div>
          <h1 className="text-2xl font-black text-sky-950">
            Waktu Istirahat Vokal
          </h1>
          <p className="text-sm text-sky-700 font-medium">
            Ketiga nyawa Anda sedang dalam masa pemulihan untuk menjaga pita suara.
          </p>
          <div className="px-4 py-2 rounded-2xl bg-rose-50 border border-rose-200 flex items-center gap-2 font-mono font-black text-rose-700">
            <Clock className="w-4 h-4" />
            <span>+1 Nyawa dalam {cooldownLabel}</span>
          </div>
          <div className="flex flex-col gap-2 w-full">
            <Link
              href="/statistics"
              className="w-full py-3 px-5 rounded-2xl bg-sky-600 text-white font-black text-sm shadow-md"
            >
              Lihat Statistik Sesi Terakhir
            </Link>
            <Link
              href="/"
              className="w-full py-3 px-5 rounded-2xl bg-slate-100 text-sky-900 font-bold text-sm"
            >
              Kembali ke Menu Utama
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const isLoadingEngines =
    !aiReady || micStatus === "idle" || micStatus === "requesting";
  const hasEngineError =
    Boolean(aiError) || micStatus === "denied" || micStatus === "error";

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#87e8ff]">
      {/* Core Three.js Infinity Run Engine */}
      <InfinityRunCanvas
        isVoiceActive={isRunning}
        isVoiceActiveRef={isVoiceActiveRef}
        score={score}
        animation={animOverride}
        season={season}
        isPaused={isPaused}
        onReachObstacle={handleReachObstacle}
        triggerCorrectAnswerRef={triggerCorrectAnswerRef}
        triggerSkipObstacleRef={triggerSkipObstacleRef}
        instantSpawnRef={instantSpawnRef}
      />

      {/* Gameplay HUD */}
      <GameplayHUD
        isRunning={isRunning}
        score={score}
        lives={lives}
        season={season}
        intensityLevel={intensityLevel}
        hideControls={isMouthGuideOpen || isPromptOpen || lives === 0 || isLoadingEngines}
        vadThreshold={clampVadThreshold(calibration?.threshold ?? 0.025)}
        meterDataRef={meterDataRef}
        isMuted={isMuted}
        onToggleMute={toggleMute}
        onStopSession={handleStopSession}
      />

      {/* Loading Overlay hingga Model TF.js & Mikrofon Siap */}
      {isLoadingEngines && !hasEngineError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-sky-950/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-2xl border-4 border-sky-300 flex flex-col items-center text-center gap-3 max-w-sm w-full">
            <div className="w-12 h-12 border-4 border-sky-400 border-t-amber-400 rounded-full animate-spin" />
            <h2 className="text-lg font-black text-sky-950">
              Menyiapkan Edge AI &amp; Mikrofon...
            </h2>
            <p className="text-xs font-semibold text-sky-700">
              {!aiReady
                ? "Memuat model pengenalan suku kata TensorFlow.js..."
                : "Mengaktifkan stream mikrofon..."}
            </p>
          </div>
        </div>
      )}

      {/* Error Overlay jika Izin Mikrofon Ditolak / AI Gagal */}
      {hasEngineError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-2xl border-4 border-rose-300 flex flex-col items-center text-center gap-4 max-w-sm w-full">
            <div className="w-14 h-14 rounded-2xl bg-rose-100 flex items-center justify-center">
              <MicOff className="w-7 h-7 text-rose-600" />
            </div>
            <h2 className="text-xl font-black text-sky-950">
              Mikrofon / AI Tidak Siap
            </h2>
            <p className="text-xs sm:text-sm font-medium text-rose-700">
              {aiError || micError || "Terjadi kendala saat menyiapkan mikrofon."}
            </p>
            <div className="flex flex-col gap-2 w-full">
              <button
                type="button"
                onClick={() => {
                  unlockAudio();
                  void startMic();
                }}
                className="w-full py-3 rounded-2xl bg-sky-600 text-white font-black text-sm shadow-md"
              >
                Coba Aktifkan Lagi
              </button>
              <Link
                href="/calibrate"
                className="w-full py-3 rounded-2xl bg-amber-100 text-amber-900 font-bold text-sm"
              >
                Ulangi Kalibrasi
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Phoneme Prompt Modal saat berhenti di depan rintangan */}
      <PhonemePromptModal
        isOpen={isPromptOpen && lives > 0}
        syllable={activeSyllable}
        failCount={failCount}
        isGracePeriod={isGracePeriod}
        aiStatusText={aiStatusText}
        onHearExample={handleHearSyllableAtGate}
      />

      {/* Warning & 3D Mouth Guide Modal pada Kegagalan Pertama */}
      <MouthGuideModal
        isOpen={isMouthGuideOpen && lives > 0}
        syllable={activeSyllable}
        onRetry={handleRetryFromGuide}
        onStopFailSfx={stopFailSfx}
      />

      {/* Game Over Modal saat nyawa habis (0) dengan pengalihan otomatis ke /statistics */}
      {lives === 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs select-none animate-in fade-in">
          <div className="w-full max-w-sm bg-white rounded-3xl p-6 sm:p-7 shadow-2xl border-4 border-rose-400 flex flex-col items-center gap-4 text-center">
            <span className="text-5xl">💔</span>
            <div>
              <h3 className="text-2xl font-black text-sky-950">
                Nyawa Habis!
              </h3>
              <p className="text-sm font-semibold text-sky-700 mt-1">
                Skor Akhir:{" "}
                <span className="font-extrabold text-amber-600 font-mono text-base">
                  {score} PTS
                </span>
              </p>
              <p className="text-xs text-sky-600 font-semibold mt-1.5">
                Menyiapkan laporan statistik sesi Anda...
              </p>
            </div>
            <Link
              href="/statistics"
              onClick={() => {
                unlockAudio();
                if (gameOverRedirectRef.current) {
                  clearTimeout(gameOverRedirectRef.current);
                  gameOverRedirectRef.current = null;
                }
                playFinishSfx();
              }}
              className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-sky-500 to-cyan-600 hover:brightness-105 text-white font-black text-base shadow-lg flex items-center justify-center gap-2"
            >
              <BarChart3 className="w-5 h-5" />
              <span>Buka Statistik &amp; PDF</span>
            </Link>
          </div>
        </div>
      )}
    </main>
  );
}
