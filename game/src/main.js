// Main bootstrap, WebGL renderer setup, 3D aim/curl trajectory guides, shot delivery & AI state machine.

import * as THREE from 'three';
import { chooseAiShot } from './ai.js';
import { createAudioEngine } from './audio.js';
import { createCameraRig } from './camera.js';
import { PHYSICS, SHEET, STONE, TEAMS, WEIGHT_BOUNDS } from './config.js';
import { createHud } from './hud.js';
import { createInputController } from './input.js';
import {
  createStoneBody,
  isAnyStoneMoving,
  launchVelocity,
  simulateShot,
  stepPhysics,
} from './physics.js';
import { buildCurlingRink } from './rink.js';
import { createRng } from './rng.js';
import {
  advanceToNextEnd,
  completeCurrentEnd,
  createMatchState,
  currentThrowTeam,
  distanceToButton,
  evaluateHouseScore,
  finalizeSettledShot,
  snapshotPreShotGuards,
} from './rules.js';
import { applyShotPreset, parseShotQuery } from './shots.js';
import { createStoneManager } from './stones.js';
import { createSweeperEffects } from './sweeper.js';

function buildAimVisuals(scene) {
  const group = new THREE.Group();
  scene.add(group);

  // Skip target broom placed on the ice where the player aims
  const skipTarget = new THREE.Group();
  const targetRing = new THREE.Mesh(
    new THREE.RingGeometry(0.11, 0.16, 28),
    new THREE.MeshBasicMaterial({ color: 0xffd35a, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
  );
  targetRing.rotation.x = -Math.PI / 2;
  targetRing.position.y = 0.008;
  skipTarget.add(targetRing);

  const broomHead = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.04, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x20272e })
  );
  broomHead.position.y = 0.025;
  skipTarget.add(broomHead);

  const broomPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.018, 1.05, 8),
    new THREE.MeshStandardMaterial({ color: 0xe6a632 })
  );
  broomPole.position.set(0, 0.52, -0.05);
  broomPole.rotation.x = -0.12;
  skipTarget.add(broomPole);
  group.add(skipTarget);

  // Natural curl path vs swept straightened line rendered as crisp flat 3D ribbons
  function createRibbonMesh(color) {
    const geo = new THREE.BufferGeometry();
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    return new THREE.Mesh(geo, mat);
  }

  function updateRibbonGeometry(mesh, points, halfWidth, y) {
    if (!points || points.length < 2) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    const positions = new Float32Array(points.length * 2 * 3);
    const indices = [];

    for (let i = 0; i < points.length; i++) {
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(points.length - 1, i + 1)];
      const dx = next.x - prev.x;
      const dz = next.z - prev.z;
      const len = Math.max(1e-5, Math.hypot(dx, dz));
      const nx = -dz / len;
      const nz = dx / len;

      const base = i * 6;
      positions[base] = points[i].x - nx * halfWidth;
      positions[base + 1] = y;
      positions[base + 2] = points[i].z - nz * halfWidth;
      positions[base + 3] = points[i].x + nx * halfWidth;
      positions[base + 4] = y;
      positions[base + 5] = points[i].z + nz * halfWidth;

      if (i < points.length - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
    }
    mesh.geometry.dispose();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(indices);
    mesh.geometry = geo;
  }

  const naturalLine = createRibbonMesh(0xffbe3b);
  const sweptLine = createRibbonMesh(0x4be3ff);
  const stopMarker = new THREE.Mesh(
    new THREE.RingGeometry(STONE.RADIUS * 0.85, STONE.RADIUS * 1.18, 28),
    new THREE.MeshBasicMaterial({ color: 0xffbe3b, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
  );
  stopMarker.rotation.x = -Math.PI / 2;
  stopMarker.position.y = 0.009;

  group.add(naturalLine, sweptLine, stopMarker);

  // Brass end-measurement caliper ring
  const caliperRing = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.49, 64),
    new THREE.MeshBasicMaterial({ color: 0xf4c95d, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
  );
  caliperRing.rotation.x = -Math.PI / 2;
  caliperRing.position.set(0, 0.011, SHEET.TEE_Z);
  caliperRing.visible = false;
  scene.add(caliperRing);

  function updatePaths(stones, aimState, visible) {
    group.visible = visible;
    if (!visible) return;

    skipTarget.position.set(aimState.aimX, 0, SHEET.TEE_Z);

    const naturalSim = simulateShot(stones, {
      team: 'red',
      aimX: aimState.aimX,
      speed: aimState.speed,
      turn: aimState.turn,
    });
    const sweptSim = simulateShot(stones, {
      team: 'red',
      aimX: aimState.aimX,
      speed: aimState.speed,
      turn: aimState.turn,
      sweepFn: (_s, t) => t > 0.7 && t < 3.6,
    });

    updateRibbonGeometry(naturalLine, naturalSim.path, 0.032, 0.011);
    updateRibbonGeometry(sweptLine, sweptSim.path, 0.025, 0.013);

    if (naturalSim.shooter.active) {
      stopMarker.visible = true;
      stopMarker.position.set(naturalSim.shooter.x, 0.01, naturalSim.shooter.z);
    } else {
      stopMarker.visible = false;
    }
  }

  function setCaliper(stones, summary) {
    if (!summary || !summary.winner) {
      caliperRing.visible = false;
      return;
    }
    const house = evaluateHouseScore(stones);
    if (house.ordered.length === 0) {
      caliperRing.visible = false;
      return;
    }
    // Show brass caliper radius at the furthest counting stone (or closest opponent stone)
    const opp = house.ordered.find((o) => o.stone.team !== summary.winner);
    const radius = opp ? opp.dist : distanceToButton(house.ordered[house.ordered.length - 1].stone) + 0.04;
    caliperRing.visible = true;
    caliperRing.geometry.dispose();
    caliperRing.geometry = new THREE.RingGeometry(
      Math.max(0.1, radius - 0.028),
      radius + 0.015,
      64
    );
  }

  return { updatePaths, setCaliper };
}

function boot() {
  const canvas = document.getElementById('scene');
  const hudRoot = document.getElementById('hud');
  const query = parseShotQuery();
  const rng = createRng(query.seed);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x11201b);
  scene.fog = new THREE.Fog(0x11201b, 22, 42);

  const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 70);
  const cameraRig = createCameraRig(camera);

  buildCurlingRink(scene);
  const stoneManager = createStoneManager(scene);
  const sweeper = createSweeperEffects(scene);
  const audio = createAudioEngine();
  const aimVisuals = buildAimVisuals(scene);

  let match = createMatchState({ totalEnds: 4, mode: 'ai', playerTeam: 'red' });
  const aimState = { aimX: -0.95, speed: 4.61, turn: 1 };

  let activeStoneId = null;
  let preShotGuardInfo = null;
  let sweepHeat = PHYSICS.SWEEP_MAX_HEAT;
  let aiSweepPlan = false;
  let aiDelayTimer = 0;
  let stoneSeq = 1;
  let accumulator = 0;
  let elapsedTime = 0;
  let previewDirty = true;

  function canHumanAim() {
    if (match.phase !== 'aim') return false;
    if (match.mode === 'ai' && currentThrowTeam(match) !== match.playerTeam) return false;
    return true;
  }

  function launchStone(plan) {
    const team = currentThrowTeam(match);
    preShotGuardInfo = snapshotPreShotGuards(match.stones, match.stonesThrownInEnd, team);
    const { vx, vz } = launchVelocity(plan.aimX, plan.speed);
    const id = `stone-${match.end}-${stoneSeq++}`;
    const stone = createStoneBody({
      id,
      team,
      x: 0,
      z: SHEET.RELEASE_Z,
      vx,
      vz,
      turn: plan.turn,
    });
    match.stones.push(stone);
    activeStoneId = id;
    aiSweepPlan = Boolean(plan.useSweep);
    match.phase = 'delivery';
    match.lastNotice = '';
    sweepHeat = PHYSICS.SWEEP_MAX_HEAT;
    sweeper.beginNewShot();
    previewDirty = true;
    audio.unlock();
  }

  function handleThrow() {
    if (!canHumanAim()) return;
    launchStone({
      aimX: aimState.aimX,
      speed: aimState.speed,
      turn: aimState.turn,
      useSweep: false,
    });
  }

  function handleNextEnd() {
    if (match.phase === 'match_over') {
      match = createMatchState({ totalEnds: match.totalEnds, mode: match.mode, playerTeam: 'red' });
      match.phase = 'aim';
      sweeper.resetTrail();
      hud.showEndCaliper(null);
      aimVisuals.setCaliper([], null);
      previewDirty = true;
      return;
    }
    if (match.phase === 'end_summary') {
      advanceToNextEnd(match);
      sweeper.resetTrail();
      hud.showEndCaliper(null);
      aimVisuals.setCaliper([], null);
      previewDirty = true;
      if (match.mode === 'ai' && currentThrowTeam(match) !== match.playerTeam) {
        aiDelayTimer = 0.65;
      }
    }
  }

  const hud = createHud(hudRoot, {
    onStartMatch: ({ mode, totalEnds }) => {
      audio.unlock();
      match = createMatchState({ totalEnds, mode, playerTeam: 'red' });
      match.phase = 'aim';
      sweeper.resetTrail();
      hud.showEndCaliper(null);
      aimVisuals.setCaliper([], null);
      previewDirty = true;
      if (match.mode === 'ai' && currentThrowTeam(match) !== match.playerTeam) {
        aiDelayTimer = 0.6;
      }
    },
    onSetSpeed: (spd) => {
      aimState.speed = Math.max(WEIGHT_BOUNDS.MIN_SPEED, Math.min(WEIGHT_BOUNDS.MAX_SPEED, spd));
      previewDirty = true;
    },
    onSetTurn: (turn) => {
      aimState.turn = turn >= 0 ? 1 : -1;
      previewDirty = true;
    },
    onThrow: handleThrow,
    onCycleCamera: () => {
      cameraRig.cycleMode();
    },
    onToggleMute: () => {
      audio.setMuted(!audio.isMuted());
    },
    onNextEnd: handleNextEnd,
  });

  const input = createInputController(canvas, camera, {
    canAim: canHumanAim,
    onAimX: (x) => {
      aimState.aimX = x;
      previewDirty = true;
    },
    onNudgeAimX: (dx) => {
      aimState.aimX = Math.max(-(SHEET.HALF_W - 0.15), Math.min(SHEET.HALF_W - 0.15, aimState.aimX + dx));
      previewDirty = true;
    },
    onAdjustSpeed: (ds) => {
      aimState.speed = Math.max(WEIGHT_BOUNDS.MIN_SPEED, Math.min(WEIGHT_BOUNDS.MAX_SPEED, aimState.speed + ds));
      previewDirty = true;
    },
    onSetSpeed: (spd) => {
      aimState.speed = Math.max(WEIGHT_BOUNDS.MIN_SPEED, Math.min(WEIGHT_BOUNDS.MAX_SPEED, spd));
      previewDirty = true;
    },
    onSetTurn: (t) => {
      aimState.turn = t;
      previewDirty = true;
    },
    onToggleTurn: () => {
      aimState.turn = -aimState.turn;
      previewDirty = true;
    },
    onThrow: handleThrow,
    onCycleCamera: () => cameraRig.cycleMode(),
    onToggleMute: () => audio.setMuted(!audio.isMuted()),
    onRestart: () => {
      match = createMatchState({ totalEnds: match.totalEnds, mode: match.mode, playerTeam: 'red' });
      match.phase = 'aim';
      sweeper.resetTrail();
      hud.showEndCaliper(null);
      aimVisuals.setCaliper([], null);
      previewDirty = true;
    },
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // Expose lightweight debug handle for automated verification & shot inspection
  window.__CURLING_DEBUG__ = {
    getState: () => ({
      phase: match.phase,
      end: match.end,
      hammer: match.hammer,
      totals: match.totals,
      stonesThrownInEnd: match.stonesThrownInEnd,
      activeStones: match.stones.length,
      cameraMode: cameraRig.currentMode().id,
    }),
    forceAim: (x, speed, turn) => {
      aimState.aimX = x;
      aimState.speed = speed;
      aimState.turn = turn;
      previewDirty = true;
    },
    forceThrow: () => handleThrow(),
    applyShot: (name) => {
      applyShotPreset(name, {
        match,
        aimState,
        sweeper,
        cameraRig,
        hud,
        renderAimGuides: (vis) => aimVisuals.updatePaths(match.stones, aimState, vis),
        renderCaliperRing: (summary) => aimVisuals.setCaliper(match.stones, summary),
      });
      stoneManager.sync(match.stones);
      hud.update(match, aimState, sweepHeat, cameraRig.currentMode().label, audio.isMuted());
      renderer.render(scene, camera);
    },
  };

  if (query.shot) {
    applyShotPreset(query.shot, {
      match,
      aimState,
      sweeper,
      cameraRig,
      hud,
      renderAimGuides: (vis) => aimVisuals.updatePaths(match.stones, aimState, vis),
      renderCaliperRing: (summary) => aimVisuals.setCaliper(match.stones, summary),
    });
    stoneManager.sync(match.stones);
    hud.update(match, aimState, sweepHeat, cameraRig.currentMode().label, audio.isMuted());
    renderer.render(scene, camera);
    return;
  }

  let lastTime = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.09, (now - lastTime) / 1000);
    lastTime = now;
    elapsedTime += dt;

    input.pollContinuous(dt);

    if (match.phase === 'aim' && match.mode === 'ai' && currentThrowTeam(match) !== match.playerTeam) {
      aiDelayTimer -= dt;
      if (aiDelayTimer <= 0) {
        const aiShot = chooseAiShot(match, currentThrowTeam(match), rng);
        aimState.aimX = aiShot.aimX;
        aimState.speed = aiShot.speed;
        aimState.turn = aiShot.turn;
        launchStone(aiShot);
      }
    }

    let activeStone = match.stones.find((s) => s.id === activeStoneId) || null;
    let sweepingNow = false;

    if (match.phase === 'delivery') {
      const teamTurn = activeStone ? activeStone.team : match.playerTeam;
      const isHumanStone = match.mode === 'local2p' || teamTurn === match.playerTeam;
      const wantsSweep = isHumanStone ? input.isSweepingHeld() : aiSweepPlan && activeStone && activeStone.z < 5.5 && activeStone.z > 0.6;

      if (wantsSweep && sweepHeat > 0.02 && activeStone && activeStone.active) {
        sweepingNow = true;
        sweepHeat = Math.max(0, sweepHeat - PHYSICS.SWEEP_DRAIN_PER_SEC * dt);
      } else {
        sweepHeat = Math.min(PHYSICS.SWEEP_MAX_HEAT, sweepHeat + PHYSICS.SWEEP_RECOVER_PER_SEC * dt);
      }

      accumulator += dt;
      let steps = 0;
      while (accumulator >= PHYSICS.FIXED_DT && steps < PHYSICS.MAX_SUBSTEPS) {
        const events = stepPhysics(match.stones, PHYSICS.FIXED_DT, {
          sweeping: sweepingNow,
          activeStoneId,
        });
        for (const ev of events) {
          if (ev.type === 'collision') {
            audio.playCollision(ev.speed);
            sweeper.emitImpactBurst(ev.x, ev.z, ev.speed * 0.45);
          }
        }
        accumulator -= PHYSICS.FIXED_DT;
        steps++;
      }

      activeStone = match.stones.find((s) => s.id === activeStoneId) || null;
      sweeper.recordMotion(activeStone, sweepingNow, dt);

      const speed = activeStone && activeStone.active ? Math.hypot(activeStone.vx, activeStone.vz) : 0;
      audio.updateMotion(speed, sweepingNow, elapsedTime);

      if (!isAnyStoneMoving(match.stones)) {
        audio.updateMotion(0, false, elapsedTime);
        const settled = finalizeSettledShot(match, activeStoneId, preShotGuardInfo);
        activeStoneId = null;
        preShotGuardInfo = null;

        if (settled.endFinished) {
          const summary = completeCurrentEnd(match);
          audio.playEndBell();
          hud.showEndCaliper(summary);
          aimVisuals.setCaliper(match.stones, summary);
        } else {
          match.phase = 'aim';
          previewDirty = true;
          if (match.mode === 'ai' && currentThrowTeam(match) !== match.playerTeam) {
            aiDelayTimer = 0.65;
          }
        }
      }
    } else {
      audio.updateMotion(0, false, elapsedTime);
    }

    if (previewDirty || match.phase === 'aim') {
      aimVisuals.updatePaths(match.stones, aimState, canHumanAim());
      previewDirty = false;
    } else {
      aimVisuals.updatePaths(match.stones, aimState, false);
    }

    sweeper.updateParticles(dt);
    stoneManager.sync(match.stones);
    cameraRig.update(dt, match.phase, activeStone, false);
    hud.update(match, aimState, sweepHeat, cameraRig.currentMode().label, audio.isMuted());

    renderer.render(scene, camera);
  }

  requestAnimationFrame(frame);
}

boot();
