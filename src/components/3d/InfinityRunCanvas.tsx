"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { CharacterAnimation } from "./Character";
import { OBSTACLE_PATHS } from "./Obstacle";
import { TRACK_MODEL_PATHS, type TrackVariant } from "./TrackSegment";
import {
  DESPAWN_Z,
  OBSTACLE_STOP_Z,
  PARTICLE_COUNT,
  SEASON_THEMES,
  SYLLABLE_COLORS,
  TOTAL_TRACK_LENGTH,
  createDebrisPool,
  createPlaceholderCharacter,
  createPlaceholderObstacle,
  createPlaceholderTrackSegment,
  createWeatherParticleSystem,
  disposeObject3D,
  type PlaceholderCharacterRig,
} from "./infinityRunHelpers";
import {
  OBSTACLE_LOOKAHEAD_Z,
  POINTS_PER_OBSTACLE,
  TARGET_SYLLABLES_LIST,
  getObstacleGap,
  getObstaclesClearedFromScore,
  getSeasonFromScore,
  getTrackSpeed,
  type Season,
  type TargetSyllable,
} from "@/types/gameplay";

const CHARACTER_MODEL_PATH = "/models/character/character.glb";

const INITIAL_SLOTS: readonly { z: number; variant: TrackVariant }[] = [
  { z: 12, variant: 1 },
  { z: 0, variant: 2 },
  { z: -12, variant: 1 },
  { z: -24, variant: 2 },
  { z: -36, variant: 1 },
];

export interface InfinityRunCanvasProps {
  /** True saat suara vokal stabil terdeteksi (VAD). */
  isVoiceActive: boolean;
  /** Ref opsional untuk membaca status suara 60fps tanpa memicu re-render React. */
  isVoiceActiveRef?: React.RefObject<boolean>;
  /** Skor sesi aktif; mengendalikan eskalasi intensitas & tema musim per kelipatan 500 poin. */
  score?: number;
  /** Override animasi karakter (mis. "Cheer" atau "Hurt"). */
  animation?: CharacterAnimation | null;
  /** Override tema musim; bila kosong dihitung otomatis dari skor. */
  season?: Season;
  /** Override kecepatan lintasan (m/s); bila kosong mengikuti eskalasi intensitas skor. */
  trackSpeed?: number;
  /** Jeda pergerakan eksternal (mis. saat modal atau Game Over). */
  isPaused?: boolean;
  /** Dipanggil ketika karakter berhenti ~3m di depan rintangan target. */
  onReachObstacle?: (syllable: TargetSyllable) => void;
  /** Dipanggil saat rintangan dilewati dan skor bertambah +50 poin. */
  onObstacleCleared?: (nextScore: number, syllable: TargetSyllable) => void;
  /** Dipanggil setiap kali skor berubah (+50/rintangan). */
  onScoreChange?: (nextScore: number) => void;
  /** Dipanggil setelah animasi hancurnya rintangan selesai dan rintangan baru siap. */
  onObstacleDestroyed?: () => void;
  /** Ref perintah untuk memicu kehancuran rintangan saat pelafalan benar. */
  triggerCorrectAnswerRef?: React.MutableRefObject<(() => void) | null>;
  /** Ref perintah untuk melewati rintangan saat gagal kedua kali. */
  triggerSkipObstacleRef?: React.MutableRefObject<(() => void) | null>;
  /** Ref debug untuk membawa rintangan tepat ke depan karakter. */
  instantSpawnRef?: React.MutableRefObject<(() => void) | null>;
  /** Mode showcase latar belakang (mis. Main Menu): karakter berlari santai tanpa rintangan & kamera mengorbit halus. */
  showcaseMode?: boolean;
  /** Callback setelah WebGL canvas siap. */
  onReady?: () => void;
  className?: string;
}

interface PooledTrackSlot {
  wrapper: THREE.Group;
  z: number;
  variant: TrackVariant;
  season: Season;
  activeChild: THREE.Object3D;
}

