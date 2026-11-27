"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { Clone, useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import type { TargetSyllable } from "@/types/gameplay";

export const OBSTACLE_PATHS: Record<TargetSyllable, string> = {
  BU: "/models/obstacle/obstacle_bu.glb",
  MA: "/models/obstacle/obstacle_ma.glb",
  PA: "/models/obstacle/obstacle_pa.glb",
  TI: "/models/obstacle/obstacle_ti.glb",
};

interface ObstacleProps {
  syllable: TargetSyllable;
  position?: [number, number, number];
  isDestroying?: boolean;
  onDestroyComplete?: () => void;
}

const DEBRIS_COUNT = 24;

interface DebrisTemplate {
  initialX: number;
  initialY: number;
  initialZ: number;
  vx: number;
  vy: number;
  vz: number;
  rotSpeedX: number;
  rotSpeedY: number;
  rotSpeedZ: number;
  baseScale: number;
}

// Deterministic debris parameters generated ONCE at module level (outside render)
const STATIC_DEBRIS: readonly DebrisTemplate[] = (() => {
  const list: DebrisTemplate[] = [];
  for (let i = 0; i < DEBRIS_COUNT; i++) {
    const angle = (i / DEBRIS_COUNT) * Math.PI * 2;
    const r1 = Math.sin(i * 12.34 + 1.1) * 43758.5453;
    const r2 = Math.sin(i * 56.78 + 2.2) * 43758.5453;
    const rnd1 = r1 - Math.floor(r1);
    const rnd2 = r2 - Math.floor(r2);
    const speed = 2.5 + rnd1 * 4.5;

    list.push({
      initialX: (rnd1 - 0.5) * 1.5,
      initialY: 0.8 + rnd2 * 0.8,
      initialZ: (rnd2 - 0.5) * 0.8,
      vx: Math.cos(angle) * speed,
      vy: 3.5 + rnd2 * 5.0,
      vz: Math.sin(angle) * speed,
      rotSpeedX: (rnd1 - 0.5) * 12,
      rotSpeedY: (rnd2 - 0.5) * 12,
      rotSpeedZ: (rnd1 - 0.5) * 12,
      baseScale: 0.12 + rnd1 * 0.14,
    });
  }
  return list;
})();

export function Obstacle({
  syllable,
  position = [0, 0, 0],
  isDestroying = false,
  onDestroyComplete,
}: ObstacleProps) {
  const modelPath = OBSTACLE_PATHS[syllable];
  const { scene } = useGLTF(modelPath);

  const groupRef = useRef<THREE.Group>(null);
  const meshGroupRef = useRef<THREE.Group>(null);
  const debrisGroupRef = useRef<THREE.Group>(null);

  const destroyTimerRef = useRef(0);
  const hasFinishedRef = useRef(false);

  // Enable shadows on obstacle model
  useEffect(() => {
    scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
  }, [scene]);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    const safeDelta = Math.min(delta, 0.1);

    if (isDestroying) {
      destroyTimerRef.current += safeDelta;
      const t = destroyTimerRef.current;

      // 1. Brief jitter shake (0 - 0.22s)
      if (t < 0.22 && meshGroupRef.current) {
        const shakeMag = (0.22 - t) * 0.4;
        const timeNow = performance.now() * 0.05;
        meshGroupRef.current.position.x = Math.sin(timeNow * 1.3) * shakeMag;
        meshGroupRef.current.position.y = Math.cos(timeNow * 1.7) * shakeMag;
        meshGroupRef.current.position.z = Math.sin(timeNow * 2.1) * shakeMag;
      }

      // 2. Rapid shrink (0.15s - 0.5s)
      if (t >= 0.15 && meshGroupRef.current) {
        const shrinkFactor = Math.max(0, 1 - (t - 0.15) / 0.3);
        meshGroupRef.current.scale.set(shrinkFactor, shrinkFactor, shrinkFactor);
        if (shrinkFactor <= 0.01) {
          meshGroupRef.current.visible = false;
        }
      }

      // 3. Debris particle explosion simulation (0.15s - 0.65s)
      if (debrisGroupRef.current) {
        debrisGroupRef.current.visible = true;
        const children = debrisGroupRef.current.children;

        for (let i = 0; i < STATIC_DEBRIS.length; i++) {
          const d = STATIC_DEBRIS[i];
          const mesh = children[i] as THREE.Mesh | undefined;
          if (!mesh) continue;

          // Parabolic trajectory: pos = initial + v*t - 0.5*g*t^2
          const curX = d.initialX + d.vx * t;
          const curY = d.initialY + d.vy * t - 0.5 * 14 * t * t;
          const curZ = d.initialZ + d.vz * t;

          const pScale = Math.max(0, d.baseScale * (1 - t / 0.65));

          mesh.position.set(curX, Math.max(0, curY), curZ);
          mesh.rotation.x = d.rotSpeedX * t;
          mesh.rotation.y = d.rotSpeedY * t;
          mesh.rotation.z = d.rotSpeedZ * t;
          mesh.scale.set(pScale, pScale, pScale);
        }
      }

      // 4. Destruction complete callback
      if (t >= 0.65 && !hasFinishedRef.current) {
        hasFinishedRef.current = true;
        onDestroyComplete?.();
      }
    } else {
      if (meshGroupRef.current) {
        meshGroupRef.current.position.set(0, 0, 0);
        meshGroupRef.current.scale.set(1, 1, 1);
        meshGroupRef.current.visible = true;
      }
      if (debrisGroupRef.current) {
        debrisGroupRef.current.visible = false;
      }
      destroyTimerRef.current = 0;
      hasFinishedRef.current = false;
    }
  });

  return (
    <group ref={groupRef} position={position}>
      {/* Obstacle 3D Model */}
      <group ref={meshGroupRef}>
        <Clone object={scene} castShadow receiveShadow />
      </group>

      {/* Explosion Debris Group */}
      <group ref={debrisGroupRef} visible={false}>
        {STATIC_DEBRIS.map((_, i) => (
          <mesh key={i} castShadow>
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial
              color={
                syllable === "BU"
                  ? "#38bdf8"
                  : syllable === "MA"
                  ? "#fb923c"
                  : syllable === "PA"
                  ? "#4ade80"
                  : "#f43f5e"
              }
              roughness={0.4}
              metalness={0.1}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}

// Preload all 4 obstacle models
useGLTF.preload(OBSTACLE_PATHS.BU);
useGLTF.preload(OBSTACLE_PATHS.MA);
useGLTF.preload(OBSTACLE_PATHS.PA);
useGLTF.preload(OBSTACLE_PATHS.TI);
