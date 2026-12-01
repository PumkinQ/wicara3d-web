"use client";

import type { TargetSyllable } from "@/types/gameplay";

export const SOUND_PATHS = {
  BGM: "/sounds/Theme.mp3",
  CLEAR: "/sounds/Berhasil.mp3",
  FAIL: "/sounds/Fail.mp3",
  FINISH: "/sounds/Selesai.mp3",
  VOICE_BU: "/sounds/voice_bu.mp3",
  VOICE_MA: "/sounds/voice_ma.mp3",
  VOICE_PA: "/sounds/voice_pa.mp3",
  VOICE_TI: "/sounds/voice_ti.mp3",
} as const;

export const SYLLABLE_TO_VOICE_PATH: Record<TargetSyllable, string> = {
  BU: SOUND_PATHS.VOICE_BU,
  MA: SOUND_PATHS.VOICE_MA,
  PA: SOUND_PATHS.VOICE_PA,
  TI: SOUND_PATHS.VOICE_TI,
};

const ALL_SOUND_URLS = Object.values(SOUND_PATHS);
const MUTE_STORAGE_KEY = "wicara3d_audio_muted";

let playbackCtx: AudioContext | null = null;
let bgmGainNode: GainNode | null = null;
let bgmSourceNode: AudioBufferSourceNode | null = null;
let synthBgmTimer: ReturnType<typeof setInterval> | null = null;
let synthStepIndex = 0;

let bgmWantPlaying = false;
let bgmTargetVolume = 0.14;
let globalMuted = false;
let muteLoaded = false;

let activeVoiceSource: AudioBufferSourceNode | null = null;
let activeVoiceAudio: HTMLAudioElement | null = null;

let hasPreloaded = false;
let hasUnlockedHtmlPool = false;
let globalListenersAttached = false;

const decodedBuffers = new Map<string, AudioBuffer>();
const failedAudioUrls = new Set<string>();
const decodingPromises = new Map<string, Promise<AudioBuffer | null>>();
const htmlAudioPool = new Map<string, HTMLAudioElement>();
const primingElements = new Set<HTMLAudioElement>();
const activeOneShotHtml = new Map<string, HTMLAudioElement>();
const activeOneShotSources = new Map<string, AudioBufferSourceNode>();

const unlockCallbacks = new Set<() => void>();
const muteListeners = new Set<(muted: boolean) => void>();

function clampVolume(vol: number): number {
  if (!Number.isFinite(vol)) return 0;
  return Math.max(0, Math.min(1, vol));
}

function readPersistedMute(): boolean {
  if (typeof window === "undefined") return false;
  if (!muteLoaded) {
    muteLoaded = true;
    try {
      globalMuted = localStorage.getItem(MUTE_STORAGE_KEY) === "1";
    } catch {
      globalMuted = false;
    }
  }
  return globalMuted;
}

export function getAudioMuted(): boolean {
  return readPersistedMute();
}

export function setAudioMuted(nextMuted: boolean): boolean {
  readPersistedMute();
  globalMuted = nextMuted;
  try {
    localStorage.setItem(MUTE_STORAGE_KEY, nextMuted ? "1" : "0");
  } catch {
    // Abaikan jika storage tidak tersedia
  }

  if (nextMuted) {
    pauseBgm();
    stopVoiceClips();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Abaikan
      }
    }
  } else {
    unlockAudio();
  }

  for (const listener of muteListeners) {
    listener(nextMuted);
  }
  return nextMuted;
}

export function toggleAudioMuted(): boolean {
  return setAudioMuted(!getAudioMuted());
}

export function subscribeAudioMute(listener: (muted: boolean) => void): () => void {
  muteListeners.add(listener);
  return () => {
    muteListeners.delete(listener);
  };
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext ||
    null
  );
}

function ensurePlaybackContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!playbackCtx || playbackCtx.state === "closed") {
    const AudioCtx = getAudioContextConstructor();
    if (!AudioCtx) return null;
    try {
      // AudioContext khusus playback pada sample rate native (terpisah dari mic 16kHz)
      playbackCtx = new AudioCtx();
      bgmGainNode = playbackCtx.createGain();
      bgmGainNode.gain.value = readPersistedMute() ? 0 : bgmTargetVolume;
      bgmGainNode.connect(playbackCtx.destination);
    } catch (err) {
      console.error("[WicaraAudio] Gagal membuat AudioContext pemutaran:", err);
      return null;
    }
  }
  return playbackCtx;
}

function formatMediaError(audio: HTMLAudioElement): string {
  const code = audio.error?.code;
  const msg = audio.error?.message;
  const codeMap: Record<number, string> = {
    1: "MEDIA_ERR_ABORTED",
    2: "MEDIA_ERR_NETWORK",
    3: "MEDIA_ERR_DECODE",
    4: "MEDIA_ERR_SRC_NOT_SUPPORTED",
  };
  const label = code ? (codeMap[code] ?? `MediaError(${code})`) : "UnknownMediaError";
  return msg ? `${label}: ${msg}` : label;
}

function logPlayFailure(label: string, src: string, err: unknown): void {
  const domErr = err as DOMException | undefined;
  const name = domErr?.name ?? "UnknownError";
  const message = domErr?.message ?? String(err);

  if (name === "AbortError") return;
  if (name === "NotAllowedError") {
    console.warn(
      `[WicaraAudio] Autoplay ditahan browser untuk ${label} (${src}) [NotAllowedError]: ${message}`,
    );
    return;
  }
  console.warn(
    `[WicaraAudio] Pemutaran ${label} (${src}) beralih ke synthesizer/fallback [${name}]: ${message}`,
  );
}

function getOrCreateHtmlAudio(src: string, loop = false): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  let audio = htmlAudioPool.get(src);
  if (!audio) {
    audio = new Audio(src);
    audio.preload = "auto";
    audio.loop = loop;
    audio.addEventListener("error", () => {
      failedAudioUrls.add(src);
      console.warn(
        `[WicaraAudio] Gagal memuat berkas ${src} (${formatMediaError(audio!)}), menggunakan fallback synthesizer.`,
      );
    });
    htmlAudioPool.set(src, audio);
  } else {
    audio.loop = loop;
  }
  return audio;
}

async function fetchAndDecodeBuffer(src: string): Promise<AudioBuffer | null> {
  if (decodedBuffers.has(src)) {
    return decodedBuffers.get(src) ?? null;
  }
  if (failedAudioUrls.has(src)) {
    return null;
  }
  const existing = decodingPromises.get(src);
  if (existing) return existing;

  const ctx = ensurePlaybackContext();
  if (!ctx || typeof fetch === "undefined") return null;

  const task = (async (): Promise<AudioBuffer | null> => {
    try {
      const res = await fetch(src, { cache: "force-cache" });
      if (!res.ok) {
        failedAudioUrls.add(src);
        console.warn(
          `[WicaraAudio] HTTP ${res.status} saat memuat ${src}, beralih ke fallback Web Audio.`,
        );
        return null;
      }

      const arrayBuffer = await res.arrayBuffer();
      if (arrayBuffer.byteLength < 512) {
        failedAudioUrls.add(src);
        console.warn(
          `[WicaraAudio] Berkas ${src} hanya ${arrayBuffer.byteLength} bytes (indikasi Git LFS pointer/korup), beralih ke fallback Web Audio.`,
        );
        return null;
      }

      const decoded = await ctx.decodeAudioData(arrayBuffer);
      decodedBuffers.set(src, decoded);
      return decoded;
    } catch (err) {
      failedAudioUrls.add(src);
      console.warn(
        `[WicaraAudio] Gagal decode ${src}, beralih ke fallback Web Audio:`,
        err,
      );
      return null;
    } finally {
      decodingPromises.delete(src);
    }
  })();

  decodingPromises.set(src, task);
  return task;
}

