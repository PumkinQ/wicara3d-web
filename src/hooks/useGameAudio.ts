"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const BGM_PATH = "/sounds/Theme.mp3";
const CLEAR_SFX_PATH = "/sounds/Berhasil.mp3";
const FAIL_SFX_PATH = "/sounds/Fail.mp3";
const FINISH_SFX_PATH = "/sounds/Selesai.mp3";

const BGM_NORMAL_VOLUME = 0.25;
const BGM_DUCKED_VOLUME = 0.08;
const SFX_VOLUME = 0.65;

interface UseGameAudioOptions {
  enabled: boolean;
  isDucked: boolean;
}

/**
 * Mengelola BGM (/sounds/Theme.mp3), SFX berhasil (/sounds/Berhasil.mp3),
 * SFX gagal (/sounds/Fail.mp3), dan SFX selesai (/sounds/Selesai.mp3)
 * beserta ducking BGM otomatis saat MouthGuideModal terbuka.
 */
export function useGameAudio({ enabled, isDucked }: UseGameAudioOptions) {
  const [isMuted, setIsMuted] = useState(false);

  const bgmRef = useRef<HTMLAudioElement | null>(null);
  const clearSfxRef = useRef<HTMLAudioElement | null>(null);
  const failSfxRef = useRef<HTMLAudioElement | null>(null);
  const finishSfxRef = useRef<HTMLAudioElement | null>(null);

  const isMutedRef = useRef(isMuted);
  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  // Inisialisasi elemen Audio client-side dan cleanup penuh saat unmount
  useEffect(() => {
    if (typeof window === "undefined") return;

    const bgm = new Audio(BGM_PATH);
    bgm.loop = true;
    bgm.volume = BGM_NORMAL_VOLUME;
    bgm.preload = "auto";
    bgmRef.current = bgm;

    const clearSfx = new Audio(CLEAR_SFX_PATH);
    clearSfx.volume = SFX_VOLUME;
    clearSfx.preload = "auto";
    clearSfxRef.current = clearSfx;

    const failSfx = new Audio(FAIL_SFX_PATH);
    failSfx.volume = 0.5;
    failSfx.preload = "auto";
    failSfxRef.current = failSfx;

    const finishSfx = new Audio(FINISH_SFX_PATH);
    finishSfx.volume = SFX_VOLUME;
    finishSfx.preload = "auto";
    finishSfxRef.current = finishSfx;

    return () => {
      bgm.pause();
      bgm.currentTime = 0;
      bgmRef.current = null;

      clearSfx.pause();
      clearSfx.currentTime = 0;
      clearSfxRef.current = null;

      failSfx.pause();
      failSfx.currentTime = 0;
      failSfxRef.current = null;
    };
  }, []);

  // Kontrol pemutaran & volume ducking BGM
  useEffect(() => {
    const bgm = bgmRef.current;
    if (!bgm) return;

    const targetVolume = isMuted
      ? 0
      : isDucked
        ? BGM_DUCKED_VOLUME
        : BGM_NORMAL_VOLUME;
    bgm.volume = targetVolume;

    let unlockCleanup: (() => void) | null = null;

    if (enabled && !isMuted) {
      if (bgm.paused) {
        void bgm.play().catch(() => {
          // Jika browser menahan autoplay sebelum gesture, putar saat interaksi pertama
          const resume = () => {
            if (bgmRef.current && !isMutedRef.current) {
              void bgmRef.current.play().catch(() => {});
            }
            window.removeEventListener("pointerdown", resume);
            window.removeEventListener("keydown", resume);
          };
          window.addEventListener("pointerdown", resume, { once: true });
          window.addEventListener("keydown", resume, { once: true });
          unlockCleanup = () => {
            window.removeEventListener("pointerdown", resume);
            window.removeEventListener("keydown", resume);
          };
        });
      }
    } else if (!bgm.paused) {
      bgm.pause();
    }

    return () => {
      unlockCleanup?.();
    };
  }, [enabled, isDucked, isMuted]);

  const stopBgm = useCallback(() => {
    const bgm = bgmRef.current;
    if (bgm) {
      bgm.pause();
      bgm.currentTime = 0;
    }
  }, []);

  const stopFailSfx = useCallback(() => {
    const sfx = failSfxRef.current;
    if (sfx) {
      sfx.pause();
      sfx.currentTime = 0;
    }
  }, []);

  const playClearSfx = useCallback(() => {
    if (isMutedRef.current) return;
    const sfx = clearSfxRef.current;
    if (!sfx) return;
    try {
      sfx.currentTime = 0;
      void sfx.play().catch(() => {});
    } catch {
      // Abaikan kegagalan autoplay
    }
  }, []);

  const playFailSfx = useCallback((volume = 0.5) => {
    if (isMutedRef.current) return;
    const sfx = failSfxRef.current;
    if (!sfx) return;
    try {
      sfx.pause();
      sfx.currentTime = 0;
      sfx.volume = Math.max(0, Math.min(1, volume));
      void sfx.play().catch(() => {});
    } catch {
      // Abaikan kegagalan autoplay
    }
  }, []);

  const playFinishSfx = useCallback(() => {
    stopBgm();
    stopFailSfx();
    if (isMutedRef.current) return;
    const sfx = finishSfxRef.current;
    if (!sfx) return;
    try {
      sfx.currentTime = 0;
      void sfx.play().catch(() => {});
    } catch {
      // Abaikan kegagalan autoplay
    }
  }, [stopBgm, stopFailSfx]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  return {
    isMuted,
    toggleMute,
    stopBgm,
    stopFailSfx,
    playClearSfx,
    playFailSfx,
    playFinishSfx,
  };
}
