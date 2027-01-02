// Club Cup: three distinct final-stone tactical boards (clean draw, guard raise,
// double takeout), event-derived pin checks, and guarded versioned localStorage progress.

import { MATCH_DEFAULTS, SHEET, STONE } from './config.js';
import { createEmptyIceSurface } from './iceMemory.js';
import { createStoneBody } from './physics.js';

const CUP_TIE_EPS = 1e-9;
const STORAGE_KEY = 'northwood_club_cup_v1';
const STORAGE_VERSION = 1;

const stoneDist = (s) => Math.hypot(s.x, s.z - SHEET.TEE_Z);
const stoneInHouse = (s) => Boolean(s && s.active && stoneDist(s) <= SHEET.R_12FT + STONE.RADIUS);

export const CLUB_CUP_CARDS = Object.freeze([
  Object.freeze({
    id: 'cup_pines',
    mode: 'club_cup_pines',
    order: 1,
    title: '1 · Thread the Pines',
    shortTitle: '1 · PINES',
    pinName: 'CLEAN BUTTON PIN',
    priorScores: { red: [2, 0, 0, null], gold: [0, 1, 1, null] },
    startAim: { aimX: -0.80, speed: 4.45, turn: 1 },
    goal: 'Clean button draw — win inside 19 cm with zero contact',
    hint: 'Curl through the left gate — don’t drive the centre.',
    targets: [],
    stones: [
      { id: 'c1-r1', team: 'red', x: -1.02, z: 3.75 },
      { id: 'c1-r2', team: 'red', x: 0.93, z: 0.66 },
      { id: 'c1-g1', team: 'gold', x: 0.01, z: 3.18 },
      { id: 'c1-g2', team: 'gold', x: 0.41, z: -0.21 },
      { id: 'c1-g3', team: 'gold', x: -1.24, z: 0.48 },
      { id: 'c1-g4', team: 'gold', x: 0.76, z: 2.06 },
    ],
  }),
  Object.freeze({
    id: 'cup_promotion',
    mode: 'club_cup_promotion',
    order: 2,
    title: '2 · The Promotion',
    shortTitle: '2 · PROMOTION',
    pinName: 'GUARD RAISE PIN',
    priorScores: { red: [2, 0, 0, null], gold: [0, 1, 2, null] },
    startAim: { aimX: -0.46, speed: 4.76, turn: 1 },
    goal: 'Raise the marked Red guard into scoring position to win',
    hint: 'Tap the Red guard into the house to roll the shot Gold stone away.',
    targets: [{ id: 'c2-r-guard', role: 'promote' }],
    stones: [
      { id: 'c2-r-guard', team: 'red', x: -0.10, z: 2.69 },
      { id: 'c2-r2', team: 'red', x: -0.89, z: 0.19 },
      { id: 'c2-g1', team: 'gold', x: 0.21, z: -0.37 },
      { id: 'c2-g2', team: 'gold', x: 0.92, z: 1.31 },
      { id: 'c2-g3', team: 'gold', x: -1.51, z: -0.13 },
      { id: 'c2-g4', team: 'gold', x: 0.54, z: 4.16 },
    ],
  }),
  Object.freeze({
    id: 'cup_double',
    mode: 'club_cup_double',
    order: 3,
    title: '3 · Double or Nothing',
    shortTitle: '3 · DOUBLE',
    pinName: 'TRIPLE CLEAR PIN',
    priorScores: { red: [2, 0, 0, null], gold: [0, 1, 3, null] },
    startAim: { aimX: 0.34, speed: 6.85, turn: -1 },
    goal: 'Clear both inside Gold targets, stick the shooter, and score +3',
    hint: 'Catch the left shoulder of the first Gold and roll in.',
    targets: [
      { id: 'c3-g-t1', role: 'clear' },
      { id: 'c3-g-t2', role: 'clear' },
    ],
    stones: [
      { id: 'c3-r1', team: 'red', x: -0.98, z: 0.14 },
      { id: 'c3-r2', team: 'red', x: 1.01, z: 0.38 },
      { id: 'c3-g-t1', team: 'gold', x: 0.20, z: 0.65 },
      { id: 'c3-g-t2', team: 'gold', x: 0.65, z: -0.36 },
      { id: 'c3-g3', team: 'gold', x: -0.36, z: 3.55 },
      { id: 'c3-g4', team: 'gold', x: 1.51, z: 0.46 },
    ],
  }),
]);

