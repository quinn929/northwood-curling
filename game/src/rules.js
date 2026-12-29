// Complete curling rules: house scoring, Hammer transfer, Free Guard Zone protection,
// hogged/through validation, and match state transitions.

import { MATCH_DEFAULTS, SHEET, STONE } from './config.js';
import { cloneStones } from './physics.js';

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
    .sort((a, b) => a.dist - b.dist);

  if (inHouse.length === 0) {
    return {
      leader: null,
      points: 0,
      countingIds: [],
      ordered: [],
    };
  }

  const leader = inHouse[0].stone.team;
  let points = 0;
  const countingIds = [];

  for (const item of inHouse) {
    if (item.stone.team === leader) {
      points++;
      countingIds.push(item.stone.id);
    } else {
      break;
    }
  }

  return {
    leader,
    points,
    countingIds,
    ordered: inHouse,
  };
}

export function createMatchState({ totalEnds = MATCH_DEFAULTS.ENDS, mode = 'ai', playerTeam = 'red' } = {}) {
  return {
    totalEnds,
    stonesPerTeam: MATCH_DEFAULTS.STONES_PER_TEAM,
    mode, // 'ai' | 'local2p'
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

export function completeCurrentEnd(match) {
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
    // Blank end: 0-0, hammer stays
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
    nextHammer: match.hammer,
    isFinalEnd,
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
