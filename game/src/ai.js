// Tactical AI Skip: evaluates draws, guards, freezes, and take-outs via forward physics rollouts,
// respecting Free Guard Zone rules and Hammer strategy.

import { MATCH_DEFAULTS, SHEET, STONE, WEIGHT_BOUNDS } from './config.js';
import { simulateShot } from './physics.js';
import {
  distanceToButton,
  evaluateHouseScore,
  isStoneInFreeGuardZone,
  snapshotPreShotGuards,
} from './rules.js';

function scoreBoardPosition(stones, aiTeam, hasHammer, stonesRemainingAfter) {
  const house = evaluateHouseScore(stones);
  let score = 0;

  if (house.leader === aiTeam) {
    score += 36 * house.points + (house.ordered[0] ? Math.max(0, 14 - house.ordered[0].dist * 7) : 0);
  } else if (house.leader !== null) {
    score -= 40 * house.points + (house.ordered[0] ? Math.max(0, 14 - house.ordered[0].dist * 7) : 0);
  }

  for (const s of stones) {
    if (!s.active) continue;
    const d = distanceToButton(s);
    const sign = s.team === aiTeam ? 1 : -1;

    // Bonus for stones near the button or tucked behind a guard
    if (d <= SHEET.R_12FT + STONE.RADIUS) {
      const ringBonus = d <= SHEET.R_4FT ? 12 : d <= SHEET.R_8FT ? 7 : 3;
      score += sign * ringBonus;
    }

    // Center-guard bonus when guarding own stone or building pressure without hammer
    if (isStoneInFreeGuardZone(s) && Math.abs(s.x) < 0.75) {
      const guardVal = s.team === aiTeam ? (!hasHammer ? 9 : 4) : -5;
      score += guardVal;
    }
  }

  // Slight preference for keeping center open if holding hammer early in the end
  if (hasHammer && stonesRemainingAfter >= 2 && house.leader === null) {
    score += 2;
  }

  return score;
}

function generateCandidates(match, aiTeam) {
  const candidates = [];
  const hasHammer = match.hammer === aiTeam;
  const oppTeam = aiTeam === 'red' ? 'gold' : 'red';
  const oppStones = match.stones.filter((s) => s.active && s.team === oppTeam);

  // 1. Center & wing draws (both turns)
  const drawTargets = [
    { x: 0.0, speed: 4.58 },
    { x: -0.35, speed: 4.56 },
    { x: 0.35, speed: 4.56 },
    { x: -0.78, speed: 4.52 },
    { x: 0.78, speed: 4.52 },
    { x: 0.0, speed: 4.44 },
  ];
  for (const dt of drawTargets) {
    for (const turn of [1, -1]) {
      const aimX = dt.x - turn * 1.12;
      candidates.push({ aimX, speed: dt.speed, turn, tag: 'draw' });
    }
  }

  // 2. Strategic guards (especially early in end without hammer)
  if (match.stonesThrownInEnd < 6) {
    const guardSpeed = hasHammer ? 4.02 : 3.94;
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

  // 3. Take-outs & tap-backs on opponent stones
  for (const opp of oppStones) {
    const inFGZ = match.stonesThrownInEnd < MATCH_DEFAULTS.FGZ_STONES && isStoneInFreeGuardZone(opp);
    if (inFGZ) continue; // Don't waste a shot violating FGZ

    for (const turn of [1, -1]) {
      // Fast takeout curls very little (~0.24 m)
      const hitSpeed = 6.75;
      candidates.push({
        aimX: opp.x - turn * 0.24,
        speed: hitSpeed,
        turn,
        tag: 'takeout',
      });
      // Soft hit-and-roll
      candidates.push({
        aimX: opp.x - turn * 0.48,
        speed: 5.55,
        turn,
        tag: 'hit-roll',
      });
    }
  }

  return candidates;
}

export function chooseAiShot(match, aiTeam, rng) {
  const candidates = generateCandidates(match, aiTeam);
  const hasHammer = match.hammer === aiTeam;
  const guardSnapshot = snapshotPreShotGuards(match.stones, match.stonesThrownInEnd, aiTeam);
  const stonesRemainingAfter = Math.max(0, match.stonesPerTeam * 2 - match.stonesThrownInEnd - 1);

  let best = null;
  let bestVal = -Infinity;

  for (const cand of candidates) {
    const clampedSpeed = Math.max(WEIGHT_BOUNDS.MIN_SPEED, Math.min(WEIGHT_BOUNDS.MAX_SPEED, cand.speed));
    const sim = simulateShot(match.stones, {
      team: aiTeam,
      aimX: cand.aimX,
      speed: clampedSpeed,
      turn: cand.turn,
    });

    // Skip candidates that violate FGZ or hog
    if (sim.shooter.hogged) continue;
    if (guardSnapshot) {
      let fgzViolated = false;
      for (const gid of guardSnapshot.protectedIds) {
        const post = sim.stones.find((s) => s.id === gid);
        if (!post || !post.active) {
          fgzViolated = true;
          break;
        }
      }
      if (fgzViolated) continue;
    }

    let val = scoreBoardPosition(sim.stones, aiTeam, hasHammer, stonesRemainingAfter);
    // Tiny tie-breaker jitter so AI isn't robotic
    val += rng.range(-0.6, 0.6);

    if (val > bestVal) {
      bestVal = val;
      best = {
        aimX: cand.aimX,
        speed: clampedSpeed,
        turn: cand.turn,
        tag: cand.tag,
        useSweep: cand.tag === 'draw' && rng.next() < 0.35,
      };
    }
  }

  if (!best) {
    return {
      aimX: -1.1,
      speed: 4.58,
      turn: 1,
      tag: 'draw',
      useSweep: false,
    };
  }

  // Slight human-like execution variance (~3 cm lateral, ~0.04 m/s weight)
  return {
    aimX: best.aimX + rng.range(-0.04, 0.04),
    speed: Math.max(WEIGHT_BOUNDS.MIN_SPEED, Math.min(WEIGHT_BOUNDS.MAX_SPEED, best.speed + rng.range(-0.045, 0.045))),
    turn: best.turn,
    tag: best.tag,
    useSweep: best.useSweep,
  };
}
