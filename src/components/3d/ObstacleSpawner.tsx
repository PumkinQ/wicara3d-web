"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Obstacle } from "./Obstacle";
import { OBSTACLE_STOP_Z } from "./infinityRunHelpers";
import {
  OBSTACLE_LOOKAHEAD_Z,
  TARGET_SYLLABLES_LIST,
  getObstacleGap,
  getObstaclesClearedFromScore,
  type TargetSyllable,
} from "@/types/gameplay";

interface ActiveObstacle {
  id: number;
  syllable: TargetSyllable;
  z: number;
  isDestroying: boolean;
  hasTriggeredStop: boolean;
}

interface ObstacleView {
  id: number;
  syllable: TargetSyllable;
  initialZ: number;
  isDestroying: boolean;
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

function pickRandomSyllable(): TargetSyllable {
  const randomIdx = Math.floor(Math.random() * TARGET_SYLLABLES_LIST.length);
  return TARGET_SYLLABLES_LIST[randomIdx];
}

function findNearestUncleared(list: ActiveObstacle[]): ActiveObstacle | null {
  let nearest: ActiveObstacle | null = null;
  for (const obs of list) {
    if (obs.isDestroying) continue;
    if (!nearest || obs.z > nearest.z) {
      nearest = obs;
    }
  }
  return nearest;
}

interface QueuedObstacleNodeProps {
  id: number;
  syllable: TargetSyllable;
  initialZ: number;
  isDestroying: boolean;
  onMountGroup: (id: number, group: THREE.Group) => void;
  onUnmountGroup: (id: number) => void;
  onDestroyComplete: (id: number) => void;
}

function QueuedObstacleNode({
  id,
  syllable,
  initialZ,
  isDestroying,
  onMountGroup,
  onUnmountGroup,
  onDestroyComplete,
}: QueuedObstacleNodeProps) {
  const groupRef = useRef<THREE.Group>(null);
  const initialZRef = useRef(initialZ);
  const onMountRef = useRef(onMountGroup);
  const onUnmountRef = useRef(onUnmountGroup);

  useEffect(() => {
    onMountRef.current = onMountGroup;
    onUnmountRef.current = onUnmountGroup;
  }, [onMountGroup, onUnmountGroup]);

  // Set initial Z once on mount so parent React re-renders never reset animated group.position.z
  useLayoutEffect(() => {
    const el = groupRef.current;
    if (!el) return;
    el.position.set(0, 0, initialZRef.current);
    onMountRef.current(id, el);
    return () => {
      onUnmountRef.current(id);
    };
  }, [id]);

  const handleComplete = useCallback(() => {
    onDestroyComplete(id);
  }, [id, onDestroyComplete]);

  return (
    <group ref={groupRef}>
      <Obstacle
        syllable={syllable}
        position={[0, 0, 0]}
        isDestroying={isDestroying}
        onDestroyComplete={handleComplete}
      />
    </group>
  );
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
  const groupRefs = useRef<Map<number, THREE.Group>>(new Map());
  const nextIdRef = useRef(1);
  const scoreRef = useRef(score);

  useEffect(() => {
    scoreRef.current = score;
  }, [score]);

  // Separate mutable queue ref from immutable React view snapshots for React 19 lint cleanliness
  const [obstacles, setObstacles] = useState<ObstacleView[]>([]);
  const queueRef = useRef<ActiveObstacle[]>([]);

  // Populates upcoming obstacles ahead along the track up to OBSTACLE_LOOKAHEAD_Z
  const ensureLookaheadQueue = useCallback((list: ActiveObstacle[]): boolean => {
    const cleared = getObstaclesClearedFromScore(scoreRef.current);
    let hasAny = false;
    let furthestZ = 0;
    let unclearedCount = 0;

    for (const obs of list) {
      if (!obs.isDestroying) {
        unclearedCount++;
      }
      if (!hasAny || obs.z < furthestZ) {
        furthestZ = obs.z;
        hasAny = true;
      }
    }

    let changed = false;

    if (!hasAny) {
      const firstSpawnZ = -getObstacleGap(cleared, true);
      list.push({
        id: nextIdRef.current++,
        syllable: pickRandomSyllable(),
        z: firstSpawnZ,
        isDestroying: false,
        hasTriggeredStop: false,
      });
      furthestZ = firstSpawnZ;
      unclearedCount = 1;
      changed = true;
    }

    while (furthestZ > OBSTACLE_LOOKAHEAD_Z) {
      const nextGap = getObstacleGap(cleared + unclearedCount, true);
      const nextSpawnZ = furthestZ - nextGap;
      list.push({
        id: nextIdRef.current++,
        syllable: pickRandomSyllable(),
        z: nextSpawnZ,
        isDestroying: false,
        hasTriggeredStop: false,
      });
      furthestZ = nextSpawnZ;
      unclearedCount++;
      changed = true;
    }

    return changed;
  }, []);

  const syncQueueState = useCallback(() => {
    ensureLookaheadQueue(queueRef.current);
    setObstacles(
      queueRef.current.map((obs) => ({
        id: obs.id,
        syllable: obs.syllable,
        initialZ: obs.z,
        isDestroying: obs.isDestroying,
      })),
    );
  }, [ensureLookaheadQueue]);

  // Initial lookahead queue population on mount
  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      if (queueRef.current.length === 0) {
        syncQueueState();
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [syncQueueState]);

  // Expose imperative actions targeting the nearest active obstacle in the queue
  useEffect(() => {
    triggerCorrectAnswerRef.current = () => {
      const nearest = findNearestUncleared(queueRef.current);
      if (!nearest) return;

      nearest.isDestroying = true;
      syncQueueState();
    };

    if (triggerSkipObstacleRef) {
      triggerSkipObstacleRef.current = () => {
        const nearest = findNearestUncleared(queueRef.current);
        if (nearest) {
          queueRef.current = queueRef.current.filter((obs) => obs.id !== nearest.id);
          groupRefs.current.delete(nearest.id);
        }
        syncQueueState();
      };
    }

    instantSpawnRef.current = () => {
      if (queueRef.current.length === 0) {
        ensureLookaheadQueue(queueRef.current);
      }
      const nearest = findNearestUncleared(queueRef.current);
      if (!nearest) return;

      const shiftZ = nearest.z < -3.2 ? -3.2 - nearest.z : 0;
      for (const obs of queueRef.current) {
        if (obs.isDestroying) continue;
        obs.z += shiftZ;
        const group = groupRefs.current.get(obs.id);
        if (group) {
          group.position.z = obs.z;
        }
      }

      nearest.z = -3.2;
      nearest.hasTriggeredStop = false;
      nearest.isDestroying = false;
      const nearestGroup = groupRefs.current.get(nearest.id);
      if (nearestGroup) {
        nearestGroup.position.z = -3.2;
      }

      syncQueueState();
    };

    return () => {
      triggerCorrectAnswerRef.current = null;
      if (triggerSkipObstacleRef) {
        triggerSkipObstacleRef.current = null;
      }
      instantSpawnRef.current = null;
    };
  }, [
    ensureLookaheadQueue,
    syncQueueState,
    triggerCorrectAnswerRef,
    triggerSkipObstacleRef,
    instantSpawnRef,
  ]);

  useFrame((_, delta) => {
    const list = queueRef.current;
    if (!isRunning || list.length === 0) return;

    const nearest = findNearestUncleared(list);
    const hasDestroying = list.some((obs) => obs.isDestroying);
    if (!nearest || nearest.hasTriggeredStop || hasDestroying) return;

    const safeDelta = Math.min(delta, 0.1);
    const maxStep = Math.max(0, OBSTACLE_STOP_Z - nearest.z);
    const dz = Math.min(speed * safeDelta, maxStep);

    const nextQueue = list.map((obs) => {
      if (obs.isDestroying) return obs;
      const nextZ = obs.z + dz;
      const group = groupRefs.current.get(obs.id);
      if (group) {
        group.position.z = nextZ;
      }
      return { ...obs, z: nextZ };
    });

    queueRef.current = nextQueue;
    const updatedNearest = findNearestUncleared(nextQueue);

    if (updatedNearest && updatedNearest.z >= OBSTACLE_STOP_Z - 1e-4) {
      updatedNearest.z = OBSTACLE_STOP_Z;
      updatedNearest.hasTriggeredStop = true;
      const nearestGroup = groupRefs.current.get(updatedNearest.id);
      if (nearestGroup) {
        nearestGroup.position.z = OBSTACLE_STOP_Z;
      }
      onReachObstacle(updatedNearest.syllable);
    } else if (ensureLookaheadQueue(nextQueue)) {
      syncQueueState();
    }
  });

  const handleMountGroup = useCallback((id: number, group: THREE.Group) => {
    const latest = queueRef.current.find((obs) => obs.id === id);
    if (latest) {
      group.position.z = latest.z;
    }
    groupRefs.current.set(id, group);
  }, []);

  const handleUnmountGroup = useCallback((id: number) => {
    groupRefs.current.delete(id);
  }, []);

  const handleDestroyComplete = useCallback(
    (destroyedId: number) => {
      queueRef.current = queueRef.current.filter((obs) => obs.id !== destroyedId);
      groupRefs.current.delete(destroyedId);
      onObstacleDestroyed();
      syncQueueState();
    },
    [onObstacleDestroyed, syncQueueState],
  );

  if (obstacles.length === 0) return null;

  return (
    <>
      {obstacles.map((obs) => (
        <QueuedObstacleNode
          key={obs.id}
          id={obs.id}
          syllable={obs.syllable}
          initialZ={obs.initialZ}
          isDestroying={obs.isDestroying}
          onMountGroup={handleMountGroup}
          onUnmountGroup={handleUnmountGroup}
          onDestroyComplete={handleDestroyComplete}
        />
      ))}
    </>
  );
}
