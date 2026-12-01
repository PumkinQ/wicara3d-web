"use client";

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

const ALL_SOUND_URLS = Object.values(SOUND_PATHS);

let playbackCtx: AudioContext | null = null;
let bgmGainNode: GainNode | null = null;
let bgmSourceNode: AudioBufferSourceNode | null = null;
let bgmWantPlaying = false;
let bgmTargetVolume = 0.25;

let activeVoiceSource: AudioBufferSourceNode | null = null;
let activeVoiceAudio: HTMLAudioElement | null = null;

let hasPreloaded = false;
let hasUnlockedHtmlPool = false;
let globalListenersAttached = false;

const decodedBuffers = new Map<string, AudioBuffer>();
const decodingPromises = new Map<string, Promise<AudioBuffer | null>>();
const htmlAudioPool = new Map<string, HTMLAudioElement>();
const primingElements = new Set<HTMLAudioElement>();
const activeOneShotHtml = new Map<string, HTMLAudioElement>();
const activeOneShotSources = new Map<string, AudioBufferSourceNode>();
const unlockCallbacks = new Set<() => void>();

function clampVolume(vol: number): number {
  if (!Number.isFinite(vol)) return 0;
  return Math.max(0, Math.min(1, vol));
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
      // Dedicated default-sample-rate AudioContext isolated from 16kHz mic capture
      playbackCtx = new AudioCtx();
      bgmGainNode = playbackCtx.createGain();
      bgmGainNode.gain.value = bgmTargetVolume;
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
    2: "MEDIA_ERR_NETWORK (periksa status HTTP / 404)",
    3: "MEDIA_ERR_DECODE (berkas rusak atau bukan audio valid)",
    4: "MEDIA_ERR_SRC_NOT_SUPPORTED (format tidak didukung / 404 / pointer LFS)",
  };
  const label = code ? (codeMap[code] ?? `MediaError(${code})`) : "UnknownMediaError";
  return msg ? `${label}: ${msg}` : label;
}

function logPlayFailure(label: string, src: string, err: unknown): void {
  const domErr = err as DOMException | undefined;
  const name = domErr?.name ?? "UnknownError";
  const message = domErr?.message ?? String(err);

  if (name === "AbortError") {
    return;
  }
  if (name === "NotAllowedError") {
    console.warn(
      `[WicaraAudio] Browser menahan autoplay ${label} (${src}) [NotAllowedError]: ${message}. Audio akan otomatis aktif saat interaksi pengguna berikutnya.`,
    );
    return;
  }
  if (name === "NotSupportedError") {
    console.error(
      `[WicaraAudio] Format audio ${label} (${src}) tidak didukung atau gagal dimuat [NotSupportedError]: ${message}`,
    );
    return;
  }
  console.error(`[WicaraAudio] Gagal memutar ${label} (${src}) [${name}]: ${message}`);
}

