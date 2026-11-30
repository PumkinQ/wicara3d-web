"use client";

import React, { useEffect } from "react";
import * as THREE from "three";
import { Clone, useGLTF } from "@react-three/drei";
import type { Season } from "@/types/gameplay";

export type TrackVariant = 1 | 2;

export const TRACK_MODEL_PATHS: Record<Season, Record<TrackVariant, string>> = {
  cerah: {
    1: "/models/stages/track_cerah_1.glb",
    2: "/models/stages/track_cerah_2.glb",
  },
  hujan: {
    1: "/models/stages/track_hujan_1.glb",
    2: "/models/stages/track_hujan_2.glb",
  },
  salju: {
    1: "/models/stages/track_salju_1.glb",
    2: "/models/stages/track_salju_2.glb",
  },
};

interface TrackSegmentProps {
  season?: Season;
  variant: TrackVariant;
  position?: [number, number, number];
}

export function TrackSegment({
  season = "cerah",
  variant,
  position = [0, 0, 0],
}: TrackSegmentProps) {
  const modelPath = TRACK_MODEL_PATHS[season][variant];
  const { scene } = useGLTF(modelPath);

  useEffect(() => {
    scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
  }, [scene]);

  return (
    <group position={position}>
      <Clone object={scene} castShadow receiveShadow />
    </group>
  );
}

// Preload all 6 seasonal track models for instantaneous switching
useGLTF.preload(TRACK_MODEL_PATHS.cerah[1]);
useGLTF.preload(TRACK_MODEL_PATHS.cerah[2]);
useGLTF.preload(TRACK_MODEL_PATHS.hujan[1]);
useGLTF.preload(TRACK_MODEL_PATHS.hujan[2]);
useGLTF.preload(TRACK_MODEL_PATHS.salju[1]);
useGLTF.preload(TRACK_MODEL_PATHS.salju[2]);
