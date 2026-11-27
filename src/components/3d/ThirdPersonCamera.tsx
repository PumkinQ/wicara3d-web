"use client";

import { useEffect } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";

interface ThirdPersonCameraProps {
  position?: [number, number, number];
  target?: [number, number, number];
}

export function ThirdPersonCamera({
  position = [0, 3.2, 5.2],
  target = [0, 1.1, -4],
}: ThirdPersonCameraProps) {
  const { camera } = useThree();

  useEffect(() => {
    camera.position.set(...position);
    camera.lookAt(new THREE.Vector3(...target));
    camera.updateProjectionMatrix();
  }, [camera, position, target]);

  return null;
}
