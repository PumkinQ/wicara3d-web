// src/lib/storage/cooldown.ts
// Logika regenerasi nyawa murni (tanpa side effect):
// - Maksimal 3 nyawa.
// - Setiap 3600 detik / 1 jam (COOLDOWN_MS) memulihkan +1 nyawa hingga maksimal 3 nyawa.
// - Anti-cheat: waktu dihitung dari akumulasi delta maju terhadap high-water mark `last_seen_ms`
//   dan disinkronkan dengan `last_life_regen_timestamp`.

import { COOLDOWN_MS, MAX_LIVES, type UserState } from "@/types/game";

function resolveAnchorMs(s: UserState, now: number): number {
  if (s.last_seen_ms !== null && Number.isFinite(s.last_seen_ms)) {
    return s.last_seen_ms;
  }
  if (s.last_life_regen_timestamp) {
    const parsed = Date.parse(s.last_life_regen_timestamp);
    if (Number.isFinite(parsed)) return parsed;
  }
  return now;
}

function computeTotalElapsed(s: UserState, now: number): number {
  const anchor = resolveAnchorMs(s, now);
  const delta = Math.max(0, now - anchor);
  return Math.max(0, s.cooldown_elapsed_ms) + delta;
}

/** Sisa waktu (ms) menuju pemulihan +1 nyawa berikutnya pada waktu `now`. */
export function remainingMs(s: UserState, now: number): number {
  if (s.current_lives >= MAX_LIVES) return 0;
  const totalElapsed = computeTotalElapsed(s, now);
  const gained = Math.floor(totalElapsed / COOLDOWN_MS);
  if (s.current_lives + gained >= MAX_LIVES) return 0;
  const mod = totalElapsed % COOLDOWN_MS;
  return Math.max(0, COOLDOWN_MS - mod);
}

/** Sisa waktu (ms) menuju nyawa penuh (MAX_LIVES = 3/3) pada waktu `now`. */
export function fullLivesRemainingMs(s: UserState, now: number): number {
  if (s.current_lives >= MAX_LIVES) return 0;
  const missingLives = MAX_LIVES - s.current_lives;
  const totalNeeded = missingLives * COOLDOWN_MS;
  const totalElapsed = computeTotalElapsed(s, now);
  return Math.max(0, totalNeeded - totalElapsed);
}

/** True jika minimal +1 nyawa sudah siap dipulihkan pada waktu `now` namun belum di-settle. */
export function hasPendingLifeRecovery(s: UserState, now: number): boolean {
  if (s.current_lives >= MAX_LIVES) return false;
  return computeTotalElapsed(s, now) >= COOLDOWN_MS;
}

/** Mulai timer regenerasi jika sebelumnya penuh; bila sudah berjalan, pertahankan timer berjalan. */
export function startCooldown(s: UserState, now: number, nextLives: number): UserState {
  const clampedLives = Math.max(0, Math.min(MAX_LIVES, nextLives));
  if (clampedLives >= MAX_LIVES) {
    return {
      ...s,
      current_lives: MAX_LIVES,
      last_life_regen_timestamp: null,
      is_in_cooldown: false,
      cooldown_elapsed_ms: 0,
      last_seen_ms: null,
    };
  }

  // Jika sudah dalam proses regenerasi (< 3 nyawa), settle dulu agar progres waktu tidak hilang
  const alreadyRegenerating =
    s.is_in_cooldown && (s.last_seen_ms !== null || s.last_life_regen_timestamp !== null);
  const settledBeforeLoss = alreadyRegenerating ? settle(s, now) : s;
  const regenTs =
    alreadyRegenerating && settledBeforeLoss.last_life_regen_timestamp
      ? settledBeforeLoss.last_life_regen_timestamp
      : new Date(now).toISOString();

  return {
    ...settledBeforeLoss,
    current_lives: clampedLives,
    last_life_regen_timestamp: regenTs,
    last_life_lost_timestamp: new Date(now).toISOString(),
    is_in_cooldown: true,
    cooldown_elapsed_ms: alreadyRegenerating ? settledBeforeLoss.cooldown_elapsed_ms : 0,
    last_seen_ms: now,
  };
}

/**
 * "Checkpoint": lipat waktu yang sudah lewat ke cooldown_elapsed_ms.
 * Setiap kelipatan COOLDOWN_MS (1 jam) memulihkan +1 nyawa hingga MAX_LIVES (3).
 */
export function settle(s: UserState, now: number): UserState {
  if (s.current_lives >= MAX_LIVES) {
    if (
      !s.is_in_cooldown &&
      s.cooldown_elapsed_ms === 0 &&
      s.last_seen_ms === null &&
      s.last_life_regen_timestamp === null
    ) {
      return s;
    }
    return {
      ...s,
      current_lives: MAX_LIVES,
      last_life_regen_timestamp: null,
      is_in_cooldown: false,
      cooldown_elapsed_ms: 0,
      last_seen_ms: null,
    };
  }

  const anchor = resolveAnchorMs(s, now);
  const delta = Math.max(0, now - anchor);
  const totalElapsed = s.cooldown_elapsed_ms + delta;
  const gained = Math.floor(totalElapsed / COOLDOWN_MS);

  if (gained > 0) {
    const recoveredLives = Math.min(MAX_LIVES, s.current_lives + gained);
    if (recoveredLives >= MAX_LIVES) {
      return {
        ...s,
        current_lives: MAX_LIVES,
        last_life_regen_timestamp: null,
        is_in_cooldown: false,
        cooldown_elapsed_ms: 0,
        last_seen_ms: null,
      };
    }

    const remainderMs = totalElapsed % COOLDOWN_MS;
    const nextAnchorMs = Math.max(anchor, now);
    return {
      ...s,
      current_lives: recoveredLives,
      last_life_regen_timestamp: new Date(nextAnchorMs - remainderMs).toISOString(),
      is_in_cooldown: true,
      cooldown_elapsed_ms: remainderMs,
      last_seen_ms: nextAnchorMs,
    };
  }

  return {
    ...s,
    last_life_regen_timestamp:
      s.last_life_regen_timestamp ?? new Date(anchor - s.cooldown_elapsed_ms).toISOString(),
    is_in_cooldown: true,
    cooldown_elapsed_ms: totalElapsed,
    last_seen_ms: Math.max(anchor, now),
  };
}

/** 3599000 -> "00:59:59" */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
}
