import * as THREE from "three";
import type { Season, TargetSyllable } from "@/types/gameplay";

export const SEGMENT_LENGTH = 12;
export const SEGMENT_COUNT = 5;
export const TOTAL_TRACK_LENGTH = SEGMENT_LENGTH * SEGMENT_COUNT;
export const DESPAWN_Z = 14;
export const OBSTACLE_STOP_Z = -3.0;
export const DEBRIS_COUNT = 24;
export const PARTICLE_COUNT = 750;

export interface SeasonThemeConfig {
  sky: string;
  fog: string;
  fogNear: number;
  fogFar: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  dirColor: string;
  dirIntensity: number;
  roadColor: string;
  groundColor: string;
}

export const SEASON_THEMES: Record<Season, SeasonThemeConfig> = {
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
    roadColor: "#f59e0b",
    groundColor: "#4ade80",
  },
  hujan: {
    sky: "#445366",
    fog: "#445366",
    fogNear: 20,
    fogFar: 46,
    hemiSky: "#536477",
    hemiGround: "#36413a",
    hemiIntensity: 1.0,
    dirColor: "#9bb5ce",
    dirIntensity: 1.1,
    roadColor: "#475569",
    groundColor: "#1e3a2f",
  },
  salju: {
    sky: "#d8eaf6",
    fog: "#d8eaf6",
    fogNear: 24,
    fogFar: 52,
    hemiSky: "#e3f2fd",
    hemiGround: "#d8e5ef",
    hemiIntensity: 1.3,
    dirColor: "#f1f8ff",
    dirIntensity: 1.5,
    roadColor: "#94a3b8",
    groundColor: "#e2e8f0",
  },
};

export const SYLLABLE_COLORS: Record<TargetSyllable, string> = {
  BU: "#38bdf8",
  MA: "#fb923c",
  PA: "#4ade80",
  TI: "#f43f5e",
};

export interface PlaceholderCharacterRig {
  root: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  body: THREE.Mesh;
}

/**
 * Placeholder geometris karakter ramah anak (digunakan saat GLB memuat atau gagal dimuat).
 */
export function createPlaceholderCharacter(): PlaceholderCharacterRig {
  const root = new THREE.Group();
  root.name = "PlaceholderCharacter";

  const bodyMat = new THREE.MeshStandardMaterial({ color: "#0ea5e9", roughness: 0.45 });
  const headMat = new THREE.MeshStandardMaterial({ color: "#fde68a", roughness: 0.5 });
  const limbMat = new THREE.MeshStandardMaterial({ color: "#1e3a8a", roughness: 0.55 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.85, 0.4), bodyMat);
  body.position.set(0, 1.05, 0);
  body.castShadow = true;
  root.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 16), headMat);
  head.position.set(0, 0.65, 0);
  head.castShadow = true;
  body.add(head);

  const legGeo = new THREE.BoxGeometry(0.22, 0.58, 0.24);
  const leftLeg = new THREE.Mesh(legGeo, limbMat);
  leftLeg.position.set(-0.18, 0.32, 0);
  leftLeg.castShadow = true;
  root.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, limbMat);
  rightLeg.position.set(0.18, 0.32, 0);
  rightLeg.castShadow = true;
  root.add(rightLeg);

  const armGeo = new THREE.BoxGeometry(0.16, 0.52, 0.18);
  const leftArm = new THREE.Mesh(armGeo, headMat);
  leftArm.position.set(-0.46, 0.05, 0);
  leftArm.castShadow = true;
  body.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, headMat);
  rightArm.position.set(0.46, 0.05, 0);
  rightArm.castShadow = true;
  body.add(rightArm);

  return { root, leftLeg, rightLeg, leftArm, rightArm, body };
}

/**
 * Placeholder lintasan modular 12m sepanjang sumbu -Z untuk fallback/pre-load.
 */
export function createPlaceholderTrackSegment(season: Season, variant: 1 | 2): THREE.Group {
  const theme = SEASON_THEMES[season];
  const group = new THREE.Group();
  group.name = `PlaceholderTrack_${season}_${variant}`;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(24, SEGMENT_LENGTH),
    new THREE.MeshStandardMaterial({ color: theme.groundColor, roughness: 0.9 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.02, -SEGMENT_LENGTH / 2);
  ground.receiveShadow = true;
  group.add(ground);

  const road = new THREE.Mesh(
    new THREE.BoxGeometry(4.6, 0.12, SEGMENT_LENGTH),
    new THREE.MeshStandardMaterial({ color: theme.roadColor, roughness: 0.75 }),
  );
  road.position.set(0, -0.06, -SEGMENT_LENGTH / 2);
  road.receiveShadow = true;
  group.add(road);

  const curbMat = new THREE.MeshStandardMaterial({
    color: variant === 1 ? "#ffffff" : "#fef08a",
    roughness: 0.6,
  });
  const curbGeo = new THREE.BoxGeometry(0.28, 0.22, SEGMENT_LENGTH);

  const leftCurb = new THREE.Mesh(curbGeo, curbMat);
  leftCurb.position.set(-2.4, 0.05, -SEGMENT_LENGTH / 2);
  leftCurb.receiveShadow = true;
  group.add(leftCurb);

  const rightCurb = new THREE.Mesh(curbGeo, curbMat);
  rightCurb.position.set(2.4, 0.05, -SEGMENT_LENGTH / 2);
  rightCurb.receiveShadow = true;
  group.add(rightCurb);

  return group;
}

/**
 * Placeholder rintangan geometris berwarna sesuai suku kata target.
 */
export function createPlaceholderObstacle(syllable: TargetSyllable): THREE.Group {
  const group = new THREE.Group();
  group.name = `PlaceholderObstacle_${syllable}`;

  const color = SYLLABLE_COLORS[syllable];
  const gateMat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.35,
    metalness: 0.1,
  });

  const bar = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 0.6), gateMat);
  bar.position.set(0, 0.7, 0);
  bar.castShadow = true;
  bar.receiveShadow = true;
  group.add(bar);

  return group;
}

