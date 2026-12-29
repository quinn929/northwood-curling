// Fixed-step curling physics: pebbled-ice deceleration, late-break curl,
// sweeping drag/curl reduction, stone-stone elastic collisions, and trajectory prediction.

import { PHYSICS, SHEET, STONE } from './config.js';

export function createStoneBody({ id, team, x, z, vx = 0, vz = 0, turn = 1, active = true }) {
  return {
    id,
    team,
    x,
    z,
    vx,
    vz,
    turn, // +1 = CW (IN-TURN, curls +X), -1 = CCW (OUT-TURN, curls -X)
    angle: 0,
    spinRate: turn * 2.4,
    active,
    hogged: false,
    outOfBounds: false,
    crossedHog: z < SHEET.HOG_Z - STONE.RADIUS,
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}

export function isAnyStoneMoving(stones) {
  for (const s of stones) {
    if (!s.active) continue;
    if (Math.hypot(s.vx, s.vz) > PHYSICS.STOP_SPEED) return true;
  }
  return false;
}

function checkBounds(stone) {
  const maxX = SHEET.HALF_W - STONE.RADIUS;
  if (Math.abs(stone.x) >= maxX) {
    stone.active = false;
    stone.outOfBounds = true;
    stone.vx = 0;
    stone.vz = 0;
    return 'board';
  }
  if (stone.z < SHEET.BACK_Z - STONE.RADIUS) {
    stone.active = false;
    stone.outOfBounds = true;
    stone.vx = 0;
    stone.vz = 0;
    return 'through';
  }
  if (stone.z < SHEET.HOG_Z - STONE.RADIUS) {
    stone.crossedHog = true;
  }
  return null;
}

function resolveCollisions(stones, events) {
  const minDist = STONE.RADIUS * 2;
  const minDistSq = minDist * minDist;

  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (!a.active) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (!b.active) continue;

      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const distSq = dx * dx + dz * dz;
      if (distSq >= minDistSq || distSq < 1e-9) continue;

      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const nz = dz / dist;

      // Separate overlap symmetrically
      const overlap = (minDist - dist) * 0.502;
      a.x -= nx * overlap;
      a.z -= nz * overlap;
      b.x += nx * overlap;
      b.z += nz * overlap;

      const rvx = b.vx - a.vx;
      const rvz = b.vz - a.vz;
      const velAlongNormal = rvx * nx + rvz * nz;
      if (velAlongNormal > 0) continue;

      const jImpulse = -(1 + STONE.RESTITUTION) * velAlongNormal * 0.5;
      a.vx -= jImpulse * nx;
      a.vz -= jImpulse * nz;
      b.vx += jImpulse * nx;
      b.vz += jImpulse * nz;

      // Small tangential transfer for realistic roll-off
      const tx = -nz;
      const tz = nx;
      const velAlongTangent = rvx * tx + rvz * tz;
      const tImpulse = -velAlongTangent * STONE.COLLISION_FRICTION * 0.5;
      a.vx -= tImpulse * tx;
      a.vz -= tImpulse * tz;
      b.vx += tImpulse * tx;
      b.vz += tImpulse * tz;

      // Transfer slight spin on glancing hits
      const hitSpeed = Math.abs(velAlongNormal);
      if (hitSpeed > 0.25) {
        const spinKick = Math.sign(velAlongTangent) * Math.min(1.6, hitSpeed * 0.25);
        b.spinRate += spinKick;
        a.spinRate -= spinKick * 0.4;
      }

      if (events) {
        events.push({
          type: 'collision',
          x: (a.x + b.x) * 0.5,
          z: (a.z + b.z) * 0.5,
          speed: hitSpeed,
          aId: a.id,
          bId: b.id,
        });
      }
    }
  }
}

