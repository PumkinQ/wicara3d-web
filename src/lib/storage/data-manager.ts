// src/lib/storage/data-manager.ts
// CRUD LocalStorage + reducer murni untuk setiap perubahan state game.
// Menjaga sinkronisasi antara skema PROJECT_BRIEF.md (`current_session_statistics`)
// dan kontrak modul SE2 (`statistics`).

import {
  LEVELS_PER_STAGE,
  MAX_LEVEL,
  STORAGE_KEY,
  STORAGE_VERSION,
  createDefaultData,
  createEmptyStatistics,
  toCurrentSessionStatistics,
  type GameData,
  type SessionEndReason,
  type Statistics,
} from "@/types/game";
import { startCooldown } from "./cooldown";

interface Envelope {
  v: number;
  data: GameData;
  sig: string;
}

/** cyrb53: hash 53-bit cepat & sinkron. */
function hash(str: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

const sign = (data: GameData) => hash(`wicara3d.v${STORAGE_VERSION}|${JSON.stringify(data)}`);

/** Sinkronkan `statistics` dan `current_session_statistics` dalam satu pembaruan atomik. */
function withSyncedStats(d: GameData, nextStats: Statistics): GameData {
  return {
    ...d,
    statistics: nextStats,
    current_session_statistics: toCurrentSessionStatistics(nextStats),
  };
}

/** Gabungkan dengan default agar field baru di versi mendatang tidak undefined. */
function withDefaults(d: GameData): GameData {
  const def = createDefaultData();
  const mergedStats: Statistics = {
    ...def.statistics,
    ...d.statistics,
    ...(d.current_session_statistics ?? {}),
    total_play_time_seconds:
      d.current_session_statistics?.play_time_seconds ??
      d.statistics?.total_play_time_seconds ??
      0,
    play_time_seconds:
      d.current_session_statistics?.play_time_seconds ??
      d.statistics?.play_time_seconds ??
      d.statistics?.total_play_time_seconds ??
      0,
    phoneme_accuracy: {
      ...def.statistics.phoneme_accuracy,
      ...(d.statistics?.phoneme_accuracy ?? {}),
      ...(d.current_session_statistics?.phoneme_accuracy ?? {}),
    },
    breath_segments_seconds: Array.isArray(
      d.current_session_statistics?.breath_segments_seconds ?? d.statistics?.breath_segments_seconds,
    )
      ? (d.current_session_statistics?.breath_segments_seconds ?? d.statistics.breath_segments_seconds)
      : [],
  };

  return {
    user_state: { ...def.user_state, ...d.user_state },
    progress: { ...def.progress, ...d.progress },
    statistics: mergedStats,
    current_session_statistics: toCurrentSessionStatistics(mergedStats),
  };
}

// ───────────────────────────── CRUD ─────────────────────────────

/** READ. Data rusak / dimanipulasi / kosong -> default (3 nyawa). */
export function loadGame(): GameData {
  if (typeof window === "undefined") return createDefaultData();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const env = JSON.parse(raw) as Envelope;
      if (env.v === STORAGE_VERSION && env.sig === sign(env.data)) return withDefaults(env.data);
    }
  } catch {
    // JSON rusak -> jatuh ke data default
  }
  const fresh = createDefaultData();
  saveGame(fresh);
  return fresh;
}

/** CREATE / UPDATE (menimpa). */
export function saveGame(data: GameData): void {
  if (typeof window === "undefined") return;
  try {
    const env: Envelope = { v: STORAGE_VERSION, data, sig: sign(data) };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(env));
  } catch {
    // quota penuh / private mode: abaikan, game tetap jalan di memori
  }
}

/** READ-MODIFY-WRITE dalam satu langkah. */
export function updateGame(fn: (d: GameData) => GameData): GameData {
  const next = fn(loadGame());
  saveGame(next);
  return next;
}

/** DELETE. */
export function resetGame(): GameData {
  const fresh = createDefaultData();
  saveGame(fresh);
  return fresh;
}

// ─────────────────────────── REDUCERS ───────────────────────────
// Fungsi murni: (state, args) -> state baru. Aman dipakai di hook maupun di luar React.

