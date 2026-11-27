// src/lib/storage/helpers.ts
// Helper integrasi siap pakai untuk SE 1 (level mapping, unlock check, & ringkasan statistik).

import {
  LEVELS_PER_STAGE,
  MAX_LEVEL,
  TARGET_SYLLABLES,
  type GameData,
  type Progress,
} from "@/types/game";

const MAX_STAGES = Math.ceil(MAX_LEVEL / LEVELS_PER_STAGE);

export interface PhonemeChartDatum {
  phoneme: string;
  label: string;
  attempts: number;
  success: number;
  accuracy: number;
  status: "Belum diuji" | "Perlu latihan" | "Cukup" | "Baik";
}

export interface StatisticsSummary {
  totalPlayTimeFormatted: string;
  averageBreathSeconds: number;
  maxBreathSeconds: number;
  overallAccuracyPercent: number;
  phonemeChartData: PhonemeChartDatum[];
}

/** Format detik menjadi durasi teks bahasa Indonesia (mis. "1 jam 12 menit 5 detik"). */
export function formatDurationIndo(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : 0;
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return [h && `${h} jam`, (h || m) && `${m} menit`, `${s} detik`].filter(Boolean).join(" ");
}

/**
 * Konversi pasangan `(stage, levelInStage)` (mis. dari `/play?stage=1&level=2`)
 * menjadi level global `1..30`.
 */
export function toGlobalLevel(stage: number, levelInStage: number): number {
  const safeStage = Number.isFinite(stage)
    ? Math.min(MAX_STAGES, Math.max(1, Math.floor(stage)))
    : 1;
  const safeLevel = Number.isFinite(levelInStage)
    ? Math.min(LEVELS_PER_STAGE, Math.max(1, Math.floor(levelInStage)))
    : 1;
  return Math.min(MAX_LEVEL, Math.max(1, (safeStage - 1) * LEVELS_PER_STAGE + safeLevel));
}

/**
 * Konversi level global `1..30` kembali menjadi `{ stage, level }`
 * dengan `stage` `1..3` dan `level` `1..10`.
 */
export function fromGlobalLevel(globalLevel: number): { stage: number; level: number } {
  const safeGlobal = Number.isFinite(globalLevel)
    ? Math.min(MAX_LEVEL, Math.max(1, Math.floor(globalLevel)))
    : 1;
  const stage = Math.floor((safeGlobal - 1) / LEVELS_PER_STAGE) + 1;
  const level = ((safeGlobal - 1) % LEVELS_PER_STAGE) + 1;
  return { stage, level };
}

/** Cek apakah `(stage, levelInStage)` sudah terbuka berdasarkan `progress`. */
export function isLevelUnlocked(
  progress: Progress,
  stage: number,
  levelInStage: number,
): boolean {
  if (!Number.isFinite(stage) || !Number.isFinite(levelInStage)) return false;
  const s = Math.floor(stage);
  const l = Math.floor(levelInStage);
  if (s < 1 || s > MAX_STAGES || l < 1 || l > LEVELS_PER_STAGE) return false;

  const globalLevel = (s - 1) * LEVELS_PER_STAGE + l;
  return progress.unlocked_stages.includes(s) && globalLevel <= progress.highest_level_reached;
}

const getStatus = (
  attempts: number,
  accuracy: number,
): PhonemeChartDatum["status"] => {
  if (attempts <= 0) return "Belum diuji";
  if (accuracy >= 80) return "Baik";
  if (accuracy >= 50) return "Cukup";
  return "Perlu latihan";
};

/**
 * Ringkas statistik game agar siap ditampilkan di halaman `/statistics` dan grafik.
 * `phonemeChartData` selalu memuat seluruh `TARGET_SYLLABLES` + fonem lain yang tercatat,
 * terurut dari akurasi terendah ke tertinggi (prioritas latihan di urutan pertama).
 */
export function getStatisticsSummary(data: GameData): StatisticsSummary {
  const st = data.statistics;

  const avgBreathRaw =
    st.breath_sample_count > 0 ? st.breath_total_seconds / st.breath_sample_count : 0;
  const averageBreathSeconds = Math.round(avgBreathRaw * 10) / 10;
  const maxBreathSeconds = Math.round(st.max_breath_duration_seconds * 10) / 10;

  const keys = new Set<string>(TARGET_SYLLABLES);
  for (const rawKey of Object.keys(st.phoneme_accuracy)) {
    const k = rawKey.trim().toLowerCase();
    if (k && k !== "lainnya") keys.add(k);
  }

  let totalAttempts = 0;
  let totalSuccess = 0;

  const phonemeChartData: PhonemeChartDatum[] = Array.from(keys)
    .map((phoneme) => {
      const stat = st.phoneme_accuracy[phoneme] ?? { attempts: 0, success: 0 };
      const attempts = Math.max(0, stat.attempts);
      const success = Math.min(attempts, Math.max(0, stat.success));
      totalAttempts += attempts;
      totalSuccess += success;

      const accuracy = attempts > 0 ? Math.round((success / attempts) * 100) : 0;
      return {
        phoneme,
        label: phoneme.toUpperCase(),
        attempts,
        success,
        accuracy,
        status: getStatus(attempts, accuracy),
      };
    })
    .sort(
      (a, b) =>
        a.accuracy - b.accuracy ||
        b.attempts - a.attempts ||
        a.phoneme.localeCompare(b.phoneme),
    );

  const overallAccuracyPercent =
    totalAttempts > 0 ? Math.round((totalSuccess / totalAttempts) * 100) : 0;

  return {
    totalPlayTimeFormatted: formatDurationIndo(st.total_play_time_seconds),
    averageBreathSeconds,
    maxBreathSeconds,
    overallAccuracyPercent,
    phonemeChartData,
  };
}