export function isClubCupMode(mode) {
  return CLUB_CUP_CARDS.some((c) => c.mode === mode);
}

export function getClubCupCard(modeOrId) {
  return CLUB_CUP_CARDS.find((c) => c.mode === modeOrId || c.id === modeOrId) || CLUB_CUP_CARDS[0];
}

export function getNextClubCupCard(modeOrId) {
  const cur = getClubCupCard(modeOrId);
  const idx = CLUB_CUP_CARDS.findIndex((c) => c.id === cur.id);
  return CLUB_CUP_CARDS[(idx + 1) % CLUB_CUP_CARDS.length];
}

export function createClubCupMatchState(modeOrId) {
  const card = getClubCupCard(modeOrId);
  const red = [...card.priorScores.red];
  const gold = [...card.priorScores.gold];
  return {
    totalEnds: 4,
    stonesPerTeam: MATCH_DEFAULTS.STONES_PER_TEAM,
    mode: card.mode,
    cupCardId: card.id,
    scoreVariant: 'cup',
    playerTeam: 'red',
    end: 4,
    hammer: 'red',
    stonesThrownInEnd: 11,
    scores: { red, gold },
    totals: {
      red: red.reduce((a, v) => a + (v ?? 0), 0),
      gold: gold.reduce((a, v) => a + (v ?? 0), 0),
    },
    stones: card.stones.map((s) => createStoneBody({ ...s })),
    iceSurface: createEmptyIceSurface(),
    phase: 'aim',
    lastNotice: '',
  };
}

export function computeImpactedIds(collisionEvents, shooterId) {
  const touched = new Set();
  if (shooterId) touched.add(shooterId);
  const sorted = Array.isArray(collisionEvents)
    ? [...collisionEvents].sort((a, b) => (a.step ?? 0) - (b.step ?? 0))
    : [];
  for (const ev of sorted) {
    if (!ev) continue;
    if (touched.has(ev.aId) || touched.has(ev.bId)) {
      if (ev.aId) touched.add(ev.aId);
      if (ev.bId) touched.add(ev.bId);
    }
  }
  return touched;
}

