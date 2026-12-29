// Complete curling rules: order-invariant house scoring, boundary caliper measurement,
// Hammer transfer, Free Guard Zone protection, hogged/through validation, and challenge states.

import { CHALLENGE_SCENARIO, MATCH_DEFAULTS, SHEET, STONE } from './config.js';
import { cloneStones, createStoneBody } from './physics.js';

export const TIE_EPS = 1e-9;

export function distanceToButton(stone) {
  return Math.hypot(stone.x, stone.z - SHEET.TEE_Z);
}

export function isStoneInHouse(stone) {
  if (!stone.active) return false;
  return distanceToButton(stone) <= SHEET.R_12FT + STONE.RADIUS;
}

export function isStoneInFreeGuardZone(stone) {
  if (!stone.active) return false;
  // Between far hog line and tee line, not touching the house
  return (
    stone.z > SHEET.TEE_Z &&
    stone.z <= SHEET.HOG_Z - STONE.RADIUS &&
    distanceToButton(stone) > SHEET.R_12FT + STONE.RADIUS
  );
}

export function evaluateHouseScore(stones) {
  const inHouse = stones
    .filter(isStoneInHouse)
    .map((s) => ({ stone: s, dist: distanceToButton(s) }))
    .sort((a, b) => {
      const diff = a.dist - b.dist;
      if (Math.abs(diff) > 1e-12) return diff;
      return String(a.stone.id).localeCompare(String(b.stone.id));
    });

  if (inHouse.length === 0) {
    return {
      leader: null,
      points: 0,
      countingIds: [],
      ordered: [],
      tieClosest: false,
      boundaryPair: null,
    };
  }

  const closestDist = inHouse[0].dist;
  const closestTeams = new Set();
  for (const item of inHouse) {
    if (item.dist - closestDist <= TIE_EPS) {
      closestTeams.add(item.stone.team);
    } else {
      break;
    }
  }

  // Exact equal distance between opposing teams cancels scoring regardless of array order
  if (closestTeams.size > 1) {
    return {
      leader: null,
      points: 0,
      countingIds: [],
      ordered: inHouse,
      tieClosest: true,
      boundaryPair: null,
    };
  }

  const leader = inHouse[0].stone.team;
  const firstOpp = inHouse.find((item) => item.stone.team !== leader) || null;
  const oppCutoff = firstOpp ? firstOpp.dist - TIE_EPS : Infinity;

  const countingIds = [];
  for (const item of inHouse) {
    if (item.stone.team === leader && item.dist < oppCutoff) {
      countingIds.push(item.stone.id);
    } else if (item.stone.team !== leader) {
      break;
    } else {
      // Same team tied with closest opponent stone does not count
      break;
    }
  }

  const points = countingIds.length;
  const boundaryPair =
    points > 0 && firstOpp
      ? {
          lastCounting: inHouse[points - 1],
          firstOpponent: firstOpp,
          diffMeters: firstOpp.dist - inHouse[points - 1].dist,
        }
      : null;

  return {
    leader: points > 0 ? leader : null,
    points,
    countingIds,
    ordered: inHouse,
    tieClosest: false,
    boundaryPair,
  };
}

export function createMatchState({ totalEnds = MATCH_DEFAULTS.ENDS, mode = 'ai', playerTeam = 'red' } = {}) {
  return {
    totalEnds,
    stonesPerTeam: MATCH_DEFAULTS.STONES_PER_TEAM,
    mode, // 'ai' | 'local2p' | 'challenge_drill' | 'challenge_free'
    scoreVariant: 'tied',
    playerTeam,
    end: 1,
    hammer: 'red', // Team holding last-stone advantage
    stonesThrownInEnd: 0,
    scores: {
      red: Array(totalEnds).fill(null),
      gold: Array(totalEnds).fill(null),
    },
    totals: { red: 0, gold: 0 },
    stones: [],
    phase: 'title', // 'title' | 'aim' | 'delivery' | 'end_summary' | 'match_over'
    lastNotice: '',
  };
}

