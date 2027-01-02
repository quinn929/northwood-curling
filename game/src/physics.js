// Fixed-step curling physics: pebbled-ice deceleration, late-break curl,
// sweeping drag/curl reduction with stamina, elastic collisions, and solver predictions.

import { ICE_MEMORY, PHYSICS, SHEET, STONE } from './config.js';
import { createLaneRecorder, sampleIcePolish } from './iceMemory.js';

export function createStoneBody({ id, team, x, z, vx = 0, vz = 0, turn = 1, active = true }) {
  return { id, team, x, z, vx, vz, turn, angle: 0, spinRate: turn * 2.4, active, hogged: false, outOfBounds: false, crossedHog: z < SHEET.HOG_Z - STONE.RADIUS };
}
export const cloneStones = (stones) => stones.map((s) => ({ ...s }));
export const stepTime = (stepIndex) => stepIndex * PHYSICS.FIXED_DT;
export function isAnyStoneMoving(stones) {
  for (const s of stones) {
    if (!s.active || (s.vx === 0 && s.vz === 0)) continue;
    if (Math.hypot(s.vx, s.vz) > PHYSICS.STOP_SPEED) return true;
  }
  return false;
}
export function isSweepPlanActive(plan, stone, t, hasCollided = false) {
  if (!plan || plan.type === 'none') return false;
  if (plan.stopOnCollision !== false && hasCollided) return false;
  if (plan.type === 'window') return t > plan.startT && t < plan.endT;
  if (plan.type === 'zRange') return Boolean(stone && stone.active && stone.z > plan.minZ && stone.z < plan.maxZ);
  return plan.type === 'hold' ? Boolean(plan.active) : false;
}

function checkBounds(s) {
  if (Math.abs(s.x) >= SHEET.HALF_W - STONE.RADIUS) { s.active = false; s.outOfBounds = true; s.vx = 0; s.vz = 0; return 'board'; }
  if (s.z < SHEET.BACK_Z - STONE.RADIUS) { s.active = false; s.outOfBounds = true; s.vx = 0; s.vz = 0; return 'through'; }
  if (s.z < SHEET.HOG_Z - STONE.RADIUS) s.crossedHog = true;
  return null;
}

function resolveCollisions(stones, events) {
  const minDist = STONE.RADIUS * 2, minDistSq = minDist * minDist;
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i]; if (!a.active) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j]; if (!b.active) continue;
      const dx = b.x - a.x, dz = b.z - a.z, distSq = dx * dx + dz * dz;
      if (distSq >= minDistSq || distSq < 1e-9) continue;
      const dist = Math.sqrt(distSq), nx = dx / dist, nz = dz / dist, ov = (minDist - dist) * 0.502;
      a.x -= nx * ov; a.z -= nz * ov; b.x += nx * ov; b.z += nz * ov;
      const rvx = b.vx - a.vx, rvz = b.vz - a.vz, vn = rvx * nx + rvz * nz;
      if (vn > 0) continue;
      const ji = -(1 + STONE.RESTITUTION) * vn * 0.5;
      a.vx -= ji * nx; a.vz -= ji * nz; b.vx += ji * nx; b.vz += ji * nz;
      const tx = -nz, tz = nx, vt = rvx * tx + rvz * tz, ti = -vt * STONE.COLLISION_FRICTION * 0.5;
      a.vx -= ti * tx; a.vz -= ti * tz; b.vx += ti * tx; b.vz += ti * tz;
      const hs = Math.abs(vn);
      if (hs > 0.25) { const sk = Math.sign(vt) * Math.min(1.6, hs * 0.25); b.spinRate += sk; a.spinRate -= sk * 0.4; }
      if (events) events.push({ type: 'collision', x: (a.x + b.x) * 0.5, z: (a.z + b.z) * 0.5, speed: hs, aId: a.id, bId: b.id });
    }
  }
}

