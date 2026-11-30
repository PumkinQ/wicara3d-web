"use client";

import React from "react";
import { ThirdPersonCamera } from "./ThirdPersonCamera";
import { CartoonEnvironment } from "./CartoonEnvironment";
import { Character, type CharacterAnimation } from "./Character";
import { InfiniteTrack } from "./InfiniteTrack";
import { ObstacleSpawner } from "./ObstacleSpawner";
import type { Season, TargetSyllable } from "@/types/gameplay";

interface GameSceneProps {
  isRunning: boolean;
  animation?: CharacterAnimation;
  trackSpeed?: number;
  season?: Season;
  score: number;
  onReachObstacle: (syllable: TargetSyllable) => void;
  triggerCorrectAnswerRef: React.MutableRefObject<(() => void) | null>;
  triggerSkipObstacleRef?: React.MutableRefObject<(() => void) | null>;
  instantSpawnRef: React.MutableRefObject<(() => void) | null>;
  onObstacleDestroyed: () => void;
}

export function GameScene({
  isRunning,
  animation,
  trackSpeed = 10,
  season = "cerah",
  score,
  onReachObstacle,
  triggerCorrectAnswerRef,
  triggerSkipObstacleRef,
  instantSpawnRef,
  onObstacleDestroyed,
}: GameSceneProps) {
  // Determine character animation priority: explicit override > isRunning ? Run : Idle
  const activeAnimation: CharacterAnimation = animation ?? (isRunning ? "Run" : "Idle");

  return (
    <>
      {/* Third-person camera at [0, 3.2, 5.2] looking forward to [0, 1.1, -4] */}
      <ThirdPersonCamera position={[0, 3.2, 5.2]} target={[0, 1.1, -4]} />

      {/* Dynamic multi-season cartoon lighting, sky colors, fog, and rain/snow particles */}
      <CartoonEnvironment season={season} />

      {/* Character at (0, 0, 0) facing -Z */}
      <Character animation={activeAnimation} position={[0, 0, 0]} />

      {/* 5-segment infinite treadmill track adapting to current season upon wrapping */}
      <InfiniteTrack isRunning={isRunning} speed={trackSpeed} season={season} />

      {/* Obstacle Spawner: spawns obstacles at x = 0 along the path */}
      <ObstacleSpawner
        isRunning={isRunning}
        speed={trackSpeed}
        score={score}
        onReachObstacle={onReachObstacle}
        triggerCorrectAnswerRef={triggerCorrectAnswerRef}
        triggerSkipObstacleRef={triggerSkipObstacleRef}
        instantSpawnRef={instantSpawnRef}
        onObstacleDestroyed={onObstacleDestroyed}
      />
    </>
  );
}
