// src/types/game.ts
// Tipe data + konstanta + nilai default. Dipakai bersama oleh seluruh tim.

export const STORAGE_KEY = "wicara3d:save";
export const STORAGE_VERSION = 1;

export const MAX_LIVES = 3;
export const MAX_LEVEL = 30;
export const LEVELS_PER_STAGE = 10;

/** Suku kata target sesuai `public/ai-models/preprocess_config.json`. */
export const TARGET_SYLLABLES = ["bu", "ma", "pa", "ti"] as const;
export type TargetSyllable = (typeof TARGET_SYLLABLES)[number];
export type ClassifiedSyllable = TargetSyllable | "lainnya";

/** Hasil inferensi dari `SyllableClassifier.predictWaveform()` (`src/lib/ai/syllableClassifier.js`). */
export interface SyllablePredictionResult {
  predictedClass: ClassifiedSyllable;
  confidence: number;
  passedThreshold: boolean;
  probabilities: Record<ClassifiedSyllable, number>;
  latencyMs: number;
}

/** Hasil analisis per frame dari `VADEngine.processFrame()` (`src/lib/audio/vadEngine.js`). */
export interface VADFrameResult {
  isCalibrating: boolean;
  rms: number;
  zcr: number;
  threshold?: number;
  isRunning: boolean;
  stableDurationMs: number;
  maxStableDurationMs?: number;
}

/** Hasil kalibrasi ambient noise dari `VADEngine.finishCalibration()` (`src/lib/audio/vadEngine.js`). */
export interface VADCalibrationResult {
  noiseFloor: number;
  threshold: number;
  maxStableDurationMs?: number;
}

/** 6 jam. Untuk testing, override lewat .env.local: NEXT_PUBLIC_COOLDOWN_MS=10000 */
export const COOLDOWN_MS =
  Number(process.env.NEXT_PUBLIC_COOLDOWN_MS) || 6 * 60 * 60 * 1000;

export interface UserState {
  current_lives: number;
  last_life_lost_timestamp: string | null; // ISO, hanya informasi
  is_in_cooldown: boolean;
  /** Waktu cooldown yang SUDAH berjalan (ms). Dasar perhitungan anti-cheat. */
  cooldown_elapsed_ms: number;
  /** High-water mark: waktu terakhir (epoch ms) yang diverifikasi saat cooldown dihitung. */
  last_seen_ms: number | null;
}

export interface PhonemeStat {
  attempts: number;
  success: number;
}

export interface Progress {
  unlocked_stages: number[];
  /** Level global tertinggi yang sudah terbuka (1-30). */
  highest_level_reached: number;
}

export interface Statistics {
  total_play_time_seconds: number;
  phoneme_accuracy: Record<string, PhonemeStat>;
  max_breath_duration_seconds: number;
  breath_total_seconds: number;
  breath_sample_count: number;
}

export interface GameData {
  user_state: UserState;
  progress: Progress;
  statistics: Statistics;
}

export const createDefaultData = (): GameData => ({
  user_state: {
    current_lives: MAX_LIVES,
    last_life_lost_timestamp: null,
    is_in_cooldown: false,
    cooldown_elapsed_ms: 0,
    last_seen_ms: null,
  },
  progress: { unlocked_stages: [1], highest_level_reached: 1 },
  statistics: {
    total_play_time_seconds: 0,
    phoneme_accuracy: {},
    max_breath_duration_seconds: 0,
    breath_total_seconds: 0,
    breath_sample_count: 0,
  },
});
