// Shared persistent polished-ice surface: immutable per-delivery groups recorded at 120 Hz,
// strictly independent of visual canvas textures and frame rate, with capped group decay.

import { ICE_MEMORY } from './config.js';

const EMPTY_SURFACE = Object.freeze({ uid: 0, version: 0, lanes: Object.freeze([]) });
let surfaceSeq = 0;

export function createEmptyIceSurface() {
  return EMPTY_SURFACE;
}

export function hasPolishedIce(surface) {
  return Boolean(surface && Array.isArray(surface.lanes) && surface.lanes.length > 0);
}

function freezeLaneSegment(id, team, points, segIndex) {
  const frozenPts = points.map((p) => Object.freeze({ x: p.x, z: p.z }));
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of frozenPts) {
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  return Object.freeze({
    id: segIndex > 0 ? `${id}-s${segIndex}` : id,
    team,
    strength: 1.0,
    minZ,
    maxZ,
    points: Object.freeze(frozenPts),
  });
}

function normalizeToSegments(raw, fallbackTeam, fallbackId, segOffset = 0) {
  if (!raw || !Array.isArray(raw.points) || raw.points.length < 2) return [];
  const pts = raw.points;
  const team = raw.team || fallbackTeam || 'red';
  const id = raw.id || fallbackId || 'lane';

  // Fast path: reuse already-frozen strictly descending recorder segments directly.
  if (Object.isFrozen(raw) && Object.isFrozen(pts) && Number.isFinite(raw.minZ) && Number.isFinite(raw.maxZ)) {
    let valid = raw.minZ < raw.maxZ;
    let prevZ = Infinity;
    if (valid) {
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z) || p.z >= prevZ) {
          valid = false;
          break;
        }
        prevZ = p.z;
      }
    }
    if (valid) return [raw];
  }

  // Defensive path: strip invalid/non-finite entries and split on non-monotonic turns.
  const out = [];
  let run = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) {
      if (run.length >= 2) out.push(freezeLaneSegment(id, team, run, segOffset + out.length));
      run = [];
      continue;
    }
    if (run.length === 0 || p.z < run[run.length - 1].z - 1e-9) {
      run.push({ x: p.x, z: p.z });
    } else {
      if (run.length >= 2) out.push(freezeLaneSegment(id, team, run, segOffset + out.length));
      run = [{ x: p.x, z: p.z }];
    }
  }
  if (run.length >= 2) out.push(freezeLaneSegment(id, team, run, segOffset + out.length));
  return out;
}

function buildDeliveryGroup(rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) return null;
  const fallbackTeam = rawItems[0]?.team || 'red';
  const fallbackId = rawItems[0]?.id || 'lane';
  const segs = [];
  for (let i = 0; i < rawItems.length; i++) {
    const item = rawItems[i];
    if (!item) continue;
    if (Array.isArray(item.segments)) {
      for (const sub of item.segments) {
        const norm = normalizeToSegments(sub, item.team || fallbackTeam, item.id || fallbackId, segs.length);
        for (const s of norm) segs.push(s);
      }
    } else {
      const norm = normalizeToSegments(item, fallbackTeam, fallbackId, segs.length);
      for (const s of norm) segs.push(s);
    }
  }
  if (segs.length === 0) return null;
  segs.sort((a, b) => (b.maxZ - a.maxZ) || (b.minZ - a.minZ));
  let minZ = Infinity;
  let maxZ = -Infinity;
  let sampleCount = 0;
  let disjoint = true;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (s.minZ < minZ) minZ = s.minZ;
    if (s.maxZ > maxZ) maxZ = s.maxZ;
    sampleCount += s.points.length;
    if (i > 0 && segs[i - 1].minZ <= s.maxZ) disjoint = false;
  }
  return Object.freeze({
    id: fallbackId,
    team: fallbackTeam,
    strength: 1.0,
    minZ,
    maxZ,
    disjoint,
    sampleCount,
    segments: Object.freeze(segs),
  });
}

function ageExistingEntry(entry, strength) {
  if (Array.isArray(entry.segments)) {
    return Object.freeze({
      id: entry.id,
      team: entry.team,
      strength,
      minZ: entry.minZ,
      maxZ: entry.maxZ,
      disjoint: entry.disjoint,
      sampleCount: entry.sampleCount,
      segments: entry.segments,
    });
  }
  // Defensive upgrade for legacy single-segment objects passed from external tests.
  const g = buildDeliveryGroup([entry]);
  if (!g) return null;
  return Object.freeze({
    id: g.id,
    team: g.team,
    strength,
    minZ: g.minZ,
    maxZ: g.maxZ,
    disjoint: g.disjoint,
    sampleCount: g.sampleCount,
    segments: g.segments,
  });
}

