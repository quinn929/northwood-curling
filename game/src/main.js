// Main bootstrap, WebGL renderer setup, reusable trajectory buffers,
// dual-mode Last-Rock challenge, locked delivery telemetry, and AI state machine.

import * as THREE from 'three';
import { chooseAiShot } from './ai.js';
import { createAudioEngine } from './audio.js';
import { createCameraRig } from './camera.js';
import { CHALLENGE_SCENARIO, PHYSICS, SHEET, STONE, TEAMS, WEIGHT_BOUNDS } from './config.js';
import { createHud } from './hud.js';
import { createInputController } from './input.js';
import {
  createStoneBody,
  isAnyStoneMoving,
  isSweepPlanActive,
  launchVelocity,
  predictRemainingPath,
  simulateShot,
  stepPhysics,
} from './physics.js';
import { buildCurlingRink } from './rink.js';
import { createRng } from './rng.js';
import {
  advanceToNextEnd,
  completeCurrentEnd,
  createChallengeMatchState,
  createMatchState,
  currentThrowTeam,
  distanceToButton,
  evaluateHouseScore,
  finalizeSettledShot,
  isChallengeMode,
  snapshotPreShotGuards,
} from './rules.js';
import { applyShotPreset, parseShotQuery } from './shots.js';
import { createStoneManager } from './stones.js';
import { createSweeperEffects } from './sweeper.js';

function createReusableRibbon(color, maxSegments, opacity = 0.88) {
  const maxVerts = (maxSegments + 1) * 2;
  const positions = new Float32Array(maxVerts * 3);
  const indices = new Uint16Array(maxSegments * 6);
  for (let i = 0; i < maxSegments; i++) {
    const a = i * 2;
    const base = i * 6;
    indices[base] = a;
    indices[base + 1] = a + 2;
    indices[base + 2] = a + 1;
    indices[base + 3] = a + 1;
    indices[base + 4] = a + 2;
    indices[base + 5] = a + 3;
  }
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.setDrawRange(0, 0);

  const mat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.DoubleSide,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;

  function update(points, halfWidth, y) {
    if (!points || points.length < 2) {
      mesh.visible = false;
      geo.setDrawRange(0, 0);
      return;
    }
    mesh.visible = true;
    const count = Math.min(points.length, maxSegments + 1);
    for (let i = 0; i < count; i++) {
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(count - 1, i + 1)];
      const dx = next.x - prev.x;
      const dz = next.z - prev.z;
      const len = Math.max(1e-5, Math.hypot(dx, dz));
      const nx = -dz / len;
      const nz = dx / len;
      const b = i * 6;
      positions[b] = points[i].x - nx * halfWidth;
      positions[b + 1] = y;
      positions[b + 2] = points[i].z - nz * halfWidth;
      positions[b + 3] = points[i].x + nx * halfWidth;
      positions[b + 4] = y;
      positions[b + 5] = points[i].z + nz * halfWidth;
    }
    posAttr.needsUpdate = true;
    geo.setDrawRange(0, (count - 1) * 6);
  }

  return { mesh, update };
}

function createReusableDashRibbon(color, maxDashes) {
  const positions = new Float32Array(maxDashes * 4 * 3);
  const indices = new Uint16Array(maxDashes * 6);
  for (let i = 0; i < maxDashes; i++) {
    const v = i * 4;
    const b = i * 6;
    indices[b] = v;
    indices[b + 1] = v + 2;
    indices[b + 2] = v + 1;
    indices[b + 3] = v + 1;
    indices[b + 4] = v + 2;
    indices[b + 5] = v + 3;
  }
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.setDrawRange(0, 0);

  const mat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;

  function update(points, halfWidth, y, dashLen = 0.22, gapLen = 0.16) {
    if (!points || points.length < 2) {
      mesh.visible = false;
      geo.setDrawRange(0, 0);
      return;
    }
    mesh.visible = true;
    let dashCount = 0;
    let acc = 0;
    const period = dashLen + gapLen;

    for (let i = 1; i < points.length && dashCount < maxDashes; i++) {
      const a = points[i - 1];
      const b = points[i];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const segLen = Math.hypot(dx, dz);
      if (segLen < 1e-4) continue;
      const ux = dx / segLen;
      const uz = dz / segLen;
      const nx = -uz;
      const nz = ux;

      let local = 0;
      while (local < segLen && dashCount < maxDashes) {
        const phase = (acc + local) % period;
        if (phase < dashLen) {
          const drawLen = Math.min(dashLen - phase, segLen - local);
          if (drawLen > 0.025) {
            const sx = a.x + ux * local;
            const sz = a.z + uz * local;
            const ex = sx + ux * drawLen;
            const ez = sz + uz * drawLen;
            const base = dashCount * 12;
            positions[base] = sx - nx * halfWidth;
            positions[base + 1] = y;
            positions[base + 2] = sz - nz * halfWidth;
            positions[base + 3] = sx + nx * halfWidth;
            positions[base + 4] = y;
            positions[base + 5] = sz + nz * halfWidth;
            positions[base + 6] = ex - nx * halfWidth;
            positions[base + 7] = y;
            positions[base + 8] = ez - nz * halfWidth;
            positions[base + 9] = ex + nx * halfWidth;
            positions[base + 10] = y;
            positions[base + 11] = ez + nz * halfWidth;
            dashCount++;
          }
          local += Math.max(0.025, drawLen);
        } else {
          local += Math.max(0.025, period - phase);
        }
      }
      acc += segLen;
    }

    posAttr.needsUpdate = true;
    geo.setDrawRange(0, dashCount * 6);
  }

  return { mesh, update };
}

