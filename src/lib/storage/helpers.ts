// src/lib/storage/helpers.ts
// Helper integrasi siap pakai untuk SE 1 & PDF Architect (ringkasan statistik sesi v1.2).

import {
  TARGET_SYLLABLES,
  type GameData,
  type SessionEndReason,
} from "@/types/game";
import {
  getIntensityLevel,
  getSeasonFromScore,
  type Season,
} from "@/types/gameplay";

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
  totalAttempts: number;
  totalSuccess: number;
  phonemeChartData: PhonemeChartDatum[];
  sessionId: string;
  endReason: SessionEndReason;
  finalScore: number;
  highScore: number;
  obstaclesCleared: number;
  breathSegmentsSeconds: number[];
  season: Season;
  intensityLevel: number;
}

/** Format detik menjadi durasi teks bahasa Indonesia (mis. "1 jam 12 menit 5 detik"). */
export function formatDurationIndo(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : 0;
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return [h && `${h} jam`, (h || m) && `${m} menit`, `${s} detik`].filter(Boolean).join(" ");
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
 * Ringkas statistik sesi terakhir (v1.2 Infinity Run) agar siap dipakai di `/statistics` & PDF.
 * Membaca dari `data.current_session_statistics ?? data.statistics`.
 * `phonemeChartData` selalu memuat seluruh `TARGET_SYLLABLES` + fonem lain yang tercatat,
 * terurut dari akurasi terendah ke tertinggi (prioritas latihan di urutan pertama).
 */
export function getStatisticsSummary(data: GameData): StatisticsSummary {
  const session = data.current_session_statistics ?? data.statistics;
  const fallback = data.statistics;

  const breathSegmentsSeconds = Array.isArray(session.breath_segments_seconds)
    ? session.breath_segments_seconds.filter((v) => Number.isFinite(v) && v > 0)
    : Array.isArray(fallback?.breath_segments_seconds)
      ? fallback.breath_segments_seconds.filter((v) => Number.isFinite(v) && v > 0)
      : [];

  let avgBreathRaw = 0;
  if (
    Number.isFinite(session.average_breath_duration_seconds) &&
    session.average_breath_duration_seconds > 0
  ) {
    avgBreathRaw = session.average_breath_duration_seconds;
  } else if (breathSegmentsSeconds.length > 0) {
    avgBreathRaw =
      breathSegmentsSeconds.reduce((acc, v) => acc + v, 0) / breathSegmentsSeconds.length;
  } else if (fallback && fallback.breath_sample_count > 0) {
    avgBreathRaw = fallback.breath_total_seconds / fallback.breath_sample_count;
  }

  const maxFromSegments =
    breathSegmentsSeconds.length > 0 ? Math.max(...breathSegmentsSeconds) : 0;
  const maxBreathRaw = Math.max(
    Number.isFinite(session.max_breath_duration_seconds) ? session.max_breath_duration_seconds : 0,
    maxFromSegments,
  );

  const averageBreathSeconds = Math.round(avgBreathRaw * 10) / 10;
  const maxBreathSeconds = Math.round(maxBreathRaw * 10) / 10;

  const phonemeMap = session.phoneme_accuracy ?? fallback?.phoneme_accuracy ?? {};
  const keys = new Set<string>(TARGET_SYLLABLES);
  for (const rawKey of Object.keys(phonemeMap)) {
    const k = rawKey.trim().toLowerCase();
    if (k && k !== "lainnya") keys.add(k);
  }

  let totalAttempts = 0;
  let totalSuccess = 0;

  const phonemeChartData: PhonemeChartDatum[] = Array.from(keys)
    .map((phoneme) => {
      const stat = phonemeMap[phoneme] ?? { attempts: 0, success: 0 };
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
        (a.attempts === 0 ? 1 : 0) - (b.attempts === 0 ? 1 : 0) ||
        a.accuracy - b.accuracy ||
        b.attempts - a.attempts ||
        a.phoneme.localeCompare(b.phoneme),
    );

  const overallAccuracyPercent =
    totalAttempts > 0 ? Math.round((totalSuccess / totalAttempts) * 100) : 0;

  const playTimeSeconds = Number.isFinite(session.play_time_seconds)
    ? session.play_time_seconds
    : (fallback?.total_play_time_seconds ?? 0);

  const finalScore = Number.isFinite(session.final_score)
    ? Math.max(0, Math.round(session.final_score))
    : 0;
  const highScore = Math.max(
    finalScore,
    Number.isFinite(data.user_state.high_score) ? Math.round(data.user_state.high_score) : 0,
  );
  const obstaclesCleared = Number.isFinite(session.obstacles_cleared)
    ? Math.max(0, Math.round(session.obstacles_cleared))
    : 0;

  return {
    totalPlayTimeFormatted: formatDurationIndo(playTimeSeconds),
    averageBreathSeconds,
    maxBreathSeconds,
    overallAccuracyPercent,
    totalAttempts,
    totalSuccess,
    phonemeChartData,
    sessionId: session.session_id,
    endReason: session.end_reason,
    finalScore,
    highScore,
    obstaclesCleared,
    breathSegmentsSeconds,
    season: getSeasonFromScore(finalScore),
    intensityLevel: getIntensityLevel(finalScore),
  };
}
