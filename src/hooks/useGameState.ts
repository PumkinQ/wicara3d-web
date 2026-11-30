"use client";
// src/hooks/useGameState.ts
// Satu pintu untuk state game: 3 nyawa, regenerasi 1 nyawa/jam, high score, & statistik per sesi.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  formatCountdown,
  fullLivesRemainingMs,
  hasPendingLifeRecovery,
  remainingMs,
  settle,
} from "@/lib/storage/cooldown";
import { syncClock, trustedNow } from "@/lib/storage/clock";
import { loadGame, reducers, resetGame, saveGame } from "@/lib/storage/data-manager";
import { MAX_LIVES, STORAGE_KEY, type GameData, type SessionEndReason } from "@/types/game";

const CHECKPOINT_MS = 10_000; // simpan progres cooldown tiap 10 detik

const settleData = (d: GameData, now: number): GameData => ({
  ...d,
  user_state: settle(d.user_state, now),
});

export function useGameState() {
  const [data, setData] = useState<GameData | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [fullRemaining, setFullRemaining] = useState(0);
  const ref = useRef<GameData | null>(null);

  /** Terapkan state ke memori & hitung sisa cooldown segera (cegah kedipan "00:00:00"). */
  const applyState = useCallback((next: GameData, now = trustedNow()) => {
    ref.current = next;
    setData(next);
    const regenerating = next.user_state.current_lives < MAX_LIVES;
    setRemaining(regenerating ? remainingMs(next.user_state, now) : 0);
    setFullRemaining(regenerating ? fullLivesRemainingMs(next.user_state, now) : 0);
  }, []);

  /** Satu-satunya jalur perubahan state: update ref + state + sisa cooldown + LocalStorage. */
  const commit = useCallback(
    (next: GameData, now = trustedNow()) => {
      saveGame(next);
      applyState(next, now);
    },
    [applyState],
  );

  const mutate = useCallback(
    (fn: (d: GameData) => GameData) => {
      if (!ref.current) return;
      const next = fn(ref.current);
      if (next !== ref.current) commit(next);
    },
    [commit],
  );

  // Inisialisasi: sinkron jam -> load -> settle (hitung waktu saat app ditutup)
  useEffect(() => {
    let alive = true;
    (async () => {
      await syncClock();
      if (!alive) return;
      const now = trustedNow();
      commit(settleData(loadGame(), now), now);
    })();
    return () => {
      alive = false;
    };
  }, [commit]);

  // Sinkronisasi antar-tab agar state LocalStorage tidak saling menimpa
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== null && e.key !== STORAGE_KEY) return;
      const now = trustedNow();
      applyState(settleData(loadGame(), now), now);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [applyState]);

  // Tick 1 detik untuk countdown + checkpoint berkala
  useEffect(() => {
    let lastCheckpoint = 0;
    const id = setInterval(() => {
      const d = ref.current;
      if (!d || d.user_state.current_lives >= MAX_LIVES) {
        setRemaining(0);
        setFullRemaining(0);
        return;
      }

      const now = trustedNow();
      const left = remainingMs(d.user_state, now);
      const fullLeft = fullLivesRemainingMs(d.user_state, now);
      setRemaining(left);
      setFullRemaining(fullLeft);

      if (
        hasPendingLifeRecovery(d.user_state, now) ||
        left === 0 ||
        now - lastCheckpoint >= CHECKPOINT_MS
      ) {
        lastCheckpoint = now;
        commit(settleData(d, now), now);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [commit]);

  // Simpan checkpoint saat tab disembunyikan/ditutup; sinkron ulang jam saat tab aktif lagi
  useEffect(() => {
    const flush = () => ref.current && saveGame(settleData(ref.current, trustedNow()));
    const onVisible = async () => {
      if (document.hidden) return flush();
      await syncClock();
      mutate((d) => settleData(d, trustedNow()));
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pagehide", flush);
    };
  }, [mutate]);

  const lives = data?.user_state.current_lives ?? 0;
  const highScore = data?.user_state.high_score ?? 0;
  const isRegenerating = data !== null && lives < MAX_LIVES;

  return useMemo(
    () => ({
      ready: data !== null,
      data,
      lives,
      highScore,
      canPlay: data !== null && lives > 0,
      isRegenerating,
      cooldownRemainingMs: remaining,
      cooldownLabel: formatCountdown(remaining), // "00:59:59"
      fullLivesRemainingMs: fullRemaining,
      fullLivesLabel: formatCountdown(fullRemaining), // "02:59:59"
      startNewSession: () => mutate((d) => reducers.startNewSession(d, trustedNow())),
      loseLife: () => mutate((d) => reducers.loseLife(d, trustedNow())),
      recordPhoneme: (p: string, ok: boolean) => mutate((d) => reducers.recordPhoneme(d, p, ok)),
      recordBreath: (sec: number) => mutate((d) => reducers.recordBreath(d, sec)),
      recordBreathMs: (ms: number) => mutate((d) => reducers.recordBreath(d, ms / 1000)),
      recordObstacleCleared: (newScore: number) =>
        mutate((d) => reducers.recordObstacleCleared(d, newScore)),
      finalizeSession: (payload: {
        score: number;
        playTimeSeconds: number;
        endReason: SessionEndReason;
      }) => mutate((d) => reducers.finalizeSession(d, payload)),
      addPlayTime: (sec: number) => mutate((d) => reducers.addPlayTime(d, sec)),
      reset: () => commit(resetGame()),
    }),
    [data, lives, highScore, isRegenerating, remaining, fullRemaining, mutate, commit],
  );
}
