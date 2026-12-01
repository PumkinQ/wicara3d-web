"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { MouthGuide3D } from "@/components/3d/MouthGuide3D";
import {
  playVoiceClip,
  stopVoiceClips,
  unlockAudio,
} from "@/lib/sound/soundEngine";
import {
  SYLLABLE_GUIDE_DATA,
  VOICE_GUIDE_PATHS,
  type TargetSyllable,
} from "@/types/gameplay";
import { ArrowRight, Volume2 } from "lucide-react";

interface MouthGuideModalProps {
  isOpen: boolean;
  syllable: TargetSyllable;
  onRetry: () => void;
  onStopFailSfx?: () => void;
}

const AUTOPLAY_DELAY_MS = 700; // Beri jeda 700ms agar Fail.mp3 selesai lebih dulu tanpa tumpang tindih

export function MouthGuideModal({
  isOpen,
  syllable,
  onRetry,
  onStopFailSfx,
}: MouthGuideModalProps) {
  const [isPlayingVoice, setIsPlayingVoice] = useState(false);

  const autoplayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const playRequestIdRef = useRef(0);
  const isOpenRef = useRef(isOpen);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  const stopVoiceGuide = useCallback(
    (resetState = true) => {
      playRequestIdRef.current += 1;

      if (autoplayTimerRef.current) {
        clearTimeout(autoplayTimerRef.current);
        autoplayTimerRef.current = null;
      }

      stopVoiceClips();

      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        try {
          window.speechSynthesis.cancel();
        } catch (err) {
          console.warn("[WicaraAudio] Gagal membatalkan speechSynthesis:", err);
        }
      }

      // Hentikan juga Fail.mp3 jika masih berbunyi saat diputar ulang / modal ditutup
      onStopFailSfx?.();

      if (resetState) {
        setIsPlayingVoice(false);
      }
    },
    [onStopFailSfx],
  );

  const speakFallback = useCallback((target: TargetSyllable) => {
    if (
      !isOpenRef.current ||
      typeof window === "undefined" ||
      !("speechSynthesis" in window)
    ) {
      setIsPlayingVoice(false);
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(target.toLowerCase());
      utterance.lang = "id-ID";
      utterance.rate = 0.85;
      utterance.onstart = () => {
        if (isOpenRef.current) setIsPlayingVoice(true);
      };
      utterance.onend = () => setIsPlayingVoice(false);
      utterance.onerror = (event) => {
        console.warn(
          `[WicaraAudio] Fallback speechSynthesis gagal untuk "${target}":`,
          event.error,
        );
        setIsPlayingVoice(false);
      };
      window.speechSynthesis.speak(utterance);
    } catch (err) {
      console.warn(`[WicaraAudio] Gagal menjalankan speechSynthesis untuk "${target}":`, err);
      setIsPlayingVoice(false);
    }
  }, []);

  const triggerVoiceGuide = useCallback(
    (fromUserGesture: boolean) => {
      if (!isOpenRef.current || typeof window === "undefined") return;

      if (fromUserGesture) {
        unlockAudio();
      }

      stopVoiceGuide(false);
      const reqId = ++playRequestIdRef.current;
      const src = VOICE_GUIDE_PATHS[syllable];

      void playVoiceClip(src, {
        volume: 1.0,
        onStarted: () => {
          if (playRequestIdRef.current === reqId && isOpenRef.current) {
            setIsPlayingVoice(true);
          }
        },
        onEnded: () => {
          if (playRequestIdRef.current === reqId) {
            setIsPlayingVoice(false);
          }
        },
        onError: (err) => {
          if (playRequestIdRef.current === reqId && isOpenRef.current) {
            console.warn(
              `[WicaraAudio] Beralih ke fallback speechSynthesis untuk ${src}:`,
              err,
            );
            speakFallback(syllable);
          }
        },
      });
    },
    [speakFallback, stopVoiceGuide, syllable],
  );

  const handleReplayClick = useCallback(() => {
    triggerVoiceGuide(true);
  }, [triggerVoiceGuide]);

  // Putar otomatis ~700ms setelah modal terbuka; stop & reset total saat ditutup/unmount
  useEffect(() => {
    if (!isOpen) return;

    autoplayTimerRef.current = setTimeout(() => {
      autoplayTimerRef.current = null;
      triggerVoiceGuide(false);
    }, AUTOPLAY_DELAY_MS);

    return () => {
      stopVoiceGuide(false);
    };
  }, [isOpen, syllable, triggerVoiceGuide, stopVoiceGuide]);

  const handleRetryClick = useCallback(() => {
    unlockAudio();
    stopVoiceGuide(true);
    onRetry();
  }, [onRetry, stopVoiceGuide]);

  if (!isOpen) return null;

  const cue = SYLLABLE_GUIDE_DATA[syllable].articulationTip;

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 p-4 bg-slate-900/25 backdrop-blur-[2px] animate-in fade-in duration-200 select-none">
      {/* Area Atas: 3D Mulut Mengambang Bebas Tanpa Background */}
      <MouthGuide3D
        syllable={syllable}
        className="w-full max-w-[380px] h-[220px] sm:h-[260px]"
      />

      {/* Area Bawah: Frosted Tactile Card Selaras Homepage */}
      <div className="w-full max-w-[400px] rounded-[28px] bg-white/90 backdrop-blur-md p-5 shadow-[0_18px_40px_rgba(15,23,42,0.18)] border border-white/80">
        {/* Compact Header Row */}
        <div className="flex items-center justify-between gap-3 mb-3.5">
          <div>
            <p className="text-[11px] font-extrabold tracking-wider text-emerald-600 uppercase">
              COBA LAGI
            </p>
            <h3 className="font-[family-name:var(--font-fredoka)] text-xl font-extrabold text-slate-900 leading-tight">
              Ucapkan &ldquo;{syllable}&rdquo;
            </h3>
          </div>

          <span className="rounded-full bg-amber-100/90 px-3 py-1 text-xs font-bold text-amber-800 shrink-0">
            Nyawa Aman
          </span>
        </div>

        {/* Single-Line Tip Box (mirror CARA UCAP homepage) */}
        <div className="rounded-2xl bg-white p-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] border border-slate-100 mb-4">
          <p className="text-[11px] font-extrabold tracking-wider text-emerald-600 uppercase">
            CARA UCAP &ldquo;{syllable}&rdquo;
          </p>
          <p className="mt-1 text-sm font-medium text-slate-700 leading-snug">
            {cue}
          </p>
        </div>

        {/* Two Tactile 3D Buttons Side-by-Side */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleReplayClick}
            className="bg-[#F3F5F4] hover:bg-white text-slate-800 font-bold rounded-2xl py-3 px-4 border-b-4 border-slate-300/80 shadow-sm active:border-b-0 active:translate-y-1 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Volume2
              className={`w-4 h-4 text-emerald-600 ${
                isPlayingVoice ? "animate-pulse" : ""
              }`}
            />
            <span>{isPlayingVoice ? "Memutar..." : "Dengar"}</span>
          </button>

          <button
            type="button"
            onClick={handleRetryClick}
            className="bg-gradient-to-b from-emerald-400 to-teal-500 hover:from-emerald-300 hover:to-teal-400 text-white font-bold rounded-2xl py-3 px-4 border-b-4 border-teal-700 shadow-[0_6px_16px_rgba(16,185,129,0.35)] active:border-b-0 active:translate-y-1 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Coba Lagi</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