export function evaluateClubCupOutcome(match, res, meta = {}) {
  const card = getClubCupCard(match.cupCardId || match.mode);
  const won = match.totals.red > match.totals.gold;
  const tied = match.totals.red === match.totals.gold;
  const scoreLine = `${match.totals.red}–${match.totals.gold}`;
  const contacts = Array.isArray(meta.collisionEvents) ? meta.collisionEvents : [];
  const shooterId = meta.shooterId || null;
  const touched = computeImpactedIds(contacts, shooterId);
  const rSc = res.leader === 'red' ? res.points : 0;
  const gSc = res.leader === 'gold' ? res.points : 0;

  if (card.id === 'cup_pines') {
    const shooter = shooterId ? match.stones.find((s) => s.id === shooterId && s.active) || null : null;
    const btnDist = shooter ? stoneDist(shooter) : null;
    const distCm = btnDist != null ? btnDist * 100 : null;
    const distText = distCm != null
      ? (distCm < 100 ? `${distCm.toFixed(1)} cm from pin` : `${btnDist.toFixed(2)} m from pin`)
      : 'out of play';
    const clean = contacts.length === 0;
    const inButton = Boolean(shooter && btnDist <= SHEET.R_BUTTON);
    const pinEarned = Boolean(won && inButton && clean);
    const metricLabel = distCm != null ? `${distCm.toFixed(1)} cm` : 'OUT';
    if (pinEarned) {
      return {
        cardId: card.id,
        pinName: card.pinName,
        won: true,
        pinEarned: true,
        tier: `★ ${card.pinName}`,
        headline: 'CLEAN BUTTON DRAW',
        feedback: `Untouched draw stopped ${distText} for a ${scoreLine} win.`,
        metricLabel,
        metricValue: distCm,
        contactsCount: 0,
      };
    }
    if (won) {
      const reason = !clean
        ? `${contacts.length} rock contact${contacts.length > 1 ? 's' : ''}`
        : `stopped ${distText} (need ≤ 19.0 cm)`;
      return {
        cardId: card.id,
        pinName: card.pinName,
        won: true,
        pinEarned: false,
        tier: 'WIN · NO PIN',
        headline: `RED WINS ${scoreLine}`,
        feedback: `Legitimate win (${distText}), no pin: ${reason}.`,
        metricLabel,
        metricValue: distCm,
        contactsCount: contacts.length,
      };
    }
    return {
      cardId: card.id,
      pinName: card.pinName,
      won: false,
      pinEarned: false,
      tier: tied ? `TIED · ${scoreLine}` : `GOLD HOLDS · ${scoreLine}`,
      headline: gSc > 0 ? `GOLD SCORES +${gSc}` : rSc > 0 ? `RED SCORES +${rSc}` : 'BLANK END (0–0)',
      feedback: `Shooter ${distText}${clean ? ' (no contact)' : ` (${contacts.length} contact${contacts.length > 1 ? 's' : ''})`}. Try the left gate without sweeping.`,
      metricLabel,
      metricValue: distCm,
      contactsCount: contacts.length,
    };
  }

  if (card.id === 'cup_promotion') {
    const guard = match.stones.find((s) => s.id === 'c2-r-guard' && s.active) || null;
    const guardDist = guard ? stoneDist(guard) : null;
    const guardCm = guardDist != null ? guardDist * 100 : null;
    const guardCounts = Boolean(res.leader === 'red' && res.countingIds.includes('c2-r-guard'));
    const guardHit = touched.has('c2-r-guard');
    const pinEarned = Boolean(won && guardCounts && guardHit);
    const guardText = guardCm != null
      ? (guardCm < 100 ? `Guard ${guardCm.toFixed(1)} cm from pin` : `Guard ${guardDist.toFixed(2)} m from pin`)
      : 'Guard out of play';
    const metricLabel = guardCm != null ? `${guardCm.toFixed(1)} cm` : 'OUT';
    if (pinEarned) {
      return {
        cardId: card.id,
        pinName: card.pinName,
        won: true,
        pinEarned: true,
        tier: `★ ${card.pinName}`,
        headline: 'GUARD PROMOTED TO WIN',
        feedback: `Raised Red guard counts (${guardText}) for a ${scoreLine} victory.`,
        metricLabel,
        metricValue: guardCm,
        contactsCount: contacts.length,
      };
    }
    if (won) {
      const reason = !guardHit
        ? 'marked guard was not moved in the chain'
        : 'marked guard did not finish counting';
      return {
        cardId: card.id,
        pinName: card.pinName,
        won: true,
        pinEarned: false,
        tier: 'WIN · NO PIN',
        headline: `RED WINS ${scoreLine}`,
        feedback: `Red wins ${scoreLine}, no pin: ${reason} (${guardText}).`,
        metricLabel,
        metricValue: guardCm,
        contactsCount: contacts.length,
      };
    }
    return {
      cardId: card.id,
      pinName: card.pinName,
      won: false,
      pinEarned: false,
      tier: tied ? `TIED · ${scoreLine}` : `GOLD HOLDS · ${scoreLine}`,
      headline: gSc > 0 ? `GOLD SCORES +${gSc}` : rSc > 0 ? `RED SCORES +${rSc}` : 'BLANK END (0–0)',
      feedback: `${guardText}${guardHit ? ' (hit)' : ' (missed)'}. Raise the Red guard onto Gold’s shot rock.`,
      metricLabel,
      metricValue: guardCm,
      contactsCount: contacts.length,
    };
  }

  // Card 3: Double or Nothing
  const shooterCounts = Boolean(shooterId && res.leader === 'red' && res.countingIds.includes(shooterId));
  let lastCountDist = Infinity;
  if (res.leader === 'red' && res.countingIds.length > 0) {
    const lastId = res.countingIds[res.countingIds.length - 1];
    const entry = res.ordered.find((o) => o.stone.id === lastId);
    if (entry) lastCountDist = entry.dist;
  }
  const isTargetCleared = (id) => {
    const st = match.stones.find((s) => s.id === id);
    if (!st || !st.active || !stoneInHouse(st)) return true;
    return stoneDist(st) > lastCountDist + CUP_TIE_EPS;
  };
  const cleared1 = isTargetCleared('c3-g-t1');
  const cleared2 = isTargetCleared('c3-g-t2');
  const clearedCount = (cleared1 ? 1 : 0) + (cleared2 ? 1 : 0);
  const bothHit = touched.has('c3-g-t1') && touched.has('c3-g-t2');
  const bothCleared = cleared1 && cleared2;
  const pinEarned = Boolean(won && res.leader === 'red' && res.points >= 3 && shooterCounts && bothCleared && bothHit);
  const metricLabel = `+${rSc} (${clearedCount}/2)`;
  if (pinEarned) {
    return {
      cardId: card.id,
      pinName: card.pinName,
      won: true,
      pinEarned: true,
      tier: `★ ${card.pinName}`,
      headline: 'TRIPLE CLEAR DOUBLE',
      feedback: `Both inside Gold targets cleared, shooter counted, Red scored +${rSc} to win ${scoreLine}.`,
      metricLabel,
      metricValue: rSc,
      clearedCount,
      contactsCount: contacts.length,
    };
  }
  if (won) {
    const parts = [];
    if (!bothHit || !bothCleared) parts.push(`${clearedCount}/2 targets cleared`);
    if (!shooterCounts) parts.push('shooter not counting');
    if (rSc < 3) parts.push(`scored +${rSc} (need +3)`);
    return {
      cardId: card.id,
      pinName: card.pinName,
      won: true,
      pinEarned: false,
      tier: 'WIN · NO PIN',
      headline: `RED WINS ${scoreLine}`,
      feedback: `Legitimate win, no pin: ${parts.join(', ')}.`,
      metricLabel,
      metricValue: rSc,
      clearedCount,
      contactsCount: contacts.length,
    };
  }
  return {
    cardId: card.id,
    pinName: card.pinName,
    won: false,
    pinEarned: false,
    tier: tied ? `TIED · ${scoreLine}` : `GOLD HOLDS · ${scoreLine}`,
    headline: gSc > 0 ? `GOLD SCORES +${gSc}` : rSc > 0 ? `RED SCORES +${rSc}` : 'BLANK END (0–0)',
    feedback: `${clearedCount}/2 inside Gold targets cleared${shooterCounts ? ', shooter counts' : ''}. Catch the left shoulder to take both.`,
    metricLabel,
    metricValue: rSc,
    clearedCount,
    contactsCount: contacts.length,
  };
}