export function stepPhysics(stones, dt, { sweeping = false, activeStoneId = null } = {}) {
  const events = [];

  for (const s of stones) {
    if (!s.active) continue;

    const speed = Math.hypot(s.vx, s.vz);
    if (speed <= PHYSICS.STOP_SPEED) {
      s.vx = 0;
      s.vz = 0;
      continue;
    }

    const ux = s.vx / speed;
    const uz = s.vz / speed;
    const isSweptStone = sweeping && (activeStoneId === null || s.id === activeStoneId);

    // Pebbled ice friction rises slightly as speed falls, giving authentic late-break deceleration
    const speedFrictionFactor = 0.85 + 0.36 / (1 + speed * 0.48);
    const dragMult = isSweptStone ? PHYSICS.SWEEP_DRAG_MULT : 1.0;
    const decel = PHYSICS.BASE_DRAG * speedFrictionFactor * dragMult;

    const nextSpeed = Math.max(0, speed - decel * dt);
    s.vx = ux * nextSpeed;
    s.vz = uz * nextSpeed;

    // Lateral curl perpendicular to travel direction; intensifies late as stone slows
    if (nextSpeed > 0.08) {
      const lateBreak = 0.34 + 1.18 * Math.exp(-nextSpeed / 2.05);
      const curlMult = isSweptStone ? PHYSICS.SWEEP_CURL_MULT : 1.0;
      const curlAccel = s.turn * PHYSICS.CURL_ACCEL * lateBreak * curlMult;
      // Right-hand perpendicular to (ux, uz): when moving toward -Z (uz = -1), (+1, 0) points +X
      const perpX = -uz;
      const perpZ = ux;
      s.vx += perpX * curlAccel * dt;
      s.vz += perpZ * curlAccel * dt;
    }

    s.x += s.vx * dt;
    s.z += s.vz * dt;
    s.angle += s.spinRate * Math.min(1, nextSpeed / 1.4) * dt;

    const boundEvent = checkBounds(s);
    if (boundEvent) {
      events.push({ type: boundEvent, x: s.x, z: s.z, stoneId: s.id });
    }
  }

  resolveCollisions(stones, events);

  // Re-check bounds after collision separation
  for (const s of stones) {
    if (!s.active) continue;
    const boundEvent = checkBounds(s);
    if (boundEvent) {
      events.push({ type: boundEvent, x: s.x, z: s.z, stoneId: s.id });
    }
  }

  return events;
}

export function launchVelocity(aimX, speed) {
  const dx = aimX;
  const dz = SHEET.TEE_Z - SHEET.RELEASE_Z;
  const len = Math.hypot(dx, dz);
  return {
    vx: (dx / len) * speed,
    vz: (dz / len) * speed,
  };
}

export function simulateShot(existingStones, { team, aimX, speed, turn, sweepFn = null }) {
  const stones = cloneStones(existingStones);
  const { vx, vz } = launchVelocity(aimX, speed);
  const shooter = createStoneBody({
    id: 'sim-shooter',
    team,
    x: 0,
    z: SHEET.RELEASE_Z,
    vx,
    vz,
    turn,
  });
  stones.push(shooter);

  const path = [{ x: shooter.x, z: shooter.z, sweeping: false }];
  let steps = 0;
  const maxSteps = 120 * 14;
  let collisions = 0;

  while (steps < maxSteps && isAnyStoneMoving(stones)) {
    const t = steps * PHYSICS.FIXED_DT;
    const sweeping = sweepFn ? sweepFn(shooter, t) : false;
    const events = stepPhysics(stones, PHYSICS.FIXED_DT, {
      sweeping,
      activeStoneId: shooter.id,
    });
    for (const ev of events) {
      if (ev.type === 'collision') collisions++;
    }
    if (steps % 4 === 0 && shooter.active) {
      path.push({ x: shooter.x, z: shooter.z, sweeping });
    }
    steps++;
  }

  // Hog line check on simulated shooter
  if (shooter.active && !shooter.crossedHog) {
    shooter.active = false;
    shooter.hogged = true;
  }

  return { stones, shooter, path, collisions };
}