export function stepPhysics(stones, dt, { sweeping = false, activeStoneId = null, iceSurface = null } = {}) {
  const events = [];
  const useIce = Boolean(iceSurface && iceSurface.lanes && iceSurface.lanes.length > 0);
  for (const s of stones) {
    if (!s.active || (s.vx === 0 && s.vz === 0)) continue;
    const speed = Math.hypot(s.vx, s.vz);
    if (speed <= PHYSICS.STOP_SPEED) { s.vx = 0; s.vz = 0; continue; }
    const ux = s.vx / speed, uz = s.vz / speed, swept = sweeping && (activeStoneId === null || s.id === activeStoneId);
    const polish = useIce ? sampleIcePolish(iceSurface, s.x, s.z) : 0;
    let decel = PHYSICS.BASE_DRAG * (0.85 + 0.36 / (1 + speed * 0.48)) * (swept ? PHYSICS.SWEEP_DRAG_MULT : 1);
    if (polish > 0) decel *= 1 - ICE_MEMORY.DRAG_REDUCTION * polish;
    const ns = Math.max(0, speed - decel * dt);
    s.vx = ux * ns; s.vz = uz * ns;
    if (ns > 0.08) {
      let ca = s.turn * PHYSICS.CURL_ACCEL * (0.34 + 1.18 * Math.exp(-ns / 2.05)) * (swept ? PHYSICS.SWEEP_CURL_MULT : 1);
      if (polish > 0) ca *= 1 - ICE_MEMORY.CURL_REDUCTION * polish;
      s.vx += -uz * ca * dt; s.vz += ux * ca * dt;
    }
    s.x += s.vx * dt; s.z += s.vz * dt; s.angle += s.spinRate * Math.min(1, ns / 1.4) * dt;
    const b = checkBounds(s); if (b) events.push({ type: b, x: s.x, z: s.z, stoneId: s.id });
  }
  resolveCollisions(stones, events);
  for (const s of stones) { if (!s.active) continue; const b = checkBounds(s); if (b) events.push({ type: b, x: s.x, z: s.z, stoneId: s.id }); }
  return events;
}

export function launchVelocity(aimX, speed) {
  const dz = SHEET.TEE_Z - SHEET.RELEASE_Z, len = Math.hypot(aimX, dz);
  return { vx: (aimX / len) * speed, vz: (dz / len) * speed };
}

function pushUniqueStep(arr, pt) {
  if (!arr.length || arr[arr.length - 1].step < pt.step) arr.push(pt);
}

function trackOtherStones(stones, skipId, initMap, out, step, sampleEvery, forceEnd = false, prevMap = null, collidedIds = null, baseStep = 0) {
  for (const st of stones) {
    if (skipId && st.id === skipId) continue;
    const prev = prevMap ? prevMap.get(st.id) : null;
    const justExited = Boolean(prev && prev.active && !st.active);
    if (!st.active && !justExited) continue;
    const struck = Boolean(collidedIds && collidedIds.has(st.id));
    const init = initMap.get(st.id);
    const arr = out[st.id];
    const dispInit = init ? Math.hypot(st.x - init.x, st.z - init.z) : 0;
    const spd = st.active ? Math.hypot(st.vx, st.vz) : 0;
    if (!arr) {
      const firstContact = struck && (dispInit > 1e-5 || spd > PHYSICS.STOP_SPEED);
      const midMotion = !forceEnd && init && (dispInit > 0.006 || (dispInit > 1e-4 && spd > PHYSICS.STOP_SPEED));
      if (firstContact || midMotion) {
        const usePrev = struck && prev && step > baseStep;
        const ps = usePrev ? step - 1 : Math.max(baseStep, step - sampleEvery);
        const px = usePrev ? prev.x : init.x;
        const pz = usePrev ? prev.z : init.z;
        out[st.id] = [{ x: px, z: pz, step: ps, t: stepTime(ps) }];
        if (step > ps) out[st.id].push({ x: st.x, z: st.z, step, t: stepTime(step) });
      }
    } else {
      if (struck && prev && step > baseStep) {
        pushUniqueStep(arr, { x: prev.x, z: prev.z, step: step - 1, t: stepTime(step - 1) });
      }
      const last = arr[arr.length - 1];
      if (last.step < step && (struck || justExited || (forceEnd && Math.hypot(st.x - last.x, st.z - last.z) > 1e-4) || Math.hypot(st.x - last.x, st.z - last.z) > 0.008)) {
        arr.push({ x: st.x, z: st.z, step, t: stepTime(step) });
      }
    }
  }
}

