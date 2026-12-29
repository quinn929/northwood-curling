// Tactical AI Skip: two-stage forward-physics planner evaluating calibrated draws, guards,
// hit-and-rolls, and take-outs, then selecting a real deterministic sweep plan (no random long-sweeps).

import { MATCH_DEFAULTS, SHEET, STONE, WEIGHT_BOUNDS } from './config.js';
import { simulateShot } from './physics.js';
import {
  distanceToButton,
  evaluateHouseScore,
  isStoneInFreeGuardZone,
  snapshotPreShotGuards,
} from './rules.js';

export const AI_SWEEP_PLANS = [
  { type: 'none', label: 'No sweep' },
  { type: 'window', startT: 2.30, endT: 2.46, stopOnCollision: true, label: 'Tap sweep (2.30–2.46s)' },
  { type: 'window', startT: 2.30, endT: 2.56, stopOnCollision: true, label: 'Short sweep (2.30–2.56s)' },
  { type: 'window', startT: 2.30, endT: 3.10, stopOnCollision: true, label: 'Mid sweep (2.30–3.10s)' },
  { type: 'window', startT: 2.30, endT: 3.50, stopOnCollision: true, label: 'Full sweep (2.30–3.50s)' },
];

function scoreBoardPosition(stones, aiTeam, hasHammer, stonesRemainingAfter, match) {
  const house = evaluateHouseScore(stones);
  let score = 0;
  const oppTeam = aiTeam === 'red' ? 'gold' : 'red';

  if (house.leader === aiTeam) {
    score += 38 * house.points + (house.ordered[0] ? Math.max(0, 16 - house.ordered[0].dist * 10) : 0);
  } else if (house.leader === oppTeam) {
    score -= 42 * house.points + (house.ordered[0] ? Math.max(0, 16 - house.ordered[0].dist * 10) : 0);
  }

  // Final-end match outcome awareness
  if (match && match.end === match.totalEnds && stonesRemainingAfter === 0) {
    const aiProj = match.totals[aiTeam] + (house.leader === aiTeam ? house.points : 0);
    const oppProj = match.totals[oppTeam] + (house.leader === oppTeam ? house.points : 0);
    if (aiProj > oppProj) score += 250;
    else if (aiProj < oppProj) score -= 250;
  }

  for (const s of stones) {
    if (!s.active) continue;
    const d = distanceToButton(s);
    const sign = s.team === aiTeam ? 1 : -1;

    if (d <= SHEET.R_12FT + STONE.RADIUS) {
      const ringBonus = d <= SHEET.R_BUTTON ? 18 : d <= SHEET.R_4FT ? 12 : d <= SHEET.R_8FT ? 7 : 3;
      score += sign * ringBonus;
    }

    if (isStoneInFreeGuardZone(s) && Math.abs(s.x) < 0.75) {
      const guardVal = s.team === aiTeam ? (!hasHammer ? 9 : 4) : -5;
      score += guardVal;
    }
  }

  if (hasHammer && stonesRemainingAfter >= 2 && house.leader === null) {
    score += 2;
  }

  return score;
}

function isSimulationLegal(sim, guardSnapshot) {
  if (sim.shooter.hogged) return false;
  if (guardSnapshot) {
    for (const gid of guardSnapshot.protectedIds) {
      const post = sim.stones.find((s) => s.id === gid);
      if (!post || !post.active) return false;
    }
  }
  return true;
}

function generateCandidates(match, aiTeam) {
  const candidates = [];
  const hasHammer = match.hammer === aiTeam;
  const oppTeam = aiTeam === 'red' ? 'gold' : 'red';
  const oppStones = match.stones.filter((s) => s.active && s.team === oppTeam);

  // 1. Calibrated center & wing draws (4.36–4.45 m/s)
  const drawTargets = [
    { x: 0.0, speed: 4.45 },
    { x: -0.35, speed: 4.42 },
    { x: 0.35, speed: 4.42 },
    { x: -0.78, speed: 4.36 },
    { x: 0.78, speed: 4.36 },
    { x: 0.0, speed: 4.36 },
  ];
  for (const dt of drawTargets) {
    for (const turn of [1, -1]) {
      candidates.push({
        aimX: dt.x - turn * 1.00,
        speed: dt.speed,
        turn,
        tag: 'draw',
      });
    }
  }

  // 2. Strategic calibrated guards (3.87–3.92 m/s)
  if (match.stonesThrownInEnd < 6) {
    const guardSpeed = hasHammer ? 3.92 : 3.87;
    for (const gx of [-0.45, 0.0, 0.45]) {
      for (const turn of [1, -1]) {
        candidates.push({
          aimX: gx - turn * 0.85,
          speed: guardSpeed,
          turn,
          tag: 'guard',
        });
      }
    }
  }

  // 3. Take-outs & controlled taps on opponent stones
  for (const opp of oppStones) {
    const inFGZ = match.stonesThrownInEnd < MATCH_DEFAULTS.FGZ_STONES && isStoneInFreeGuardZone(opp);
    if (inFGZ) continue;

    for (const turn of [1, -1]) {
      candidates.push({
        aimX: opp.x - turn * 0.24,
        speed: 6.85,
        turn,
        tag: 'takeout',
      });
      candidates.push({
        aimX: opp.x - turn * 0.48,
        speed: 4.82,
        turn,
        tag: 'hit-roll',
      });
    }
  }

  return candidates;
}

