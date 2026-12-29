// Deterministic screenshot scenes (?shot=play|aim|takeout|end|title&seed=1)
// using real physics simulations and live game HUD/3D systems.

import { SHEET } from './config.js';
import { createStoneBody, simulateShot, stepPhysics } from './physics.js';
import { completeCurrentEnd } from './rules.js';

export function parseShotQuery() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seed = Number(params.get('seed') || 1) || 1;
  return { shot, seed };
}

export function applyShotPreset(shotName, ctx) {
  const { match, aimState, sweeper, cameraRig, hud, renderAimGuides, renderCaliperRing } = ctx;

  sweeper.resetTrail();
  match.lastNotice = '';

  if (shotName === 'title') {
    match.phase = 'title';
    match.stones = [
      createStoneBody({ id: 't1', team: 'red', x: -0.25, z: 0.2 }),
      createStoneBody({ id: 't2', team: 'gold', x: 0.52, z: -0.35 }),
      createStoneBody({ id: 't3', team: 'red', x: 0.9, z: 2.9 }),
    ];
    cameraRig.setMode('broadcast');
    cameraRig.update(0.016, 'title', null, true);
    renderAimGuides(false);
    renderCaliperRing(null);
    hud.showEndCaliper(null);
    return;
  }

  if (shotName === 'play') {
    // Cover shot: End 3 / 4, both teams in House + FGZ, live curling Red stone with twin brooms & bold brush trail
    match.end = 3;
    match.hammer = 'red';
    match.scores.red = [2, 0, null, null];
    match.scores.gold = [0, 1, null, null];
    match.totals = { red: 2, gold: 1 };
    match.stonesThrownInEnd = 7;
    match.phase = 'delivery';

    const placed = [
      createStoneBody({ id: 'p1', team: 'gold', x: 0.14, z: 3.1 }),   // FGZ center guard
      createStoneBody({ id: 'p2', team: 'gold', x: 0.34, z: 0.18 }),  // 4-ft counter
      createStoneBody({ id: 'p3', team: 'red', x: -0.78, z: -0.24 }), // 8-ft backing
      createStoneBody({ id: 'p4', team: 'red', x: 0.88, z: 0.96 }),   // 12-ft front
      createStoneBody({ id: 'p5', team: 'gold', x: -1.24, z: 0.45 }), // 12-ft wing
    ];

    // Live sweeping curl coming across the Hog Line and bending around the Gold guard toward the 4-ft ring
    const liveStones = placed.map((s) => ({ ...s }));
    const aimX = -1.04;
    const speed = 4.68;
    const active = createStoneBody({
      id: 'p6-live',
      team: 'red',
      x: 0,
      z: SHEET.RELEASE_Z,
      vx: (aimX / Math.hypot(aimX, -SHEET.RELEASE_Z)) * speed,
      vz: (-SHEET.RELEASE_Z / Math.hypot(aimX, -SHEET.RELEASE_Z)) * speed,
      turn: 1,
    });
    liveStones.push(active);

    const trailPts = [{ x: active.x, z: active.z, sweeping: false }];
    const dt = 1 / 120;
    const totalSteps = Math.round(3.68 / dt);
    for (let i = 0; i < totalSteps; i++) {
      const t = i * dt;
      const sweepingNow = t > 1.35;
      stepPhysics(liveStones, dt, { sweeping: sweepingNow, activeStoneId: active.id });
      if (i % 3 === 0) {
        trailPts.push({ x: active.x, z: active.z, sweeping: sweepingNow });
      }
    }

    match.stones = liveStones;
    sweeper.paintStaticTrail(trailPts);
    sweeper.showBroomsAt(active, 0.75);

    // High-angle broadcast view showcasing full house, hog line, both teams, brush trail, and club boards
    cameraRig.setCustomPose(1.45, 11.4, 11.6, 0.0, 0.0, 2.15, 40);
    renderAimGuides(false);
    renderCaliperRing(null);
    hud.showEndCaliper(null);
    return;
  }

  if (shotName === 'aim') {
    match.end = 2;
    match.hammer = 'gold';
    match.scores.red = [1, null, null, null];
    match.scores.gold = [0, null, null, null];
    match.totals = { red: 1, gold: 0 };
    match.stonesThrownInEnd = 4;
    match.phase = 'aim';

    match.stones = [
      createStoneBody({ id: 'a1', team: 'gold', x: 0.08, z: 3.15 }),
      createStoneBody({ id: 'a2', team: 'red', x: -0.68, z: 0.35 }),
      createStoneBody({ id: 'a3', team: 'gold', x: 0.38, z: -0.45 }),
    ];

    aimState.aimX = -1.12;
    aimState.speed = 4.48;
    aimState.turn = 1;

    cameraRig.setCustomPose(1.3, 10.6, 10.2, 0.0, 0.0, 1.75, 39);
    renderAimGuides(true);
    renderCaliperRing(null);
    hud.showEndCaliper(null);
    return;
  }

  if (shotName === 'takeout') {
    match.end = 3;
    match.hammer = 'gold';
    match.scores.red = [2, 0, null, null];
    match.scores.gold = [0, 2, null, null];
    match.totals = { red: 2, gold: 2 };
    match.stonesThrownInEnd = 9;
    match.phase = 'delivery';

    const placed = [
      createStoneBody({ id: 'k1', team: 'red', x: 0.14, z: 0.18 }),
      createStoneBody({ id: 'k2', team: 'red', x: -0.88, z: -0.52 }),
      createStoneBody({ id: 'k3', team: 'gold', x: 0.96, z: 0.65 }),
      createStoneBody({ id: 'k4', team: 'gold', x: -0.58, z: 1.55 }),
    ];

    const shooter = createStoneBody({
      id: 'k5-shooter',
      team: 'gold',
      x: 0,
      z: SHEET.RELEASE_Z,
      vx: (0.34 / Math.hypot(0.34, -SHEET.RELEASE_Z)) * 6.85,
      vz: (-SHEET.RELEASE_Z / Math.hypot(0.34, -SHEET.RELEASE_Z)) * 6.85,
      turn: -1,
    });
    const stones = [...placed, shooter];
    const trailPts = [{ x: shooter.x, z: shooter.z, sweeping: false }];

    const dt = 1 / 120;
    let impactSeen = false;
    let postImpactSteps = 0;
    for (let i = 0; i < 120 * 5; i++) {
      const sweepingNow = i * dt > 0.7 && !impactSeen;
      const events = stepPhysics(stones, dt, { sweeping: sweepingNow, activeStoneId: shooter.id });
      if (i % 3 === 0) {
        trailPts.push({ x: shooter.x, z: shooter.z, sweeping: sweepingNow });
      }
      if (events.some((e) => e.type === 'collision')) {
        impactSeen = true;
      }
      if (impactSeen) {
        postImpactSteps++;
        if (postImpactSteps === 22) break;
      }
    }

    match.stones = stones;
    match.lastNotice = 'CLEAN TAKE-OUT!';
    sweeper.paintStaticTrail(trailPts);
    sweeper.emitImpactBurst(0.14, 0.18, 2.0);
    sweeper.updateParticles(0.08);
    cameraRig.setCustomPose(1.05, 8.4, 6.2, 0.0, 0.0, 0.45, 38);
    renderAimGuides(false);
    renderCaliperRing(null);
    hud.showEndCaliper(null);
    return;
  }

  if (shotName === 'end') {
    match.end = 2;
    match.hammer = 'red';
    match.scores.red = [2, null, null, null];
    match.scores.gold = [0, null, null, null];
    match.totals = { red: 2, gold: 0 };
    match.stonesThrownInEnd = 12;

    match.stones = [
      createStoneBody({ id: 'e1', team: 'red', x: -0.18, z: 0.12 }),
      createStoneBody({ id: 'e2', team: 'red', x: 0.34, z: -0.25 }),
      createStoneBody({ id: 'e3', team: 'gold', x: -0.58, z: -0.44 }),
      createStoneBody({ id: 'e4', team: 'red', x: 0.92, z: 0.66 }),
      createStoneBody({ id: 'e5', team: 'gold', x: 1.14, z: -0.82 }),
      createStoneBody({ id: 'e6', team: 'gold', x: -0.25, z: 1.68 }),
    ];

    const summary = completeCurrentEnd(match);
    cameraRig.setCustomPose(0.0, 8.9, 2.35, 0.0, 0.0, 0.35, 36);
    renderAimGuides(false);
    renderCaliperRing(summary);
    hud.showEndCaliper(summary);
  }
}