function warmHtmlAudioPool(): void {
  if (hasUnlockedHtmlPool || typeof window === "undefined") return;
  hasUnlockedHtmlPool = true;

  for (const src of ALL_SOUND_URLS) {
    if (failedAudioUrls.has(src)) continue;
    const audio = getOrCreateHtmlAudio(src, src === SOUND_PATHS.BGM);
    if (!audio || !audio.paused || audio.currentTime > 0) continue;

    const prevMuted = audio.muted;
    primingElements.add(audio);
    audio.muted = true;
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === "function") {
      void playPromise
        .then(() => {
          primingElements.delete(audio);
          if (src === SOUND_PATHS.BGM && bgmWantPlaying && !readPersistedMute()) {
            audio.muted = false;
            audio.volume = bgmTargetVolume;
            return;
          }
          audio.pause();
          audio.currentTime = 0;
          audio.muted = prevMuted;
        })
        .catch(() => {
          primingElements.delete(audio);
          audio.muted = prevMuted;
        });
    } else {
      primingElements.delete(audio);
      audio.muted = prevMuted;
    }
  }
}

function attachGlobalGestureUnlock(): void {
  if (globalListenersAttached || typeof window === "undefined") return;
  globalListenersAttached = true;

  const handleGesture = () => {
    unlockAudio();
  };

  window.addEventListener("pointerdown", handleGesture, { passive: true, capture: true });
  window.addEventListener("keydown", handleGesture, { passive: true, capture: true });
  window.addEventListener("touchstart", handleGesture, { passive: true, capture: true });
}

/**
 * Membuka kunci AudioContext & pool HTMLAudio saat interaksi pengguna pertama
 * (klik Mulai Petualangan, kartu suku kata, selesai kalibrasi, atau tombol di /play).
 */
export function unlockAudio(): void {
  if (typeof window === "undefined") return;
  attachGlobalGestureUnlock();
  preloadAllGameSounds();

  const ctx = ensurePlaybackContext();
  if (ctx) {
    if (ctx.state === "suspended") {
      void ctx
        .resume()
        .then(() => {
          for (const cb of unlockCallbacks) cb();
          if (bgmWantPlaying && !readPersistedMute()) {
            startBgm(bgmTargetVolume);
          }
        })
        .catch((err) => {
          console.warn("[WicaraAudio] Gagal resume AudioContext:", err);
        });
    }

    try {
      const silentBuffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      const silentSource = ctx.createBufferSource();
      silentSource.buffer = silentBuffer;
      silentSource.connect(ctx.destination);
      silentSource.start(0);
    } catch {
      // Abaikan
    }
  }

  warmHtmlAudioPool();

  for (const cb of unlockCallbacks) {
    cb();
  }
  if (bgmWantPlaying && !readPersistedMute()) {
    startBgm(bgmTargetVolume);
  }
}

export function subscribeAudioUnlock(cb: () => void): () => void {
  attachGlobalGestureUnlock();
  unlockCallbacks.add(cb);
  return () => {
    unlockCallbacks.delete(cb);
  };
}

export function preloadAllGameSounds(): void {
  if (typeof window === "undefined") return;
  attachGlobalGestureUnlock();
  if (!hasPreloaded) {
    hasPreloaded = true;
    for (const src of ALL_SOUND_URLS) {
      getOrCreateHtmlAudio(src, src === SOUND_PATHS.BGM);
    }
  }
  for (const src of ALL_SOUND_URLS) {
    if (!decodedBuffers.has(src) && !failedAudioUrls.has(src)) {
      void fetchAndDecodeBuffer(src);
    }
  }
}

// =====================================================================
// Web Audio API Procedural Synthesizer (UI Click, Gate Chime & Fallback)
// =====================================================================

