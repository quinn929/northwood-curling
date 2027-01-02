// Complete curling rules: order-invariant scoring, boundary caliper measurement,
// Hammer transfer, Free Guard Zone protection, hogged/through checks, and challenge states.

import { evaluateClubCupOutcome, isClubCupMode } from './clubCup.js';
import { CHALLENGE_SCENARIO, LANE_CHALLENGES, MATCH_DEFAULTS, SHEET, STONE } from './config.js';
import { createEmptyIceSurface } from './iceMemory.js';
import { cloneStones, createStoneBody } from './physics.js';

export const TIE_EPS = 1e-9;
export function formatMarginCm(diffMeters) {
  if (!Number.isFinite(diffMeters) || diffMeters <= 0) return '0.00 cm';
  const cm = diffMeters * 100;
  const s = cm.toFixed(2);
  return s === '0.00' ? '<0.01 cm' : `${s} cm`;
}
export const distanceToButton = (s) => Math.hypot(s.x, s.z - SHEET.TEE_Z);
export const isStoneInHouse = (s) => s.active && distanceToButton(s) <= SHEET.R_12FT + STONE.RADIUS;
export const isStoneInFreeGuardZone = (s) => s.active && s.z > SHEET.TEE_Z && s.z <= SHEET.HOG_Z - STONE.RADIUS && distanceToButton(s) > SHEET.R_12FT + STONE.RADIUS;
export const isLaneChallengeMode = (mode) => mode === 'challenge_lane_a' || mode === 'challenge_lane_b';
export const isChallengeMode = (mode) => mode === 'challenge_drill' || mode === 'challenge_free' || isLaneChallengeMode(mode) || isClubCupMode(mode);

export function evaluateHouseScore(stones) {
  const inHouse = stones.filter(isStoneInHouse).map((s) => ({ stone: s, dist: distanceToButton(s) })).sort((a, b) => Math.abs(a.dist - b.dist) > 1e-12 ? a.dist - b.dist : String(a.stone.id).localeCompare(String(b.stone.id)));
  if (!inHouse.length) return { leader: null, points: 0, countingIds: [], ordered: [], tieClosest: false, boundaryPair: null };
  const cDist = inHouse[0].dist, cTeams = new Set();
  for (const it of inHouse) { if (it.dist - cDist <= TIE_EPS) cTeams.add(it.stone.team); else break; }
  if (cTeams.size > 1) return { leader: null, points: 0, countingIds: [], ordered: inHouse, tieClosest: true, boundaryPair: null };
  const leader = inHouse[0].stone.team, firstOpp = inHouse.find((it) => it.stone.team !== leader) || null, cutoff = firstOpp ? firstOpp.dist - TIE_EPS : Infinity;
  const countingIds = [];
  for (const it of inHouse) { if (it.stone.team === leader && it.dist < cutoff) countingIds.push(it.stone.id); else break; }
  const points = countingIds.length;
  const boundaryPair = points > 0 && firstOpp ? { lastCounting: inHouse[points - 1], firstOpponent: firstOpp, diffMeters: firstOpp.dist - inHouse[points - 1].dist } : null;
  return { leader: points > 0 ? leader : null, points, countingIds, ordered: inHouse, tieClosest: false, boundaryPair };
}

export function createMatchState({ totalEnds = MATCH_DEFAULTS.ENDS, mode = 'ai', playerTeam = 'red' } = {}) {
  return { totalEnds, stonesPerTeam: MATCH_DEFAULTS.STONES_PER_TEAM, mode, scoreVariant: 'tied', playerTeam, end: 1, hammer: 'red', stonesThrownInEnd: 0, scores: { red: Array(totalEnds).fill(null), gold: Array(totalEnds).fill(null) }, totals: { red: 0, gold: 0 }, stones: [], iceSurface: createEmptyIceSurface(), phase: 'title', lastNotice: '' };
}

export function createChallengeMatchState(mode = 'challenge_drill', { scoreVariant = 'tied' } = {}) {
  const src = scoreVariant === 'down1' ? CHALLENGE_SCENARIO.down1Scores : CHALLENGE_SCENARIO.priorScores;
  const red = [...src.red], gold = [...src.gold];
  return {
    totalEnds: CHALLENGE_SCENARIO.totalEnds, stonesPerTeam: MATCH_DEFAULTS.STONES_PER_TEAM, mode, scoreVariant, playerTeam: 'red',
    end: CHALLENGE_SCENARIO.end, hammer: CHALLENGE_SCENARIO.hammer, stonesThrownInEnd: CHALLENGE_SCENARIO.stonesThrownInEnd,
    scores: { red, gold }, totals: { red: red.reduce((a, v) => a + (v ?? 0), 0), gold: gold.reduce((a, v) => a + (v ?? 0), 0) },
    stones: CHALLENGE_SCENARIO.stones.map((s) => createStoneBody({ ...s })), iceSurface: createEmptyIceSurface(), phase: 'aim', lastNotice: '',
  };
}