export function simulateShot(existingStones, opts) {
  const { team, aimX, speed, turn, sweepFn = null, sweepPlan = null, sweepHeat = PHYSICS.SWEEP_MAX_HEAT, maxSteps = 120 * 14, stopOnStep = null, stopAfterCollisionCount = null, postCollisionSteps = 0, shooterId = 'sim-shooter', sampleEvery = 3, trackMoved = false, iceSurface = null, recordPath = true, recordLane = false } = opts;
  const stones = cloneStones(existingStones);
  const doTrack = Boolean(trackMoved && recordPath);
  const initMap = doTrack ? new Map(stones.map((s) => [s.id, { x: s.x, z: s.z }])) : null;
  const prevMap = doTrack ? new Map(stones.map((s) => [s.id, { x: s.x, z: s.z, active: s.active }])) : null;
  const movedPaths = doTrack ? {} : null;
  const { vx, vz } = launchVelocity(aimX, speed);
  const shooter = createStoneBody({ id: shooterId, team, x: 0, z: SHEET.RELEASE_Z, vx, vz, turn });
  stones.push(shooter);
  const path = recordPath ? [{ x: shooter.x, z: shooter.z, step: 0, t: 0, sweeping: false }] : [];
  const events = [];
  const recorder = recordLane ? createLaneRecorder(team, shooterId) : null;
  let steps = 0, collisions = 0, hasCollided = false, heat = Math.max(0, Math.min(PHYSICS.SWEEP_MAX_HEAT, sweepHeat)), postLeft = -1;

  while (steps < maxSteps && isAnyStoneMoving(stones)) {
    const t = stepTime(steps);
    const want = sweepFn ? Boolean(sweepFn(shooter, t, hasCollided, heat)) : isSweepPlanActive(sweepPlan, shooter, t, hasCollided);
    const sweeping = want && heat > 1e-4 && shooter.active;
    heat = sweeping ? Math.max(0, heat - PHYSICS.SWEEP_DRAIN_PER_SEC * PHYSICS.FIXED_DT) : Math.min(PHYSICS.SWEEP_MAX_HEAT, heat + PHYSICS.SWEEP_RECOVER_PER_SEC * PHYSICS.FIXED_DT);
    const prevX = recordPath ? shooter.x : 0;
    const prevZ = recordPath ? shooter.z : 0;
    const prevAlive = recordPath && shooter.active;
    if (prevMap) { for (const st of stones) { const slot = prevMap.get(st.id); if (slot) { slot.x = st.x; slot.z = st.z; slot.active = st.active; } } }
    const evs = stepPhysics(stones, PHYSICS.FIXED_DT, { sweeping, activeStoneId: shooter.id, iceSurface });
    steps++;
    let hadCollision = false;
    let hadExit = false;
    let collidedIds = null;
    for (const ev of evs) {
      events.push({ step: steps, ...ev });
      if (ev.type === 'collision') {
        collisions++; hasCollided = true; hadCollision = true;
        if (doTrack) {
          if (!collidedIds) collidedIds = new Set();
          collidedIds.add(ev.aId);
          collidedIds.add(ev.bId);
        }
      } else if (ev.type === 'through' || ev.type === 'board') {
        hadExit = true;
      }
    }
    if (recorder) recorder.recordStep(shooter, sweeping, hasCollided);
    if (recordPath) {
      if (hadCollision && prevAlive) pushUniqueStep(path, { x: prevX, z: prevZ, step: steps - 1, t: stepTime(steps - 1), sweeping });
      if (shooter.active && (hadCollision || steps % sampleEvery === 0 || (stopOnStep !== null && steps >= stopOnStep))) {
        pushUniqueStep(path, { x: shooter.x, z: shooter.z, step: steps, t: stepTime(steps), sweeping });
      }
      if (doTrack && (hadCollision || hadExit || steps % sampleEvery === 0)) trackOtherStones(stones, shooter.id, initMap, movedPaths, steps, sampleEvery, false, prevMap, collidedIds, 0);
    }
    if (stopOnStep !== null && steps >= stopOnStep) break;
    if (stopAfterCollisionCount !== null && collisions >= stopAfterCollisionCount) { if (postLeft < 0) postLeft = postCollisionSteps; if (postLeft <= 0) break; postLeft--; }
  }
  if (recordPath && shooter.active) { const last = path[path.length - 1]; if (!last || Math.hypot(last.x - shooter.x, last.z - shooter.z) > 0.002) pushUniqueStep(path, { x: shooter.x, z: shooter.z, step: steps, t: stepTime(steps), sweeping: false }); }
  if (doTrack) trackOtherStones(stones, shooter.id, initMap, movedPaths, steps, sampleEvery, true, prevMap, null, 0);
  if (!(stopOnStep !== null && steps >= stopOnStep) && !(stopAfterCollisionCount !== null && collisions >= stopAfterCollisionCount) && shooter.active && !shooter.crossedHog) { shooter.active = false; shooter.hogged = true; }
  return { stones, shooter, path, movedPaths, events, collisions, steps, finalHeat: heat, time: stepTime(steps), recordedLanes: recorder ? recorder.finish() : [] };
}