function scheduleTone(
  ctx: AudioContext,
  dest: AudioNode,
  opts: {
    freq: number;
    endFreq?: number;
    startTime: number;
    duration: number;
    volume: number;
    type?: OscillatorType;
  },
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = opts.type ?? "sine";
  osc.frequency.setValueAtTime(opts.freq, opts.startTime);
  if (opts.endFreq !== undefined && opts.endFreq !== opts.freq) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(40, opts.endFreq),
      opts.startTime + opts.duration,
    );
  }

  gain.gain.setValueAtTime(0.0001, opts.startTime);
  gain.gain.linearRampToValueAtTime(
    Math.max(0.0001, opts.volume),
    opts.startTime + Math.min(0.02, opts.duration * 0.25),
  );
  gain.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

  osc.connect(gain);
  gain.connect(dest);
  osc.start(opts.startTime);
  osc.stop(opts.startTime + opts.duration + 0.02);
}

// Melodi pentatonis ceria C major yang lembut dan ramah anak untuk BGM fallback
const SYNTH_BGM_NOTES = [
  523.25, 659.25, 783.99, 659.25,
  587.33, 659.25, 523.25, 392.0,
  440.0, 523.25, 659.25, 523.25,
  587.33, 523.25, 440.0, 392.0,
];

function stopSynthBgm(): void {
  if (synthBgmTimer) {
    clearInterval(synthBgmTimer);
    synthBgmTimer = null;
  }
}

function startSynthBgm(): void {
  if (synthBgmTimer) return;
  const ctx = ensurePlaybackContext();
  if (!ctx || !bgmGainNode || ctx.state !== "running") return;

  const playNextStep = () => {
    if (!bgmWantPlaying || readPersistedMute() || !playbackCtx || !bgmGainNode) {
      stopSynthBgm();
      return;
    }
    if (playbackCtx.state !== "running") return;

    const now = playbackCtx.currentTime;
    const freq = SYNTH_BGM_NOTES[synthStepIndex % SYNTH_BGM_NOTES.length];
    synthStepIndex += 1;

    scheduleTone(playbackCtx, bgmGainNode, {
      freq,
      startTime: now + 0.01,
      duration: 0.42,
      volume: 0.35,
      type: "triangle",
    });

    if (synthStepIndex % 4 === 1) {
      // Nada bass lembut di ketukan pertama setiap birama
      scheduleTone(playbackCtx, bgmGainNode, {
        freq: freq * 0.5,
        startTime: now + 0.01,
        duration: 0.65,
        volume: 0.2,
        type: "sine",
      });
    }
  };

  playNextStep();
  synthBgmTimer = setInterval(playNextStep, 520);
}

function playSynthSfx(kind: "click" | "gate" | "clear" | "fail" | "finish", volume = 0.5): void {
  if (readPersistedMute()) return;
  const ctx = ensurePlaybackContext();
  if (!ctx || ctx.state !== "running") return;

  const now = ctx.currentTime;
  const safeVol = clampVolume(volume);

  if (kind === "click") {
    scheduleTone(ctx, ctx.destination, {
      freq: 560,
      endFreq: 840,
      startTime: now,
      duration: 0.06,
      volume: safeVol * 0.22,
      type: "sine",
    });
    return;
  }

  if (kind === "gate") {
    scheduleTone(ctx, ctx.destination, {
      freq: 659.25,
      startTime: now,
      duration: 0.14,
      volume: safeVol * 0.24,
      type: "sine",
    });
    scheduleTone(ctx, ctx.destination, {
      freq: 880,
      startTime: now + 0.09,
      duration: 0.2,
      volume: safeVol * 0.24,
      type: "sine",
    });
    return;
  }

  if (kind === "clear") {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      scheduleTone(ctx, ctx.destination, {
        freq,
        startTime: now + i * 0.065,
        duration: 0.22,
        volume: safeVol * 0.28,
        type: "triangle",
      });
    });
    return;
  }

  if (kind === "fail") {
    scheduleTone(ctx, ctx.destination, {
      freq: 349.23,
      endFreq: 311.13,
      startTime: now,
      duration: 0.16,
      volume: safeVol * 0.26,
      type: "triangle",
    });
    scheduleTone(ctx, ctx.destination, {
      freq: 293.66,
      endFreq: 246.94,
      startTime: now + 0.14,
      duration: 0.24,
      volume: safeVol * 0.24,
      type: "triangle",
    });
    return;
  }

  if (kind === "finish") {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      scheduleTone(ctx, ctx.destination, {
        freq,
        startTime: now + i * 0.1,
        duration: i === 3 ? 0.5 : 0.2,
        volume: safeVol * 0.3,
        type: "triangle",
      });
    });
  }
}

