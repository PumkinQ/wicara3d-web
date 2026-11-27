"use client";

import React, { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import type { Season } from "@/types/gameplay";

interface WeatherParticlesProps {
  season: Season;
}

const PARTICLE_COUNT = 750;

// Deterministic particle generation computed ONCE at module load (outside render)
const [STATIC_POSITIONS, STATIC_SPEEDS, STATIC_OFFSETS] = (() => {
  const pos = new Float32Array(PARTICLE_COUNT * 3);
  const spd = new Float32Array(PARTICLE_COUNT);
  const offs = new Float32Array(PARTICLE_COUNT);

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const r1 = Math.sin(i * 12.9898 + 1.23) * 43758.5453;
    const r2 = Math.sin(i * 78.233 + 4.56) * 43758.5453;
    const r3 = Math.sin(i * 45.164 + 7.89) * 43758.5453;

    const rnd1 = r1 - Math.floor(r1);
    const rnd2 = r2 - Math.floor(r2);
    const rnd3 = r3 - Math.floor(r3);

    pos[i * 3] = (rnd1 - 0.5) * 24; // x: [-12, 12]
    pos[i * 3 + 1] = rnd2 * 18; // y: [0, 18]
    pos[i * 3 + 2] = -42 + rnd3 * 52; // z: [-42, 10]

    spd[i] = 0.8 + rnd1 * 0.4;
    offs[i] = rnd2 * Math.PI * 2;
  }

  return [pos, spd, offs];
})();

export function WeatherParticles({ season }: WeatherParticlesProps) {
  const pointsRef = useRef<THREE.Points>(null);
  const materialRef = useRef<THREE.PointsMaterial>(null);

  // Pure deterministic allocation of position buffer for this instance
  const positions = useMemo(() => new Float32Array(STATIC_POSITIONS), []);

  useFrame((state, delta) => {
    if (!pointsRef.current || !materialRef.current) return;

    const safeDelta = Math.min(delta, 0.1);
    const geom = pointsRef.current.geometry;
    const posAttr = geom.getAttribute("position") as THREE.BufferAttribute;
    const array = posAttr.array as Float32Array;
    const time = state.clock.getElapsedTime();

    // Determine target opacity and size based on active season
    let targetOpacity = 0;
    let targetSize = 0.1;

    if (season === "hujan") {
      targetOpacity = 0.75;
      targetSize = 0.12;
      materialRef.current.color.set("#8bb9df");
    } else if (season === "salju") {
      targetOpacity = 0.85;
      targetSize = 0.22;
      materialRef.current.color.set("#ffffff");
    } else {
      targetOpacity = 0;
    }

    materialRef.current.opacity = THREE.MathUtils.lerp(
      materialRef.current.opacity,
      targetOpacity,
      safeDelta * 3
    );
    materialRef.current.size = THREE.MathUtils.lerp(
      materialRef.current.size,
      targetSize,
      safeDelta * 3
    );

    // If invisible, skip coordinate updates
    if (materialRef.current.opacity < 0.01) return;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const idx = i * 3;
      const speedMult = STATIC_SPEEDS[i];

      if (season === "hujan") {
        array[idx + 1] -= 22 * speedMult * safeDelta;
        array[idx] -= 2 * safeDelta;

        if (array[idx + 1] < 0) {
          array[idx + 1] = 18;
          array[idx] = (STATIC_POSITIONS[idx]);
        }
      } else if (season === "salju") {
        array[idx + 1] -= 3.5 * speedMult * safeDelta;
        array[idx] += Math.sin(time * 1.5 + STATIC_OFFSETS[i]) * 0.02;

        if (array[idx + 1] < 0) {
          array[idx + 1] = 18;
          array[idx] = (STATIC_POSITIONS[idx]);
        }
      }
    }

    posAttr.needsUpdate = true;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[positions, 3]}
        />
      </bufferGeometry>
      <pointsMaterial
        ref={materialRef}
        size={0.12}
        color="#8bb9df"
        transparent
        opacity={0}
        depthWrite={false}
      />
    </points>
  );
}