export function createLaneChallengeMatchState(variant = 'ease_off') {
  const cfg = variant === 'ride_line' ? LANE_CHALLENGES.ride_line : LANE_CHALLENGES.ease_off;
  const red = [...CHALLENGE_SCENARIO.down1Scores.red];
  const gold = [...CHALLENGE_SCENARIO.down1Scores.gold];
  return {
    totalEnds: CHALLENGE_SCENARIO.totalEnds, stonesPerTeam: MATCH_DEFAULTS.STONES_PER_TEAM, mode: cfg.mode, scoreVariant: 'down1', laneVariant: cfg.id, playerTeam: 'red',
    end: CHALLENGE_SCENARIO.end, hammer: CHALLENGE_SCENARIO.hammer, stonesThrownInEnd: 10,
    scores: { red, gold }, totals: { red: red.reduce((a, v) => a + (v ?? 0), 0), gold: gold.reduce((a, v) => a + (v ?? 0), 0) },
    stones: CHALLENGE_SCENARIO.stones.map((s) => createStoneBody({ ...s })), iceSurface: createEmptyIceSurface(), phase: 'aim', lastNotice: '',
  };
}

export const currentThrowTeam = (m) => m.stonesThrownInEnd % 2 === 0 ? (m.hammer === 'red' ? 'gold' : 'red') : m.hammer;
export function stonesRemainingForTeam(m, team) {
  const first = m.hammer === 'red' ? 'gold' : 'red'; let thrown = 0;
  for (let i = 0; i < m.stonesThrownInEnd; i++) if ((i % 2 === 0 ? first : m.hammer) === team) thrown++;
  return Math.max(0, m.stonesPerTeam - thrown);
}

export function snapshotPreShotGuards(stones, thrown, team) {
  if (thrown >= MATCH_DEFAULTS.FGZ_STONES) return null;
  const protectedIds = new Set();
  for (const s of stones) if (s.team !== team && isStoneInFreeGuardZone(s)) protectedIds.add(s.id);
  return protectedIds.size ? { protectedIds, snapshot: cloneStones(stones) } : null;
}

export function finalizeSettledShot(match, shooterId, guardInfo) {
  let notice = '';
  let hogged = false;
  let fgzViolation = false;
  const shooter = match.stones.find((s) => s.id === shooterId);
  if (shooter && shooter.active && !shooter.crossedHog) { shooter.active = false; shooter.hogged = true; hogged = true; notice = 'HOGGED — STONE SHORT OF HOG LINE'; }
  if (guardInfo && guardInfo.protectedIds.size > 0) {
    for (const gid of guardInfo.protectedIds) {
      const post = match.stones.find((s) => s.id === gid);
      if (!post || !post.active) { match.stones = cloneStones(guardInfo.snapshot); fgzViolation = true; notice = 'FREE GUARD ZONE VIOLATION — GUARD RESTORED'; break; }
    }
  }
  match.stones = match.stones.filter((s) => s.active);
  match.stonesThrownInEnd += 1; match.lastNotice = notice;
  return { endFinished: match.stonesThrownInEnd >= match.stonesPerTeam * 2, notice, fgzViolation, hogged };
}