export interface DebrisItem {
  mesh: THREE.Mesh;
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

/**
 * Pool partikel serpihan untuk efek hancurnya rintangan saat pelafalan benar.
 */
export function createDebrisPool(): { group: THREE.Group; items: DebrisItem[] } {
  const group = new THREE.Group();
  group.visible = false;
  const sharedGeo = new THREE.BoxGeometry(1, 1, 1);
  const sharedMat = new THREE.MeshStandardMaterial({
    color: "#38bdf8",
    roughness: 0.4,
    metalness: 0.1,
  });

  const items: DebrisItem[] = [];
  for (let i = 0; i < DEBRIS_COUNT; i++) {
    const angle = (i / DEBRIS_COUNT) * Math.PI * 2;
    const r1 = Math.sin(i * 12.34 + 1.1) * 43758.5453;
    const r2 = Math.sin(i * 56.78 + 2.2) * 43758.5453;
    const rnd1 = r1 - Math.floor(r1);
    const rnd2 = r2 - Math.floor(r2);
    const speed = 2.5 + rnd1 * 4.5;

    const mesh = new THREE.Mesh(sharedGeo, sharedMat);
    mesh.castShadow = true;
    group.add(mesh);

    items.push({
      mesh,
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

  return { group, items };
}

/**
 * Pool partikel cuaca deterministik untuk tema hujan & salju.
 */
export function createWeatherParticleSystem() {
  const positions = new Float32Array(PARTICLE_COUNT * 3);
  const basePositions = new Float32Array(PARTICLE_COUNT * 3);
  const speeds = new Float32Array(PARTICLE_COUNT);
  const offsets = new Float32Array(PARTICLE_COUNT);

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const r1 = Math.sin(i * 12.9898 + 1.23) * 43758.5453;
    const r2 = Math.sin(i * 78.233 + 4.56) * 43758.5453;
    const r3 = Math.sin(i * 45.164 + 7.89) * 43758.5453;

    const rnd1 = r1 - Math.floor(r1);
    const rnd2 = r2 - Math.floor(r2);
    const rnd3 = r3 - Math.floor(r3);

    const x = (rnd1 - 0.5) * 24;
    const y = rnd2 * 18;
    const z = -42 + rnd3 * 52;

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    basePositions[i * 3] = x;
    basePositions[i * 3 + 1] = y;
    basePositions[i * 3 + 2] = z;

    speeds[i] = 0.8 + rnd1 * 0.4;
    offsets[i] = rnd2 * Math.PI * 2;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));

  const material = new THREE.PointsMaterial({
    size: 0.12,
    color: "#8bb9df",
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const points = new THREE.Points(geometry, material);
  return { points, geometry, material, positions, basePositions, speeds, offsets };
}

function disposeMaterial(mat: THREE.Material, seenMaterials: Set<THREE.Material>, seenTextures: Set<THREE.Texture>) {
  if (seenMaterials.has(mat)) return;
  seenMaterials.add(mat);

  const std = mat as THREE.MeshStandardMaterial;
  const textureSlots = [
    std.map,
    std.normalMap,
    std.roughnessMap,
    std.metalnessMap,
    std.emissiveMap,
    std.aoMap,
    std.alphaMap,
  ];

  for (const tex of textureSlots) {
    if (tex && !seenTextures.has(tex)) {
      seenTextures.add(tex);
      tex.dispose();
    }
  }
  mat.dispose();
}

/**
 * Membersihkan seluruh geometry, material, dan texture dari Object3D secara rekursif.
 */
export function disposeObject3D(root: THREE.Object3D | null | undefined): void {
  if (!root) return;

  const seenGeometries = new Set<THREE.BufferGeometry>();
  const seenMaterials = new Set<THREE.Material>();
  const seenTextures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh | THREE.Points;
    if (mesh.geometry && !seenGeometries.has(mesh.geometry)) {
      seenGeometries.add(mesh.geometry);
      mesh.geometry.dispose();
    }

    const material = (mesh as THREE.Mesh).material;
    if (Array.isArray(material)) {
      material.forEach((m) => disposeMaterial(m, seenMaterials, seenTextures));
    } else if (material) {
      disposeMaterial(material, seenMaterials, seenTextures);
    }
  });
}
