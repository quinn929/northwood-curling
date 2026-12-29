// Deterministic screenshot scenes (?shot=play|aim|takeout|end|title&seed=1)
// built from the exact same Last-Rock scenario, fixed-step physics, and scoring pipeline.

import { CHALLENGE_SCENARIO, PHYSICS, SHEET } from './config.js';
import { predictRemainingPath, simulateShot } from './physics.js';
import { completeCurrentEnd, createChallengeMatchState, distanceToButton, finalizeSettledShot } from './rules.js';

export function parseShotQuery() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seed = Number(params.get('seed') || 1) || 1;
  return { shot, seed };
}

function formatFinish(stone) {
  if (!stone) return 'Out of play';
  if (stone.hogged) return 'Hogged';
  if (stone.outOfBounds) return stone.z < SHEET.BACK_Z - 0.165 ? 'Through back' : 'Out of bounds';
  const d = distanceToButton(stone);
  if (d < 0.25) return `${(d * 100).toFixed(1)} cm to center`;
  if (stone.z > 0.3 && d > 0.65) return `${d.toFixed(2)} m short`;
  return `${d.toFixed(2)} m to center`;
}

export function applyShotPreset(shotName, ctx) {
  const { sweeper, cameraRig, hud, overlays, setActiveDelivery, setSweepHeat, setLastEndSummary, computeAimPreview } = ctx;

  sweeper.resetTrail();
  overlays.setDeliveryPrediction(null, null, false);
  overlays.setCaliper([], null);
  hud.showEndCaliper(null);
  setActiveDelivery(null);
  setLastEndSummary(null);
  setSweepHeat(PHYSICS.SWEEP_MAX_HEAT);

  if (shotName === 'title') {
    const m = createChallengeMatchState('challenge_drill', { scoreVariant: 'tied' });
    m.phase = 'title';
    ctx.match = m;
    cameraRig.setMode('tactical');
    cameraRig.update(0.016, 'title', null, true);
    overlays.setAimPaths({ aimX: 0, naturalPath: [], sweptPath: [], visible: false });
    return;
  }

  if (shotName === 'play') {
    // Cover: Last-Rock Sweep Drill mid-delivery at step 407 (3.39s), sweeping past Hog Line in Tactical view
    const m = createChallengeMatchState('challenge_drill', { scoreVariant: 'tied' });
    const d = CHALLENGE_SCENARIO.drill;
    const plan = { type: 'window', startT: d.sweepStart, endT: d.sweepEnd, stopOnCollision: true };
    const noSweepSim = simulateShot(m.stones, {
      team: 'red',
      aimX: d.aimX,
      speed: d.speed,
      turn: d.turn,
      sweepPlan: { type: 'none' },
    });
    const sim = simulateShot(m.stones, {
      team: 'red',
      aimX: d.aimX,
      speed: d.speed,
      turn: d.turn,
      sweepPlan: plan,
      stopOnStep: 407,
      shooterId: 'red-last',
      sampleEvery: 2,
    });
    const pred = predictRemainingPath(sim.stones, 'red-last', {
      startStep: sim.steps,
      sweepHeat: sim.finalHeat,
      sweepPlan: plan,
      sampleEvery: 2,
    });

    m.stones = sim.stones;
    m.phase = 'delivery';
    ctx.match = m;

    sweeper.paintStaticTrail(sim.path);
    sweeper.showBroomsAt(sim.shooter, 0.72);
    setSweepHeat(sim.finalHeat);
    setActiveDelivery({
      shotStoneId: 'red-last',
      team: 'red',
      aimX: d.aimX,
      speed: d.speed,
      turn: d.turn,
      sweepPlan: plan,
      isHuman: true,
      stepCount: sim.steps,
      collided: false,
      sweepingNow: true,
      noSweepLabel: `${distanceToButton(noSweepSim.shooter).toFixed(2)} m short`,
      projKicker: 'PROJECTED FINISH',
      projectedLabel: formatFinish(pred.finalStone),
      cueText: 'Release at guard',
    });

    cameraRig.setMode('tactical');
    cameraRig.update(0.016, 'delivery', sim.shooter, true);
    overlays.setAimPaths({ aimX: 0, naturalPath: [], sweptPath: [], visible: false });
    overlays.setDeliveryPrediction(pred.path, pred.finalStone, true);
    return;
  }

  if (shotName === 'aim') {
    // Longitudinal view of Last-Rock Sweep Drill showing No-Sweep short vs Guided Sweep to button
    const m = createChallengeMatchState('challenge_drill', { scoreVariant: 'tied' });
    m.phase = 'aim';
    ctx.match = m;
    cameraRig.setCustomPose(0.85, 9.6, 9.0, 0.0, 0.0, 1.5, 38);
    computeAimPreview();
    return;
  }

  if (shotName === 'takeout') {
    // Free Challenge raise-takeout (1.33, 6.85, -1): shooter hits p4 (step 260), p4 clears p2 (step 281)
    const m = createChallengeMatchState('challenge_free', { scoreVariant: 'tied' });
    const shotParams = { aimX: 1.33, speed: 6.85, turn: -1 };
    const noSweepSim = simulateShot(m.stones, {
      team: 'red',
      ...shotParams,
      sweepPlan: { type: 'none' },
      shooterId: 'red-last',
      stopAfterCollisionCount: 2,
      postCollisionSteps: 14,
      sampleEvery: 2,
    });
    const fullSim = simulateShot(m.stones, {
      team: 'red',
      ...shotParams,
      sweepPlan: { type: 'none' },
      shooterId: 'red-last',
    });

    m.stones = noSweepSim.stones;
    m.phase = 'delivery';
    ctx.match = m;

    sweeper.paintStaticTrail(noSweepSim.path);
    const secondHit = noSweepSim.events.filter((e) => e.type === 'collision')[1] || noSweepSim.events[0];
    if (secondHit) {
      sweeper.emitImpactBurst(secondHit.x, secondHit.z, 2.0);
      sweeper.updateParticles(0.08);
    }

    setSweepHeat(PHYSICS.SWEEP_MAX_HEAT);
    setActiveDelivery({
      shotStoneId: 'red-last',
      team: 'red',
      aimX: shotParams.aimX,
      speed: shotParams.speed,
      turn: shotParams.turn,
      sweepPlan: { type: 'none' },
      isHuman: true,
      stepCount: noSweepSim.steps,
      collided: true,
      sweepingNow: false,
      noSweepLabel: 'Raise shot',
      projKicker: 'PROJECTED FINISH',
      projectedLabel: fullSim.shooter.outOfBounds ? 'Shooter out of play' : formatFinish(fullSim.shooter),
      cueText: '2nd hit: p4 → p2',
    });

    cameraRig.setCustomPose(2.4, 7.6, 3.6, 0.2, 0.0, 0.55, 35);
    overlays.setAimPaths({ aimX: 0, naturalPath: [], sweptPath: [], visible: false });
    overlays.setDeliveryPrediction(null, null, false);
    return;
  }

  if (shotName === 'end') {
    // Free Challenge controlled tap (1.01, 4.82, -1): Red scores +3 (Final 5–2), 1.68 cm boundary margin
    const m = createChallengeMatchState('challenge_free', { scoreVariant: 'tied' });
    if (ctx.humanAimState) {
      ctx.humanAimState.aimX = 1.01;
      ctx.humanAimState.speed = 4.82;
      ctx.humanAimState.turn = -1;
    }
    const sim = simulateShot(m.stones, {
      team: 'red',
      aimX: 1.01,
      speed: 4.82,
      turn: -1,
      sweepPlan: { type: 'none' },
      shooterId: 'red-last',
    });

    m.stones = sim.stones;
    finalizeSettledShot(m, 'red-last', null);
    const summary = completeCurrentEnd(m);
    ctx.match = m;
    setLastEndSummary(summary);

    cameraRig.setMode('overhead');
    cameraRig.update(0.016, 'match_over', null, true);
    overlays.setAimPaths({ aimX: 0, naturalPath: [], sweptPath: [], visible: false });
    overlays.setCaliper(m.stones, summary);
    hud.showEndCaliper(summary, m.mode);
  }
}