export function playClickSfx(): void {
  if (typeof window === "undefined" || readPersistedMute()) return;
  unlockAudio();
  playSynthSfx("click", 0.45);
}

export function playGateReachSfx(): void {
  if (typeof window === "undefined" || readPersistedMute()) return;
  playSynthSfx("gate", 0.55);
}

// =====================================================================
// BGM Playback & Ducking
// =====================================================================

function stopWebAudioBgm(): void {
  if (bgmSourceNode) {
    try {
      bgmSourceNode.onended = null;
      bgmSourceNode.stop();
      bgmSourceNode.disconnect();
    } catch {
      // Abaikan
    }
    bgmSourceNode = null;
  }
  stopSynthBgm();
}

function startWebAudioBgm(buffer: AudioBuffer, volume: number): boolean {
  const ctx = ensurePlaybackContext();
  if (!ctx || !bgmGainNode || ctx.state !== "running") return false;

  const htmlBgm = getOrCreateHtmlAudio(SOUND_PATHS.BGM, true);
  if (htmlBgm && !htmlBgm.paused && !primingElements.has(htmlBgm)) {
    htmlBgm.volume = clampVolume(volume);
    return true;
  }

  stopSynthBgm();
  bgmGainNode.gain.setValueAtTime(clampVolume(volume), ctx.currentTime);
  if (bgmSourceNode) return true;

  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.connect(bgmGainNode);
  source.start(0);
  bgmSourceNode = source;
  return true;
}

export function startBgm(volume = 0.14): void {
  if (typeof window === "undefined") return;
  attachGlobalGestureUnlock();
  preloadAllGameSounds();

  bgmWantPlaying = true;
  bgmTargetVolume = clampVolume(volume);
  if (readPersistedMute()) return;

  const ctx = ensurePlaybackContext();
  if (ctx && ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }

  const buffer = decodedBuffers.get(SOUND_PATHS.BGM);
  if (buffer && startWebAudioBgm(buffer, bgmTargetVolume)) {
    return;
  }

  if (failedAudioUrls.has(SOUND_PATHS.BGM)) {
    startSynthBgm();
    return;
  }

  // Jika AudioContext sudah running sambil buffer masih di-fetch/decode,
  // coba HTMLAudio hanya bila AudioContext siap (hindari NotAllowedError spam)
  if (ctx?.state === "running") {
    const htmlBgm = getOrCreateHtmlAudio(SOUND_PATHS.BGM, true);
    if (htmlBgm && htmlBgm.paused) {
      htmlBgm.muted = false;
      htmlBgm.volume = bgmTargetVolume;
      void htmlBgm.play().catch((err) => {
        logPlayFailure("BGM", SOUND_PATHS.BGM, err);
        startSynthBgm();
      });
    }
  }

  void fetchAndDecodeBuffer(SOUND_PATHS.BGM).then((loaded) => {
    if (!bgmWantPlaying || readPersistedMute()) return;
    if (loaded) {
      startWebAudioBgm(loaded, bgmTargetVolume);
    } else {
      startSynthBgm();
    }
  });
}

export function setBgmVolume(volume: number): void {
  bgmTargetVolume = clampVolume(volume);
  const applied = readPersistedMute() ? 0 : bgmTargetVolume;

  if (playbackCtx && bgmGainNode) {
    bgmGainNode.gain.setTargetAtTime(applied, playbackCtx.currentTime, 0.05);
  }

  const htmlBgm = htmlAudioPool.get(SOUND_PATHS.BGM);
  if (htmlBgm) {
    htmlBgm.volume = applied;
  }
}

