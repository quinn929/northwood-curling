// Deterministic screenshot scenes (?shot=play|aim|takeout|end|title&seed=1):
// four coherent native renders of the ONE real playable 2–3 Last Rock (+1.17 m, 4.44 m/s, OUT),
// using only real playable camera modes and physics/event/scoring outputs (no internal IDs).

import { CHALLENGE_SCENARIO, PHYSICS } from './config.js';
import { predictRemainingPath, simulateShot } from './physics.js';
import { completeCurrentEnd, createChallengeMatchState, finalizeSettledShot } from './rules.js';

export function parseShotQuery() {
  const params = new URLSearchParams(window.location.search);
  return { shot: params.get('shot'), seed: Number(params.get('seed') || 1) || 1 };
}

function buildDown1Plan() {
  const sw = CHALLENGE_SCENARIO.down1Sweep;
  return { type: 'window', startT: sw.startT, endT: sw.endT, stopOnCollision: false };
}

export function applyShotPreset(shotName, ctx) {
  const {
    curlers,
    sweeper,
    cameraRig,
    hud,
    overlays,
    evalCoachOutcome,
    pickDeflectedPath,
    setActiveDelivery,
    setSweepHeat,
    setLastEndSummary,
    setLastShotMeta,
    setCoachPreview,
    setAimCoach,
    computeAimPreview,
  } = ctx;
  const p = CHALLENGE_SCENARIO.down1Default;
  const plan = buildDown1Plan();
  sweeper.resetTrail();
  curlers.hideSweepers();
  curlers.updateSkip(false, 'red', 0, 'aim');
  overlays.setDeliveryPrediction(null, null, false);
  overlays.setCaliper([], null);
  hud.showEndCaliper(null);
  setActiveDelivery(null);
  setLastEndSummary(null);
  setLastShotMeta(null);
  setAimCoach(null);
  setSweepHeat(PHYSICS.SWEEP_MAX_HEAT);
  setCoachPreview(true);
  if (ctx.humanAimState) Object.assign(ctx.humanAimState, p);

  if (shotName === 'title') {
    const m = createChallengeMatchState('challenge_free', { scoreVariant: 'down1' });
    m.phase = 'title';
    ctx.match = m;
    curlers.updateSkip(true, 'red', p.aimX, 'aim');
    cameraRig.setMode('tactical');
    cameraRig.update(0.016, 'title', null, true);
    overlays.setAimPaths({ aimX: 0, naturalPath: [], sweptPath: [], visible: false });
    return;
  }

  if (shotName === 'play') {
    // Cover: step 420 mid-sweep (t = 3.50s, heat ~72.6%), Tactical cam, live dual outcome previews
    const m = createChallengeMatchState('challenge_free', { scoreVariant: 'down1' });
    const noSwSim = simulateShot(m.stones, { team: 'red', ...p, sweepPlan: { type: 'none' }, shooterId: 'red-last' });
    const sim = simulateShot(m.stones, {
      team: 'red',
      ...p,
      sweepPlan: plan,
      stopOnStep: CHALLENGE_SCENARIO.down1Sweep.endStep,
      shooterId: 'red-last',
      sampleEvery: 2,
    });
    const relPred = predictRemainingPath(sim.stones, 'red-last', {
      startStep: sim.steps,
      sweepHeat: sim.finalHeat,
      sweepPlan: { type: 'none' },
      trackMoved: true,
      sampleEvery: 2,
    });
    const holdPred = predictRemainingPath(sim.stones, 'red-last', {
      startStep: sim.steps,
      sweepHeat: sim.finalHeat,
      sweepPlan: { type: 'hold', active: true, stopOnCollision: false },
      trackMoved: true,
    });
    const noSwOutcome = evalCoachOutcome(m, noSwSim.stones);
    const relOutcome = evalCoachOutcome(m, relPred.stones);
    const holdOutcome = evalCoachOutcome(m, holdPred.stones);
    m.stones = sim.stones;
    m.phase = 'delivery';
    ctx.match = m;
    sweeper.paintStaticTrail(sim.path);
    sweeper.emitSweepMist(sim.shooter, 16);
    sweeper.updateParticles(0.05);
    curlers.poseSweepersAt(sim.shooter, 'red', 0.72, m.stones);
    curlers.updateSkip(true, 'red', p.aimX, 'delivery');
    setSweepHeat(sim.finalHeat);
    setLastShotMeta({ ...p, team: 'red' });
    setActiveDelivery({
      shotStoneId: 'red-last',
      team: 'red',
      ...p,
      sweepPlan: plan,
      isHuman: true,
      stepCount: sim.steps,
      collided: false,
      firstHitSpeed: null,
      shooterInactive: false,
      sweepingNow: true,
      noSweepLabel: noSwOutcome.label,
      projKicker: 'PROJECTED FINISH',
      projectedLabel: relOutcome.label,
      coachRelease: relOutcome,
      coachHold: holdOutcome,
      settledOutcome: relOutcome,
    });
    cameraRig.setMode('tactical');
    cameraRig.update(0.016, 'delivery', sim.shooter, true);
    overlays.setAimPaths({ aimX: 0, naturalPath: [], sweptPath: [], visible: false });
    overlays.setDeliveryPrediction(relPred.path, relPred.finalStone, true, pickDeflectedPath(relPred.movedPaths, 'red-last'));
    return;
  }

  if (shotName === 'aim') {
    // Editable Free Challenge Aim view (2–3 DOWN 1, prefilled +1.17 m / 4.44 m/s / OUT)
    const m = createChallengeMatchState('challenge_free', { scoreVariant: 'down1' });
    m.phase = 'aim';
    ctx.match = m;
    curlers.updateSkip(true, 'red', p.aimX, 'aim');
    cameraRig.setMode('broadcast');
    cameraRig.update(0.016, 'aim', null, true);
    computeAimPreview();
    return;
  }

  if (shotName === 'takeout') {
    // Same shot at step 615 (~46 steps after step 569 tap-back contact), House Close playable cam
    const m = createChallengeMatchState('challenge_free', { scoreVariant: 'down1' });
    const sim = simulateShot(m.stones, {
      team: 'red',
      ...p,
      sweepPlan: plan,
      stopOnStep: 615,
      shooterId: 'red-last',
      sampleEvery: 2,
      trackMoved: true,
    });
    const restPred = predictRemainingPath(sim.stones, 'red-last', {
      startStep: sim.steps,
      sweepHeat: sim.finalHeat,
      sweepPlan: { type: 'none' },
      alreadyCollided: true,
    });
    const hit = sim.events.find((e) => e.type === 'collision');
    m.stones = sim.stones;
    m.phase = 'delivery';
    ctx.match = m;
    sweeper.paintStaticTrail(sim.path);
    const moved = pickDeflectedPath(sim.movedPaths, 'red-last');
    if (moved) sweeper.paintStoneTrail(moved, 'rgba(242,198,86,0.58)', 7.5);
    if (hit) {
      sweeper.emitImpactBurst(hit.x, hit.z, 1.85);
      sweeper.updateParticles(0.11);
    }
    curlers.updateSkip(true, 'red', p.aimX, 'delivery');
    setSweepHeat(sim.finalHeat);
    setLastShotMeta({ ...p, team: 'red' });
    setActiveDelivery({
      shotStoneId: 'red-last',
      team: 'red',
      ...p,
      sweepPlan: plan,
      isHuman: true,
      stepCount: sim.steps,
      collided: Boolean(hit),
      firstHitSpeed: hit ? hit.speed : null,
      shooterInactive: false,
      sweepingNow: false,
      noSweepLabel: '—',
      projKicker: 'AFTER HIT (EST.)',
      projectedLabel: '',
      coachRelease: null,
      coachHold: null,
      settledOutcome: evalCoachOutcome(m, restPred.stones),
    });
    cameraRig.setMode('house');
    cameraRig.update(0.016, 'delivery', sim.shooter, true);
    overlays.setAimPaths({ aimX: 0, naturalPath: [], sweptPath: [], visible: false });
    overlays.setDeliveryPrediction(restPred.path, restPred.finalStone, true, null);
    return;
  }

  if (shotName === 'end') {
    // Same shot settled: Red scores +2, Final 4–3, 2nd-point margin 5.32 cm (0.816 m vs 0.869 m)
    const m = createChallengeMatchState('challenge_free', { scoreVariant: 'down1' });
    const sim = simulateShot(m.stones, { team: 'red', ...p, sweepPlan: plan, shooterId: 'red-last' });
    m.stones = sim.stones;
    finalizeSettledShot(m, 'red-last', null);
    const summary = completeCurrentEnd(m);
    ctx.match = m;
    setLastShotMeta({ ...p, team: 'red' });
    setLastEndSummary(summary);
    cameraRig.setMode('overhead');
    cameraRig.update(0.016, 'match_over', null, true);
    overlays.setAimPaths({ aimX: 0, naturalPath: [], sweptPath: [], visible: false });
    overlays.setCaliper(m.stones, summary);
    hud.showEndCaliper(summary, m.mode);
  }
}
