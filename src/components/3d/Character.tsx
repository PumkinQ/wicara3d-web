"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { useAnimations, useGLTF } from "@react-three/drei";

export type CharacterAnimation = "Idle" | "Run" | "Cheer" | "Hurt";

interface CharacterProps {
  animation?: CharacterAnimation;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
}

const MODEL_PATH = "/models/character/character.glb";

export function Character({
  animation = "Idle",
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
}: CharacterProps) {
  const groupRef = useRef<THREE.Group>(null);
  const { scene, animations } = useGLTF(MODEL_PATH);
  const { actions } = useAnimations(animations, groupRef);
  const currentActionRef = useRef<THREE.AnimationAction | null>(null);

  // Enable shadows on all child meshes
  useEffect(() => {
    scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
  }, [scene]);

  // Handle smooth animation transitions with fadeIn and fadeOut
  useEffect(() => {
    const targetAction = actions[animation];
    if (!targetAction) return;

    const prevAction = currentActionRef.current;

    if (prevAction && prevAction !== targetAction) {
      prevAction.fadeOut(0.2);
    }

    targetAction.reset().fadeIn(0.2).play();
    currentActionRef.current = targetAction;

    return () => {
      // Cleanup on unmount or next animation trigger
    };
  }, [animation, actions]);

  return (
    <group ref={groupRef} position={position} rotation={rotation} scale={scale} dispose={null}>
      {/* Model is authored facing -Z in Three.js coordinate system */}
      <primitive object={scene} />
    </group>
  );
}

// Preload character model for instant rendering
useGLTF.preload(MODEL_PATH);
