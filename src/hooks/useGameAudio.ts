"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  SOUND_PATHS,
  pauseBgm,
  playSoundEffect,
  preloadAllGameSounds,
  setBgmVolume,
  startBgm,
  stopBgm as stopEngineBgm,
  stopSoundEffect,
  stopVoiceClips,
  subscribeAudioUnlock,
  unlockAudio,
} from "@/lib/sound/soundEngine";

const BGM_NORMAL_VOLUME = 0.25;
const BGM_DUCKED_VOLUME = 0.08;
const SFX_VOLUME = 0.65;

interface UseGameAudioOptions {
  enabled: boolean;
  isDucked: boolean;
  micReady?: boolean;
}

/**
 * Mengelola BGM (/sounds/Theme.mp3), SFX berhasil (/sounds/Berhasil.mp3),
 * SFX gagal (/sounds/Fail.mp3), dan SFX selesai (/sounds/Selesai.mp3)
 * melalui Web Audio AudioContext ter-unlock + HTMLAudio fallback,
 * termasuk ducking BGM otomatis saat MouthGuideModal terbuka.
 */
export function useGameAudio({
  enabled,
  isDucked,
  micReady = true,
}: UseGameAudioOptions) {
  const [isMuted, setIsMuted] = useState(false);

  const isMutedRef = useRef(isMuted);
  const enabledRef = useRef(enabled);
  const isDuckedRef = useRef(isDucked);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  useEffect(() => {
    isDuckedRef.current = isDucked;
  }, [isDucked]);

  // Preload aset audio & pastikan BGM otomatis jalan saat interaksi pengguna membuka kunci autoplay
  useEffect(() => {
    preloadAllGameSounds();

    const unsubscribe = subscribeAudioUnlock(() => {
      if (enabledRef.current && !isMutedRef.current) {
        const targetVolume = isDuckedRef.current
          ? BGM_DUCKED_VOLUME
          : BGM_NORMAL_VOLUME;
        startBgm(targetVolume);
      }
    });

    return () => {
      unsubscribe();
      stopEngineBgm();
      stopSoundEffect(SOUND_PATHS.FAIL);
      stopSoundEffect(SOUND_PATHS.CLEAR);
      stopVoiceClips();
    };
  }, []);

  // Kontrol pemutaran, ducking BGM, & verifikasi ulang setelah stream mikrofon siap
  useEffect(() => {
    const targetVolume = isMuted
      ? 0
      : isDucked
        ? BGM_DUCKED_VOLUME
        : BGM_NORMAL_VOLUME;

    setBgmVolume(targetVolume);

    if (enabled && !isMuted) {
      startBgm(targetVolume);
    } else {
      pauseBgm();
    }
  }, [enabled, isDucked, isMuted, micReady]);

  const stopBgm = useCallback(() => {
    stopEngineBgm();
  }, []);

  const stopFailSfx = useCallback(() => {
    stopSoundEffect(SOUND_PATHS.FAIL);
  }, []);

  const playClearSfx = useCallback(() => {
    if (isMutedRef.current) return;
    void playSoundEffect(SOUND_PATHS.CLEAR, SFX_VOLUME);
  }, []);

  const playFailSfx = useCallback((volume = 0.5) => {
    if (isMutedRef.current) return;
    void playSoundEffect(SOUND_PATHS.FAIL, volume);
  }, []);

  const playFinishSfx = useCallback(() => {
    stopEngineBgm();
    stopSoundEffect(SOUND_PATHS.FAIL);
    if (isMutedRef.current) return;
    void playSoundEffect(SOUND_PATHS.FINISH, SFX_VOLUME);
  }, []);

  const toggleMute = useCallback(() => {
    unlockAudio();
    setIsMuted((prev) => !prev);
  }, []);

  const ensureBgmActive = useCallback(() => {
    if (enabledRef.current && !isMutedRef.current) {
      const targetVolume = isDuckedRef.current
        ? BGM_DUCKED_VOLUME
        : BGM_NORMAL_VOLUME;
      startBgm(targetVolume);
    }
  }, []);

  return {
    isMuted,
    toggleMute,
    stopBgm,
    stopFailSfx,
    playClearSfx,
    playFailSfx,
    playFinishSfx,
    ensureBgmActive,
  };
}
