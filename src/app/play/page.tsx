"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { PlayHUD } from "@/components/ui/PlayHUD";
import { PhonemePromptModal } from "@/components/ui/PhonemePromptModal";
import { MouthGuideModal } from "@/components/ui/MouthGuideModal";
import { DebugPanel } from "@/components/ui/DebugPanel";
import type { CharacterAnimation } from "@/components/3d/Character";
import {
  getSeasonFromScore,
  getIntensityLevel,
  type TargetSyllable,
} from "@/types/gameplay";
import { RotateCcw } from "lucide-react";

// Dynamically import GameCanvas with SSR disabled to guarantee clean WebGL initialization
const GameCanvas = dynamic(
  () => import("@/components/3d/GameCanvas").then((mod) => mod.GameCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#87e8ff]">
        <div className="flex flex-col items-center gap-4 p-6 rounded-2xl bg-white/90 shadow-xl border-4 border-amber-300">
          <div className="w-12 h-12 border-4 border-sky-400 border-t-amber-400 rounded-full animate-spin" />
          <p className="text-lg font-bold text-sky-900 tracking-wide">
            Menyiapkan Arena 3D...
          </p>
        </div>
      </div>
    ),
  }
);

export default function PlayPage() {
  // Game states
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [isKeyPressed, setIsKeyPressed] = useState(false);

  // Active prompt states
  const [isPromptOpen, setIsPromptOpen] = useState(false);
  const [activeSyllable, setActiveSyllable] = useState<TargetSyllable>("BU");
  const [failCount, setFailCount] = useState(0);
  const [isMouthGuideOpen, setIsMouthGuideOpen] = useState(false);

  // Character animation override (Cheer, Hurt)
  const [animOverride, setAnimOverride] = useState<CharacterAnimation | null>(null);
  const animTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Refs for spawner triggers
  const triggerCorrectAnswerRef = useRef<(() => void) | null>(null);
  const triggerSkipObstacleRef = useRef<(() => void) | null>(null);
  const instantSpawnRef = useRef<(() => void) | null>(null);

  // Derived gameplay variables
  const season = getSeasonFromScore(score);
  const intensityLevel = getIntensityLevel(score);

  // Track is running only when key/button is held AND no modal is blocking AND not in cheer/hurt animation
  const isRunning =
    isKeyPressed &&
    !isPromptOpen &&
    !isMouthGuideOpen &&
    animOverride === null &&
    lives > 0;

  // Determine active character animation
  const characterAnimation: CharacterAnimation =
    animOverride ?? (isRunning ? "Run" : "Idle");

  // Keyboard Spacebar Handlers
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        setIsKeyPressed(true);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        e.preventDefault();
        setIsKeyPressed(false);
      }
    };

    const handleBlur = () => {
      setIsKeyPressed(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleBlur);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", handleBlur);
    };
  }, []);

  // Called when character approaches ~3m from obstacle
  const handleReachObstacle = useCallback((syllable: TargetSyllable) => {
    setActiveSyllable(syllable);
    setFailCount(0);
    setIsPromptOpen(true);
    setIsMouthGuideOpen(false);
  }, []);

  // Handle Correct Syllable Pronunciation / Simulation
  const handleSimulateCorrect = useCallback(() => {
    setIsPromptOpen(false);
    setIsMouthGuideOpen(false);
    setFailCount(0);

    // 1. Trigger Three.js obstacle destruction (shake + shrink + particle burst)
    triggerCorrectAnswerRef.current?.();

    // 2. Play Character Cheer animation for 1.5 seconds
    if (animTimeoutRef.current) clearTimeout(animTimeoutRef.current);
    setAnimOverride("Cheer");
    animTimeoutRef.current = setTimeout(() => {
      setAnimOverride(null);
    }, 1500);

    // 3. Award +50 points
    setScore((s) => s + 50);
  }, []);

  // Handle Incorrect Syllable Pronunciation / Simulation
  const handleSimulateIncorrect = useCallback(() => {
    if (failCount === 0) {
      // First Failure: Show Warning Modal with 3D Mouth Guide (Nyawa belum berkurang)
      setFailCount(1);
      setIsPromptOpen(false);
      setIsMouthGuideOpen(true);
    } else {
      // Second Failure:
      // 1. Reduce Life by 1
      setLives((l) => Math.max(0, l - 1));
      setIsPromptOpen(false);
      setIsMouthGuideOpen(false);
      setFailCount(0);

      // 2. Skip / reset current obstacle so character moves forward to the next challenge
      triggerSkipObstacleRef.current?.();

      // 3. Play Character Hurt animation for 1.3 seconds
      if (animTimeoutRef.current) clearTimeout(animTimeoutRef.current);
      setAnimOverride("Hurt");
      animTimeoutRef.current = setTimeout(() => {
        setAnimOverride(null);
      }, 1300);
    }
  }, [failCount]);

  // Handle Retry from Mouth Guide Modal (returns to phoneme challenge with failCount preserved at 1)
  const handleRetryFromGuide = useCallback(() => {
    setIsMouthGuideOpen(false);
    setIsPromptOpen(true);
  }, []);

  const handleObstacleDestroyed = useCallback(() => {
    // Called after obstacle finishes destruction animation
  }, []);

  // Restart game handler when lives reach 0
  const handleRestartGame = () => {
    setLives(3);
    setScore(0);
    setFailCount(0);
    setIsPromptOpen(false);
    setIsMouthGuideOpen(false);
    setAnimOverride(null);
    triggerSkipObstacleRef.current?.();
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#87e8ff]">
      {/* 3D WebGL Canvas Layer */}
      <GameCanvas
        isRunning={isRunning}
        animation={characterAnimation}
        trackSpeed={10}
        season={season}
        score={score}
        onReachObstacle={handleReachObstacle}
        triggerCorrectAnswerRef={triggerCorrectAnswerRef}
        triggerSkipObstacleRef={triggerSkipObstacleRef}
        instantSpawnRef={instantSpawnRef}
        onObstacleDestroyed={handleObstacleDestroyed}
      />

      {/* Head-Up Display (Score, Lives, Season, Intensity, Run button) */}
      <PlayHUD
        isRunning={isRunning}
        score={score}
        lives={lives}
        season={season}
        intensityLevel={intensityLevel}
        hideControls={isMouthGuideOpen || isPromptOpen || lives === 0}
        onRunStart={() => setIsKeyPressed(true)}
        onRunEnd={() => setIsKeyPressed(false)}
      />

      {/* Phoneme Prompt Modal when stopped at obstacle */}
      <PhonemePromptModal
        isOpen={isPromptOpen && lives > 0}
        syllable={activeSyllable}
        failCount={failCount}
        onSimulateCorrect={handleSimulateCorrect}
        onSimulateIncorrect={handleSimulateIncorrect}
      />

      {/* Warning & 3D Mouth Guide Modal on First Failure */}
      <MouthGuideModal
        isOpen={isMouthGuideOpen && lives > 0}
        syllable={activeSyllable}
        onRetry={handleRetryFromGuide}
      />

      {/* Game Over Modal when lives are exhausted */}
      {lives === 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs select-none animate-in fade-in">
          <div className="w-full max-w-sm bg-white rounded-3xl p-6 sm:p-7 shadow-2xl border-4 border-rose-400 flex flex-col items-center gap-4 text-center">
            <span className="text-5xl">💔</span>
            <div>
              <h3 className="text-2xl font-black text-sky-950">
                Nyawa Habis!
              </h3>
              <p className="text-sm font-semibold text-sky-700 mt-1">
                Skor Akhir: <span className="font-extrabold text-amber-600 font-mono text-base">{score} PTS</span>
              </p>
            </div>
            <button
              type="button"
              onClick={handleRestartGame}
              className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-105 active:scale-95 text-white font-extrabold text-base shadow-lg transition-all flex items-center justify-center gap-2 border-2 border-emerald-300"
            >
              <RotateCcw className="w-5 h-5" />
              <span>Main Lagi</span>
            </button>
          </div>
        </div>
      )}

      {/* Temporary Debug Testing Panel */}
      <DebugPanel
        score={score}
        season={season}
        intensityLevel={intensityLevel}
        onAddScore={(amount) => setScore((s) => s + amount)}
        onSimulateCorrect={handleSimulateCorrect}
        onSimulateIncorrect={handleSimulateIncorrect}
        onInstantSpawn={() => instantSpawnRef.current?.()}
      />
    </main>
  );
}