export function pauseBgm(): void {
  bgmWantPlaying = false;
  stopWebAudioBgm();

  const htmlBgm = htmlAudioPool.get(SOUND_PATHS.BGM);
  if (htmlBgm && !htmlBgm.paused) {
    htmlBgm.pause();
  }
}

export function stopBgm(): void {
  bgmWantPlaying = false;
  stopWebAudioBgm();

  const htmlBgm = htmlAudioPool.get(SOUND_PATHS.BGM);
  if (htmlBgm) {
    htmlBgm.pause();
    htmlBgm.currentTime = 0;
  }
}

// =====================================================================
// One-Shot SFX (Clear, Fail, Finish) dengan Synthesizer Fallback
// =====================================================================

function inferSynthKind(src: string): "clear" | "fail" | "finish" {
  if (src === SOUND_PATHS.FAIL) return "fail";
  if (src === SOUND_PATHS.FINISH) return "finish";
  return "clear";
}

export function stopSoundEffect(src: string): void {
  const activeSource = activeOneShotSources.get(src);
  if (activeSource) {
    try {
      activeSource.onended = null;
      activeSource.stop();
      activeSource.disconnect();
    } catch {
      // Abaikan
    }
    activeOneShotSources.delete(src);
  }

  const htmlEl = activeOneShotHtml.get(src) ?? htmlAudioPool.get(src);
  if (htmlEl) {
    htmlEl.pause();
    htmlEl.currentTime = 0;
  }
}

export async function playSoundEffect(src: string, volume = 0.65): Promise<boolean> {
  if (typeof window === "undefined" || readPersistedMute()) return false;
  const safeVol = clampVolume(volume);
  if (safeVol <= 0) return false;

  stopSoundEffect(src);

  const ctx = ensurePlaybackContext();
  if (ctx && ctx.state === "suspended") {
    try {
      await ctx.resume();
    } catch {
      // Lanjutkan
    }
  }

  const buffer = decodedBuffers.get(src);
  if (ctx && ctx.state === "running" && buffer) {
    try {
      const gain = ctx.createGain();
      gain.gain.value = safeVol;
      gain.connect(ctx.destination);

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(gain);
      source.onended = () => {
        if (activeOneShotSources.get(src) === source) {
          activeOneShotSources.delete(src);
        }
        try {
          source.disconnect();
          gain.disconnect();
        } catch {
          // Abaikan
        }
      };
      activeOneShotSources.set(src, source);
      source.start(0);
      return true;
    } catch (err) {
      logPlayFailure("SFX (WebAudio)", src, err);
    }
  }

  if (failedAudioUrls.has(src)) {
    playSynthSfx(inferSynthKind(src), safeVol);
    return true;
  }

  const htmlEl = getOrCreateHtmlAudio(src, false);
  if (htmlEl) {
    try {
      htmlEl.muted = false;
      htmlEl.volume = safeVol;
      htmlEl.currentTime = 0;
      activeOneShotHtml.set(src, htmlEl);
      await htmlEl.play();
      return true;
    } catch (err) {
      logPlayFailure("SFX", src, err);
    }
  }

  playSynthSfx(inferSynthKind(src), safeVol);
  return true;
}

// =====================================================================
// Syllable Pronunciation Guides (/sounds/voice_*.mp3 + id-ID SpeechSynthesis)
// =====================================================================

export function stopVoiceClips(): void {
  if (activeVoiceSource) {
    try {
      activeVoiceSource.onended = null;
      activeVoiceSource.stop();
      activeVoiceSource.disconnect();
    } catch {
      // Abaikan
    }
    activeVoiceSource = null;
  }

  if (activeVoiceAudio) {
    activeVoiceAudio.onended = null;
    activeVoiceAudio.onerror = null;
    activeVoiceAudio.pause();
    activeVoiceAudio.currentTime = 0;
    activeVoiceAudio = null;
  }

  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Abaikan
    }
  }
}