export function predictRemainingPath(currentStones, activeStoneId, { startStep = null, shotTime = 0, sweepHeat = PHYSICS.SWEEP_MAX_HEAT, sweepPlan = null, maxSteps = 120 * 14, sampleEvery = 3, alreadyCollided = false, trackMoved = false, iceSurface = null, recordPath = true } = {}) {
  const stones = cloneStones(currentStones);
  const active = stones.find((s) => s.id === activeStoneId) || null;
  const baseStep = Number.isInteger(startStep) ? startStep : Math.round(shotTime / PHYSICS.FIXED_DT);
  const doTrack = Boolean(trackMoved && recordPath);
  const initMap = doTrack ? new Map(stones.map((s) => [s.id, { x: s.x, z: s.z }])) : null;
  const prevMap = doTrack ? new Map(stones.map((s) => [s.id, { x: s.x, z: s.z, active: s.active }])) : null;
  const movedPaths = doTrack ? {} : null;
  const path = recordPath && active && active.active ? [{ x: active.x, z: active.z, step: baseStep, t: stepTime(baseStep), sweeping: false }] : [];
  const events = [];
  let steps = 0, collisions = 0, hasCollided = alreadyCollided, heat = Math.max(0, Math.min(PHYSICS.SWEEP_MAX_HEAT, sweepHeat));

  // Continues settling moving stones even after the shooter exits bounds (fixes F2)
  while (steps < maxSteps && isAnyStoneMoving(stones)) {
    const absStep = baseStep + steps, t = stepTime(absStep), alive = Boolean(active && active.active);
    const sweeping = alive && isSweepPlanActive(sweepPlan, active, t, hasCollided) && heat > 1e-4;
    heat = sweeping ? Math.max(0, heat - PHYSICS.SWEEP_DRAIN_PER_SEC * PHYSICS.FIXED_DT) : Math.min(PHYSICS.SWEEP_MAX_HEAT, heat + PHYSICS.SWEEP_RECOVER_PER_SEC * PHYSICS.FIXED_DT);
    const prevX = recordPath && alive ? active.x : 0;
    const prevZ = recordPath && alive ? active.z : 0;
    if (prevMap) { for (const st of stones) { const slot = prevMap.get(st.id); if (slot) { slot.x = st.x; slot.z = st.z; slot.active = st.active; } } }
    const evs = stepPhysics(stones, PHYSICS.FIXED_DT, { sweeping, activeStoneId: active ? active.id : null, iceSurface });
    steps++;
    let hadCollision = false;
    let hadExit = false;
    let collidedIds = null;
    for (const ev of evs) {
      events.push({ step: absStep + 1, ...ev });
      if (ev.type === 'collision') {
        collisions++; hasCollided = true; hadCollision = true;
        if (doTrack) {
          if (!collidedIds) collidedIds = new Set();
          collidedIds.add(ev.aId);
          collidedIds.add(ev.bId);
        }
      } else if (ev.type === 'through' || ev.type === 'board') {
        hadExit = true;
      }
    }
    if (recordPath) {
      const curStep = baseStep + steps;
      if (hadCollision && alive) pushUniqueStep(path, { x: prevX, z: prevZ, step: curStep - 1, t: stepTime(curStep - 1), sweeping });
      if (active && active.active && (hadCollision || steps % sampleEvery === 0)) {
        pushUniqueStep(path, { x: active.x, z: active.z, step: curStep, t: stepTime(curStep), sweeping });
      }
      if (doTrack && (hadCollision || hadExit || steps % sampleEvery === 0)) trackOtherStones(stones, active ? active.id : null, initMap, movedPaths, curStep, sampleEvery, false, prevMap, collidedIds, baseStep);
    }
  }
  if (recordPath && active && active.active) { const last = path[path.length - 1]; if (!last || Math.hypot(last.x - active.x, last.z - active.z) > 0.002) pushUniqueStep(path, { x: active.x, z: active.z, step: baseStep + steps, t: stepTime(baseStep + steps), sweeping: false }); }
  if (doTrack) trackOtherStones(stones, active ? active.id : null, initMap, movedPaths, baseStep + steps, sampleEvery, true, prevMap, null, baseStep);
  const through = Boolean(active && active.outOfBounds && active.z < SHEET.BACK_Z - STONE.RADIUS);
  const board = Boolean(active && active.outOfBounds && Math.abs(active.x) >= SHEET.HALF_W - STONE.RADIUS);
  const hogged = Boolean(active && ((active.active && !active.crossedHog) || active.hogged));
  if (hogged && active) { active.active = false; active.hogged = true; }
  return { path, movedPaths, finalStone: active, stones, events, collisions, hogged, through, board, steps: baseStep + steps, time: stepTime(baseStep + steps), finalHeat: heat };
}