function getOrCreateHtmlAudio(src: string, loop = false): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  let audio = htmlAudioPool.get(src);
  if (!audio) {
    audio = new Audio(src);
    audio.preload = "auto";
    audio.loop = loop;
    audio.addEventListener("error", () => {
      console.error(
        `[WicaraAudio] Gagal memuat berkas audio ${src}: ${formatMediaError(audio!)}`,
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
  const existing = decodingPromises.get(src);
  if (existing) return existing;

  const ctx = ensurePlaybackContext();
  if (!ctx || typeof fetch === "undefined") return null;

  const task = (async (): Promise<AudioBuffer | null> => {
    try {
      const res = await fetch(src, { cache: "force-cache" });
      if (!res.ok) {
        console.error(
          `[WicaraAudio] Gagal mengunduh ${src}: HTTP ${res.status} ${res.statusText}`,
        );
        return null;
      }

      const arrayBuffer = await res.arrayBuffer();
      if (arrayBuffer.byteLength < 512) {
        const preview = new TextDecoder().decode(arrayBuffer.slice(0, 80));
        console.error(
          `[WicaraAudio] Berkas audio ${src} terlalu kecil (${arrayBuffer.byteLength} bytes). Kemungkinan Git LFS pointer belum di-pull atau berkas korup. Preview: ${preview}`,
        );
        return null;
      }

      const decoded = await ctx.decodeAudioData(arrayBuffer);
      decodedBuffers.set(src, decoded);
      return decoded;
    } catch (err) {
      const domErr = err as DOMException | undefined;
      console.error(
        `[WicaraAudio] Gagal decode audio ${src} [${domErr?.name ?? "DecodeError"}]:`,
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
    const audio = getOrCreateHtmlAudio(src, src === SOUND_PATHS.BGM);
    if (!audio || !audio.paused || audio.currentTime > 0) continue;

    // Prime element silently during direct user gesture for Safari / mobile browsers
    const prevMuted = audio.muted;
    primingElements.add(audio);
    audio.muted = true;
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === "function") {
      void playPromise
        .then(() => {
          primingElements.delete(audio);
          if (src === SOUND_PATHS.BGM && bgmWantPlaying) {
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

  const handleFirstGesture = () => {
    unlockAudio();
  };

  window.addEventListener("pointerdown", handleFirstGesture, { passive: true, capture: true });
  window.addEventListener("keydown", handleFirstGesture, { passive: true, capture: true });
  window.addEventListener("touchstart", handleFirstGesture, { passive: true, capture: true });
}

/**
 * Memastikan AudioContext aktif dan pool HTMLAudio dibuka di dalam event interaksi pengguna
 * (mis. klik Mulai Petualangan, selesai kalibrasi, atau tap di /play).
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
          if (bgmWantPlaying) {
            startBgm(bgmTargetVolume);
          }
        })
        .catch((err) => {
          console.warn("[WicaraAudio] Gagal resume AudioContext:", err);
        });
    }

    try {
      // Mainkan buffer hening 1-sample untuk mengaktifkan output audio hardware (iOS/Safari)
      const silentBuffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      const silentSource = ctx.createBufferSource();
      silentSource.buffer = silentBuffer;
      silentSource.connect(ctx.destination);
      silentSource.start(0);
    } catch {
      // Abaikan jika context belum siap
    }
  }

  warmHtmlAudioPool();

  for (const cb of unlockCallbacks) {
    cb();
  }
  if (bgmWantPlaying) {
    startBgm(bgmTargetVolume);
  }
}

export function isAudioContextRunning(): boolean {
  return Boolean(playbackCtx && playbackCtx.state === "running");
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
    if (!decodedBuffers.has(src)) {
      void fetchAndDecodeBuffer(src);
    }
  }
}

function stopWebAudioBgm(): void {
  if (bgmSourceNode) {
    try {
      bgmSourceNode.onended = null;
      bgmSourceNode.stop();
      bgmSourceNode.disconnect();
    } catch {
      // Abaikan jika source sudah berhenti
    }
    bgmSourceNode = null;
  }
}

function startWebAudioBgm(buffer: AudioBuffer, volume: number): boolean {
  const ctx = ensurePlaybackContext();
  if (!ctx || !bgmGainNode || ctx.state !== "running") return false;

  const htmlBgm = getOrCreateHtmlAudio(SOUND_PATHS.BGM, true);
  if (htmlBgm && !htmlBgm.paused && !primingElements.has(htmlBgm)) {
    // Pertahankan HTMLAudio jika sudah terlanjur berputar mulus tanpa tumpang tindih
    htmlBgm.volume = clampVolume(volume);
    return true;
  }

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

export function startBgm(volume = 0.25): void {
  if (typeof window === "undefined") return;
  attachGlobalGestureUnlock();
  preloadAllGameSounds();

  bgmWantPlaying = true;
  bgmTargetVolume = clampVolume(volume);

  const ctx = ensurePlaybackContext();
  if (ctx && ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }

  const buffer = decodedBuffers.get(SOUND_PATHS.BGM);
  if (buffer && startWebAudioBgm(buffer, bgmTargetVolume)) {
    return;
  }

  // Fallback / start via HTMLAudioElement (termasuk saat buffer masih di-decode)
  const htmlBgm = getOrCreateHtmlAudio(SOUND_PATHS.BGM, true);
  if (htmlBgm) {
    htmlBgm.muted = false;
    htmlBgm.volume = bgmTargetVolume;
    if (htmlBgm.paused) {
      void htmlBgm.play().catch((err) => {
        logPlayFailure("BGM", SOUND_PATHS.BGM, err);
      });
    }
  }

  // Pastikan jika buffer baru selesai di-decode saat gesture sudah unlock, BGM otomatis jalan
  if (!buffer) {
    void fetchAndDecodeBuffer(SOUND_PATHS.BGM).then((loaded) => {
      if (loaded && bgmWantPlaying) {
        startWebAudioBgm(loaded, bgmTargetVolume);
      }
    });
  }
}

export function setBgmVolume(volume: number): void {
  bgmTargetVolume = clampVolume(volume);

  if (playbackCtx && bgmGainNode) {
    bgmGainNode.gain.setTargetAtTime(bgmTargetVolume, playbackCtx.currentTime, 0.04);
  }

  const htmlBgm = htmlAudioPool.get(SOUND_PATHS.BGM);
  if (htmlBgm) {
    htmlBgm.volume = bgmTargetVolume;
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
  if (typeof window === "undefined") return false;
  const safeVol = clampVolume(volume);
  if (safeVol <= 0) return false;

  stopSoundEffect(src);

  const ctx = ensurePlaybackContext();
  if (ctx && ctx.state === "suspended") {
    try {
      await ctx.resume();
    } catch {
      // Tetap lanjutkan ke fallback HTMLAudio yang akan mencatat error jika ditolak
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

  // Fallback ke HTMLAudioElement + log eksplisit bila play() ditolak atau 404/korup
  const htmlEl = getOrCreateHtmlAudio(src, false);
  if (!htmlEl) return false;

  try {
    htmlEl.muted = false;
    htmlEl.volume = safeVol;
    htmlEl.currentTime = 0;
    activeOneShotHtml.set(src, htmlEl);
    await htmlEl.play();
    return true;
  } catch (err) {
    logPlayFailure("SFX", src, err);
    return false;
  }
}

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
}

export async function playVoiceClip(
  src: string,
  options?: {
    volume?: number;
    onStarted?: () => void;
    onEnded?: () => void;
    onError?: (err: unknown) => void;
  },
): Promise<boolean> {
  if (typeof window === "undefined") return false;
  stopVoiceClips();

  const safeVol = clampVolume(options?.volume ?? 1.0);
  const ctx = ensurePlaybackContext();
  if (ctx && ctx.state === "suspended") {
    try {
      await ctx.resume();
    } catch {
      // Lanjutkan ke buffer/HTMLAudio fallback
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

  // Fallback ke HTMLAudioElement dengan logging lengkap
  const audio = getOrCreateHtmlAudio(src, false) ?? new Audio(src);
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

  audio.onerror = () => {
    if (activeVoiceAudio === audio) {
      const mediaErr = new Error(formatMediaError(audio));
      console.error(`[WicaraAudio] Audio error VoiceGuide (${src}): ${mediaErr.message}`);
      activeVoiceAudio = null;
      options?.onError?.(mediaErr);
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
    if (domErr?.name !== "AbortError") {
      logPlayFailure("VoiceGuide", src, err);
    }
    if (activeVoiceAudio === audio) {
      activeVoiceAudio = null;
      if (domErr?.name !== "AbortError") {
        options?.onError?.(err);
      }
    }
    return false;
  }
}