export function createLaneRecorder(team, id = 'lane') {
  const segments = [];
  let active = [];
  let sealed = false;

  function flushActive() {
    if (active.length >= 2) {
      segments.push(freezeLaneSegment(id, team, active, segments.length));
    }
    active = [];
  }

  function recordStep(stone, sweeping, hasCollided) {
    if (sealed) return;
    if (!stone || !stone.active || hasCollided) {
      flushActive();
      sealed = true;
      return;
    }
    if (!sweeping) {
      flushActive();
      return;
    }
    if (active.length === 0) {
      active.push({ x: stone.x, z: stone.z });
      return;
    }
    const prev = active[active.length - 1];
    if (stone.z < prev.z - 1e-6) {
      active.push({ x: stone.x, z: stone.z });
    } else {
      // Stop recording on non-monotonic turnback so z-interpolation stays exact.
      flushActive();
      sealed = true;
    }
  }

  function finish() {
    flushActive();
    sealed = true;
    return segments;
  }

  return { recordStep, finish };
}

export function commitLanesToSurface(surface, newLanes) {
  const prevLanes = surface && Array.isArray(surface.lanes) ? surface.lanes : [];
  const nextLanes = [];
  for (let i = 0; i < prevLanes.length; i++) {
    const lane = prevLanes[i];
    if (!lane || !Number.isFinite(lane.strength)) continue;
    const strength = lane.strength * ICE_MEMORY.DECAY_PER_SHOT;
    if (strength >= ICE_MEMORY.MIN_STRENGTH) {
      const aged = ageExistingEntry(lane, strength);
      if (aged) nextLanes.push(aged);
    }
  }
  const group = buildDeliveryGroup(newLanes);
  if (group) nextLanes.push(group);

  const capped = nextLanes.length > ICE_MEMORY.MAX_LANES
    ? nextLanes.slice(nextLanes.length - ICE_MEMORY.MAX_LANES)
    : nextLanes;
  if (capped.length === 0 && prevLanes.length === 0) {
    return surface || EMPTY_SURFACE;
  }
  return Object.freeze({
    uid: ++surfaceSeq,
    version: ((surface && surface.version) || 0) + 1,
    lanes: Object.freeze(capped),
  });
}

function sampleSingleLane(lane, x, z) {
  const pts = lane.points;
  const n = pts.length;
  if (n < 2 || z > lane.maxZ || z < lane.minZ) return 0;
  let lo = 0;
  let hi = n - 1;
  // Points are strictly descending in z.
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].z >= z) lo = mid;
    else hi = mid;
  }
  const p0 = pts[lo];
  const p1 = pts[hi];
  const dz = p0.z - p1.z;
  const f = dz > 1e-9 ? (p0.z - z) / dz : 0;
  const lx = p0.x + (p1.x - p0.x) * f;
  const w = 1 - Math.abs(x - lx) / ICE_MEMORY.HALF_WIDTH;
  return w > 0 ? w : 0;
}

function findSegmentForZ(segs, z) {
  let lo = 0;
  let hi = segs.length - 1;
  // Segments are sorted descending in z and strictly disjoint (prev.minZ > cur.maxZ).
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const s = segs[mid];
    if (z > s.maxZ) hi = mid - 1;
    else if (z < s.minZ) lo = mid + 1;
    else return s;
  }
  return null;
}

export function sampleIcePolish(surface, x, z) {
  if (!surface || !surface.lanes || surface.lanes.length === 0) return 0;
  if (!Number.isFinite(x) || !Number.isFinite(z)) return 0;
  let total = 0;
  const lanes = surface.lanes;
  for (let i = 0; i < lanes.length; i++) {
    const g = lanes[i];
    if (!g || z > g.maxZ || z < g.minZ || !(g.strength > 0)) continue;
    const segs = Array.isArray(g.segments) ? g.segments : (Array.isArray(g.points) ? [g] : null);
    if (!segs || segs.length === 0) continue;
    if (g.disjoint !== false) {
      const seg = segs.length === 1 ? segs[0] : findSegmentForZ(segs, z);
      if (seg) {
        const w = sampleSingleLane(seg, x, z);
        if (w > 0) {
          total += g.strength * w;
          if (total >= ICE_MEMORY.MAX_WEIGHT) return ICE_MEMORY.MAX_WEIGHT;
        }
      }
    } else {
      for (let j = 0; j < segs.length; j++) {
        const w = sampleSingleLane(segs[j], x, z);
        if (w > 0) {
          total += g.strength * w;
          if (total >= ICE_MEMORY.MAX_WEIGHT) return ICE_MEMORY.MAX_WEIGHT;
        }
      }
    }
  }
  return total;
}
