// src/types/game.ts
// Tipe data + konstanta + nilai default selaras dengan docs/PROJECT_BRIEF.md dan modul SE2.

export const STORAGE_KEY = "wicara3d:save";
export const CALIBRATION_STORAGE_KEY = "wicara3d:calibration";
export const STORAGE_VERSION = 3;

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

/** Parameter kalibrasi tersimpan di sessionStorage antar rute (/calibrate -> /play). */
export interface CalibrationSessionData {
  noiseFloor: number;
  threshold: number;
  baselineLoudness: number;
  sampleRate: number;
  calibratedAt: string;
}

/** 3600 detik (1 jam) per nyawa sesuai docs/PROJECT_BRIEF.md. Override testing via NEXT_PUBLIC_COOLDOWN_MS. */
export const COOLDOWN_MS =
  Number(process.env.NEXT_PUBLIC_COOLDOWN_MS) || 60 * 60 * 1000;

export interface UserState {
  current_lives: number;
  max_lives: number;
  life_cooldown_seconds: number;
  last_life_regen_timestamp: string | null; // ISO, acuan awal/terakhir siklus regenerasi 1 jam
  last_life_lost_timestamp: string | null; // ISO, informasi kehilangan nyawa terakhir
  is_in_cooldown: boolean; // true saat current_lives < max_lives (regenerasi berjalan)
  /** Waktu cooldown yang SUDAH berjalan (ms) menuju +1 nyawa berikutnya. Dasar anti-cheat. */
  cooldown_elapsed_ms: number;
  /** High-water mark: waktu terakhir (epoch ms) yang diverifikasi saat cooldown dihitung. */
  last_seen_ms: number | null;
  high_score: number;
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

export type SessionEndReason = "in_progress" | "game_over" | "stopped";

/** Skema persis `current_session_statistics` di docs/PROJECT_BRIEF.md. */
export interface CurrentSessionStatistics {
  session_id: string;
  end_reason: SessionEndReason;
  final_score: number;
  obstacles_cleared: number;
  play_time_seconds: number;
  max_breath_duration_seconds: number;
  average_breath_duration_seconds: number;
  breath_segments_seconds: number[];
  phoneme_accuracy: Record<string, PhonemeStat>;
}

/** Format statistik kompatibel penuh dengan helper & PDF generator SE2. */
export interface Statistics extends CurrentSessionStatistics {
  total_play_time_seconds: number;
  breath_total_seconds: number;
  breath_sample_count: number;
}

export interface GameData {
  user_state: UserState;
  progress: Progress;
  current_session_statistics: CurrentSessionStatistics;
  statistics: Statistics;
}

export const createEmptyStatistics = (now = Date.now()): Statistics => ({
  session_id: new Date(now).toISOString(),
  end_reason: "in_progress",
  final_score: 0,
  obstacles_cleared: 0,
  play_time_seconds: 0,
  total_play_time_seconds: 0,
  max_breath_duration_seconds: 0,
  average_breath_duration_seconds: 0,
  breath_total_seconds: 0,
  breath_sample_count: 0,
  breath_segments_seconds: [],
  phoneme_accuracy: {
    bu: { attempts: 0, success: 0 },
    ma: { attempts: 0, success: 0 },
    pa: { attempts: 0, success: 0 },
    ti: { attempts: 0, success: 0 },
  },
});

export const toCurrentSessionStatistics = (s: Statistics): CurrentSessionStatistics => ({
  session_id: s.session_id,
  end_reason: s.end_reason,
  final_score: s.final_score,
  obstacles_cleared: s.obstacles_cleared,
  play_time_seconds: s.play_time_seconds,
  max_breath_duration_seconds: s.max_breath_duration_seconds,
  average_breath_duration_seconds: s.average_breath_duration_seconds,
  breath_segments_seconds: s.breath_segments_seconds,
  phoneme_accuracy: s.phoneme_accuracy,
});

export const createDefaultData = (now = Date.now()): GameData => {
  const stats = createEmptyStatistics(now);
  return {
    user_state: {
      current_lives: MAX_LIVES,
      max_lives: MAX_LIVES,
      life_cooldown_seconds: Math.round(COOLDOWN_MS / 1000),
      last_life_regen_timestamp: null,
      last_life_lost_timestamp: null,
      is_in_cooldown: false,
      cooldown_elapsed_ms: 0,
      last_seen_ms: null,
      high_score: 0,
    },
    progress: { unlocked_stages: [1], highest_level_reached: 1 },
    current_session_statistics: toCurrentSessionStatistics(stats),
    statistics: stats,
  };
};
