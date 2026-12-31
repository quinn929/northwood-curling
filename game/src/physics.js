// Fixed-step curling physics: pebbled-ice deceleration, late-break curl,
// sweeping drag/curl reduction with stamina, elastic collisions, and solver predictions.

import { PHYSICS, SHEET, STONE } from './config.js';

export function createStoneBody({ id, team, x, z, vx = 0, vz = 0, turn = 1, active = true }) {
  return { id, team, x, z, vx, vz, turn, angle: 0, spinRate: turn * 2.4, active, hogged: false, outOfBounds: false, crossedHog: z < SHEET.HOG_Z - STONE.RADIUS };
}
export const cloneStones = (stones) => stones.map((s) => ({ ...s }));
export const stepTime = (stepIndex) => stepIndex * PHYSICS.FIXED_DT;
export function isAnyStoneMoving(stones) {
  for (const s of stones) if (s.active && Math.hypot(s.vx, s.vz) > PHYSICS.STOP_SPEED) return true;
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

export function stepPhysics(stones, dt, { sweeping = false, activeStoneId = null } = {}) {
  const events = [];
  for (const s of stones) {
    if (!s.active) continue;
    const speed = Math.hypot(s.vx, s.vz);
    if (speed <= PHYSICS.STOP_SPEED) { s.vx = 0; s.vz = 0; continue; }
    const ux = s.vx / speed, uz = s.vz / speed, swept = sweeping && (activeStoneId === null || s.id === activeStoneId);
    const decel = PHYSICS.BASE_DRAG * (0.85 + 0.36 / (1 + speed * 0.48)) * (swept ? PHYSICS.SWEEP_DRAG_MULT : 1);
    const ns = Math.max(0, speed - decel * dt);
    s.vx = ux * ns; s.vz = uz * ns;
    if (ns > 0.08) {
      const ca = s.turn * PHYSICS.CURL_ACCEL * (0.34 + 1.18 * Math.exp(-ns / 2.05)) * (swept ? PHYSICS.SWEEP_CURL_MULT : 1);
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

function trackOtherStones(stones, skipId, initMap, out, step, sampleEvery, forceEnd = false) {
  for (const st of stones) {
    if ((skipId && st.id === skipId) || !st.active) continue;
    const init = initMap.get(st.id), arr = out[st.id];
    if (!arr) {
      if (!forceEnd && init && Math.hypot(st.x - init.x, st.z - init.z) > 0.006) {
        const ps = Math.max(0, step - sampleEvery);
        out[st.id] = [{ x: init.x, z: init.z, step: ps, t: stepTime(ps) }, { x: st.x, z: st.z, step, t: stepTime(step) }];
      }
    } else {
      const last = arr[arr.length - 1];
      if (Math.hypot(st.x - last.x, st.z - last.z) > (forceEnd ? 0.002 : 0.008)) arr.push({ x: st.x, z: st.z, step, t: stepTime(step) });
    }
  }
}

export function simulateShot(existingStones, opts) {
  const { team, aimX, speed, turn, sweepFn = null, sweepPlan = null, sweepHeat = PHYSICS.SWEEP_MAX_HEAT, maxSteps = 120 * 14, stopOnStep = null, stopAfterCollisionCount = null, postCollisionSteps = 0, shooterId = 'sim-shooter', sampleEvery = 3, trackMoved = false } = opts;
  const stones = cloneStones(existingStones);
  const initMap = trackMoved ? new Map(stones.map((s) => [s.id, { x: s.x, z: s.z }])) : null;
  const movedPaths = trackMoved ? {} : null;
  const { vx, vz } = launchVelocity(aimX, speed);
  const shooter = createStoneBody({ id: shooterId, team, x: 0, z: SHEET.RELEASE_Z, vx, vz, turn });
  stones.push(shooter);
  const path = [{ x: shooter.x, z: shooter.z, step: 0, t: 0, sweeping: false }], events = [];
  let steps = 0, collisions = 0, hasCollided = false, heat = Math.max(0, Math.min(PHYSICS.SWEEP_MAX_HEAT, sweepHeat)), postLeft = -1;

  while (steps < maxSteps && isAnyStoneMoving(stones)) {
    const t = stepTime(steps);
    const want = sweepFn ? Boolean(sweepFn(shooter, t, hasCollided, heat)) : isSweepPlanActive(sweepPlan, shooter, t, hasCollided);
    const sweeping = want && heat > 1e-4 && shooter.active;
    heat = sweeping ? Math.max(0, heat - PHYSICS.SWEEP_DRAIN_PER_SEC * PHYSICS.FIXED_DT) : Math.min(PHYSICS.SWEEP_MAX_HEAT, heat + PHYSICS.SWEEP_RECOVER_PER_SEC * PHYSICS.FIXED_DT);
    const evs = stepPhysics(stones, PHYSICS.FIXED_DT, { sweeping, activeStoneId: shooter.id });
    steps++;
    for (const ev of evs) { events.push({ step: steps, ...ev }); if (ev.type === 'collision') { collisions++; hasCollided = true; } }
    if (shooter.active && (steps % sampleEvery === 0 || (stopOnStep !== null && steps >= stopOnStep))) path.push({ x: shooter.x, z: shooter.z, step: steps, t: stepTime(steps), sweeping });
    if (trackMoved && steps % sampleEvery === 0) trackOtherStones(stones, shooter.id, initMap, movedPaths, steps, sampleEvery);
    if (stopOnStep !== null && steps >= stopOnStep) break;
    if (stopAfterCollisionCount !== null && collisions >= stopAfterCollisionCount) { if (postLeft < 0) postLeft = postCollisionSteps; if (postLeft <= 0) break; postLeft--; }
  }
  if (shooter.active) { const last = path[path.length - 1]; if (!last || Math.hypot(last.x - shooter.x, last.z - shooter.z) > 0.002) path.push({ x: shooter.x, z: shooter.z, step: steps, t: stepTime(steps), sweeping: false }); }
  if (trackMoved) trackOtherStones(stones, shooter.id, initMap, movedPaths, steps, sampleEvery, true);
  if (!(stopOnStep !== null && steps >= stopOnStep) && !(stopAfterCollisionCount !== null && collisions >= stopAfterCollisionCount) && shooter.active && !shooter.crossedHog) { shooter.active = false; shooter.hogged = true; }
  return { stones, shooter, path, movedPaths, events, collisions, steps, finalHeat: heat, time: stepTime(steps) };
}

export function predictRemainingPath(currentStones, activeStoneId, { startStep = null, shotTime = 0, sweepHeat = PHYSICS.SWEEP_MAX_HEAT, sweepPlan = null, maxSteps = 120 * 14, sampleEvery = 3, alreadyCollided = false, trackMoved = false } = {}) {
  const stones = cloneStones(currentStones);
  const active = stones.find((s) => s.id === activeStoneId) || null;
  const baseStep = Number.isInteger(startStep) ? startStep : Math.round(shotTime / PHYSICS.FIXED_DT);
  const initMap = trackMoved ? new Map(stones.map((s) => [s.id, { x: s.x, z: s.z }])) : null;
  const movedPaths = trackMoved ? {} : null;
  const path = active && active.active ? [{ x: active.x, z: active.z, step: baseStep, t: stepTime(baseStep), sweeping: false }] : [];
  const events = [];
  let steps = 0, collisions = 0, hasCollided = alreadyCollided, heat = Math.max(0, Math.min(PHYSICS.SWEEP_MAX_HEAT, sweepHeat));

  // Continues settling moving stones even after the shooter exits bounds (fixes F2)
  while (steps < maxSteps && isAnyStoneMoving(stones)) {
    const absStep = baseStep + steps, t = stepTime(absStep), alive = Boolean(active && active.active);
    const sweeping = alive && isSweepPlanActive(sweepPlan, active, t, hasCollided) && heat > 1e-4;
    heat = sweeping ? Math.max(0, heat - PHYSICS.SWEEP_DRAIN_PER_SEC * PHYSICS.FIXED_DT) : Math.min(PHYSICS.SWEEP_MAX_HEAT, heat + PHYSICS.SWEEP_RECOVER_PER_SEC * PHYSICS.FIXED_DT);
    const evs = stepPhysics(stones, PHYSICS.FIXED_DT, { sweeping, activeStoneId: active ? active.id : null });
    steps++;
    for (const ev of evs) { events.push({ step: absStep + 1, ...ev }); if (ev.type === 'collision') { collisions++; hasCollided = true; } }
    if (active && active.active && steps % sampleEvery === 0) path.push({ x: active.x, z: active.z, step: baseStep + steps, t: stepTime(baseStep + steps), sweeping });
    if (trackMoved && steps % sampleEvery === 0) trackOtherStones(stones, active ? active.id : null, initMap, movedPaths, baseStep + steps, sampleEvery);
  }
  if (active && active.active) { const last = path[path.length - 1]; if (!last || Math.hypot(last.x - active.x, last.z - active.z) > 0.002) path.push({ x: active.x, z: active.z, step: baseStep + steps, t: stepTime(baseStep + steps), sweeping: false }); }
  if (trackMoved) trackOtherStones(stones, active ? active.id : null, initMap, movedPaths, baseStep + steps, sampleEvery, true);
  const through = Boolean(active && active.outOfBounds && active.z < SHEET.BACK_Z - STONE.RADIUS);
  const board = Boolean(active && active.outOfBounds && Math.abs(active.x) >= SHEET.HALF_W - STONE.RADIUS);
  const hogged = Boolean(active && ((active.active && !active.crossedHog) || active.hogged));
  if (hogged && active) { active.active = false; active.hogged = true; }
  return { path, movedPaths, finalStone: active, stones, events, collisions, hogged, through, board, steps: baseStep + steps, time: stepTime(baseStep + steps), finalHeat: heat };
}