function enableShadows(root: THREE.Object3D): void {
  root.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

function pickRandomSyllable(): TargetSyllable {
  const idx = Math.floor(Math.random() * TARGET_SYLLABLES_LIST.length);
  return TARGET_SYLLABLES_LIST[idx];
}

/**
 * Core Engine Three.js Infinity Run dengan object pooling lintasan/rintangan,
 * kontrol pergerakan berbasis VAD, eskalasi intensitas per 500 poin, dan cleanup penuh.
 */
export function InfinityRunCanvas({
  isVoiceActive,
  isVoiceActiveRef,
  score = 0,
  animation = null,
  season,
  trackSpeed,
  isPaused = false,
  onReachObstacle,
  onObstacleCleared,
  onScoreChange,
  onObstacleDestroyed,
  triggerCorrectAnswerRef,
  triggerSkipObstacleRef,
  instantSpawnRef,
  showcaseMode = false,
  onReady,
  className = "w-full h-full",
}: InfinityRunCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const externalVoiceRef = useRef<React.RefObject<boolean> | undefined>(isVoiceActiveRef);

  // Ref cermin untuk diakses 60fps tanpa re-init WebGLRenderer
  const controlRef = useRef({
    isVoiceActive,
    score,
    animation,
    season,
    trackSpeed,
    isPaused,
    showcaseMode,
  });

  useEffect(() => {
    externalVoiceRef.current = isVoiceActiveRef;
    controlRef.current = {
      isVoiceActive,
      score,
      animation,
      season,
      trackSpeed,
      isPaused,
      showcaseMode,
    };
  }, [isVoiceActiveRef, isVoiceActive, score, animation, season, trackSpeed, isPaused, showcaseMode]);

  const callbacksRef = useRef({
    onReachObstacle,
    onObstacleCleared,
    onScoreChange,
    onObstacleDestroyed,
    onReady,
  });

  useEffect(() => {
    callbacksRef.current = {
      onReachObstacle,
      onObstacleCleared,
      onScoreChange,
      onObstacleDestroyed,
      onReady,
    };
  }, [onReachObstacle, onObstacleCleared, onScoreChange, onObstacleDestroyed, onReady]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let isDisposed = false;
    let rafId = 0;

    // 1. Setup Scene, Camera, & WebGLRenderer
    const initialSeason = controlRef.current.season ?? getSeasonFromScore(controlRef.current.score);
    const initialTheme = SEASON_THEMES[initialSeason];

    const scene = new THREE.Scene();
    const bgColor = new THREE.Color(initialTheme.sky);
    scene.background = bgColor;
    const fog = new THREE.Fog(initialTheme.fog, initialTheme.fogNear, initialTheme.fogFar);
    scene.fog = fog;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const camera = new THREE.PerspectiveCamera(52, width / height, 0.1, 100);
    camera.position.set(0, 3.2, 5.2);
    camera.lookAt(0, 1.1, -4);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    container.appendChild(renderer.domElement);

    // 2. Setup Lighting
    const hemiLight = new THREE.HemisphereLight(
      initialTheme.hemiSky,
      initialTheme.hemiGround,
      initialTheme.hemiIntensity,
    );
    hemiLight.position.set(0, 50, 0);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(initialTheme.dirColor, initialTheme.dirIntensity);
    dirLight.position.set(8, 16, 6);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.bias = -0.0001;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 70;
    dirLight.shadow.camera.left = -16;
    dirLight.shadow.camera.right = 16;
    dirLight.shadow.camera.top = 16;
    dirLight.shadow.camera.bottom = -16;
    scene.add(dirLight);

    const ambientLight = new THREE.AmbientLight("#ffffff", 0.25);
    scene.add(ambientLight);

    // 3. Setup Weather Particles (Pooled)
    const weather = createWeatherParticleSystem();
    scene.add(weather.points);

    // 4. Setup Track Object Pool (5 segments)
    const trackGroup = new THREE.Group();
    trackGroup.name = "InfiniteTrackPool";
    scene.add(trackGroup);

    const trackTemplates: Record<Season, Partial<Record<TrackVariant, THREE.Object3D>>> = {
      cerah: {},
      hujan: {},
      salju: {},
    };
    const trackPlaceholders: Record<Season, Record<TrackVariant, THREE.Object3D>> = {
      cerah: {
        1: createPlaceholderTrackSegment("cerah", 1),
        2: createPlaceholderTrackSegment("cerah", 2),
      },
      hujan: {
        1: createPlaceholderTrackSegment("hujan", 1),
        2: createPlaceholderTrackSegment("hujan", 2),
      },
      salju: {
        1: createPlaceholderTrackSegment("salju", 1),
        2: createPlaceholderTrackSegment("salju", 2),
      },
    };

    const cloneTrackVisual = (targetSeason: Season, variant: TrackVariant): THREE.Object3D => {
      const glbTemplate = trackTemplates[targetSeason][variant];
      if (glbTemplate) {
        return glbTemplate.clone(true);
      }
      return trackPlaceholders[targetSeason][variant].clone(true);
    };

    const trackSlots: PooledTrackSlot[] = INITIAL_SLOTS.map((cfg) => {
      const wrapper = new THREE.Group();
      wrapper.position.set(0, 0, cfg.z);
      const child = cloneTrackVisual(initialSeason, cfg.variant);
      wrapper.add(child);
      trackGroup.add(wrapper);
      return {
        wrapper,
        z: cfg.z,
        variant: cfg.variant,
        season: initialSeason,
        activeChild: child,
      };
    });

    // 5. Setup Character (Placeholder + async GLB swap with AnimationMixer)
    const characterAnchor = new THREE.Group();
    characterAnchor.position.set(0, 0, 0);
    scene.add(characterAnchor);

    const placeholderRig: PlaceholderCharacterRig = createPlaceholderCharacter();
    characterAnchor.add(placeholderRig.root);

    let characterModel: THREE.Object3D | null = null;
    let mixer: THREE.AnimationMixer | null = null;
    const actions: Partial<Record<CharacterAnimation, THREE.AnimationAction>> = {};
    let currentAction: THREE.AnimationAction | null = null;
    let activeAnimName: CharacterAnimation = "Idle";

    const switchAnimation = (nextAnim: CharacterAnimation) => {
      if (activeAnimName === nextAnim) return;
      activeAnimName = nextAnim;

      const target = actions[nextAnim];
      if (!target) return;
      if (currentAction && currentAction !== target) {
        currentAction.fadeOut(0.2);
      }
      target.reset().fadeIn(0.2).play();
      currentAction = target;
    };

    // 6. Setup Obstacle Pool, Lookahead Queue & Shared Debris
    const obstaclesGroup = new THREE.Group();
    obstaclesGroup.visible = !controlRef.current.showcaseMode;
    scene.add(obstaclesGroup);

    const placeholderTemplates: Record<TargetSyllable, THREE.Object3D> = {
      BU: createPlaceholderObstacle("BU"),
      MA: createPlaceholderObstacle("MA"),
      PA: createPlaceholderObstacle("PA"),
      TI: createPlaceholderObstacle("TI"),
    };
    const obstacleTemplates: Partial<Record<TargetSyllable, THREE.Object3D>> = {};

    const createObstacleVisual = (syllable: TargetSyllable): THREE.Object3D => {
      const template = obstacleTemplates[syllable] ?? placeholderTemplates[syllable];
      return template.clone(true);
    };

    interface QueuedObstacle {
      id: number;
      syllable: TargetSyllable;
      wrapper: THREE.Group;
      visual: THREE.Object3D;
      z: number;
      hasTriggeredStop: boolean;
      isDestroying: boolean;
      destroyElapsed: number;
    }

    let nextObstacleId = 1;
    let internalScore = controlRef.current.score;
    const activeObstacles: QueuedObstacle[] = [];

    const debrisPool = createDebrisPool();
    debrisPool.group.visible = false;
    obstaclesGroup.add(debrisPool.group);

    const getEffectiveScore = () => Math.max(internalScore, controlRef.current.score);

    const createQueuedObstacle = (syllable: TargetSyllable, spawnZ: number): QueuedObstacle => {
      const wrapper = new THREE.Group();
      wrapper.position.set(0, 0, spawnZ);

      const visual = createObstacleVisual(syllable);
      visual.position.set(0, 0, 0);
      visual.scale.set(1, 1, 1);
      visual.visible = true;
      wrapper.add(visual);
      obstaclesGroup.add(wrapper);

      return {
        id: nextObstacleId++,
        syllable,
        wrapper,
        visual,
        z: spawnZ,
        hasTriggeredStop: false,
        isDestroying: false,
        destroyElapsed: 0,
      };
    };

    const removeQueuedObstacle = (target: QueuedObstacle) => {
      const idx = activeObstacles.indexOf(target);
      if (idx !== -1) {
        activeObstacles.splice(idx, 1);
      }
      obstaclesGroup.remove(target.wrapper);
    };

    const findNearestActiveObstacle = (): QueuedObstacle | null => {
      let nearest: QueuedObstacle | null = null;
      for (const obs of activeObstacles) {
        if (obs.isDestroying) continue;
        if (!nearest || obs.z > nearest.z) {
          nearest = obs;
        }
      }
      return nearest;
    };

    // Populate upcoming obstacles ahead along the track up to OBSTACLE_LOOKAHEAD_Z
    const ensureLookaheadObstacles = () => {
      const effectiveCleared = getObstaclesClearedFromScore(getEffectiveScore());
      let hasQueued = false;
      let furthestZ = 0;
      let unclearedCount = 0;

      for (const obs of activeObstacles) {
        if (!obs.isDestroying) {
          unclearedCount++;
        }
        if (!hasQueued || obs.z < furthestZ) {
          furthestZ = obs.z;
          hasQueued = true;
        }
      }

      if (!hasQueued) {
        const firstSpawnZ = -getObstacleGap(effectiveCleared, true);
        activeObstacles.push(createQueuedObstacle(pickRandomSyllable(), firstSpawnZ));
        furthestZ = firstSpawnZ;
        unclearedCount = 1;
      }

      while (furthestZ > OBSTACLE_LOOKAHEAD_Z) {
        const nextGap = getObstacleGap(effectiveCleared + unclearedCount, true);
        const nextSpawnZ = furthestZ - nextGap;
        activeObstacles.push(createQueuedObstacle(pickRandomSyllable(), nextSpawnZ));
        furthestZ = nextSpawnZ;
        unclearedCount++;
      }
    };

    ensureLookaheadObstacles();

    // 7. Expose Imperative Controls
    if (triggerCorrectAnswerRef) {
      triggerCorrectAnswerRef.current = () => {
        const target = findNearestActiveObstacle();
        if (!target) return;

        target.isDestroying = true;
        target.destroyElapsed = 0;

        const color = SYLLABLE_COLORS[target.syllable];
        const firstDebrisMat = debrisPool.items[0]?.mesh.material;
        if (firstDebrisMat instanceof THREE.MeshStandardMaterial) {
          firstDebrisMat.color.set(color);
        }
        debrisPool.group.position.set(0, 0, target.z);
        debrisPool.group.visible = true;

        const baseScore = getEffectiveScore();
        internalScore = baseScore + POINTS_PER_OBSTACLE;
        callbacksRef.current.onScoreChange?.(internalScore);
        callbacksRef.current.onObstacleCleared?.(internalScore, target.syllable);
      };
    }

    if (triggerSkipObstacleRef) {
      triggerSkipObstacleRef.current = () => {
        const target = findNearestActiveObstacle();
        if (target) {
          removeQueuedObstacle(target);
        }
        ensureLookaheadObstacles();
      };
    }

    if (instantSpawnRef) {
      instantSpawnRef.current = () => {
        if (activeObstacles.length === 0) {
          ensureLookaheadObstacles();
        }
        const target = findNearestActiveObstacle();
        if (!target) return;

        const shiftZ = target.z < -3.2 ? -3.2 - target.z : 0;
        for (const obs of activeObstacles) {
          if (obs.isDestroying) continue;
          obs.z += shiftZ;
          obs.wrapper.position.set(0, 0, obs.z);
        }

        target.z = -3.2;
        target.hasTriggeredStop = false;
        target.isDestroying = false;
        target.destroyElapsed = 0;
        target.visual.visible = true;
        target.visual.scale.set(1, 1, 1);
        target.visual.position.set(0, 0, 0);
        target.wrapper.position.set(0, 0, -3.2);
        debrisPool.group.visible = false;
        ensureLookaheadObstacles();
      };
    }

    // 8. Async GLB Model Loading with clean fallback
    const loader = new GLTFLoader();

    loader.load(
      CHARACTER_MODEL_PATH,
      (gltf) => {
        if (isDisposed) {
          disposeObject3D(gltf.scene);
          return;
        }
        enableShadows(gltf.scene);
        characterAnchor.remove(placeholderRig.root);
        disposeObject3D(placeholderRig.root);

        characterModel = gltf.scene;
        characterAnchor.add(characterModel);

        mixer = new THREE.AnimationMixer(characterModel);
        for (const clip of gltf.animations) {
          const name = clip.name as CharacterAnimation;
          if (name === "Idle" || name === "Run" || name === "Cheer" || name === "Hurt") {
            actions[name] = mixer.clipAction(clip);
          }
        }
        const initialAction = actions[activeAnimName] ?? actions.Idle;
        if (initialAction) {
          initialAction.reset().play();
          currentAction = initialAction;
        }
      },
      undefined,
      () => {
        // Pertahankan placeholder geometris jika GLB gagal dimuat
      },
    );

    (Object.keys(OBSTACLE_PATHS) as TargetSyllable[]).forEach((syllable) => {
      loader.load(
        OBSTACLE_PATHS[syllable],
        (gltf) => {
          if (isDisposed) {
            disposeObject3D(gltf.scene);
            return;
          }
          enableShadows(gltf.scene);
          obstacleTemplates[syllable] = gltf.scene;

          for (const obs of activeObstacles) {
            if (obs.syllable !== syllable || obs.isDestroying) continue;
            obs.wrapper.remove(obs.visual);
            const nextVisual = gltf.scene.clone(true);
            nextVisual.position.set(0, 0, 0);
            nextVisual.scale.set(1, 1, 1);
            nextVisual.visible = true;
            obs.visual = nextVisual;
            obs.wrapper.add(nextVisual);
          }
        },
        undefined,
        () => {
          // Pertahankan placeholder rintangan jika GLB belum tersedia
        },
      );
    });

    (Object.keys(TRACK_MODEL_PATHS) as Season[]).forEach((sKey) => {
      ([1, 2] as const).forEach((variant) => {
        loader.load(
          TRACK_MODEL_PATHS[sKey][variant],
          (gltf) => {
            if (isDisposed) {
              disposeObject3D(gltf.scene);
              return;
            }
            enableShadows(gltf.scene);
            trackTemplates[sKey][variant] = gltf.scene;

            // Segera perbarui slot aktif bila musim & variannya cocok
            for (const slot of trackSlots) {
              if (slot.season === sKey && slot.variant === variant) {
                slot.wrapper.remove(slot.activeChild);
                slot.activeChild = gltf.scene.clone(true);
                slot.wrapper.add(slot.activeChild);
              }
            }
          },
          undefined,
          () => {
            // Pertahankan placeholder track jika GLB gagal dimuat
          },
        );
      });
    });

    // 9. Responsive ResizeObserver
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || isDisposed) return;
      const w = Math.max(1, Math.round(entry.contentRect.width));
      const h = Math.max(1, Math.round(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Pre-allocated color targets for zero GC allocations in RAF
    const targetSky = new THREE.Color();
    const targetFog = new THREE.Color();
    const targetHemiSky = new THREE.Color();
    const targetHemiGround = new THREE.Color();
    const targetDir = new THREE.Color();

    let prevTime = performance.now();
    let elapsedTotal = 0;

    callbacksRef.current.onReady?.();

    // 10. Main 60 FPS Animation Loop
    const animate = (now: number) => {
      if (isDisposed) return;
      rafId = requestAnimationFrame(animate);

      const rawDelta = (now - prevTime) / 1000;
      prevTime = now;
      const delta = Math.min(Math.max(rawDelta, 0), 0.1);
      elapsedTotal += delta;

      const ctrl = controlRef.current;
      const effectiveScore = Math.max(internalScore, ctrl.score);
      const activeSeason = ctrl.season ?? getSeasonFromScore(effectiveScore);
      const activeSpeed = ctrl.trackSpeed ?? getTrackSpeed(effectiveScore);
      const voiceActive = externalVoiceRef.current?.current ?? ctrl.isVoiceActive;

      const nearestObstacle = findNearestActiveObstacle();
      const hasDestroyingObstacle = activeObstacles.some((obs) => obs.isDestroying);
      const isMoving =
        voiceActive &&
        !ctrl.isPaused &&
        !nearestObstacle?.hasTriggeredStop &&
        !hasDestroyingObstacle &&
        ctrl.animation == null;

      // Update Character animation (GLB mixer or placeholder rig)
      const desiredAnim: CharacterAnimation =
        ctrl.animation ?? (isMoving ? "Run" : "Idle");
      switchAnimation(desiredAnim);
      if (mixer) {
        mixer.update(delta);
      } else if (isMoving) {
        const swing = Math.sin(elapsedTotal * 12) * 0.6;
        placeholderRig.leftLeg.rotation.x = swing;
        placeholderRig.rightLeg.rotation.x = -swing;
        placeholderRig.leftArm.rotation.x = -swing * 0.8;
        placeholderRig.rightArm.rotation.x = swing * 0.8;
        placeholderRig.body.position.y = 1.05 + Math.abs(Math.sin(elapsedTotal * 12)) * 0.08;
      } else {
        placeholderRig.leftLeg.rotation.x = THREE.MathUtils.lerp(placeholderRig.leftLeg.rotation.x, 0, delta * 10);
        placeholderRig.rightLeg.rotation.x = THREE.MathUtils.lerp(placeholderRig.rightLeg.rotation.x, 0, delta * 10);
        placeholderRig.leftArm.rotation.x = THREE.MathUtils.lerp(placeholderRig.leftArm.rotation.x, 0, delta * 10);
        placeholderRig.rightArm.rotation.x = THREE.MathUtils.lerp(placeholderRig.rightArm.rotation.x, 0, delta * 10);
        placeholderRig.body.position.y = THREE.MathUtils.lerp(placeholderRig.body.position.y, 1.05, delta * 10);
      }

      // Mode showcase: sembunyikan rintangan & gerakkan kamera mengorbit halus
      obstaclesGroup.visible = !ctrl.showcaseMode;
      if (ctrl.showcaseMode) {
        camera.position.x = Math.sin(elapsedTotal * 0.28) * 1.15;
        camera.position.y = 3.05 + Math.sin(elapsedTotal * 0.45) * 0.14;
        camera.lookAt(0, 1.25, -4.5);
      }

      // Move pooled infinite track & queued obstacles when running
      if (isMoving) {
        let dz = activeSpeed * delta;
        if (!ctrl.showcaseMode && nearestObstacle && !nearestObstacle.hasTriggeredStop) {
          const maxStepToStop = Math.max(0, OBSTACLE_STOP_Z - nearestObstacle.z);
          if (dz > maxStepToStop) {
            dz = maxStepToStop;
          }
        }

        for (const slot of trackSlots) {
          slot.z += dz;
          if (slot.z > DESPAWN_Z) {
            slot.z -= TOTAL_TRACK_LENGTH;
            slot.variant = slot.variant === 1 ? 2 : 1;
            slot.season = activeSeason;

            slot.wrapper.remove(slot.activeChild);
            slot.activeChild = cloneTrackVisual(activeSeason, slot.variant);
            slot.wrapper.add(slot.activeChild);
          }
          slot.wrapper.position.z = slot.z;
        }

        if (!ctrl.showcaseMode) {
          for (const obs of activeObstacles) {
            if (obs.isDestroying) continue;
            obs.z += dz;
            obs.wrapper.position.z = obs.z;
          }

          if (nearestObstacle && nearestObstacle.z >= OBSTACLE_STOP_Z - 1e-4) {
            nearestObstacle.z = OBSTACLE_STOP_Z;
            nearestObstacle.hasTriggeredStop = true;
            nearestObstacle.wrapper.position.z = OBSTACLE_STOP_Z;
            callbacksRef.current.onReachObstacle?.(nearestObstacle.syllable);
          }

          ensureLookaheadObstacles();
        }
      }

      // Animate obstacle destruction & debris explosion
      for (let i = activeObstacles.length - 1; i >= 0; i--) {
        const obs = activeObstacles[i];
        if (!obs.isDestroying) continue;

        obs.destroyElapsed += delta;
        const t = obs.destroyElapsed;

        if (t < 0.22) {
          const shakeMag = (0.22 - t) * 0.4;
          obs.visual.position.set(
            Math.sin(now * 0.065) * shakeMag,
            Math.cos(now * 0.085) * shakeMag,
            Math.sin(now * 0.105) * shakeMag,
          );
        }

        if (t >= 0.15) {
          const shrink = Math.max(0, 1 - (t - 0.15) / 0.3);
          obs.visual.scale.set(shrink, shrink, shrink);
          obs.visual.visible = shrink > 0.01;
        }

        for (const d of debrisPool.items) {
          const curY = d.initialY + d.vy * t - 0.5 * 14 * t * t;
          const pScale = Math.max(0, d.baseScale * (1 - t / 0.65));
          d.mesh.position.set(d.initialX + d.vx * t, Math.max(0, curY), d.initialZ + d.vz * t);
          d.mesh.rotation.set(d.rotSpeedX * t, d.rotSpeedY * t, d.rotSpeedZ * t);
          d.mesh.scale.set(pScale, pScale, pScale);
        }

        if (t >= 0.65) {
          debrisPool.group.visible = false;
          removeQueuedObstacle(obs);
          callbacksRef.current.onObstacleDestroyed?.();
          ensureLookaheadObstacles();
        }
      }

      // Smooth Dynamic Map atmosphere transition
      const theme = SEASON_THEMES[activeSeason];
      const lerpSpeed = delta * 2.5;
      targetSky.set(theme.sky);
      targetFog.set(theme.fog);
      targetHemiSky.set(theme.hemiSky);
      targetHemiGround.set(theme.hemiGround);
      targetDir.set(theme.dirColor);

      bgColor.lerp(targetSky, lerpSpeed);
      fog.color.lerp(targetFog, lerpSpeed);
      fog.near = THREE.MathUtils.lerp(fog.near, theme.fogNear, lerpSpeed);
      fog.far = THREE.MathUtils.lerp(fog.far, theme.fogFar, lerpSpeed);
      hemiLight.color.lerp(targetHemiSky, lerpSpeed);
      hemiLight.groundColor.lerp(targetHemiGround, lerpSpeed);
      hemiLight.intensity = THREE.MathUtils.lerp(hemiLight.intensity, theme.hemiIntensity, lerpSpeed);
      dirLight.color.lerp(targetDir, lerpSpeed);
      dirLight.intensity = THREE.MathUtils.lerp(dirLight.intensity, theme.dirIntensity, lerpSpeed);

      // Update pooled weather particles
      let targetOpacity = 0;
      let targetSize = 0.1;
      if (activeSeason === "hujan") {
        targetOpacity = 0.75;
        targetSize = 0.12;
        weather.material.color.set("#8bb9df");
      } else if (activeSeason === "salju") {
        targetOpacity = 0.85;
        targetSize = 0.22;
        weather.material.color.set("#ffffff");
      }

      weather.material.opacity = THREE.MathUtils.lerp(weather.material.opacity, targetOpacity, delta * 3);
      weather.material.size = THREE.MathUtils.lerp(weather.material.size, targetSize, delta * 3);

      if (weather.material.opacity >= 0.01) {
        const posAttr = weather.geometry.getAttribute("position") as THREE.BufferAttribute;
        for (let i = 0; i < PARTICLE_COUNT; i++) {
          const idx = i * 3;
          const speedMult = weather.speeds[i];

          if (activeSeason === "hujan") {
            weather.positions[idx + 1] -= 22 * speedMult * delta;
            weather.positions[idx] -= 2 * delta;
          } else if (activeSeason === "salju") {
            weather.positions[idx + 1] -= 3.5 * speedMult * delta;
            weather.positions[idx] += Math.sin(elapsedTotal * 1.5 + weather.offsets[i]) * 0.02;
          }

          if (weather.positions[idx + 1] < 0) {
            weather.positions[idx + 1] = 18;
            weather.positions[idx] = weather.basePositions[idx];
          }
        }
        posAttr.needsUpdate = true;
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    // 11. Full Memory Cleanup on Unmount
    return () => {
      isDisposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();

      if (triggerCorrectAnswerRef) triggerCorrectAnswerRef.current = null;
      if (triggerSkipObstacleRef) triggerSkipObstacleRef.current = null;
      if (instantSpawnRef) instantSpawnRef.current = null;

      mixer?.stopAllAction();
      mixer = null;

      disposeObject3D(scene);
      disposeObject3D(characterModel);
      Object.values(obstacleTemplates).forEach((tpl) => disposeObject3D(tpl));
      Object.values(placeholderTemplates).forEach((tpl) => disposeObject3D(tpl));
      (Object.keys(trackTemplates) as Season[]).forEach((sKey) => {
        ([1, 2] as const).forEach((v) => {
          disposeObject3D(trackTemplates[sKey][v]);
          disposeObject3D(trackPlaceholders[sKey][v]);
        });
      });

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [triggerCorrectAnswerRef, triggerSkipObstacleRef, instantSpawnRef]);

  return (
    <div
      ref={containerRef}
      className={`relative ${className} select-none overflow-hidden`}
      aria-label="Arena 3D Infinity Run Wicara3D"
    />
  );
}