export function speakIndonesianSyllable(
  syllable: TargetSyllable,
  options?: {
    onStarted?: () => void;
    onEnded?: () => void;
    onError?: (err: unknown) => void;
  },
): boolean {
  if (
    typeof window === "undefined" ||
    readPersistedMute() ||
    !("speechSynthesis" in window)
  ) {
    options?.onEnded?.();
    return false;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(syllable.toLowerCase());
    utterance.lang = "id-ID";
    utterance.rate = 0.85;
    utterance.pitch = 1.05;

    const voices = window.speechSynthesis.getVoices();
    const idVoice = voices.find((v) => v.lang.toLowerCase().startsWith("id"));
    if (idVoice) {
      utterance.voice = idVoice;
    }

    utterance.onstart = () => options?.onStarted?.();
    utterance.onend = () => options?.onEnded?.();
    utterance.onerror = (event) => {
      console.warn(
        `[WicaraAudio] Fallback speechSynthesis gagal untuk "${syllable}":`,
        event.error,
      );
      options?.onError?.(new Error(event.error));
      options?.onEnded?.();
    };

    window.speechSynthesis.speak(utterance);
    return true;
  } catch (err) {
    console.warn(`[WicaraAudio] Gagal memicu speechSynthesis untuk "${syllable}":`, err);
    options?.onError?.(err);
    options?.onEnded?.();
    return false;
  }
}

export async function playSyllableGuide(
  syllable: TargetSyllable,
  options?: {
    volume?: number;
    onStarted?: () => void;
    onEnded?: () => void;
  },
): Promise<boolean> {
  if (typeof window === "undefined" || readPersistedMute()) {
    options?.onEnded?.();
    return false;
  }

  stopVoiceClips();

  const src = SYLLABLE_TO_VOICE_PATH[syllable];
  const safeVol = clampVolume(options?.volume ?? 1.0);
  const ctx = ensurePlaybackContext();
  if (ctx && ctx.state === "suspended") {
    try {
      await ctx.resume();
    } catch {
      // Tetap lanjut ke fallback
    }
  }

  const buffer = decodedBuffers.get(src) ?? (await fetchAndDecodeBuffer(src));
  if (ctx && ctx.state === "running" && buffer) {
    try {
      const gain = ctx.createGain();
      gain.gain.value = safeVol;
      gain.connect(ctx.destination);

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(gain);
      source.onended = () => {
        if (activeVoiceSource === source) {
          activeVoiceSource = null;
          options?.onEnded?.();
        }
        try {
          source.disconnect();
          gain.disconnect();
        } catch {
          // Abaikan
        }
      };

      activeVoiceSource = source;
      source.start(0);
      options?.onStarted?.();
      return true;
    } catch (err) {
      logPlayFailure("VoiceGuide (WebAudio)", src, err);
    }
  }

  if (!failedAudioUrls.has(src)) {
    const audio = getOrCreateHtmlAudio(src, false);
    if (audio) {
      audio.muted = false;
      audio.volume = safeVol;
      audio.currentTime = 0;
      activeVoiceAudio = audio;

      audio.onended = () => {
        if (activeVoiceAudio === audio) {
          activeVoiceAudio = null;
          options?.onEnded?.();
        }
      };

      try {
        await audio.play();
        if (activeVoiceAudio === audio) {
          options?.onStarted?.();
        }
        return true;
      } catch (err) {
        const domErr = err as DOMException | undefined;
        if (activeVoiceAudio === audio) {
          activeVoiceAudio = null;
        }
        if (domErr?.name === "AbortError") {
          return false;
        }
        logPlayFailure("VoiceGuide", src, err);
      }
    }
  }

  return speakIndonesianSyllable(syllable, {
    onStarted: options?.onStarted,
    onEnded: options?.onEnded,
  });
}
