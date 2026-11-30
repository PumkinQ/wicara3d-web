"use client";

import React, { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import { GameScene } from "./GameScene";
import type { CharacterAnimation } from "./Character";
import type { Season, TargetSyllable } from "@/types/gameplay";

interface GameCanvasProps {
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

function Loader() {
  return (
    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#87e8ff]/90 backdrop-blur-xs">
      <div className="flex flex-col items-center gap-4 p-6 rounded-2xl bg-white/90 shadow-xl border-4 border-amber-300">
        <div className="w-12 h-12 border-4 border-sky-400 border-t-amber-400 rounded-full animate-spin" />
        <p className="text-lg font-bold text-sky-900 tracking-wide">
          Memuat Lintasan Wicara3D...
        </p>
      </div>
    </div>
  );
}

export function GameCanvas({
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
}: GameCanvasProps) {
  return (
    <div className="relative w-full h-full select-none">
      <Suspense fallback={<Loader />}>
        <Canvas
          shadows
          camera={{
            position: [0, 3.2, 5.2],
            fov: 52,
            near: 0.1,
            far: 100,
          }}
          dpr={[1, 2]}
          gl={{
            antialias: true,
            alpha: false,
            powerPreference: "high-performance",
          }}
          className="w-full h-full"
        >
          <GameScene
            isRunning={isRunning}
            animation={animation}
            trackSpeed={trackSpeed}
            season={season}
            score={score}
            onReachObstacle={onReachObstacle}
            triggerCorrectAnswerRef={triggerCorrectAnswerRef}
            triggerSkipObstacleRef={triggerSkipObstacleRef}
            instantSpawnRef={instantSpawnRef}
            onObstacleDestroyed={onObstacleDestroyed}
          />
        </Canvas>
      </Suspense>
    </div>
  );
}
