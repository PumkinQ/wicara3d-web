// src/types/gameplay.ts
// Definisi tipe data dan helper fungsional untuk engine Infinity Run Wicara3D

export type Season = "cerah" | "hujan" | "salju";

export type TargetSyllable = "BU" | "MA" | "PA" | "TI";

export const TARGET_SYLLABLES_LIST: readonly TargetSyllable[] = ["BU", "MA", "PA", "TI"];
export const POINTS_PER_OBSTACLE = 50;
export const INTENSITY_STEP_SCORE = 500;

// Konstanta penskalaan progresif jarak rintangan per rintangan terlewati
export const INITIAL_OBSTACLE_GAP = 28; // meter pada 0 rintangan terlewati
export const GAP_REDUCTION_PER_CLEAR = 1.0; // meter lebih rapat setiap rintangan berhasil dilewati
export const MIN_OBSTACLE_GAP = 10; // batas aman minimum (meter) agar tetap ada ruang lari VAD & zona berhenti ~3m
export const OBSTACLE_GAP_VARIANCE = 1.0; // variasi organik +-1.0m (selalu di-clamp >= MIN_OBSTACLE_GAP)
export const OBSTACLE_LOOKAHEAD_Z = -65; // batas horizon lookahead rintangan ke depan (-Z)
export const OBSTACLES_PER_INTENSITY_LEVEL = 3; // naik level intensitas setiap 3 rintangan terlewati

export const VOICE_GUIDE_PATHS: Record<TargetSyllable, string> = {
  BU: "/sounds/voice_bu.mp3",
  MA: "/sounds/voice_ma.mp3",
  PA: "/sounds/voice_pa.mp3",
  TI: "/sounds/voice_ti.mp3",
};

export interface SyllableGuideInfo {
  syllable: TargetSyllable;
  label: string;
  mouthClip: TargetSyllable;
  articulationTip: string;
}

export const SYLLABLE_GUIDE_DATA: Record<TargetSyllable, SyllableGuideInfo> = {
  BU: {
    syllable: "BU",
    label: "BU",
    mouthClip: "BU",
    articulationTip: "Rapatkan kedua bibir, lalu ucapkan 'BU' dengan suara bulat.",
  },
  MA: {
    syllable: "MA",
    label: "MA",
    mouthClip: "MA",
    articulationTip: "Rapatkan bibir lembut, lalu ucapkan 'MA' perlahan.",
  },
  PA: {
    syllable: "PA",
    label: "PA",
    mouthClip: "PA",
    articulationTip: "Rapatkan kedua bibir, lalu ucapkan 'PA' dengan cepat.",
  },
  TI: {
    syllable: "TI",
    label: "TI",
    mouthClip: "TI",
    articulationTip: "Tempel ujung lidah di belakang gigi atas, lalu ucapkan 'TI'.",
  },
};

/**
 * Menghitung tema musim berdasarkan skor sesuai aturan Brief:
 * - 0–499: Cerah
 * - 500–999: Hujan
 * - 1000–1499: Salju
 * - >= 1500: Terkunci di Salju
 */
export function getSeasonFromScore(score: number): Season {
  if (score < 500) return "cerah";
  if (score < 1000) return "hujan";
  return "salju"; // 1000+ tetap salju
}

/**
 * Konversi skor (+50 PTS/rintangan) ke jumlah rintangan yang sudah dilewati.
 */
export function getObstaclesClearedFromScore(score: number): number {
  if (!Number.isFinite(score) || score <= 0) return 0;
  return Math.floor(score / POINTS_PER_OBSTACLE);
}

/**
 * Level intensitas meningkat halus setiap 3 rintangan berhasil dilewati (Lv 1, Lv 2, Lv 3, ...).
 */
export function getIntensityLevelFromCleared(obstaclesCleared: number): number {
  const safeCleared = Number.isFinite(obstaclesCleared) ? Math.max(0, obstaclesCleared) : 0;
  return Math.floor(safeCleared / OBSTACLES_PER_INTENSITY_LEVEL) + 1;
}

/**
 * Level intensitas meningkat progresif berdasarkan skor / jumlah rintangan terlewati.
 */
export function getIntensityLevel(score: number): number {
  return getIntensityLevelFromCleared(getObstaclesClearedFromScore(score));
}

/**
 * Menghitung jarak antar rintangan (meter) berdasarkan jumlah rintangan terlewati:
 * currentGap = max(MIN_OBSTACLE_GAP, INITIAL_OBSTACLE_GAP - obstaclesCleared * GAP_REDUCTION_PER_CLEAR)
 */
export function getObstacleGap(obstaclesCleared: number, withVariance = false): number {
  const safeCleared = Number.isFinite(obstaclesCleared) ? Math.max(0, obstaclesCleared) : 0;
  const baseGap = Math.max(
    MIN_OBSTACLE_GAP,
    INITIAL_OBSTACLE_GAP - safeCleared * GAP_REDUCTION_PER_CLEAR,
  );
  if (!withVariance) return baseGap;

  const variance = (Math.random() * 2 - 1) * OBSTACLE_GAP_VARIANCE;
  return Math.max(MIN_OBSTACLE_GAP, baseGap + variance);
}

/**
 * Jarak spawn rintangan (meter ke depan -Z) diturunkan langsung dari skor sesi aktif.
 */
export function getObstacleSpawnDistance(score: number): number {
  return getObstacleGap(getObstaclesClearedFromScore(score), false);
}

/**
 * Kecepatan lintasan meningkat halus seiring naiknya level intensitas (maks 14.5 m/s).
 */
export function getTrackSpeed(score: number): number {
  const level = getIntensityLevel(score);
  return Math.min(14.5, 10 + (level - 1) * 0.65);
}
