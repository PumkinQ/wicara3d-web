"use client";

import React, { useRef, useState } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { TrackSegment, type TrackVariant } from "./TrackSegment";
import type { Season } from "@/types/gameplay";

export const SEGMENT_LENGTH = 12; // Each module is exactly 12 meters along -Z
export const SEGMENT_COUNT = 5; // 5 sequential segments
export const TOTAL_TRACK_LENGTH = SEGMENT_LENGTH * SEGMENT_COUNT; // 60 meters
export const DESPAWN_Z = 14; // Passed behind camera threshold

interface InfiniteTrackProps {
  isRunning: boolean;
  speed?: number; // Speed in meters/second (default: 10 m/s)
  season?: Season;
}

interface TrackSlotConfig {
  initialZ: number;
  initialVariant: TrackVariant;
}

// 5 initial segments arranged sequentially along -Z:
// Segment 0: z = 12  -> covers [0, 12] (under camera at 5.2 and character at 0)
// Segment 1: z = 0   -> covers [-12, 0]
// Segment 2: z = -12 -> covers [-24, -12]
// Segment 3: z = -24 -> covers [-36, -24]
// Segment 4: z = -36 -> covers [-48, -36]
const SLOTS_CONFIG: readonly TrackSlotConfig[] = [
  { initialZ: 12, initialVariant: 1 },
  { initialZ: 0, initialVariant: 2 },
  { initialZ: -12, initialVariant: 1 },
  { initialZ: -24, initialVariant: 2 },
  { initialZ: -36, initialVariant: 1 },
];

function TrackSlot({
  initialZ,
  initialVariant,
  isRunning,
  speed,
  activeSeason,
}: {
  initialZ: number;
  initialVariant: TrackVariant;
  isRunning: boolean;
  speed: number;
  activeSeason: Season;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const zRef = useRef(initialZ);
  const variantRef = useRef<TrackVariant>(initialVariant);

  // Slot displays current season and variant; updates when wrapping at horizon
  const [slotMeta, setSlotMeta] = useState<{
    season: Season;
    variant: TrackVariant;
  }>({
    season: activeSeason,
    variant: initialVariant,
  });

  useFrame((_, delta) => {
    if (!isRunning) return;

    const safeDelta = Math.min(delta, 0.1);
    zRef.current += speed * safeDelta;

    // When segment passes behind camera (z > 14), wrap to the front without any gap
    if (zRef.current > DESPAWN_Z) {
      zRef.current -= TOTAL_TRACK_LENGTH;

      // Alternate variant on each wrap for continuous alternating pattern
      const nextVariant: TrackVariant = variantRef.current === 1 ? 2 : 1;
      variantRef.current = nextVariant;

      // When spawning at the horizon, take on the current season!
      setSlotMeta({
        season: activeSeason,
        variant: nextVariant,
      });
    }

    if (groupRef.current) {
      groupRef.current.position.z = zRef.current;
    }
  });

  return (
    <group ref={groupRef} position={[0, 0, initialZ]}>
      <TrackSegment season={slotMeta.season} variant={slotMeta.variant} />
    </group>
  );
}

export function InfiniteTrack({
  isRunning,
  speed = 10,
  season = "cerah",
}: InfiniteTrackProps) {
  return (
    <group name="InfiniteTrack">
      {SLOTS_CONFIG.map((config, index) => (
        <TrackSlot
          key={index}
          initialZ={config.initialZ}
          initialVariant={config.initialVariant}
          isRunning={isRunning}
          speed={speed}
          activeSeason={season}
        />
      ))}
    </group>
  );
}