function defaultCardEntry() {
  return { attempts: 0, wins: 0, pinEarned: false, bestMetric: null, bestLabel: '' };
}

function canonicalBestLabel(cardId, bestMetric, pinEarned, bestCleared = null) {
  if (bestMetric === null || !Number.isFinite(bestMetric)) return '';
  if (cardId === 'cup_double') {
    const cl = Number.isInteger(bestCleared) && bestCleared >= 0 && bestCleared <= 2
      ? bestCleared
      : (pinEarned ? 2 : null);
    return cl !== null ? `+${bestMetric} (${cl}/2)` : `+${bestMetric}`;
  }
  return `${bestMetric.toFixed(1)} cm`;
}

function defaultProgress() {
  const cards = {};
  for (const c of CLUB_CUP_CARDS) cards[c.id] = defaultCardEntry();
  return { version: STORAGE_VERSION, cards };
}

export function sanitizeClubCupData(raw) {
  const out = defaultProgress();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  if (raw.version !== STORAGE_VERSION) return out;
  if (!raw.cards || typeof raw.cards !== 'object' || Array.isArray(raw.cards)) return out;
  for (const c of CLUB_CUP_CARDS) {
    const src = raw.cards[c.id];
    if (!src || typeof src !== 'object' || Array.isArray(src)) continue;
    const attempts = Number.isInteger(src.attempts) && src.attempts >= 0 && src.attempts <= 999999 ? src.attempts : 0;
    const wins = Number.isInteger(src.wins) && src.wins >= 0 && src.wins <= attempts ? src.wins : 0;
    const pinEarned = wins > 0 && attempts > 0 && src.pinEarned === true;
    const rawMetric = src.bestMetric;
    const validMetric = wins > 0 && typeof rawMetric === 'number' && Number.isFinite(rawMetric) && rawMetric >= 0
      && (c.id === 'cup_double' ? (Number.isInteger(rawMetric) && rawMetric >= 3 && rawMetric <= 6) : rawMetric <= 500);
    const bestMetric = validMetric ? (c.id === 'cup_double' ? rawMetric : Math.round(rawMetric * 100) / 100) : null;
    let bestCleared = null;
    if (validMetric && c.id === 'cup_double') {
      if (pinEarned) {
        bestCleared = 2;
      } else if (typeof src.bestLabel === 'string') {
        const m = /^\+(\d+) \(([0-2])\/2\)$/.exec(src.bestLabel);
        if (m && Number(m[1]) === bestMetric) bestCleared = Number(m[2]);
      }
    }
    const bestLabel = canonicalBestLabel(c.id, bestMetric, pinEarned, bestCleared);
    out.cards[c.id] = { attempts, wins, pinEarned, bestMetric, bestLabel };
  }
  return out;
}

