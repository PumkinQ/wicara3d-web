"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Obstacle } from "./Obstacle";
import {
  getObstacleSpawnDistance,
  TARGET_SYLLABLES_LIST,
  type TargetSyllable,
} from "@/types/gameplay";

interface ActiveObstacle {
  id: number;
  syllable: TargetSyllable;
  z: number;
  isDestroying: boolean;
  hasTriggeredStop: boolean;
}

interface ObstacleSpawnerProps {
  isRunning: boolean;
  speed?: number;
  score: number;
  onReachObstacle: (syllable: TargetSyllable) => void;
  triggerCorrectAnswerRef: React.MutableRefObject<(() => void) | null>;
  triggerSkipObstacleRef?: React.MutableRefObject<(() => void) | null>;
  instantSpawnRef: React.MutableRefObject<(() => void) | null>;
  onObstacleDestroyed: () => void;
}

export function ObstacleSpawner({
  isRunning,
  speed = 10,
  score,
  onReachObstacle,
  triggerCorrectAnswerRef,
  triggerSkipObstacleRef,
  instantSpawnRef,
  onObstacleDestroyed,
}: ObstacleSpawnerProps) {
  const obstacleGroupRef = useRef<THREE.Group>(null);
  const nextIdRef = useRef(1);
  const scoreRef = useRef(score);

  useEffect(() => {
    scoreRef.current = score;
  }, [score]);

  // Active obstacle state
  const [obstacle, setObstacle] = useState<ActiveObstacle | null>(null);
  const obstacleRef = useRef<ActiveObstacle | null>(null);

  // Synchronize ref with state
  useEffect(() => {
    obstacleRef.current = obstacle;
  }, [obstacle]);

  // Spawner function: picks random syllable and positions it at spawn distance ahead
  const spawnNewObstacle = useCallback((customZ?: number) => {
    const randomIdx = Math.floor(Math.random() * TARGET_SYLLABLES_LIST.length);
    const syllable = TARGET_SYLLABLES_LIST[randomIdx];
    const spawnZ = customZ ?? -getObstacleSpawnDistance(scoreRef.current);

    const newObstacle: ActiveObstacle = {
      id: nextIdRef.current++,
      syllable,
      z: spawnZ,
      isDestroying: false,
      hasTriggeredStop: false,
    };

    setObstacle(newObstacle);
    obstacleRef.current = newObstacle;

    if (obstacleGroupRef.current) {
      obstacleGroupRef.current.position.z = spawnZ;
    }
  }, []);

  // Initial spawn on mount only (do not re-spawn when score updates during destruction)
  useEffect(() => {
    spawnNewObstacle();
  }, [spawnNewObstacle]);

  // Expose function to trigger correct answer destruction, skip obstacle, and debug spawn
  useEffect(() => {
    triggerCorrectAnswerRef.current = () => {
      const cur = obstacleRef.current;
      if (!cur || cur.isDestroying) return;

      const updated: ActiveObstacle = {
        ...cur,
        isDestroying: true,
      };
      setObstacle(updated);
      obstacleRef.current = updated;
    };

    // Skip current obstacle when player fails twice (lewati rintangan)
    if (triggerSkipObstacleRef) {
      triggerSkipObstacleRef.current = () => {
        spawnNewObstacle();
      };
    }

    // Expose debug shortcut to bring obstacle to 3.2m immediately
    instantSpawnRef.current = () => {
      const cur = obstacleRef.current;
      if (!cur) {
        spawnNewObstacle(-3.2);
      } else {
        cur.z = -3.2;
        cur.hasTriggeredStop = false;
        cur.isDestroying = false;
        setObstacle({ ...cur });
        if (obstacleGroupRef.current) {
          obstacleGroupRef.current.position.z = -3.2;
        }
      }
    };

    return () => {
      triggerCorrectAnswerRef.current = null;
      if (triggerSkipObstacleRef) {
        triggerSkipObstacleRef.current = null;
      }
      instantSpawnRef.current = null;
    };
  }, [spawnNewObstacle, triggerCorrectAnswerRef, triggerSkipObstacleRef, instantSpawnRef]);

  useFrame((_, delta) => {
    const cur = obstacleRef.current;
    if (!cur || !obstacleGroupRef.current) return;

    const safeDelta = Math.min(delta, 0.1);

    // If running and not yet stopped at prompt: move obstacle toward player (+Z)
    if (isRunning && !cur.hasTriggeredStop && !cur.isDestroying) {
      cur.z += speed * safeDelta;
      obstacleGroupRef.current.position.z = cur.z;

      // Detection at ~3 meters in front of character (character at z = 0, obstacle at z >= -3.0)
      if (cur.z >= -3.0) {
        cur.z = -3.0; // Snap cleanly at 3 meters
        cur.hasTriggeredStop = true;
        obstacleGroupRef.current.position.z = -3.0;
        setObstacle({ ...cur });
        onReachObstacle(cur.syllable);
      }
    }
  });

  const handleDestroyComplete = () => {
    onObstacleDestroyed();
    // Spawn the next obstacle ahead based on updated intensity
    spawnNewObstacle();
  };

  if (!obstacle) return null;

  return (
    <group ref={obstacleGroupRef} position={[0, 0, obstacle.z]}>
      <Obstacle
        key={obstacle.id}
        syllable={obstacle.syllable}
        position={[0, 0, 0]}
        isDestroying={obstacle.isDestroying}
        onDestroyComplete={handleDestroyComplete}
      />
    </group>
  );
}
