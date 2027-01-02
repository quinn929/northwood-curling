// Tactical AI Skip: two-stage forward-physics planner evaluating draws, guards,
// hit-and-rolls, and take-outs, then selecting a deterministic sweep plan.

import { MATCH_DEFAULTS, SHEET, STONE, WEIGHT_BOUNDS } from './config.js';
import { simulateShot } from './physics.js';
import { distanceToButton, evaluateHouseScore, isStoneInFreeGuardZone, snapshotPreShotGuards } from './rules.js';

export const AI_SWEEP_PLANS = [
  { type: 'none', label: 'No sweep' },
  { type: 'window', startT: 2.3, endT: 2.46, stopOnCollision: true, label: 'Tap sweep (2.30–2.46s)' },
  { type: 'window', startT: 2.3, endT: 2.56, stopOnCollision: true, label: 'Short sweep (2.30–2.56s)' },
  { type: 'window', startT: 2.3, endT: 3.1, stopOnCollision: true, label: 'Mid sweep (2.30–3.10s)' },
  { type: 'window', startT: 2.3, endT: 3.5, stopOnCollision: true, label: 'Full sweep (2.30–3.50s)' },
];

function scoreBoardPosition(stones, aiTeam, hasHammer, remAfter, match) {
  const house = evaluateHouseScore(stones), opp = aiTeam === 'red' ? 'gold' : 'red';
  let sc = 0;
  if (house.leader === aiTeam) sc += 38 * house.points + (house.ordered[0] ? Math.max(0, 16 - house.ordered[0].dist * 10) : 0);
  else if (house.leader === opp) sc -= 42 * house.points + (house.ordered[0] ? Math.max(0, 16 - house.ordered[0].dist * 10) : 0);
  if (match && match.end === match.totalEnds && remAfter === 0) {
    const ap = match.totals[aiTeam] + (house.leader === aiTeam ? house.points : 0);
    const op = match.totals[opp] + (house.leader === opp ? house.points : 0);
    sc += ap > op ? 250 : ap < op ? -250 : 0;
  }
  for (const s of stones) {
    if (!s.active) continue;
    const d = distanceToButton(s), sign = s.team === aiTeam ? 1 : -1;
    if (d <= SHEET.R_12FT + STONE.RADIUS) sc += sign * (d <= SHEET.R_BUTTON ? 18 : d <= SHEET.R_4FT ? 12 : d <= SHEET.R_8FT ? 7 : 3);
    if (isStoneInFreeGuardZone(s) && Math.abs(s.x) < 0.75) sc += s.team === aiTeam ? (!hasHammer ? 9 : 4) : -5;
  }
  if (hasHammer && remAfter >= 2 && house.leader === null) sc += 2;
  return sc;
}

function isLegal(sim, guardSnap) {
  if (sim.shooter.hogged) return false;
  if (guardSnap) for (const gid of guardSnap.protectedIds) { const p = sim.stones.find((s) => s.id === gid); if (!p || !p.active) return false; }
  return true;
}

function generateCandidates(match, aiTeam) {
  const cands = [], hasHammer = match.hammer === aiTeam, opp = aiTeam === 'red' ? 'gold' : 'red';
  const oppStones = match.stones.filter((s) => s.active && s.team === opp);
  for (const dt of [{ x: 0, s: 4.45 }, { x: -0.35, s: 4.42 }, { x: 0.35, s: 4.42 }, { x: -0.78, s: 4.36 }, { x: 0.78, s: 4.36 }, { x: 0, s: 4.36 }]) {
    for (const turn of [1, -1]) cands.push({ aimX: dt.x - turn, speed: dt.s, turn, tag: 'draw' });
  }
  if (match.stonesThrownInEnd < 6) {
    const gs = hasHammer ? 3.92 : 3.87;
    for (const gx of [-0.45, 0, 0.45]) for (const turn of [1, -1]) cands.push({ aimX: gx - turn * 0.85, speed: gs, turn, tag: 'guard' });
  }
  for (const o of oppStones) {
    if (match.stonesThrownInEnd < MATCH_DEFAULTS.FGZ_STONES && isStoneInFreeGuardZone(o)) continue;
    for (const turn of [1, -1]) {
      cands.push({ aimX: o.x - turn * 0.24, speed: 6.85, turn, tag: 'takeout' });
      cands.push({ aimX: o.x - turn * 0.48, speed: 4.82, turn, tag: 'hit-roll' });
    }
  }
  return cands;
}