export const reducers = {
  /** Reset statistik sesi untuk permainan baru tanpa menghapus nyawa, timer regenerasi, dan high score. */
  startNewSession(d: GameData, now: number): GameData {
    return withSyncedStats(d, createEmptyStatistics(now));
  },

  /** Dipanggil saat gagal kedua di rintangan: kurangi 1 nyawa dan pastikan timer regenerasi 1 jam aktif. */
  loseLife(d: GameData, now: number): GameData {
    if (d.user_state.current_lives <= 0) return d;
    const nextLives = Math.max(0, d.user_state.current_lives - 1);
    return {
      ...d,
      user_state: startCooldown(d.user_state, now, nextLives),
    };
  },

  /** Catat satu percobaan pelafalan suku kata. */
  recordPhoneme(d: GameData, phoneme: string, success: boolean): GameData {
    const key = phoneme.trim().toLowerCase();
    if (!key || key === "lainnya") return d;
    const prev = d.statistics.phoneme_accuracy[key] ?? { attempts: 0, success: 0 };
    const nextStats: Statistics = {
      ...d.statistics,
      phoneme_accuracy: {
        ...d.statistics.phoneme_accuracy,
        [key]: { attempts: prev.attempts + 1, success: prev.success + (success ? 1 : 0) },
      },
    };
    return withSyncedStats(d, nextStats);
  },

  /** Catat satu segmen durasi napas stabil (detik) ke statistik sesi & breath_segments_seconds. */
  recordBreath(d: GameData, seconds: number): GameData {
    if (!Number.isFinite(seconds) || seconds <= 0) return d;
    const rounded = Math.round(seconds * 10) / 10;
    if (rounded <= 0) return d;

    const s = d.statistics;
    const nextTotal = s.breath_total_seconds + rounded;
    const nextCount = s.breath_sample_count + 1;
    const nextAvg = Math.round((nextTotal / nextCount) * 10) / 10;

    const nextStats: Statistics = {
      ...s,
      max_breath_duration_seconds: Math.max(s.max_breath_duration_seconds, rounded),
      average_breath_duration_seconds: nextAvg,
      breath_total_seconds: nextTotal,
      breath_sample_count: nextCount,
      breath_segments_seconds: [...s.breath_segments_seconds, rounded],
    };
    return withSyncedStats(d, nextStats);
  },

  /** Catat rintangan berhasil dilewati (+1) dan perbarui skor akhir & high_score. */
  recordObstacleCleared(d: GameData, newScore: number): GameData {
    const safeScore = Math.max(0, Math.round(newScore));
    const nextStats: Statistics = {
      ...d.statistics,
      final_score: safeScore,
      obstacles_cleared: d.statistics.obstacles_cleared + 1,
    };
    return {
      ...withSyncedStats(d, nextStats),
      user_state: {
        ...d.user_state,
        high_score: Math.max(d.user_state.high_score, safeScore),
      },
    };
  },

  /** Perbarui skor akhir, durasi bermain, alasan berhenti, dan high score. */
  finalizeSession(
    d: GameData,
    payload: { score: number; playTimeSeconds: number; endReason: SessionEndReason },
  ): GameData {
    const safeScore = Math.max(0, Math.round(payload.score));
    const safeTime = Math.max(0, Math.round(payload.playTimeSeconds));
    const nextStats: Statistics = {
      ...d.statistics,
      final_score: safeScore,
      play_time_seconds: Math.max(d.statistics.play_time_seconds, safeTime),
      total_play_time_seconds: Math.max(d.statistics.total_play_time_seconds, safeTime),
      end_reason: payload.endReason,
    };
    return {
      ...withSyncedStats(d, nextStats),
      user_state: {
        ...d.user_state,
        high_score: Math.max(d.user_state.high_score, safeScore),
      },
    };
  },

  addPlayTime(d: GameData, seconds: number): GameData {
    if (!Number.isFinite(seconds) || seconds <= 0) return d;
    const nextTime = d.statistics.total_play_time_seconds + Math.round(seconds);
    const nextStats: Statistics = {
      ...d.statistics,
      play_time_seconds: nextTime,
      total_play_time_seconds: nextTime,
    };
    return withSyncedStats(d, nextStats);
  },

  /** Level global (1-30) selesai -> buka level berikutnya & stage terkait. */
  completeLevel(d: GameData, level: number): GameData {
    if (!Number.isFinite(level)) return d;
    const clamped = Math.min(MAX_LEVEL, Math.max(1, Math.floor(level)));
    const highest = Math.max(d.progress.highest_level_reached, Math.min(clamped + 1, MAX_LEVEL));
    const stages = Math.ceil(highest / LEVELS_PER_STAGE);
    return {
      ...d,
      progress: {
        highest_level_reached: highest,
        unlocked_stages: Array.from({ length: stages }, (_, i) => i + 1),
      },
    };
  },
};
