"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import {
  SOUND_PATHS,
  getAudioMuted,
  pauseBgm,
  playClickSfx,
  playGateReachSfx,
  playSoundEffect,
  preloadAllGameSounds,
  setBgmVolume,
  startBgm,
  stopBgm as stopEngineBgm,
  stopSoundEffect,
  stopVoiceClips,
  subscribeAudioMute,
  subscribeAudioUnlock,
  toggleAudioMuted,
  unlockAudio,
} from "@/lib/soundManager";

// Volume lembut agar BGM tidak memicu VAD atau mengganggu mikrofon saat mendengarkan
const BGM_IDLE_VOLUME = 0.2;
const BGM_MIC_LISTENING_VOLUME = 0.13;
const BGM_DUCKED_VOLUME = 0.05;
const SFX_VOLUME = 0.65;

interface UseGameAudioOptions {
  enabled: boolean;
  isDucked: boolean;
  isMicListening?: boolean;
}

/**
 * Mengelola BGM, ducking otomatis saat mikrofon aktif mendengarkan ucapan/panduan,
 * SFX rintangan, dan sinkronisasi mute global melalui soundManager.
 */
export function useGameAudio({
  enabled,
  isDucked,
  isMicListening = false,
}: UseGameAudioOptions) {
  const isMuted = useSyncExternalStore(subscribeAudioMute, getAudioMuted, () => false);

  const isMutedRef = useRef(isMuted);
  const enabledRef = useRef(enabled);
  const isDuckedRef = useRef(isDucked);
  const isMicListeningRef = useRef(isMicListening);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  useEffect(() => {
    isDuckedRef.current = isDucked;
  }, [isDucked]);

  useEffect(() => {
    isMicListeningRef.current = isMicListening;
  }, [isMicListening]);

  const computeBgmVolume = useCallback(() => {
    if (isMutedRef.current) return 0;
    if (isDuckedRef.current) return BGM_DUCKED_VOLUME;
    return isMicListeningRef.current ? BGM_MIC_LISTENING_VOLUME : BGM_IDLE_VOLUME;
  }, []);

  // Preload aset audio & otomatis jalankan BGM begitu interaksi pengguna membuka AudioContext
  useEffect(() => {
    preloadAllGameSounds();

    const unsubscribe = subscribeAudioUnlock(() => {
      if (enabledRef.current && !isMutedRef.current) {
        startBgm(computeBgmVolume());
      }
    });

    return () => {
      unsubscribe();
      stopEngineBgm();
      stopSoundEffect(SOUND_PATHS.FAIL);
      stopSoundEffect(SOUND_PATHS.CLEAR);
      stopVoiceClips();
    };
  }, [computeBgmVolume]);

  // Sinkronkan pemutaran & volume ducking BGM saat state gameplay / mikrofon berubah
  useEffect(() => {
    const targetVolume = isMuted
      ? 0
      : isDucked
        ? BGM_DUCKED_VOLUME
        : isMicListening
          ? BGM_MIC_LISTENING_VOLUME
          : BGM_IDLE_VOLUME;

    setBgmVolume(targetVolume);

    if (enabled && !isMuted) {
      startBgm(targetVolume);
    } else {
      pauseBgm();
    }
  }, [enabled, isDucked, isMicListening, isMuted]);

  const stopBgm = useCallback(() => {
    stopEngineBgm();
  }, []);

  const stopFailSfx = useCallback(() => {
    stopSoundEffect(SOUND_PATHS.FAIL);
  }, []);

  const playGateSfx = useCallback(() => {
    if (isMutedRef.current) return;
    playGateReachSfx();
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
    const nextMuted = toggleAudioMuted();
    if (!nextMuted) {
      playClickSfx();
    }
  }, []);

  const ensureBgmActive = useCallback(() => {
    if (enabledRef.current && !isMutedRef.current) {
      startBgm(computeBgmVolume());
    }
  }, [computeBgmVolume]);

  return {
    isMuted,
    toggleMute,
    stopBgm,
    stopFailSfx,
    playGateSfx,
    playClearSfx,
    playFailSfx,
    playFinishSfx,
    ensureBgmActive,
  };
}
