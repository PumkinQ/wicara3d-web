"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, useAnimations, useGLTF } from "@react-three/drei";
import type { TargetSyllable } from "@/types/gameplay";

const MOUTH_GUIDE_PATH = "/models/anatomy/mouth_guide.glb";

interface MouthGuideMeshProps {
  syllable: TargetSyllable;
}

function MouthGuideMesh({ syllable }: MouthGuideMeshProps) {
  const groupRef = useRef<THREE.Group>(null);
  const { scene, animations } = useGLTF(MOUTH_GUIDE_PATH);
  const { actions } = useAnimations(animations, groupRef);

  useEffect(() => {
    scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
  }, [scene]);

  useEffect(() => {
    // Play target syllable clip (PA, MA, TI, BU) looping continuously
    const clipName = syllable;
    const action = actions[clipName] || actions["Neutral"];

    if (action) {
      action.reset().fadeIn(0.2).play();
      action.setLoop(THREE.LoopRepeat, Infinity);
    }

    return () => {
      action?.fadeOut(0.2);
    };
  }, [syllable, actions]);

  return (
    // Model is authored facing +Z Three.js coordinate system
    <group ref={groupRef} position={[0, -0.05, 0]} scale={1.35}>
      <primitive object={scene} />
    </group>
  );
}

interface MouthGuide3DProps {
  syllable: TargetSyllable;
  className?: string;
}

export function MouthGuide3D({
  syllable,
  className = "w-full max-w-[380px] h-[220px] sm:h-[260px]",
}: MouthGuide3DProps) {
  return (
    <div className={`relative ${className} select-none`}>
      <Canvas
        camera={{ position: [0.55, 0.15, 1.85], fov: 40 }}
        gl={{ antialias: true, alpha: true }}
        style={{ background: "transparent" }}
      >
        {/* OrbitControls in 3/4 angle facing [0, 0, 0] with pan and zoom disabled */}
        <OrbitControls target={[0, 0, 0]} enablePan={false} enableZoom={false} />

        {/* Bright, even studio lighting from all angles */}
        <ambientLight intensity={1.3} />
        <directionalLight position={[2.5, 3, 2]} intensity={1.5} color="#ffffff" />
        <directionalLight position={[-2.5, 1, 2]} intensity={1.0} color="#fed7aa" />
        <directionalLight position={[0, 3, -1.5]} intensity={0.8} color="#bfdbfe" />
        <directionalLight position={[0, -1.5, 2]} intensity={0.6} color="#ffffff" />

        <MouthGuideMesh syllable={syllable} />
      </Canvas>
    </div>
  );
}

useGLTF.preload(MOUTH_GUIDE_PATH);
