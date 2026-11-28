"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { MouthGuide3D } from "@/components/3d/MouthGuide3D";
import {
  SYLLABLE_GUIDE_DATA,
  VOICE_GUIDE_PATHS,
  type TargetSyllable,
} from "@/types/gameplay";
import { AlertCircle, RotateCcw, Sparkles, Volume2 } from "lucide-react";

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

  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const autoplayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isOpenRef = useRef(isOpen);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  const stopVoiceGuide = useCallback((resetState = true) => {
    if (autoplayTimerRef.current) {
      clearTimeout(autoplayTimerRef.current);
      autoplayTimerRef.current = null;
    }

    const audio = voiceAudioRef.current;
    if (audio) {
      voiceAudioRef.current = null;
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      audio.currentTime = 0;
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Abaikan error speechSynthesis saat cleanup
      }
    }

    // Hentikan juga Fail.mp3 jika masih berbunyi saat diputar ulang / modal ditutup
    onStopFailSfx?.();

    if (resetState) {
      setIsPlayingVoice(false);
    }
  }, [onStopFailSfx]);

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
      utterance.onerror = () => setIsPlayingVoice(false);
      window.speechSynthesis.speak(utterance);
    } catch {
      setIsPlayingVoice(false);
    }
  }, []);

  const playVoiceGuide = useCallback(() => {
    if (!isOpenRef.current || typeof window === "undefined") return;

    stopVoiceGuide(false);

    const src = VOICE_GUIDE_PATHS[syllable];
    const audio = new Audio(src);
    audio.volume = 1.0;
    voiceAudioRef.current = audio;

    audio.onended = () => {
      if (voiceAudioRef.current === audio) {
        setIsPlayingVoice(false);
      }
    };

    audio.onerror = () => {
      if (voiceAudioRef.current === audio && isOpenRef.current) {
        voiceAudioRef.current = null;
        speakFallback(syllable);
      }
    };

    void audio
      .play()
      .then(() => {
        if (voiceAudioRef.current === audio && isOpenRef.current) {
          setIsPlayingVoice(true);
        }
      })
      .catch((err: unknown) => {
        const domErr = err as DOMException | undefined;
        // Jangan fallback bila pemutaran dibatalkan karena modal ditutup/diganti
        if (
          domErr?.name === "AbortError" ||
          voiceAudioRef.current !== audio ||
          !isOpenRef.current
        ) {
          return;
        }
        voiceAudioRef.current = null;
        speakFallback(syllable);
      });
  }, [speakFallback, stopVoiceGuide, syllable]);

  // Putar otomatis ~300ms setelah modal terbuka; stop & reset total saat ditutup/unmount
  useEffect(() => {
    if (!isOpen) return;

    autoplayTimerRef.current = setTimeout(() => {
      autoplayTimerRef.current = null;
      playVoiceGuide();
    }, AUTOPLAY_DELAY_MS);

    return () => {
      stopVoiceGuide(false);
    };
  }, [isOpen, syllable, playVoiceGuide, stopVoiceGuide]);

  const handleRetryClick = useCallback(() => {
    stopVoiceGuide(true);
    onRetry();
  }, [onRetry, stopVoiceGuide]);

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
            <span>Panduan Posisi Bibir &amp; Lidah ({info.label})</span>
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

        {/* Tombol Dengar Contoh & Siap, Coba Lagi! */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={playVoiceGuide}
            className={`w-full py-2.5 px-4 rounded-xl font-black text-sm shadow-md transition-all flex items-center justify-center gap-2 border-2 active:scale-95 ${
              isPlayingVoice
                ? "bg-sky-500 text-white border-sky-300 shadow-sky-400/40"
                : "bg-sky-100 hover:bg-sky-200 text-sky-900 border-sky-300"
            }`}
          >
            <Volume2
              className={`w-4 h-4 ${isPlayingVoice ? "animate-pulse" : ""}`}
            />
            <span>{isPlayingVoice ? "Memutar Suara..." : "Dengar Contoh"}</span>
          </button>

          <button
            type="button"
            onClick={handleRetryClick}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600 text-sky-950 font-black text-sm shadow-md shadow-amber-400/30 hover:brightness-105 active:scale-95 transition-all flex items-center justify-center gap-2 border border-amber-400"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Siap, Coba Lagi!</span>
          </button>
        </div>
      </div>
    </div>
  );
}