export function createClubCupStore(storageOverride = undefined) {
  const getStorage = () => {
    if (storageOverride !== undefined) return storageOverride;
    try {
      return typeof window !== 'undefined' ? window.localStorage : null;
    } catch {
      return null;
    }
  };

  let data = defaultProgress();
  try {
    const st = getStorage();
    const raw = st ? st.getItem(STORAGE_KEY) : null;
    if (raw && raw.length < 4096) {
      data = sanitizeClubCupData(JSON.parse(raw));
    }
  } catch {
    data = defaultProgress();
  }

  function persist() {
    try {
      const st = getStorage();
      if (st) st.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Storage blocked or quota exceeded — session progress still works.
    }
  }

  function recordResult(cardId, outcome) {
    const card = getClubCupCard(cardId);
    const entry = data.cards[card.id] || defaultCardEntry();
    entry.attempts += 1;
    if (outcome?.won) {
      entry.wins += 1;
      if (outcome.pinEarned) entry.pinEarned = true;
      const mv = outcome.metricValue;
      const valid = typeof mv === 'number' && Number.isFinite(mv) && mv >= 0
        && (card.id === 'cup_double' ? (Number.isInteger(mv) && mv >= 3 && mv <= 6) : mv <= 500);
      if (valid) {
        const lowerIsBetter = card.id !== 'cup_double';
        const rounded = card.id === 'cup_double' ? mv : Math.round(mv * 100) / 100;
        const cleared = card.id === 'cup_double' && Number.isInteger(outcome.clearedCount) && outcome.clearedCount >= 0 && outcome.clearedCount <= 2
          ? outcome.clearedCount
          : (outcome.pinEarned && card.id === 'cup_double' ? 2 : null);
        const prevCleared = (() => {
          if (card.id !== 'cup_double' || typeof entry.bestLabel !== 'string') return -1;
          const m = /^\+(\d+) \(([0-2])\/2\)$/.exec(entry.bestLabel);
          return m ? Number(m[2]) : -1;
        })();
        const better = entry.bestMetric === null
          || (lowerIsBetter ? rounded < entry.bestMetric : rounded > entry.bestMetric)
          || (card.id === 'cup_double' && rounded === entry.bestMetric && (cleared ?? -1) > prevCleared);
        if (better) {
          entry.bestMetric = rounded;
          entry.bestLabel = canonicalBestLabel(card.id, entry.bestMetric, entry.pinEarned, cleared);
        }
      }
    }
    data.cards[card.id] = entry;
    persist();
    return getSnapshot();
  }

  function getSnapshot() {
    const cards = {};
    let pinsEarned = 0;
    for (const c of CLUB_CUP_CARDS) {
      const e = data.cards[c.id] || defaultCardEntry();
      if (e.pinEarned) pinsEarned += 1;
      cards[c.id] = { ...e };
    }
    return { version: STORAGE_VERSION, pinsEarned, totalCards: CLUB_CUP_CARDS.length, cards };
  }

  return { recordResult, getSnapshot };
}
