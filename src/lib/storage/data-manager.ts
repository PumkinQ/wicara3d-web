// src/lib/storage/data-manager.ts
// CRUD LocalStorage + reducer murni untuk setiap perubahan state game.
// Data disimpan dengan tanda tangan (checksum) agar edit manual di DevTools terdeteksi.
// Catatan: ini deterrent, bukan keamanan mutlak (semua kode client bisa dibaca).

import {
  LEVELS_PER_STAGE,
  MAX_LEVEL,
  STORAGE_KEY,
  STORAGE_VERSION,
  createDefaultData,
  type GameData,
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

/** Gabungkan dengan default agar field baru di versi mendatang tidak undefined. */
function withDefaults(d: GameData): GameData {
  const def = createDefaultData();
  return {
    user_state: { ...def.user_state, ...d.user_state },
    progress: { ...def.progress, ...d.progress },
    statistics: { ...def.statistics, ...d.statistics },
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
  /** Dipanggil saat 3 strike berturut-turut di satu rintangan. */
  loseLife(d: GameData, now: number): GameData {
    if (d.user_state.is_in_cooldown) return d;
    const lives = Math.max(0, d.user_state.current_lives - 1);
    if (lives === 0) return { ...d, user_state: startCooldown(d.user_state, now) };
    return {
      ...d,
      user_state: {
        ...d.user_state,
        current_lives: lives,
        last_life_lost_timestamp: new Date(now).toISOString(),
      },
    };
  },

  /** Catat satu percobaan pelafalan suku kata. */
  recordPhoneme(d: GameData, phoneme: string, success: boolean): GameData {
    const key = phoneme.trim().toLowerCase();
    if (!key || key === "lainnya") return d;
    const prev = d.statistics.phoneme_accuracy[key] ?? { attempts: 0, success: 0 };
    return {
      ...d,
      statistics: {
        ...d.statistics,
        phoneme_accuracy: {
          ...d.statistics.phoneme_accuracy,
          [key]: { attempts: prev.attempts + 1, success: prev.success + (success ? 1 : 0) },
        },
      },
    };
  },

  /** Catat satu durasi napas stabil (detik). */
  recordBreath(d: GameData, seconds: number): GameData {
    if (!Number.isFinite(seconds) || seconds <= 0) return d;
    const s = d.statistics;
    return {
      ...d,
      statistics: {
        ...s,
        max_breath_duration_seconds: Math.max(s.max_breath_duration_seconds, seconds),
        breath_total_seconds: s.breath_total_seconds + seconds,
        breath_sample_count: s.breath_sample_count + 1,
      },
    };
  },

  addPlayTime(d: GameData, seconds: number): GameData {
    if (!Number.isFinite(seconds) || seconds <= 0) return d;
    return {
      ...d,
      statistics: {
        ...d.statistics,
        total_play_time_seconds: d.statistics.total_play_time_seconds + Math.round(seconds),
      },
    };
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
