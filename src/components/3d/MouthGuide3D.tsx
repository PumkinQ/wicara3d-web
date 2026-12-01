"use client";

import React, { useEffect, useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, useAnimations, useGLTF } from "@react-three/drei";
import type { TargetSyllable } from "@/types/gameplay";

const MOUTH_GUIDE_PATH = "/models/anatomy/mouth_guide.glb";
const TARGET_MOUTH_EXTENT = 1.05;

interface MouthGuideMeshProps {
  syllable: TargetSyllable;
}

function MouthGuideMesh({ syllable }: MouthGuideMeshProps) {
  const fitRef = useRef<THREE.Group>(null);
  const animRootRef = useRef<THREE.Group>(null);
  const { scene, animations } = useGLTF(MOUTH_GUIDE_PATH);
  const { actions } = useAnimations(animations, animRootRef);

  // Normalisasi ukuran & titik tengah model mouth_guide.glb via THREE.Box3
  // agar pas di viewport Canvas tanpa mengubah rig animasi maupun morph target.
  useLayoutEffect(() => {
    const fitGroup = fitRef.current;
    if (!fitGroup) return;

    scene.position.set(0, 0, 0);
    scene.rotation.set(0, 0, 0);
    scene.scale.set(1, 1, 1);

    scene.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
      const skinned = child as THREE.SkinnedMesh;
      if (skinned.isSkinnedMesh && skinned.skeleton) {
        skinned.skeleton.update();
      }
    });

    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene);
    if (!box.isEmpty()) {
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const maxDim = Math.max(size.x, size.y, size.z);
      if (maxDim > 0 && Number.isFinite(maxDim)) {
        const uniformScale = TARGET_MOUTH_EXTENT / maxDim;
        fitGroup.scale.setScalar(uniformScale);
        fitGroup.position.set(
          -center.x * uniformScale,
          -center.y * uniformScale,
          -center.z * uniformScale,
        );
      }
    }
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
    // Outer fitGroup carries uniform Box3 normalization; inner animRootRef runs skeletal/morph clips
    <group ref={fitRef}>
      <group ref={animRootRef}>
        <primitive object={scene} />
      </group>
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
        camera={{ position: [0.55, 0.22, 2.55], fov: 38 }}
        gl={{ antialias: true, alpha: true }}
        style={{ background: "transparent" }}
      >
        {/* OrbitControls in 3/4 angle facing normalized [0, 0, 0] with pan and zoom disabled */}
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
