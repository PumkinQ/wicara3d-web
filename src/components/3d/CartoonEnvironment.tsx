"use client";

import React, { useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { WeatherParticles } from "./WeatherParticles";
import type { Season } from "@/types/gameplay";

interface CartoonEnvironmentProps {
  season?: Season;
}

interface SeasonTheme {
  sky: string;
  fog: string;
  fogNear: number;
  fogFar: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  dirColor: string;
  dirIntensity: number;
}

const SEASON_THEMES: Record<Season, SeasonTheme> = {
  cerah: {
    sky: "#87e8ff",
    fog: "#87e8ff",
    fogNear: 28,
    fogFar: 56,
    hemiSky: "#7ce8ff",
    hemiGround: "#c8e67e",
    hemiIntensity: 1.4,
    dirColor: "#fff7d6",
    dirIntensity: 1.8,
  },
  hujan: {
    sky: "#445366", // Stormy overcast sky
    fog: "#445366",
    fogNear: 20,
    fogFar: 46, // Denser atmospheric fog for rain
    hemiSky: "#536477",
    hemiGround: "#36413a",
    hemiIntensity: 1.0,
    dirColor: "#9bb5ce",
    dirIntensity: 1.1,
  },
  salju: {
    sky: "#d8eaf6", // Crisp winter frosty sky
    fog: "#d8eaf6",
    fogNear: 24,
    fogFar: 52,
    hemiSky: "#e3f2fd",
    hemiGround: "#d8e5ef",
    hemiIntensity: 1.3,
    dirColor: "#f1f8ff",
    dirIntensity: 1.5,
  },
};

export function CartoonEnvironment({ season = "cerah" }: CartoonEnvironmentProps) {
  const bgRef = useRef<THREE.Color>(null);
  const fogRef = useRef<THREE.Fog>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight>(null);
  const dirLightRef = useRef<THREE.DirectionalLight>(null);

  // Targets cached in ref for zero allocations in animation loop
  const targets = useRef({
    sky: new THREE.Color(),
    fog: new THREE.Color(),
    hemiSky: new THREE.Color(),
    hemiGround: new THREE.Color(),
    dir: new THREE.Color(),
  }).current;

  useFrame((_, delta) => {
    const safeDelta = Math.min(delta, 0.1);
    const theme = SEASON_THEMES[season];
    const lerpSpeed = safeDelta * 2.5;

    targets.sky.set(theme.sky);
    targets.fog.set(theme.fog);
    targets.hemiSky.set(theme.hemiSky);
    targets.hemiGround.set(theme.hemiGround);
    targets.dir.set(theme.dirColor);

    // Smoothly lerp background color
    if (bgRef.current) {
      bgRef.current.lerp(targets.sky, lerpSpeed);
    }

    // Smoothly lerp fog
    if (fogRef.current) {
      fogRef.current.color.lerp(targets.fog, lerpSpeed);
      fogRef.current.near = THREE.MathUtils.lerp(fogRef.current.near, theme.fogNear, lerpSpeed);
      fogRef.current.far = THREE.MathUtils.lerp(fogRef.current.far, theme.fogFar, lerpSpeed);
    }

    // Smoothly lerp hemisphere light
    if (hemiLightRef.current) {
      hemiLightRef.current.color.lerp(targets.hemiSky, lerpSpeed);
      hemiLightRef.current.groundColor.lerp(targets.hemiGround, lerpSpeed);
      hemiLightRef.current.intensity = THREE.MathUtils.lerp(
        hemiLightRef.current.intensity,
        theme.hemiIntensity,
        lerpSpeed
      );
    }

    // Smoothly lerp directional light
    if (dirLightRef.current) {
      dirLightRef.current.color.lerp(targets.dir, lerpSpeed);
      dirLightRef.current.intensity = THREE.MathUtils.lerp(
        dirLightRef.current.intensity,
        theme.dirIntensity,
        lerpSpeed
      );
    }
  });

  const initialTheme = SEASON_THEMES[season];

  return (
    <>
      {/* Background color and fog attached declaratively via refs */}
      <color ref={bgRef} attach="background" args={[initialTheme.sky]} />
      <fog ref={fogRef} attach="fog" args={[initialTheme.fog, initialTheme.fogNear, initialTheme.fogFar]} />

      {/* Hemisphere Light */}
      <hemisphereLight
        ref={hemiLightRef}
        args={[initialTheme.hemiSky, initialTheme.hemiGround, initialTheme.hemiIntensity]}
        position={[0, 50, 0]}
      />

      {/* Primary Directional Light (Warm Sun / Cool Winter Light) */}
      <directionalLight
        ref={dirLightRef}
        position={[8, 16, 6]}
        color={initialTheme.dirColor}
        intensity={initialTheme.dirIntensity}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-bias={-0.0001}
        shadow-camera-near={0.5}
        shadow-camera-far={70}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
      />

      {/* Soft Fill Light */}
      <ambientLight intensity={0.25} />

      {/* Dynamic 3D Weather Particles (Rain / Snow) */}
      <WeatherParticles season={season} />
    </>
  );
}
