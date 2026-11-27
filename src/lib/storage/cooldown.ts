// src/lib/storage/cooldown.ts
// Logika cooldown murni (tanpa side effect) -> mudah di-test.
//
// Anti-cheat: waktu TIDAK dihitung dari "sekarang - timestamp_awal" (mudah dicurangi
// dengan memundurkan jam PC), melainkan dengan mengakumulasi `cooldown_elapsed_ms`.
// Delta hanya dikreditkan jika waktu bergerak MAJU dari `last_seen_ms` (high-water mark).
// Memundurkan jam => delta 0 => cooldown tidak berkurang.

import { COOLDOWN_MS, MAX_LIVES, type UserState } from "@/types/game";

/** Sisa cooldown (ms) pada waktu `now`. */
export function remainingMs(s: UserState, now: number): number {
  if (!s.is_in_cooldown) return 0;
  const delta = Math.max(0, now - (s.last_seen_ms ?? now));
  return Math.max(0, COOLDOWN_MS - s.cooldown_elapsed_ms - delta);
}

/** Mulai cooldown (dipanggil saat nyawa habis). */
export function startCooldown(s: UserState, now: number): UserState {
  return {
    ...s,
    current_lives: 0,
    last_life_lost_timestamp: new Date(now).toISOString(),
    is_in_cooldown: true,
    cooldown_elapsed_ms: 0,
    last_seen_ms: now,
  };
}

/**
 * "Checkpoint": lipat waktu yang sudah lewat ke cooldown_elapsed_ms.
 * Jika cooldown selesai, nyawa dipulihkan penuh.
 */
export function settle(s: UserState, now: number): UserState {
  if (!s.is_in_cooldown) return s;

  const elapsed = s.cooldown_elapsed_ms + Math.max(0, now - (s.last_seen_ms ?? now));
  if (elapsed >= COOLDOWN_MS) {
    return {
      ...s,
      current_lives: MAX_LIVES,
      is_in_cooldown: false,
      cooldown_elapsed_ms: 0,
      last_seen_ms: null,
    };
  }
  return {
    ...s,
    cooldown_elapsed_ms: elapsed,
    last_seen_ms: Math.max(s.last_seen_ms ?? now, now), // tidak pernah mundur
  };
}

/** 21599000 -> "05:59:59" */
export function formatCountdown(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
}