function buildChallengeOutcome(match, res, meta = {}) {
  if (!isChallengeMode(match.mode)) return null;
  const rSc = res.leader === 'red' ? res.points : 0, gSc = res.leader === 'gold' ? res.points : 0;
  const rWin = match.totals.red > match.totals.gold, tied = match.totals.red === match.totals.gold;
  if (match.mode === 'challenge_drill') {
    const d = meta.shooterFinalDist, t0 = meta.firstSweepTime, dur = meta.totalSweepTime || 0, col = Boolean(meta.shooterCollided);
    if (rSc >= 1 && rWin && !col && d !== null && d <= 0.19) return { tier: 'PASS · BUTTON DRAW', headline: 'PERFECT SWEEP TIMING', feedback: `Stopped ${(d * 100).toFixed(1)} cm from pin to win ${match.totals.red}–${match.totals.gold}.` };
    if (rSc >= 1 && rWin) return { tier: 'PASS · WINNING DRAW', headline: 'RED TAKES THE BUTTON', feedback: `Scored +${rSc} to win ${match.totals.red}–${match.totals.gold}. Release right past the guard for the pin.` };
    if (col || (d !== null && meta.shooterOvershot)) {
      const firstHit = Array.isArray(meta.collisionEvents) && meta.collisionEvents[0];
      const otherId = firstHit ? (firstHit.aId === meta.shooterId ? firstHit.bId : firstHit.aId) : null;
      const otherStone = otherId ? match.stones.find((s) => s.id === otherId) : null;
      const hitDesc = otherStone
        ? `Extra speed carried into a ${otherStone.team === 'red' ? 'Red' : 'Gold'} stone in play.`
        : 'Extra speed carried into a stone in play.';
      return { tier: 'OVER-SWEPT', headline: t0 !== null && t0 < 1.9 ? 'SWEPT TOO EARLY' : 'HELD SWEEP TOO LONG', feedback: col ? `${hitDesc} Release sooner past the guard.` : 'Carried past the target zone. Release sooner past the Gold guard.' };
    }
    if (dur < 0.25) return { tier: 'SHORT', headline: 'NEEDED MORE SWEEP', feedback: `Un-swept 4.29 m/s came up short (${d !== null ? `${d.toFixed(2)} m` : 'outside'} from pin). Hold SPACE 2.3–3.5 s.` };
    return { tier: 'TRY AGAIN', headline: gSc > 0 ? 'GOLD HOLDS SHOT' : 'TIED END', feedback: `Sweep window missed Gold's counter (${d !== null ? `${d.toFixed(2)} m` : 'out'} from pin).` };
  }
  if (isLaneChallengeMode(match.mode)) {
    const scoreLine = `${match.totals.red}–${match.totals.gold}`;
    const marginText = res.boundaryPair ? ` (${formatMarginCm(res.boundaryPair.diffMeters)} margin)` : '';
    if (rSc >= 2 && rWin) return { tier: `PASS · ${scoreLine}`, headline: `RED SCORES +${rSc}`, feedback: `Read Gold's polished line for a ${scoreLine} win${marginText}.` };
    if (rSc === 1 && tied) return { tier: `TIED · ${scoreLine}`, headline: 'RED SCORES +1', feedback: `Finished ${scoreLine}${marginText}. Compare the Fresh Ghost line [G] and tune weight for +2.` };
    return { tier: rWin ? `WIN · ${scoreLine}` : gSc > 0 ? `GOLD HOLDS · ${scoreLine}` : `DRAW · ${scoreLine}`, headline: rSc > 0 ? `RED SCORES +${rSc}` : gSc > 0 ? `GOLD SCORES +${gSc}` : 'BLANK END (0 – 0)', feedback: 'Toggle Fresh Ghost [G] to see how Gold’s swept lane alters curl and distance.' };
  }
  if (rSc >= 3) return { tier: '3-POINT MASTER', headline: `RED SCORES +${rSc}`, feedback: `All three Red stones out-counted Gold for a ${match.totals.red}–${match.totals.gold} victory.` };
  if (rSc === 2) return { tier: 'BIG END (+2)', headline: 'RED SCORES +2', feedback: `Strong takeout or tap converted for a ${match.totals.red}–${match.totals.gold} win. Can you find the +3 line?` };
  if (rSc === 1) return { tier: rWin ? 'CLUTCH WIN (+1)' : 'MATCH TIED (+1)', headline: 'RED SCORES +1', feedback: rWin ? `Clean draw wins ${match.totals.red}–${match.totals.gold}. Try a tap for +2 / +3.` : `Tied ${match.totals.red}–${match.totals.gold}. You need +2 on the final rock to win outright.` };
  return { tier: tied ? 'DRAW MATCH' : 'GOLD HOLDS', headline: gSc > 0 ? `GOLD SCORES +${gSc}` : 'BLANK END (0 – 0)', feedback: 'Try sweeping a short draw, tapping Gold back (+2), or a controlled 4.82 m/s tap (+3).' };
}

export function completeCurrentEnd(match, meta = {}) {
  const res = evaluateHouseScore(match.stones), idx = match.end - 1;
  if (res.leader === 'red') { match.scores.red[idx] = res.points; match.scores.gold[idx] = 0; match.totals.red += res.points; match.hammer = 'gold'; }
  else if (res.leader === 'gold') { match.scores.gold[idx] = res.points; match.scores.red[idx] = 0; match.totals.gold += res.points; match.hammer = 'red'; }
  else { match.scores.red[idx] = 0; match.scores.gold[idx] = 0; }
  const isFinalEnd = match.end >= match.totalEnds;
  match.phase = isFinalEnd ? 'match_over' : 'end_summary';
  return { endNumber: match.end, winner: res.leader, points: res.points, countingIds: res.countingIds, ordered: res.ordered, boundaryPair: res.boundaryPair, tieClosest: res.tieClosest, nextHammer: isFinalEnd ? null : match.hammer, totals: { ...match.totals }, isFinalEnd, challengeOutcome: isClubCupMode(match.mode) ? evaluateClubCupOutcome(match, res, meta) : buildChallengeOutcome(match, res, meta) };
}

export function advanceToNextEnd(match) {
  if (match.end >= match.totalEnds) { match.phase = 'match_over'; return; }
  match.end += 1; match.stonesThrownInEnd = 0; match.stones = []; match.iceSurface = createEmptyIceSurface(); match.lastNotice = ''; match.phase = 'aim';
}