export function selectBestSweepPlanForLaunch(stones, guardSnap, aiTeam, launch, hasHammer, remAfter, match) {
  let bestPlan = AI_SWEEP_PLANS[0], bestScore = -Infinity;
  const iceSurface = match?.iceSurface || null;
  for (const plan of AI_SWEEP_PLANS) {
    const sim = simulateShot(stones, { team: aiTeam, aimX: launch.aimX, speed: launch.speed, turn: launch.turn, sweepPlan: plan, iceSurface, recordPath: false });
    if (!isLegal(sim, guardSnap)) continue;
    const sc = scoreBoardPosition(sim.stones, aiTeam, hasHammer, remAfter, match);
    if (sc > bestScore) { bestScore = sc; bestPlan = plan; }
  }
  return bestPlan;
}

export function chooseAiShot(match, aiTeam, rng) {
  const cands = generateCandidates(match, aiTeam), hasHammer = match.hammer === aiTeam;
  const guardSnap = snapshotPreShotGuards(match.stones, match.stonesThrownInEnd, aiTeam);
  const remAfter = Math.max(0, match.stonesPerTeam * 2 - match.stonesThrownInEnd - 1);
  const iceSurface = match?.iceSurface || null;
  const ranked = [];
  for (const c of cands) {
    const speed = Math.max(WEIGHT_BOUNDS.MIN_SPEED, Math.min(WEIGHT_BOUNDS.MAX_SPEED, c.speed));
    const sim = simulateShot(match.stones, { team: aiTeam, aimX: c.aimX, speed, turn: c.turn, sweepPlan: AI_SWEEP_PLANS[0], iceSurface, recordPath: false });
    if (!isLegal(sim, guardSnap)) continue;
    ranked.push({ aimX: c.aimX, speed, turn: c.turn, tag: c.tag, baseVal: scoreBoardPosition(sim.stones, aiTeam, hasHammer, remAfter, match) + rng.range(-0.5, 0.5) });
  }
  ranked.sort((a, b) => b.baseVal - a.baseVal);
  let best = null, bestVal = -Infinity;
  for (const c of ranked.slice(0, 5)) {
    for (const plan of AI_SWEEP_PLANS) {
      const sim = simulateShot(match.stones, { team: aiTeam, aimX: c.aimX, speed: c.speed, turn: c.turn, sweepPlan: plan, iceSurface, recordPath: false });
      if (!isLegal(sim, guardSnap)) continue;
      const v = scoreBoardPosition(sim.stones, aiTeam, hasHammer, remAfter, match);
      if (v > bestVal) { bestVal = v; best = { ...c, sweepPlan: plan }; }
    }
  }
  if (!best) return { aimX: -1, speed: 4.45, turn: 1, tag: 'draw', sweepPlan: AI_SWEEP_PLANS[0] };
  const launch = {
    aimX: Math.max(-(SHEET.HALF_W - 0.15), Math.min(SHEET.HALF_W - 0.15, best.aimX + rng.range(-0.04, 0.04))),
    speed: Math.max(WEIGHT_BOUNDS.MIN_SPEED, Math.min(WEIGHT_BOUNDS.MAX_SPEED, best.speed + rng.range(-0.045, 0.045))),
    turn: best.turn,
  };
  return { ...launch, tag: best.tag, sweepPlan: selectBestSweepPlanForLaunch(match.stones, guardSnap, aiTeam, launch, hasHammer, remAfter, match) };
}