export function createChallengeMatchState(mode = 'challenge_drill', { scoreVariant = 'tied' } = {}) {
  const srcScores = scoreVariant === 'down1' ? CHALLENGE_SCENARIO.down1Scores : CHALLENGE_SCENARIO.priorScores;
  const redScores = [...srcScores.red];
  const goldScores = [...srcScores.gold];
  const redTotal = redScores.reduce((acc, v) => acc + (v ?? 0), 0);
  const goldTotal = goldScores.reduce((acc, v) => acc + (v ?? 0), 0);

  return {
    totalEnds: CHALLENGE_SCENARIO.totalEnds,
    stonesPerTeam: MATCH_DEFAULTS.STONES_PER_TEAM,
    mode,
    scoreVariant,
    playerTeam: 'red',
    end: CHALLENGE_SCENARIO.end,
    hammer: CHALLENGE_SCENARIO.hammer,
    stonesThrownInEnd: CHALLENGE_SCENARIO.stonesThrownInEnd,
    scores: {
      red: redScores,
      gold: goldScores,
    },
    totals: { red: redTotal, gold: goldTotal },
    stones: CHALLENGE_SCENARIO.stones.map((s) => createStoneBody({ ...s })),
    phase: 'aim',
    lastNotice: '',
  };
}

export function isChallengeMode(mode) {
  return mode === 'challenge_drill' || mode === 'challenge_free';
}

export function currentThrowTeam(match) {
  // Non-hammer team throws stones 0, 2, 4, ...; Hammer team throws 1, 3, 5, ...
  const firstTeam = match.hammer === 'red' ? 'gold' : 'red';
  return match.stonesThrownInEnd % 2 === 0 ? firstTeam : match.hammer;
}

export function stonesRemainingForTeam(match, team) {
  const firstTeam = match.hammer === 'red' ? 'gold' : 'red';
  let thrown = 0;
  for (let i = 0; i < match.stonesThrownInEnd; i++) {
    const t = i % 2 === 0 ? firstTeam : match.hammer;
    if (t === team) thrown++;
  }
  return Math.max(0, match.stonesPerTeam - thrown);
}

export function snapshotPreShotGuards(stones, stonesThrownInEnd, throwingTeam) {
  if (stonesThrownInEnd >= MATCH_DEFAULTS.FGZ_STONES) {
    return null;
  }
  const protectedIds = new Set();
  for (const s of stones) {
    if (s.team !== throwingTeam && isStoneInFreeGuardZone(s)) {
      protectedIds.add(s.id);
    }
  }
  if (protectedIds.size === 0) return null;
  return {
    protectedIds,
    snapshot: cloneStones(stones),
  };
}

export function finalizeSettledShot(match, shooterId, preShotGuardInfo) {
  const notices = [];
  const shooter = match.stones.find((s) => s.id === shooterId);

  // 1. Check hogged rule on the newly thrown stone
  if (shooter && shooter.active && !shooter.crossedHog) {
    shooter.active = false;
    shooter.hogged = true;
    notices.push('HOGGED — STONE SHORT OF HOG LINE');
  }

  // 2. Check Free Guard Zone violation (first 4 stones of an end)
  if (preShotGuardInfo && preShotGuardInfo.protectedIds.size > 0) {
    let violated = false;
    for (const guardId of preShotGuardInfo.protectedIds) {
      const post = match.stones.find((s) => s.id === guardId);
      if (!post || !post.active) {
        violated = true;
        break;
      }
    }
    if (violated) {
      match.stones = cloneStones(preShotGuardInfo.snapshot);
      notices.length = 0;
      notices.push('FREE GUARD ZONE VIOLATION — GUARD RESTORED');
    }
  }

  // Remove inactive stones from active array to keep board clean
  match.stones = match.stones.filter((s) => s.active);
  match.stonesThrownInEnd += 1;
  match.lastNotice = notices[0] || '';

  const totalStonesInEnd = match.stonesPerTeam * 2;
  const endFinished = match.stonesThrownInEnd >= totalStonesInEnd;

  return {
    endFinished,
    notice: match.lastNotice,
  };
}