function buildOverlayVisuals(scene) {
  const aimGroup = new THREE.Group();
  scene.add(aimGroup);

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
  aimGroup.add(skipTarget);

  const naturalRibbon = createReusableRibbon(0xffbe3b, 600, 0.85);
  const sweptRibbon = createReusableRibbon(0x4be3ff, 600, 0.9);
  aimGroup.add(naturalRibbon.mesh, sweptRibbon.mesh);

  const naturalStopRing = new THREE.Mesh(
    new THREE.RingGeometry(STONE.RADIUS * 0.84, STONE.RADIUS * 1.15, 28),
    new THREE.MeshBasicMaterial({ color: 0xffbe3b, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
  );
  naturalStopRing.rotation.x = -Math.PI / 2;
  naturalStopRing.position.y = 0.01;
  aimGroup.add(naturalStopRing);

  const sweptStopRing = new THREE.Mesh(
    new THREE.RingGeometry(STONE.RADIUS * 0.88, STONE.RADIUS * 1.22, 32),
    new THREE.MeshBasicMaterial({ color: 0x4be3ff, side: THREE.DoubleSide, transparent: true, opacity: 0.95 })
  );
  sweptStopRing.rotation.x = -Math.PI / 2;
  sweptStopRing.position.y = 0.012;
  aimGroup.add(sweptStopRing);

  // Delivery dashed prediction line & projected finish ring
  const predGroup = new THREE.Group();
  predGroup.visible = false;
  scene.add(predGroup);

  const predDash = createReusableDashRibbon(0x48dcff, 120);
  const predStopRing = new THREE.Mesh(
    new THREE.RingGeometry(STONE.RADIUS * 0.88, STONE.RADIUS * 1.20, 32),
    new THREE.MeshBasicMaterial({ color: 0x48dcff, side: THREE.DoubleSide, transparent: true, opacity: 0.95 })
  );
  predStopRing.rotation.x = -Math.PI / 2;
  predStopRing.position.y = 0.013;
  predGroup.add(predDash.mesh, predStopRing);

  // Subtle brass shot-rock indicator around the closest stone in the house
  const shotRockRing = new THREE.Mesh(
    new THREE.RingGeometry(STONE.RADIUS * 1.18, STONE.RADIUS * 1.44, 32),
    new THREE.MeshBasicMaterial({ color: 0xf4c95d, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
  );
  shotRockRing.rotation.x = -Math.PI / 2;
  shotRockRing.position.y = 0.008;
  shotRockRing.visible = false;
  scene.add(shotRockRing);

  // End measurement brass caliper ring + boundary stone radial spokes
  const caliperGroup = new THREE.Group();
  caliperGroup.visible = false;
  scene.add(caliperGroup);

  const caliperRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.0, 72),
    new THREE.MeshBasicMaterial({ color: 0xf4c95d, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
  );
  caliperRing.rotation.x = -Math.PI / 2;
  caliperRing.position.set(0, 0.011, SHEET.TEE_Z);
  caliperGroup.add(caliperRing);

  const oppRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.0, 72),
    new THREE.MeshBasicMaterial({ color: 0xffd782, side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
  );
  oppRing.rotation.x = -Math.PI / 2;
  oppRing.position.set(0, 0.010, SHEET.TEE_Z);
  caliperGroup.add(oppRing);

  const spokeCount = createReusableRibbon(0xf06459, 4, 0.92);
  const spokeOpp = createReusableRibbon(0xffd366, 4, 0.92);
  const boundaryRingA = new THREE.Mesh(
    new THREE.RingGeometry(STONE.RADIUS * 1.18, STONE.RADIUS * 1.50, 32),
    new THREE.MeshBasicMaterial({ color: 0xf06459, side: THREE.DoubleSide, transparent: true, opacity: 0.95 })
  );
  boundaryRingA.rotation.x = -Math.PI / 2;
  boundaryRingA.position.y = 0.014;
  const boundaryRingB = new THREE.Mesh(
    new THREE.RingGeometry(STONE.RADIUS * 1.18, STONE.RADIUS * 1.50, 32),
    new THREE.MeshBasicMaterial({ color: 0xffd366, side: THREE.DoubleSide, transparent: true, opacity: 0.95 })
  );
  boundaryRingB.rotation.x = -Math.PI / 2;
  boundaryRingB.position.y = 0.014;
  caliperGroup.add(spokeCount.mesh, spokeOpp.mesh, boundaryRingA, boundaryRingB);

  function setAimPaths({ aimX, naturalPath, naturalEnd, sweptPath, sweptEnd, visible }) {
    aimGroup.visible = visible;
    if (!visible) return;

    skipTarget.position.set(aimX, 0, SHEET.TEE_Z);
    naturalRibbon.update(naturalPath, 0.028, 0.010);
    sweptRibbon.update(sweptPath, 0.026, 0.013);

    if (naturalEnd && naturalEnd.active) {
      naturalStopRing.visible = true;
      naturalStopRing.position.set(naturalEnd.x, 0.010, naturalEnd.z);
    } else {
      naturalStopRing.visible = false;
    }

    if (sweptEnd && sweptEnd.active) {
      sweptStopRing.visible = true;
      sweptStopRing.position.set(sweptEnd.x, 0.013, sweptEnd.z);
    } else {
      sweptStopRing.visible = false;
    }
  }

  function setDeliveryPrediction(predPath, finalStone, visible) {
    predGroup.visible = visible && Boolean(predPath && predPath.length >= 2);
    if (!predGroup.visible) return;
    predDash.update(predPath, 0.028, 0.014, 0.24, 0.16);
    if (finalStone && finalStone.active) {
      predStopRing.visible = true;
      predStopRing.position.set(finalStone.x, 0.014, finalStone.z);
    } else {
      predStopRing.visible = false;
    }
  }

  function setShotRockMarker(stones, phase) {
    if (phase === 'end_summary' || phase === 'match_over') {
      shotRockRing.visible = false;
      return;
    }
    const house = evaluateHouseScore(stones);
    if (!house.leader || house.ordered.length === 0) {
      shotRockRing.visible = false;
      return;
    }
    const closest = house.ordered[0].stone;
    shotRockRing.visible = true;
    shotRockRing.position.set(closest.x, 0.008, closest.z);
    shotRockRing.material.color.setHex(closest.team === 'red' ? 0xf06459 : 0xffd366);
  }

  function setCaliper(stones, summary) {
    if (!summary || !summary.winner) {
      caliperGroup.visible = false;
      return;
    }
    const house = evaluateHouseScore(stones);
    if (house.ordered.length === 0) {
      caliperGroup.visible = false;
      return;
    }
    caliperGroup.visible = true;

    const lastCounting = summary.boundaryPair
      ? summary.boundaryPair.lastCounting
      : house.ordered[Math.min(house.ordered.length - 1, Math.max(0, summary.points - 1))];
    const rA = Math.max(0.08, lastCounting.dist);
    caliperRing.scale.set(rA, rA, 1);

    if (summary.boundaryPair) {
      const bp = summary.boundaryPair;
      const rB = Math.max(0.08, bp.firstOpponent.dist);
      oppRing.visible = true;
      oppRing.scale.set(rB, rB, 1);

      const sA = bp.lastCounting.stone;
      const sB = bp.firstOpponent.stone;
      spokeCount.update([{ x: 0, z: SHEET.TEE_Z }, { x: sA.x, z: sA.z }], 0.018, 0.013);
      spokeOpp.update([{ x: 0, z: SHEET.TEE_Z }, { x: sB.x, z: sB.z }], 0.018, 0.012);
      spokeCount.mesh.material.color.setHex(sA.team === 'red' ? 0xf06459 : 0xffd366);
      spokeOpp.mesh.material.color.setHex(sB.team === 'red' ? 0xf06459 : 0xffd366);
      boundaryRingA.visible = true;
      boundaryRingB.visible = true;
      boundaryRingA.position.set(sA.x, 0.014, sA.z);
      boundaryRingB.position.set(sB.x, 0.014, sB.z);
      boundaryRingA.material.color.setHex(sA.team === 'red' ? 0xf06459 : 0xffd366);
      boundaryRingB.material.color.setHex(sB.team === 'red' ? 0xf06459 : 0xffd366);
    } else {
      oppRing.visible = false;
      spokeCount.update([], 0.018, 0.013);
      spokeOpp.update([], 0.018, 0.012);
      boundaryRingA.visible = false;
      boundaryRingB.visible = false;
    }
  }

  return { setAimPaths, setDeliveryPrediction, setShotRockMarker, setCaliper };
}

function formatFinishLabel(finalStone, hogged, through, board) {
  if (hogged) return 'Hogged (short)';
  if (through) return 'Through back';
  if (board) return 'Out of bounds';
  if (!finalStone || !finalStone.active) return 'Out of play';
  const dist = distanceToButton(finalStone);
  if (dist < 0.25) return `${(dist * 100).toFixed(1)} cm to center`;
  if (finalStone.z > SHEET.R_12FT) {
    return `${(finalStone.z - SHEET.R_12FT).toFixed(2)} m short`;
  }
  if (dist <= SHEET.R_12FT + STONE.RADIUS) {
    return `${dist.toFixed(2)} m to center`;
  }
  return `${dist.toFixed(2)} m (outside)`;
}

function formatCompactNoSweep(sim) {
  if (!sim || !sim.shooter) return '—';
  if (sim.shooter.hogged) return 'Hogged';
  if (sim.shooter.outOfBounds) {
    return sim.shooter.z < SHEET.BACK_Z - STONE.RADIUS ? 'Through back' : 'Out of bounds';
  }
  const d = distanceToButton(sim.shooter);
  if (sim.shooter.z > 0.3 && d > 0.65) {
    return `${d.toFixed(2)} m short`;
  }
  if (d < 0.25) return `${(d * 100).toFixed(1)} cm pin`;
  return `${d.toFixed(2)} m center`;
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

  const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 70);
  const cameraRig = createCameraRig(camera);

  buildCurlingRink(scene);
  const stoneManager = createStoneManager(scene);
  const sweeper = createSweeperEffects(scene);
  const audio = createAudioEngine();
  const overlays = buildOverlayVisuals(scene);

  let match = createMatchState({ totalEnds: 4, mode: 'challenge_drill', playerTeam: 'red' });
  const humanAimState = { aimX: -1.0, speed: 4.45, turn: 1 };

  let activeDelivery = null;
  let preShotGuardInfo = null;
  let sweepHeat = PHYSICS.SWEEP_MAX_HEAT;
  let aiDelayTimer = 0;
  let stoneSeq = 1;
  let accumulator = 0;
  let elapsedTime = 0;
  let previewDirty = true;
  let previewWarning = '';
  let lastPredStep = -999;
  let lastPredSweeping = null;
  let simCount = 0;
  let cachedMode = '';
  let lastEndSummary = null;

  function canHumanAim() {
    if (match.phase !== 'aim') return false;
    if (match.mode === 'ai' && currentThrowTeam(match) !== match.playerTeam) return false;
    return true;
  }

  function canEditShotParams() {
    return canHumanAim() && match.mode !== 'challenge_drill';
  }

  function canSweep() {
    if (match.phase !== 'delivery' || !activeDelivery) return false;
    return activeDelivery.isHuman;
  }

  function activeAimParams() {
    if (match.mode === 'challenge_drill') {
      return {
        aimX: CHALLENGE_SCENARIO.drill.aimX,
        speed: CHALLENGE_SCENARIO.drill.speed,
        turn: CHALLENGE_SCENARIO.drill.turn,
      };
    }
    return humanAimState;
  }

  function computeAimPreview() {
    const team = currentThrowTeam(match);
    const params = activeAimParams();
    const sweepPlan =
      match.mode === 'challenge_drill'
        ? {
            type: 'window',
            startT: CHALLENGE_SCENARIO.drill.sweepStart,
            endT: CHALLENGE_SCENARIO.drill.sweepEnd,
            stopOnCollision: true,
          }
        : { type: 'window', startT: 2.3, endT: 3.5, stopOnCollision: true };

    const naturalSim = simulateShot(match.stones, {
      team,
      aimX: params.aimX,
      speed: params.speed,
      turn: params.turn,
      sweepPlan: { type: 'none' },
    });
    const sweptSim = simulateShot(match.stones, {
      team,
      aimX: params.aimX,
      speed: params.speed,
      turn: params.turn,
      sweepPlan,
    });
    simCount += 2;

    // Preview rule warnings for the natural line
    previewWarning = '';
    if (naturalSim.shooter.hogged) {
      previewWarning = 'PREVIEW: SHORT OF HOG LINE';
    } else if (naturalSim.shooter.outOfBounds) {
      previewWarning =
        naturalSim.shooter.z < SHEET.BACK_Z - STONE.RADIUS
          ? 'PREVIEW: THROUGH BACK LINE'
          : 'PREVIEW: OUT OF BOUNDS';
    } else {
      const fgz = snapshotPreShotGuards(match.stones, match.stonesThrownInEnd, team);
      if (fgz) {
        for (const gid of fgz.protectedIds) {
          const post = naturalSim.stones.find((s) => s.id === gid);
          if (!post || !post.active) {
            previewWarning = 'PREVIEW: FREE GUARD ZONE VIOLATION';
            break;
          }
        }
      }
    }

    overlays.setAimPaths({
      aimX: params.aimX,
      naturalPath: naturalSim.path,
      naturalEnd: naturalSim.shooter,
      sweptPath: sweptSim.path,
      sweptEnd: sweptSim.shooter,
      visible: true,
    });
  }

  function updateDeliveryPrediction(sweepingNow) {
    if (!activeDelivery) {
      overlays.setDeliveryPrediction(null, null, false);
      return;
    }
    const stepIndex = activeDelivery.stepCount;
    const shotTime = stepIndex * PHYSICS.FIXED_DT;
    const isDrillWindow =
      match.mode === 'challenge_drill' &&
      !activeDelivery.collided &&
      shotTime < CHALLENGE_SCENARIO.drill.sweepEnd;

    const plan = isDrillWindow
      ? {
          type: 'window',
          startT: CHALLENGE_SCENARIO.drill.sweepStart,
          endT: CHALLENGE_SCENARIO.drill.sweepEnd,
          stopOnCollision: true,
        }
      : activeDelivery.isHuman
      ? { type: 'hold', active: sweepingNow, stopOnCollision: true }
      : activeDelivery.sweepPlan;

    const pred = predictRemainingPath(match.stones, activeDelivery.shotStoneId, {
      startStep: stepIndex,
      sweepHeat,
      sweepPlan: plan,
      alreadyCollided: activeDelivery.collided,
    });
    simCount += 1;

    activeDelivery.projKicker = isDrillWindow ? 'PLAN: HOG → GUARD' : 'PROJECTED FINISH';
    activeDelivery.projectedLabel = formatFinishLabel(pred.finalStone, pred.hogged, pred.through, pred.board);
    overlays.setDeliveryPrediction(pred.path, pred.finalStone, true);
    lastPredStep = stepIndex;
    lastPredSweeping = sweepingNow;
  }

  function drillCueForTime(shotTime, collided, sweepingNow) {
    if (collided) return 'Stone struck';
    if (shotTime < 1.9) return 'Wait for Hog Line';
    if (shotTime < CHALLENGE_SCENARIO.drill.sweepStart) return 'Ready · Hold SPACE';
    if (shotTime < CHALLENGE_SCENARIO.drill.sweepEnd) {
      return sweepingNow ? 'Release at guard' : 'SWEEP NOW [SPACE]';
    }
    return 'Release · coasting';
  }

  function launchStone(plan, isHuman) {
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

    const noSweepSim = simulateShot(match.stones.slice(0, -1), {
      team,
      aimX: plan.aimX,
      speed: plan.speed,
      turn: plan.turn,
      sweepPlan: { type: 'none' },
    });
    simCount += 1;

    activeDelivery = {
      shotStoneId: id,
      team,
      aimX: plan.aimX,
      speed: plan.speed,
      turn: plan.turn,
      sweepPlan: plan.sweepPlan || { type: 'none' },
      isHuman,
      stepCount: 0,
      collided: false,
      firstSweepTime: null,
      totalSweepTime: 0,
      noSweepLabel: formatCompactNoSweep(noSweepSim),
      projKicker: 'PROJECTED FINISH',
      projectedLabel: formatCompactNoSweep(noSweepSim),
      cueText: match.mode === 'challenge_drill' ? 'Wait for Hog Line' : isHuman ? 'Hold to sweep · [C] Cam' : 'AI Skip calling line',
      collisionEvents: [],
    };

    match.phase = 'delivery';
    match.lastNotice = '';
    sweepHeat = PHYSICS.SWEEP_MAX_HEAT;
    accumulator = 0;
    lastPredStep = -999;
    lastPredSweeping = null;
    sweeper.beginNewShot();
    overlays.setAimPaths({ aimX: 0, naturalPath: [], sweptPath: [], visible: false });
    updateDeliveryPrediction(false);
    audio.unlock();
  }

  function handleThrow() {
    if (!canHumanAim()) return;
    const p = activeAimParams();
    launchStone(
      {
        aimX: p.aimX,
        speed: p.speed,
        turn: p.turn,
        sweepPlan: { type: 'none' },
      },
      true
    );
  }

  function startMode(mode, { totalEnds = 4, scoreVariant = 'tied' } = {}) {
    cachedMode = mode;
    lastEndSummary = null;
    activeDelivery = null;
    preShotGuardInfo = null;
    aiDelayTimer = 0;
    accumulator = 0;
    sweepHeat = PHYSICS.SWEEP_MAX_HEAT;
    previewWarning = '';
    input.resetHeldState();
    sweeper.resetTrail();
    overlays.setDeliveryPrediction(null, null, false);
    overlays.setCaliper([], null);
    hud.showEndCaliper(null, mode);
    hud.resetCaches();

    if (mode === 'challenge_drill') {
      match = createChallengeMatchState('challenge_drill', { scoreVariant: 'tied' });
      cameraRig.setMode('broadcast');
    } else if (mode === 'challenge_free') {
      match = createChallengeMatchState('challenge_free', { scoreVariant });
      humanAimState.aimX = CHALLENGE_SCENARIO.freeDefault.aimX;
      humanAimState.speed = CHALLENGE_SCENARIO.freeDefault.speed;
      humanAimState.turn = CHALLENGE_SCENARIO.freeDefault.turn;
      cameraRig.setMode('broadcast');
    } else {
      match = createMatchState({ totalEnds, mode, playerTeam: 'red' });
      match.phase = 'aim';
      humanAimState.aimX = -1.0;
      humanAimState.speed = 4.45;
      humanAimState.turn = 1;
      cameraRig.setMode('broadcast');
      if (match.mode === 'ai' && currentThrowTeam(match) !== match.playerTeam) {
        aiDelayTimer = 0.6;
      }
    }

    previewDirty = true;
    cameraRig.update(0.016, match.phase, null, true);
  }

  function retryCurrentMode() {
    if (match.phase === 'title') return;
    startMode(match.mode, { totalEnds: match.totalEnds, scoreVariant: match.scoreVariant });
  }

  function openMenu() {
    activeDelivery = null;
    preShotGuardInfo = null;
    aiDelayTimer = 0;
    accumulator = 0;
    input.resetHeldState();
    sweeper.resetTrail();
    overlays.setAimPaths({ aimX: 0, naturalPath: [], sweptPath: [], visible: false });
    overlays.setDeliveryPrediction(null, null, false);
    overlays.setCaliper([], null);
    hud.showEndCaliper(null, match.mode);
    match.phase = 'title';
    hud.resetCaches();
  }

  function handlePrimaryEndAction() {
    if (isChallengeMode(match.mode)) {
      retryCurrentMode();
      return;
    }
    if (match.phase === 'match_over') {
      startMode(match.mode, { totalEnds: match.totalEnds });
      return;
    }
    if (match.phase === 'end_summary') {
      advanceToNextEnd(match);
      lastEndSummary = null;
      activeDelivery = null;
      sweeper.resetTrail();
      hud.showEndCaliper(null, match.mode);
      overlays.setCaliper([], null);
      previewDirty = true;
      if (match.mode === 'ai' && currentThrowTeam(match) !== match.playerTeam) {
        aiDelayTimer = 0.65;
      }
    }
  }

  function handleSecondaryEndAction() {
    if (match.mode === 'challenge_drill') {
      startMode('challenge_free', { scoreVariant: 'tied' });
    } else if (match.mode === 'challenge_free') {
      startMode('challenge_drill');
    }
  }

  const hud = createHud(hudRoot, {
    onStartMode: ({ mode, totalEnds, scoreVariant }) => {
      audio.unlock();
      startMode(mode, { totalEnds, scoreVariant });
    },
    onSetSpeed: (spd) => {
      if (!canEditShotParams()) return;
      humanAimState.speed = Math.max(WEIGHT_BOUNDS.MIN_SPEED, Math.min(WEIGHT_BOUNDS.MAX_SPEED, Math.round(spd * 100) / 100));
      previewDirty = true;
    },
    onSetTurn: (turn) => {
      if (!canEditShotParams()) return;
      humanAimState.turn = turn >= 0 ? 1 : -1;
      previewDirty = true;
    },
    onThrow: handleThrow,
    onRetry: retryCurrentMode,
    onCycleCamera: () => cameraRig.cycleMode(),
    onToggleMute: () => audio.setMuted(!audio.isMuted()),
    onOpenMenu: openMenu,
    onPrimaryEndAction: handlePrimaryEndAction,
    onSecondaryEndAction: handleSecondaryEndAction,
  });

  const input = createInputController(canvas, camera, {
    canAim: canHumanAim,
    canEditShotParams,
    canSweep,
    onAimX: (x) => {
      humanAimState.aimX = Math.max(-(SHEET.HALF_W - 0.15), Math.min(SHEET.HALF_W - 0.15, Math.round(x * 100) / 100));
      previewDirty = true;
    },
    onNudgeAimX: (dx) => {
      humanAimState.aimX = Math.max(
        -(SHEET.HALF_W - 0.15),
        Math.min(SHEET.HALF_W - 0.15, Math.round((humanAimState.aimX + dx) * 100) / 100)
      );
      previewDirty = true;
    },
    onAdjustSpeed: (ds) => {
      humanAimState.speed = Math.max(
        WEIGHT_BOUNDS.MIN_SPEED,
        Math.min(WEIGHT_BOUNDS.MAX_SPEED, Math.round((humanAimState.speed + ds) * 100) / 100)
      );
      previewDirty = true;
    },
    onSetSpeed: (spd) => {
      humanAimState.speed = Math.max(WEIGHT_BOUNDS.MIN_SPEED, Math.min(WEIGHT_BOUNDS.MAX_SPEED, Math.round(spd * 100) / 100));
      previewDirty = true;
    },
    onSetTurn: (t) => {
      humanAimState.turn = t;
      previewDirty = true;
    },
    onToggleTurn: () => {
      humanAimState.turn = -humanAimState.turn;
      previewDirty = true;
    },
    onThrow: handleThrow,
    onCycleCamera: () => cameraRig.cycleMode(),
    onToggleMute: () => audio.setMuted(!audio.isMuted()),
    onRetry: retryCurrentMode,
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // Clean debug handle for automated verification & shot inspection
  window.__CURLING_DEBUG__ = {
    getState: () => ({
      phase: match.phase,
      mode: match.mode,
      end: match.end,
      totalEnds: match.totalEnds,
      hammer: match.hammer,
      totals: { ...match.totals },
      scores: { red: [...match.scores.red], gold: [...match.scores.gold] },
      stonesThrownInEnd: match.stonesThrownInEnd,
      activeStones: match.stones.length,
      cameraMode: cameraRig.currentMode().id,
      aimState: { ...activeAimParams() },
      humanAimState: { ...humanAimState },
      sweepHeat,
      simCount,
      lastNotice: match.lastNotice,
      endSummary: lastEndSummary,
    }),
    getActiveDelivery: () => (activeDelivery ? { ...activeDelivery } : null),
    startMode: (mode, opts) => startMode(mode, opts),
    retry: () => retryCurrentMode(),
    openMenu: () => openMenu(),
    forceAim: (x, speed, turn) => {
      if (!canEditShotParams()) return false;
      humanAimState.aimX = Math.max(-(SHEET.HALF_W - 0.15), Math.min(SHEET.HALF_W - 0.15, x));
      humanAimState.speed = Math.max(WEIGHT_BOUNDS.MIN_SPEED, Math.min(WEIGHT_BOUNDS.MAX_SPEED, speed));
      humanAimState.turn = turn >= 0 ? 1 : -1;
      previewDirty = true;
      return true;
    },
    forceThrow: () => handleThrow(),
    setCameraMode: (m) => cameraRig.setMode(m),
    nextEnd: () => handlePrimaryEndAction(),
    applyShot: (name) => {
      const ctx = {
        get match() {
          return match;
        },
        set match(m) {
          match = m;
        },
        humanAimState,
        sweeper,
        cameraRig,
        hud,
        overlays,
        setActiveDelivery: (d) => {
          activeDelivery = d;
        },
        setSweepHeat: (h) => {
          sweepHeat = h;
        },
        setLastEndSummary: (s) => {
          lastEndSummary = s;
        },
        computeAimPreview,
      };
      applyShotPreset(name, ctx);
      stoneManager.sync(match.stones);
      overlays.setShotRockMarker(match.stones, match.phase);
      hud.resetCaches();
      hud.update(
        match,
        activeAimParams(),
        activeDelivery,
        sweepHeat,
        Boolean(activeDelivery && activeDelivery.sweepingNow),
        cameraRig.currentMode().label,
        audio.isMuted(),
        previewWarning
      );
      renderer.render(scene, camera);
    },
  };

  if (query.shot) {
    window.__CURLING_DEBUG__.applyShot(query.shot);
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
        launchStone(aiShot, false);
      }
    }

    let activeStone = activeDelivery
      ? match.stones.find((s) => s.id === activeDelivery.shotStoneId) || null
      : null;
    let sweepingNow = false;

    if (match.phase === 'delivery' && activeDelivery) {
      accumulator += dt;
      let steps = 0;

      while (accumulator >= PHYSICS.FIXED_DT && steps < PHYSICS.MAX_SUBSTEPS) {
        activeStone = match.stones.find((s) => s.id === activeDelivery.shotStoneId) || null;
        const shotTime = activeDelivery.stepCount * PHYSICS.FIXED_DT;
        const wantSweep = activeDelivery.isHuman
          ? input.isSweepingHeld()
          : isSweepPlanActive(activeDelivery.sweepPlan, activeStone, shotTime, activeDelivery.collided);

        sweepingNow = Boolean(wantSweep && sweepHeat > 1e-4 && activeStone && activeStone.active);
        if (sweepingNow) {
          if (activeDelivery.firstSweepTime === null) activeDelivery.firstSweepTime = shotTime;
          activeDelivery.totalSweepTime += PHYSICS.FIXED_DT;
          sweepHeat = Math.max(0, sweepHeat - PHYSICS.SWEEP_DRAIN_PER_SEC * PHYSICS.FIXED_DT);
        } else {
          sweepHeat = Math.min(PHYSICS.SWEEP_MAX_HEAT, sweepHeat + PHYSICS.SWEEP_RECOVER_PER_SEC * PHYSICS.FIXED_DT);
        }

        const events = stepPhysics(match.stones, PHYSICS.FIXED_DT, {
          sweeping: sweepingNow,
          activeStoneId: activeDelivery.shotStoneId,
        });
        activeDelivery.stepCount += 1;

        for (const ev of events) {
          if (ev.type === 'collision') {
            activeDelivery.collided = true;
            activeDelivery.collisionEvents.push({ step: activeDelivery.stepCount, ...ev });
            audio.playCollision(ev.speed);
            sweeper.emitImpactBurst(ev.x, ev.z, ev.speed * 0.45);
          }
        }

        accumulator -= PHYSICS.FIXED_DT;
        steps++;

        if (!isAnyStoneMoving(match.stones)) break;
      }

      activeStone = match.stones.find((s) => s.id === activeDelivery.shotStoneId) || null;
      sweeper.recordMotion(activeStone, sweepingNow, dt);

      const shotTimeNow = activeDelivery.stepCount * PHYSICS.FIXED_DT;
      if (match.mode === 'challenge_drill') {
        activeDelivery.cueText = drillCueForTime(shotTimeNow, activeDelivery.collided, sweepingNow);
      }

      if (sweepingNow !== lastPredSweeping || activeDelivery.stepCount - lastPredStep >= 8) {
        updateDeliveryPrediction(sweepingNow);
      }

      const speed = activeStone && activeStone.active ? Math.hypot(activeStone.vx, activeStone.vz) : 0;
      audio.updateMotion(speed, sweepingNow, elapsedTime);

      if (!isAnyStoneMoving(match.stones)) {
        audio.updateMotion(0, false, elapsedTime);
        const shooterRef = activeStone;
        const shooterFinalDist = shooterRef && shooterRef.active ? distanceToButton(shooterRef) : null;
        const shooterOvershot = Boolean(
          shooterRef && (shooterRef.z < -0.5 || (shooterRef.outOfBounds && shooterRef.z < SHEET.BACK_Z - STONE.RADIUS))
        );
        const meta = {
          shooterFinalDist,
          shooterOvershot,
          shooterCollided: activeDelivery.collided,
          firstSweepTime: activeDelivery.firstSweepTime,
          totalSweepTime: activeDelivery.totalSweepTime,
        };
        const settled = finalizeSettledShot(match, activeDelivery.shotStoneId, preShotGuardInfo);
        activeDelivery = null;
        preShotGuardInfo = null;
        overlays.setDeliveryPrediction(null, null, false);

        if (settled.endFinished) {
          const summary = completeCurrentEnd(match, meta);
          lastEndSummary = summary;
          audio.playEndBell();
          hud.showEndCaliper(summary, match.mode);
          overlays.setCaliper(match.stones, summary);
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

    if (canHumanAim()) {
      if (previewDirty) {
        computeAimPreview();
        previewDirty = false;
      }
    } else if (match.phase !== 'aim') {
      overlays.setAimPaths({ aimX: 0, naturalPath: [], sweptPath: [], visible: false });
    }

    void cachedMode;
    sweeper.updateParticles(dt);
    stoneManager.sync(match.stones);
    overlays.setShotRockMarker(match.stones, match.phase);
    cameraRig.update(dt, match.phase, activeStone, false);
    hud.update(
      match,
      activeAimParams(),
      activeDelivery,
      sweepHeat,
      sweepingNow,
      cameraRig.currentMode().label,
      audio.isMuted(),
      previewWarning
    );

    renderer.render(scene, camera);
  }

  requestAnimationFrame(frame);
}

boot();