export function selectBestSweepPlanForLaunch(stones, guardSnapshot, aiTeam, launch, hasHammer, stonesRemainingAfter, match) {
  let bestPlan = AI_SWEEP_PLANS[0];
  let bestScore = -Infinity;

  for (const plan of AI_SWEEP_PLANS) {
    const sim = simulateShot(stones, {
      team: aiTeam,
      aimX: launch.aimX,
      speed: launch.speed,
      turn: launch.turn,
      sweepPlan: plan,
    });
    if (!isSimulationLegal(sim, guardSnapshot)) continue;

    const score = scoreBoardPosition(sim.stones, aiTeam, hasHammer, stonesRemainingAfter, match);
    if (score > bestScore) {
      bestScore = score;
      bestPlan = plan;
    }
  }

  return bestPlan;
}

export function chooseAiShot(match, aiTeam, rng) {
  const candidates = generateCandidates(match, aiTeam);
  const hasHammer = match.hammer === aiTeam;
  const guardSnapshot = snapshotPreShotGuards(match.stones, match.stonesThrownInEnd, aiTeam);
  const stonesRemainingAfter = Math.max(0, match.stonesPerTeam * 2 - match.stonesThrownInEnd - 1);

  // Stage 1: Fast baseline ranking without sweep
  const ranked = [];
  for (const cand of candidates) {
    const clampedSpeed = Math.max(WEIGHT_BOUNDS.MIN_SPEED, Math.min(WEIGHT_BOUNDS.MAX_SPEED, cand.speed));
    const sim = simulateShot(match.stones, {
      team: aiTeam,
      aimX: cand.aimX,
      speed: clampedSpeed,
      turn: cand.turn,
      sweepPlan: AI_SWEEP_PLANS[0],
    });
    if (!isSimulationLegal(sim, guardSnapshot)) continue;

    const val =
      scoreBoardPosition(sim.stones, aiTeam, hasHammer, stonesRemainingAfter, match) +
      rng.range(-0.5, 0.5);
    ranked.push({
      aimX: cand.aimX,
      speed: clampedSpeed,
      turn: cand.turn,
      tag: cand.tag,
      baseVal: val,
    });
  }

  ranked.sort((a, b) => b.baseVal - a.baseVal);
  const shortlist = ranked.slice(0, 5);

  // Stage 2: Evaluate shortlisted candidates with deterministic sweep plans
  let best = null;
  let bestVal = -Infinity;

  for (const cand of shortlist) {
    for (const plan of AI_SWEEP_PLANS) {
      const sim = simulateShot(match.stones, {
        team: aiTeam,
        aimX: cand.aimX,
        speed: cand.speed,
        turn: cand.turn,
        sweepPlan: plan,
      });
      if (!isSimulationLegal(sim, guardSnapshot)) continue;

      const val = scoreBoardPosition(sim.stones, aiTeam, hasHammer, stonesRemainingAfter, match);
      if (val > bestVal) {
        bestVal = val;
        best = { ...cand, sweepPlan: plan };
      }
    }
  }

  if (!best) {
    return {
      aimX: -1.00,
      speed: 4.45,
      turn: 1,
      tag: 'draw',
      sweepPlan: AI_SWEEP_PLANS[0],
    };
  }

  // Realistic human-like release variance; then call sweepers on the ACTUAL release
  const actualLaunch = {
    aimX: Math.max(-(SHEET.HALF_W - 0.15), Math.min(SHEET.HALF_W - 0.15, best.aimX + rng.range(-0.04, 0.04))),
    speed: Math.max(WEIGHT_BOUNDS.MIN_SPEED, Math.min(WEIGHT_BOUNDS.MAX_SPEED, best.speed + rng.range(-0.045, 0.045))),
    turn: best.turn,
  };
  const chosenSweepPlan = selectBestSweepPlanForLaunch(
    match.stones,
    guardSnapshot,
    aiTeam,
    actualLaunch,
    hasHammer,
    stonesRemainingAfter,
    match
  );

  return {
    aimX: actualLaunch.aimX,
    speed: actualLaunch.speed,
    turn: actualLaunch.turn,
    tag: best.tag,
    sweepPlan: chosenSweepPlan,
  };
}