function buildChallengeOutcome(match, result, meta = {}) {
  if (!isChallengeMode(match.mode)) return null;

  const redScored = result.leader === 'red' ? result.points : 0;
  const goldScored = result.leader === 'gold' ? result.points : 0;
  const redWins = match.totals.red > match.totals.gold;
  const tied = match.totals.red === match.totals.gold;

  if (match.mode === 'challenge_drill') {
    const shooterDist = meta.shooterFinalDist;
    const sweepStart = meta.firstSweepTime;
    const sweepDuration = meta.totalSweepTime || 0;
    const collided = Boolean(meta.shooterCollided);

    if (redScored >= 1 && redWins && !collided && shooterDist !== null && shooterDist <= 0.19) {
      return {
        tier: 'PASS · BUTTON DRAW',
        headline: 'PERFECT SWEEP TIMING',
        feedback: `Stopped ${(shooterDist * 100).toFixed(1)} cm from the pin to win ${match.totals.red}–${match.totals.gold}.`,
      };
    }
    if (redScored >= 1 && redWins) {
      return {
        tier: 'PASS · WINNING DRAW',
        headline: 'RED STEALS THE BUTTON',
        feedback: `Scored +${redScored} to win ${match.totals.red}–${match.totals.gold}. Try releasing right past the Gold guard for the pin.`,
      };
    }
    if (collided || (shooterDist !== null && meta.shooterOvershot)) {
      return {
        tier: 'OVER-SWEPT',
        headline: sweepStart !== null && sweepStart < 1.9 ? 'SWEPT TOO EARLY' : 'HELD SWEEP TOO LONG',
        feedback: collided
          ? 'Extra speed carried into your own Red stone behind the tee. Wait for the Hog Line and release at the Gold guard.'
          : 'Sweeping carried the rock past the target zone. Release sooner as you pass the Gold guard.',
      };
    }
    if (sweepDuration < 0.25) {
      return {
        tier: 'SHORT',
        headline: 'NEEDED MORE SWEEP',
        feedback: `Un-swept 4.29 m/s came up short (${shooterDist !== null ? `${shooterDist.toFixed(2)} m` : 'outside'} from pin). Hold SPACE from the Hog Line to the guard.`,
      };
    }
    return {
      tier: 'TRY AGAIN',
      headline: goldScored > 0 ? 'GOLD HOLDS SHOT' : 'TIED END',
      feedback: `Final sweep window did not clear Gold's counter (${shooterDist !== null ? `${shooterDist.toFixed(2)} m` : 'out'} from pin). Aim for Hog Line → Guard.`,
    };
  }

  // Free Challenge labels strictly from actual score & match totals
  if (redScored >= 3) {
    return {
      tier: '3-POINT MASTER',
      headline: `RED SCORES +${redScored}`,
      feedback: `All three Red stones out-counted Gold's boundary rock for a ${match.totals.red}–${match.totals.gold} victory.`,
    };
  }
  if (redScored === 2) {
    return {
      tier: 'BIG END (+2)',
      headline: `RED SCORES +2`,
      feedback: `Strong takeout or tap converted for a ${match.totals.red}–${match.totals.gold} win. Can you find the +3 line?`,
    };
  }
  if (redScored === 1) {
    return {
      tier: redWins ? 'CLUTCH WIN (+1)' : 'EXTRA-END TIE (+1)',
      headline: 'RED SCORES +1',
      feedback: redWins
        ? `Clean draw takes the match ${match.totals.red}–${match.totals.gold}. Try a tap or raise for +2 / +3.`
        : `Tied the match ${match.totals.red}–${match.totals.gold}. You need +2 on the final rock to win outright.`,
    };
  }
  return {
    tier: tied ? 'DRAW MATCH' : 'GOLD HOLDS',
    headline: goldScored > 0 ? `GOLD SCORES +${goldScored}` : 'BLANK END (0 – 0)',
    feedback: `Try sweeping a short draw to the pin (+1), raising Red's wing stone (+2), or a controlled 4.82 m/s tap (+3).`,
  };
}

export function completeCurrentEnd(match, meta = {}) {
  const result = evaluateHouseScore(match.stones);
  const idx = match.end - 1;

  if (result.leader === 'red') {
    match.scores.red[idx] = result.points;
    match.scores.gold[idx] = 0;
    match.totals.red += result.points;
    match.hammer = 'gold';
  } else if (result.leader === 'gold') {
    match.scores.gold[idx] = result.points;
    match.scores.red[idx] = 0;
    match.totals.gold += result.points;
    match.hammer = 'red';
  } else {
    // Blank end or exact closest tie: 0-0, hammer stays
    match.scores.red[idx] = 0;
    match.scores.gold[idx] = 0;
  }

  const isFinalEnd = match.end >= match.totalEnds;
  match.phase = isFinalEnd ? 'match_over' : 'end_summary';

  return {
    endNumber: match.end,
    winner: result.leader,
    points: result.points,
    countingIds: result.countingIds,
    ordered: result.ordered,
    boundaryPair: result.boundaryPair,
    tieClosest: result.tieClosest,
    nextHammer: isFinalEnd ? null : match.hammer,
    totals: { ...match.totals },
    isFinalEnd,
    challengeOutcome: buildChallengeOutcome(match, result, meta),
  };
}

export function advanceToNextEnd(match) {
  if (match.end >= match.totalEnds) {
    match.phase = 'match_over';
    return;
  }
  match.end += 1;
  match.stonesThrownInEnd = 0;
  match.stones = [];
  match.lastNotice = '';
  match.phase = 'aim';
}
