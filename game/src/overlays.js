// Reusable WebGL overlay geometry with explicit renderOrder (no transparent z-fighting):
// full-range endpoint-preserving ribbons (surface-identity cached), persistent lanes,
// fresh-ice ghost comparison, explicit-phase dashed ribbons, deflection preview, and caliper.

import * as THREE from 'three';
import { ICE_MEMORY, SHEET, STONE } from './config.js';
import { evaluateHouseScore } from './rules.js';

function decimatePreserveEndpoints(pts, maxPts) {
  if (!pts || pts.length <= maxPts) return pts;
  const out = new Array(maxPts);
  const last = pts.length - 1;
  out[0] = pts[0];
  out[maxPts - 1] = pts[last];
  for (let i = 1; i < maxPts - 1; i++) {
    const idx = Math.round((i * last) / (maxPts - 1));
    out[i] = pts[idx];
  }
  return out;
}

const flatRing = (r0, r1, color, opacity = 0.96, seg = 36, order = 20) => {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(r0, r1, seg),
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = order;
  return m;
};

function makeDynMesh(maxV, maxQ, color, opacity, order) {
  const pos = new Float32Array(maxV * 3);
  const idx = new Uint16Array(maxQ * 6);
  const geo = new THREE.BufferGeometry();
  const attr = new THREE.BufferAttribute(pos, 3);
  attr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', attr);
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity, depthWrite: false })
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  return { pos, idx, geo, attr, mesh };
}

function createRibbon(color, maxSeg, opacity = 0.92, order = 19) {
  const d = makeDynMesh((maxSeg + 1) * 2, maxSeg, color, opacity, order);
  for (let i = 0; i < maxSeg; i++) {
    const a = i * 2;
    const b = i * 6;
    d.idx[b] = a;
    d.idx[b + 1] = a + 2;
    d.idx[b + 2] = a + 1;
    d.idx[b + 3] = a + 1;
    d.idx[b + 4] = a + 2;
    d.idx[b + 5] = a + 3;
  }
  return {
    mesh: d.mesh,
    update(pts, hw, y) {
      if (!pts || pts.length < 2) {
        d.mesh.visible = false;
        d.geo.setDrawRange(0, 0);
        return { count: 0, startZ: null, endZ: null };
      }
      const sampled = decimatePreserveEndpoints(pts, maxSeg + 1);
      d.mesh.visible = true;
      const n = sampled.length;
      for (let i = 0; i < n; i++) {
        const p0 = sampled[Math.max(0, i - 1)];
        const p1 = sampled[Math.min(n - 1, i + 1)];
        const dx = p1.x - p0.x;
        const dz = p1.z - p0.z;
        const l = Math.max(1e-5, Math.hypot(dx, dz));
        const nx = -dz / l;
        const nz = dx / l;
        const b = i * 6;
        d.pos[b] = sampled[i].x - nx * hw;
        d.pos[b + 1] = y;
        d.pos[b + 2] = sampled[i].z - nz * hw;
        d.pos[b + 3] = sampled[i].x + nx * hw;
        d.pos[b + 4] = y;
        d.pos[b + 5] = sampled[i].z + nz * hw;
      }
      d.attr.needsUpdate = true;
      d.geo.setDrawRange(0, (n - 1) * 6);
      return { count: n, startZ: sampled[0].z, endZ: sampled[n - 1].z };
    },
  };
}

function decimateSegmentsPreserveEndpoints(rawSegs, maxPts) {
  const valid = [];
  let total = 0;
  for (const pts of rawSegs || []) {
    if (pts && pts.length >= 2) {
      valid.push(pts);
      total += pts.length;
    }
  }
  if (valid.length === 0) return [];
  if (total <= maxPts) return valid;
  // Never drop segment endpoints; cap segment count only if vertex budget cannot hold 2 pts/seg.
  const keep = valid.length * 2 <= maxPts ? valid : valid.slice(0, Math.floor(maxPts / 2));
  const extraBudget = Math.max(0, maxPts - keep.length * 2);
  let extraTotal = 0;
  for (const pts of keep) extraTotal += pts.length - 2;
  const out = new Array(keep.length);
  let used = 0;
  for (let i = 0; i < keep.length; i++) {
    const pts = keep[i];
    const avail = pts.length - 2;
    let extra = extraTotal > 0 ? Math.floor((avail / extraTotal) * extraBudget) : 0;
    if (i === keep.length - 1) extra = Math.min(avail, extraBudget - used);
    used += extra;
    out[i] = decimatePreserveEndpoints(pts, 2 + extra);
  }
  return out;
}

function createMultiSegmentRibbon(color, maxPts = 1600, opacity = 0.92, order = 12) {
  const pos = new Float32Array(maxPts * 2 * 3);
  const idx = new Uint16Array(Math.max(1, maxPts - 1) * 6);
  const geo = new THREE.BufferGeometry();
  const attr = new THREE.BufferAttribute(pos, 3);
  attr.setUsage(THREE.DynamicDrawUsage);
  const idxAttr = new THREE.BufferAttribute(idx, 1);
  idxAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', attr);
  geo.setIndex(idxAttr);
  geo.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity, depthWrite: false })
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = order;

  return {
    mesh,
    updateSegments(rawSegs, hw, y) {
      const segs = decimateSegmentsPreserveEndpoints(rawSegs, maxPts);
      if (segs.length === 0) {
        mesh.visible = false;
        geo.setDrawRange(0, 0);
        return { count: 0, startZ: null, endZ: null, drawnSegmentCount: 0, indexCount: 0, drawnRanges: [] };
      }
      mesh.visible = true;
      let vCount = 0;
      let iCount = 0;
      const drawnRanges = [];
      for (let s = 0; s < segs.length; s++) {
        const pts = segs[s];
        const n = pts.length;
        const baseV = vCount;
        for (let i = 0; i < n; i++) {
          const p0 = pts[Math.max(0, i - 1)];
          const p1 = pts[Math.min(n - 1, i + 1)];
          const dx = p1.x - p0.x;
          const dz = p1.z - p0.z;
          const l = Math.max(1e-5, Math.hypot(dx, dz));
          const nx = -dz / l;
          const nz = dx / l;
          const b = vCount * 3;
          pos[b] = pts[i].x - nx * hw;
          pos[b + 1] = y;
          pos[b + 2] = pts[i].z - nz * hw;
          pos[b + 3] = pts[i].x + nx * hw;
          pos[b + 4] = y;
          pos[b + 5] = pts[i].z + nz * hw;
          vCount += 2;
        }
        // Strictly disconnected triangle indices per segment (never bridges gaps).
        for (let i = 0; i < n - 1; i++) {
          const a = baseV + i * 2;
          idx[iCount++] = a;
          idx[iCount++] = a + 2;
          idx[iCount++] = a + 1;
          idx[iCount++] = a + 1;
          idx[iCount++] = a + 2;
          idx[iCount++] = a + 3;
        }
        drawnRanges.push({ startZ: pts[0].z, endZ: pts[n - 1].z, count: n });
      }
      attr.needsUpdate = true;
      idxAttr.needsUpdate = true;
      geo.setDrawRange(0, iCount);
      return {
        count: vCount / 2,
        startZ: drawnRanges[0].startZ,
        endZ: drawnRanges[drawnRanges.length - 1].endZ,
        drawnSegmentCount: drawnRanges.length,
        indexCount: iCount,
        drawnRanges,
      };
    },
  };
}

// Explicit binary dash/gap phase state prevents floating-point modulo stalls
function createDashRibbon(color, maxDashes = 480, borderColor = 0x0b1f27) {
  const edge = makeDynMesh(maxDashes * 4, maxDashes, borderColor, 0.86, 18);
  const fill = makeDynMesh(maxDashes * 4, maxDashes, color, 0.98, 19);
  for (let i = 0; i < maxDashes; i++) {
    const v = i * 4;
    const b = i * 6;
    fill.idx[b] = edge.idx[b] = v;
    fill.idx[b + 1] = edge.idx[b + 1] = v + 2;
    fill.idx[b + 2] = edge.idx[b + 2] = v + 1;
    fill.idx[b + 3] = edge.idx[b + 3] = v + 1;
    fill.idx[b + 4] = edge.idx[b + 4] = v + 2;
    fill.idx[b + 5] = edge.idx[b + 5] = v + 3;
  }
  const group = new THREE.Group();
  group.add(edge.mesh, fill.mesh);
  let lastCount = 0;
  let lastEndPt = null;

  function pushQuad(sx, sz, ex, ez, nx, nz, hw, y) {
    const bw = hw + 0.014;
    const k = lastCount * 12;
    fill.pos[k] = sx - nx * hw;
    fill.pos[k + 1] = y + 0.002;
    fill.pos[k + 2] = sz - nz * hw;
    fill.pos[k + 3] = sx + nx * hw;
    fill.pos[k + 4] = y + 0.002;
    fill.pos[k + 5] = sz + nz * hw;
    fill.pos[k + 6] = ex - nx * hw;
    fill.pos[k + 7] = y + 0.002;
    fill.pos[k + 8] = ez - nz * hw;
    fill.pos[k + 9] = ex + nx * hw;
    fill.pos[k + 10] = y + 0.002;
    fill.pos[k + 11] = ez + nz * hw;
    edge.pos[k] = sx - nx * bw;
    edge.pos[k + 1] = y;
    edge.pos[k + 2] = sz - nz * bw;
    edge.pos[k + 3] = sx + nx * bw;
    edge.pos[k + 4] = y;
    edge.pos[k + 5] = sz + nz * bw;
    edge.pos[k + 6] = ex - nx * bw;
    edge.pos[k + 7] = y;
    edge.pos[k + 8] = ez - nz * bw;
    edge.pos[k + 9] = ex + nx * bw;
    edge.pos[k + 10] = y;
    edge.pos[k + 11] = ez + nz * bw;
    lastCount++;
    lastEndPt = { x: ex, z: ez };
  }

  function update(pts, hw, y, dashLen = 0.24, gapLen = 0.15) {
    lastCount = 0;
    lastEndPt = null;
    if (!pts || pts.length < 2) {
      group.visible = false;
      fill.geo.setDrawRange(0, 0);
      edge.geo.setDrawRange(0, 0);
      return;
    }
    group.visible = true;
    const dLen = Math.max(1e-4, dashLen);
    const gLen = Math.max(1e-4, gapLen);
    let inDash = true;
    let phaseLeft = dLen;
    let prevUx = null;
    let prevUz = null;
    for (let i = 1; i < pts.length && lastCount < maxDashes; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const seg = Math.hypot(dx, dz);
      if (seg <= 1e-6) continue;
      const ux = dx / seg;
      const uz = dz / seg;
      const nx = -uz;
      const nz = ux;
      if (prevUx !== null && ux * prevUx + uz * prevUz < 0.72) {
        inDash = true;
        phaseLeft = dLen;
      }
      prevUx = ux;
      prevUz = uz;
      let loc = 0;
      let segLeft = seg;
      let guard = 0;
      while (segLeft > 1e-6 && lastCount < maxDashes && guard++ < 64) {
        if (phaseLeft <= 1e-7) {
          inDash = !inDash;
          phaseLeft = inDash ? dLen : gLen;
        }
        const step = Math.min(phaseLeft, segLeft);
        if (step <= 0) break;
        if (inDash && step > 1e-5) {
          pushQuad(a.x + ux * loc, a.z + uz * loc, a.x + ux * (loc + step), a.z + uz * (loc + step), nx, nz, hw, y);
        }
        loc += step;
        segLeft -= step;
        phaseLeft -= step;
        if (phaseLeft <= 1e-7) {
          inDash = !inDash;
          phaseLeft = inDash ? dLen : gLen;
        }
      }
    }
    fill.attr.needsUpdate = true;
    edge.attr.needsUpdate = true;
    fill.geo.setDrawRange(0, lastCount * 6);
    edge.geo.setDrawRange(0, lastCount * 6);
  }

  return { group, update, getStats: () => ({ dashes: lastCount, capacity: maxDashes, lastEndPt }) };
}

function makeFinishRing(color, r, border = 0x0b1f27) {
  const g = new THREE.Group();
  const out = flatRing(r * 1.16, r * 1.46, border, 0.9, 36, 18);
  out.position.y = -0.001;
  g.add(out);
  g.add(flatRing(r * 0.8, r * 1.22, color, 0.98, 36, 20));
  const tMat = new THREE.MeshBasicMaterial({ color: 0xf4fcff, transparent: true, opacity: 0.96, depthWrite: false });
  const tGeo = new THREE.PlaneGeometry(0.022, 0.085);
  for (let i = 0; i < 4; i++) {
    const t = new THREE.Mesh(tGeo, tMat);
    const ang = (i * Math.PI) / 2;
    t.rotation.x = -Math.PI / 2;
    t.rotation.z = ang;
    t.renderOrder = 21;
    t.position.set(Math.sin(ang) * r * 1.26, 0.002, Math.cos(ang) * r * 1.26);
    g.add(t);
  }
  return g;
}

function makeSegmentedFinishRing(color, r, border = 0x251438, segments = 8) {
  const g = new THREE.Group();
  const key = flatRing(r * 0.8, r * 1.32, border, 0.82, 40, 18);
  key.position.y = -0.001;
  g.add(key);
  const step = (Math.PI * 2) / segments;
  const arc = step * 0.62;
  const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.98, depthWrite: false });
  for (let i = 0; i < segments; i++) {
    const seg = new THREE.Mesh(new THREE.RingGeometry(r * 0.84, r * 1.25, 6, 1, i * step, arc), mat);
    seg.rotation.x = -Math.PI / 2;
    seg.renderOrder = 20;
    g.add(seg);
  }
  return g;
}

function makeChevronGeo() {
  const sc = 1.18;
  const sh = new THREE.Shape();
  sh.moveTo(0, 0.085 * sc);
  sh.lineTo(0.068 * sc, -0.045 * sc);
  sh.lineTo(0.032 * sc, -0.045 * sc);
  sh.lineTo(0, 0.022 * sc);
  sh.lineTo(-0.032 * sc, -0.045 * sc);
  sh.lineTo(-0.068 * sc, -0.045 * sc);
  sh.closePath();
  const geo = new THREE.ShapeGeometry(sh);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function makeNumberBadge(num, color = 0xf6cf65) {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.fillStyle = '#0f271e';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#' + color.toString(16).padStart(6, '0');
  ctx.stroke();
  ctx.fillStyle = '#fff6de';
  ctx.font = 'bold 68px "Trebuchet MS", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(num), 64, 68);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.32),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 23;
  return m;
}

export function buildOverlayVisuals(scene) {
  const R = STONE.RADIUS;
  const laneGroup = new THREE.Group();
  scene.add(laneGroup);
  const lanePool = [];
  for (let i = 0; i < ICE_MEMORY.MAX_LANES; i++) {
    const sheen = createMultiSegmentRibbon(0xcdeeff, 1600, 0.22, 12);
    const core = createMultiSegmentRibbon(0xf3d98b, 1600, 0.56, 13);
    sheen.mesh.visible = false;
    core.mesh.visible = false;
    laneGroup.add(sheen.mesh, core.mesh);
    lanePool.push({ sheen, core });
  }
  let cachedSurfaceRef = undefined;
  let laneRenderStats = [];

  const aimGroup = new THREE.Group();
  scene.add(aimGroup);
  const skipTarget = new THREE.Group();
  const tr = flatRing(0.11, 0.16, 0xffd564, 0.96, 32, 20);
  tr.position.y = 0.012;
  skipTarget.add(tr);
  const bh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.08), new THREE.MeshStandardMaterial({ color: 0x1d252b, roughness: 0.7 }));
  bh.position.y = 0.025;
  const bp = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 1.05, 8), new THREE.MeshStandardMaterial({ color: 0xe6a632, roughness: 0.35 }));
  bp.position.set(0, 0.52, -0.05);
  bp.rotation.x = -0.12;
  skipTarget.add(bh, bp);
  aimGroup.add(skipTarget);

  const natRib = createRibbon(0xffbe3b, 600, 0.9, 18);
  const swEdgeRib = createRibbon(0x09202a, 600, 0.78, 18);
  const swRib = createRibbon(0x4be3ff, 600, 0.96, 19);
  const natStop = flatRing(R * 0.84, R * 1.15, 0xffbe3b, 0.94, 32, 20);
  natStop.position.y = 0.012;
  const swStop = makeFinishRing(0x4be3ff, R);
  swStop.position.y = 0.016;
  const aimDefDash = createDashRibbon(0xf5c342, 360, 0x3b2605);
  const aimDefStop = makeFinishRing(0xf5c342, R, 0x3b2605);
  aimDefStop.position.y = 0.016;
  const freshGhostDash = createDashRibbon(0xd6a8ff, 480, 0x251438);
  const freshGhostStop = makeSegmentedFinishRing(0xd6a8ff, R, 0x251438);
  freshGhostStop.position.y = 0.017;
  aimGroup.add(natRib.mesh, swEdgeRib.mesh, swRib.mesh, natStop, swStop, aimDefDash.group, aimDefStop, freshGhostDash.group, freshGhostStop);

  const predGroup = new THREE.Group();
  predGroup.visible = false;
  scene.add(predGroup);
  const predDash = createDashRibbon(0x52e2ff, 480, 0x0b222c);
  const predStop = makeFinishRing(0x52e2ff, R);
  predStop.position.y = 0.018;
  const predAltDash = createDashRibbon(0xd6a8ff, 360, 0x251438);
  const predAltStop = makeSegmentedFinishRing(0xd6a8ff, R, 0x251438);
  predAltStop.position.y = 0.018;
  predAltStop.visible = false;
  const predDefDash = createDashRibbon(0xf5c342, 360, 0x3b2605);
  const predDefStop = makeFinishRing(0xf5c342, R, 0x3b2605);
  predDefStop.position.y = 0.018;
  predGroup.add(predDash.group, predStop, predAltDash.group, predAltStop, predDefDash.group, predDefStop);
  let forkStats = { altVisible: false, altDashes: 0, altEndPos: null };

  const shotRock = flatRing(R * 1.16, R * 1.46, 0xf6cf65, 0.92, 36, 17);
  shotRock.position.y = 0.01;
  shotRock.visible = false;
  scene.add(shotRock);

  const calGroup = new THREE.Group();
  calGroup.visible = false;
  scene.add(calGroup);
  const calRing = flatRing(0.982, 1.018, 0xf05246, 0.98, 96, 22);
  calRing.position.set(0, 0.016, SHEET.TEE_Z);
  const oppRing = flatRing(0.982, 1.018, 0xffcc44, 0.94, 96, 22);
  oppRing.position.set(0, 0.015, SHEET.TEE_Z);
  const spA = createRibbon(0xf05246, 4, 0.98, 23);
  const spB = createRibbon(0xffcc44, 4, 0.98, 23);
  const brA = flatRing(R * 1.16, R * 1.56, 0xf05246, 0.98, 36, 24);
  brA.position.y = 0.02;
  const brB = flatRing(R * 1.16, R * 1.56, 0xffcc44, 0.98, 36, 24);
  brB.position.y = 0.02;
  calGroup.add(calRing, oppRing, spA.mesh, spB.mesh, brA, brB);
  let calStats = { visible: false, hasPair: false, rA: null, rB: null, teamA: null, teamB: null, ringColorA: null, ringColorB: null };

  // Club Cup target rings (marked Red guard to promote / inside Gold targets to clear)
  const cupTargetGroup = new THREE.Group();
  cupTargetGroup.visible = false;
  scene.add(cupTargetGroup);
  const cupRings = [0, 1].map(() => {
    const g = new THREE.Group();
    const outer = flatRing(R * 1.24, R * 1.54, 0xf6cf55, 0.92, 40, 16);
    outer.position.y = 0.011;
    const inner = flatRing(R * 1.08, R * 1.2, 0x0c2219, 0.72, 40, 16);
    inner.position.y = 0.01;
    g.add(inner, outer);
    g.userData.outer = outer;
    g.visible = false;
    cupTargetGroup.add(g);
    return g;
  });

  // Shot Review replay overlay group (team trails, cyan swept segments, contact badges, anchor halo)
  const reviewGroup = new THREE.Group();
  reviewGroup.visible = false;
  scene.add(reviewGroup);
  const revTrailEdges = Array.from({ length: 6 }, () => {
    const r = createRibbon(0x261804, 1600, 0.72, 17);
    r.mesh.visible = false;
    reviewGroup.add(r.mesh);
    return r;
  });
  const revTrails = Array.from({ length: 6 }, () => {
    const r = createRibbon(0xf0564a, 1600, 0.9, 18);
    r.mesh.visible = false;
    reviewGroup.add(r.mesh);
    return r;
  });
  const chevronGeo = makeChevronGeo();
  const revChevrons = Array.from({ length: 42 }, () => {
    const m = new THREE.Mesh(
      chevronGeo,
      new THREE.MeshBasicMaterial({ color: 0xfff3c8, side: THREE.DoubleSide, transparent: true, opacity: 0.92, depthWrite: false })
    );
    m.visible = false;
    m.renderOrder = 19;
    reviewGroup.add(m);
    return m;
  });
  const revSweepTrail = createMultiSegmentRibbon(0x4be3ff, 1600, 0.95, 19);
  revSweepTrail.mesh.visible = false;
  reviewGroup.add(revSweepTrail.mesh);
  const revAnchor = makeFinishRing(0x52e2ff, R, 0x0d2129);
  revAnchor.position.y = 0.019;
  revAnchor.visible = false;
  reviewGroup.add(revAnchor);
  const revRestSpoke = createRibbon(0xf6cf65, 4, 0.9, 20);
  revRestSpoke.mesh.visible = false;
  reviewGroup.add(revRestSpoke.mesh);
  const revMarkers = [1, 2, 3, 4].map((num) => {
    const ring = flatRing(R * 0.88, R * 1.12, 0xf6cf65, 0.94, 36, 21);
    ring.position.y = 0.02;
    ring.visible = false;
    const badge = makeNumberBadge(num, 0xf6cf65);
    badge.position.y = 0.025;
    badge.visible = false;
    reviewGroup.add(ring, badge);
    return { num, ring, badge };
  });
  let revStats = { visible: false, trailCount: 0, trailPointCounts: [], visibleMarkerIndices: [], markerPositions: [], restSpokeVisible: false, restSpokeTarget: null, anchorStoneId: null, chevronCount: 0, chevronsByTrail: {}, sweepSegmentCount: 0, sweepPointCount: 0, sweepIndexCount: 0, sweepRanges: [] };

  function setDef(dash, stop, pts) {
    if (!pts || pts.length < 2) {
      dash.update([], 0.025, 0.016);
      stop.visible = false;
      return;
    }
    dash.update(pts, 0.027, 0.016, 0.22, 0.14);
    const end = pts[pts.length - 1];
    stop.visible = true;
    stop.position.set(end.x, 0.018, end.z);
  }

  return {
    setPolishedLanes(surface) {
      const ref = surface || null;
      // Cache strictly by immutable surface object identity (never just version number)
      if (ref === cachedSurfaceRef) return;
      cachedSurfaceRef = ref;
      laneRenderStats = [];
      const lanes = ref && Array.isArray(ref.lanes) ? ref.lanes : [];
      for (let i = 0; i < lanePool.length; i++) {
        const slot = lanePool[i];
        const lane = lanes[i];
        const segObjs = lane
          ? (Array.isArray(lane.segments) ? lane.segments : (Array.isArray(lane.points) ? [lane] : []))
          : [];
        const rawSegs = [];
        let physCount = 0;
        for (let s = 0; s < segObjs.length; s++) {
          const pts = segObjs[s]?.points;
          if (pts && pts.length >= 2) {
            rawSegs.push(pts);
            physCount += pts.length;
          }
        }
        if (rawSegs.length === 0) {
          slot.sheen.updateSegments([], 0.2, 0.004);
          slot.core.updateSegments([], 0.042, 0.0055);
          continue;
        }
        const s = Math.max(0.08, Math.min(1, lane.strength || 1));
        const isGold = lane.team === 'gold';
        slot.sheen.mesh.material.color.setHex(isGold ? 0xffe4a3 : 0xbce6ff);
        slot.sheen.mesh.material.opacity = 0.22 * s;
        slot.core.mesh.material.color.setHex(isGold ? 0xf5c458 : 0x7ecfff);
        slot.core.mesh.material.opacity = 0.56 * s;
        const shInfo = slot.sheen.updateSegments(rawSegs, 0.2, 0.0045 + i * 0.0001);
        const coInfo = slot.core.updateSegments(rawSegs, 0.042, 0.0058 + i * 0.0001);
        const firstPts = rawSegs[0];
        const lastPts = rawSegs[rawSegs.length - 1];
        laneRenderStats.push({
          id: lane.id,
          team: lane.team,
          strength: lane.strength,
          segmentCount: rawSegs.length,
          drawnSegmentCount: coInfo.drawnSegmentCount,
          physCount,
          physStartZ: firstPts[0].z,
          physEndZ: lastPts[lastPts.length - 1].z,
          sheenCount: shInfo.count,
          sheenStartZ: shInfo.startZ,
          sheenEndZ: shInfo.endZ,
          sheenIndexCount: shInfo.indexCount,
          coreCount: coInfo.count,
          coreStartZ: coInfo.startZ,
          coreEndZ: coInfo.endZ,
          coreIndexCount: coInfo.indexCount,
          drawnRanges: coInfo.drawnRanges,
        });
      }
    },
    getPolishedLaneRenderStats: () => laneRenderStats.map((x) => ({
      ...x,
      drawnRanges: x.drawnRanges ? x.drawnRanges.map((r) => ({ ...r })) : [],
    })),
    setAimPaths({ aimX, naturalPath, naturalEnd, sweptPath, sweptEnd, deflectedPath = null, freshPath = null, freshEnd = null, visible }) {
      aimGroup.visible = visible;
      if (!visible) return;
      const comparing = Boolean(freshPath && freshPath.length >= 2);
      skipTarget.position.set(aimX, 0, SHEET.TEE_Z);
      natRib.update(naturalPath, comparing ? 0.016 : 0.028, 0.012);
      swEdgeRib.update(sweptPath, 0.053, 0.014);
      swRib.update(sweptPath, 0.035, 0.015);
      natStop.visible = Boolean(naturalEnd?.active);
      if (natStop.visible) natStop.position.set(naturalEnd.x, 0.012, naturalEnd.z);
      swStop.visible = Boolean(sweptEnd?.active);
      if (swStop.visible) swStop.position.set(sweptEnd.x, 0.016, sweptEnd.z);
      setDef(aimDefDash, aimDefStop, deflectedPath);
      if (comparing) {
        freshGhostDash.update(freshPath, 0.035, 0.017, 0.205, 0.14);
        freshGhostStop.visible = Boolean(freshEnd?.active);
        if (freshGhostStop.visible) freshGhostStop.position.set(freshEnd.x, 0.017, freshEnd.z);
      } else {
        freshGhostDash.update([], 0.035, 0.017);
        freshGhostStop.visible = false;
      }
    },
    setDeliveryPrediction(path, finalStone, visible, deflectedPath = null, altPath = null, altEnd = null) {
      predGroup.visible = visible && Boolean((path && path.length >= 2) || (deflectedPath && deflectedPath.length >= 2));
      if (!predGroup.visible) {
        predAltDash.update([], 0.032, 0.017);
        predAltStop.visible = false;
        forkStats = { altVisible: false, altDashes: 0, altEndPos: null };
        return;
      }
      predDash.update(path || [], 0.035, 0.016, 0.235, 0.105);
      predStop.visible = Boolean(finalStone?.active && path && path.length >= 2);
      if (predStop.visible) predStop.position.set(finalStone.x, 0.018, finalStone.z);
      const showAlt = Boolean(altPath && altPath.length >= 2 && altEnd?.active);
      if (showAlt) {
        predAltDash.update(altPath, 0.032, 0.017, 0.145, 0.092);
        predAltStop.visible = true;
        predAltStop.position.set(altEnd.x, 0.018, altEnd.z);
        forkStats = { altVisible: true, altDashes: predAltDash.getStats().dashes, altEndPos: { x: altEnd.x, z: altEnd.z } };
      } else {
        predAltDash.update([], 0.032, 0.017);
        predAltStop.visible = false;
        forkStats = { altVisible: false, altDashes: 0, altEndPos: null };
      }
      setDef(predDefDash, predDefStop, deflectedPath);
    },
    getForkOverlayStats: () => ({
      altVisible: forkStats.altVisible,
      altDashes: forkStats.altDashes,
      altEndPos: forkStats.altEndPos ? { ...forkStats.altEndPos } : null,
    }),
    getPredDashStats: () => predDash.getStats(),
    setShotRockMarker(stones, phase) {
      if (phase === 'end_summary' || phase === 'match_over') {
        shotRock.visible = false;
        return;
      }
      const h = evaluateHouseScore(stones);
      if (!h.leader || !h.ordered.length) {
        shotRock.visible = false;
        return;
      }
      const s = h.ordered[0].stone;
      shotRock.visible = true;
      shotRock.position.set(s.x, 0.01, s.z);
      shotRock.material.color.setHex(s.team === 'red' ? 0xf05246 : 0xffcc44);
    },
    setCaliper(stones, sum) {
      if (!sum?.winner) {
        calGroup.visible = false;
        calStats = { visible: false, hasPair: false, rA: null, rB: null, teamA: null, teamB: null, ringColorA: null, ringColorB: null };
        return;
      }
      const h = evaluateHouseScore(stones);
      if (!h.ordered.length) {
        calGroup.visible = false;
        calStats = { visible: false, hasPair: false, rA: null, rB: null, teamA: null, teamB: null, ringColorA: null, ringColorB: null };
        return;
      }
      const teamHex = (t) => (t === 'red' ? 0xf05246 : 0xffcc44);
      calGroup.visible = true;
      const last = sum.boundaryPair
        ? sum.boundaryPair.lastCounting
        : h.ordered[Math.min(h.ordered.length - 1, Math.max(0, sum.points - 1))];
      const sA = last.stone;
      const colA = teamHex(sA.team);
      const rA = last.dist;
      if (Number.isFinite(rA) && rA > 1e-4) {
        calRing.visible = true;
        calRing.scale.set(rA, rA, 1);
        calRing.material.color.setHex(colA);
      } else {
        calRing.visible = false;
      }
      if (sum.boundaryPair) {
        const bp = sum.boundaryPair;
        const sB = bp.firstOpponent.stone;
        const colB = teamHex(sB.team);
        const rB = bp.firstOpponent.dist;
        if (Number.isFinite(rB) && rB > 1e-4) {
          oppRing.visible = true;
          oppRing.scale.set(rB, rB, 1);
          oppRing.material.color.setHex(colB);
          spB.update([{ x: 0, z: SHEET.TEE_Z }, { x: sB.x, z: sB.z }], 0.028, 0.017);
          spB.mesh.material.color.setHex(colB);
        } else {
          oppRing.visible = false;
          spB.update([], 0.028, 0.017);
        }
        if (Number.isFinite(rA) && rA > 1e-4) {
          spA.update([{ x: 0, z: SHEET.TEE_Z }, { x: sA.x, z: sA.z }], 0.028, 0.018);
          spA.mesh.material.color.setHex(colA);
        } else {
          spA.update([], 0.028, 0.018);
        }
        brA.visible = true;
        brB.visible = true;
        brA.position.set(sA.x, 0.02, sA.z);
        brB.position.set(sB.x, 0.02, sB.z);
        brA.material.color.setHex(colA);
        brB.material.color.setHex(colB);
        calStats = {
          visible: true,
          hasPair: true,
          rA,
          rB,
          teamA: sA.team,
          teamB: sB.team,
          ringColorA: '#' + colA.toString(16).padStart(6, '0'),
          ringColorB: '#' + colB.toString(16).padStart(6, '0'),
        };
      } else {
        oppRing.visible = false;
        spA.update([], 0.028, 0.018);
        spB.update([], 0.028, 0.017);
        brA.visible = false;
        brB.visible = false;
        calStats = {
          visible: true,
          hasPair: false,
          rA,
          rB: null,
          teamA: sA.team,
          teamB: null,
          ringColorA: '#' + colA.toString(16).padStart(6, '0'),
          ringColorB: null,
        };
      }
    },
    getCaliperStats: () => ({ ...calStats }),
    setCupTargets(stones, targets, visible) {
      if (!visible || !targets || !targets.length) {
        cupTargetGroup.visible = false;
        return;
      }
      cupTargetGroup.visible = true;
      for (let i = 0; i < cupRings.length; i++) {
        const g = cupRings[i];
        const t = targets[i];
        const st = t ? stones.find((s) => s.id === t.id && s.active) : null;
        if (!st) { g.visible = false; continue; }
        g.visible = true;
        g.position.set(st.x, 0, st.z);
        g.userData.outer.material.color.setHex(t.role === 'promote' ? 0xff7e6b : 0xffd24d);
      }
    },
    setReviewOverlay(rs) {
      if (!rs || !rs.open) {
        reviewGroup.visible = false;
        revRestSpoke.update([], 0.022, 0.02);
        for (let i = 0; i < revMarkers.length; i++) {
          revMarkers[i].ring.visible = false;
          revMarkers[i].badge.visible = false;
        }
        for (const ch of revChevrons) ch.visible = false;
        revStats = { visible: false, trailCount: 0, trailPointCounts: [], visibleMarkerIndices: [], markerPositions: [], restSpokeVisible: false, restSpokeTarget: null, anchorStoneId: null, chevronCount: 0, chevronsByTrail: {}, sweepSegmentCount: 0, sweepPointCount: 0, sweepIndexCount: 0, sweepRanges: [] };
        return;
      }
      reviewGroup.visible = true;
      const trails = rs.trailsUpToStep || [];
      const pointCounts = [];
      let shooterPts = [];
      let shooterTrail = null;
      const struckTrails = [];
      let chevIdx = 0;
      const chevronsByTrail = {};
      for (const ch of revChevrons) ch.visible = false;
      const lockedBadges = (rs.visibleContactMarkers || []).filter((m) => m && !m.omitted && Number.isFinite(m.x) && Number.isFinite(m.z));
      const clearOfEntities = (px, pz) => {
        for (const st of rs.frameStones || []) if (Math.hypot(px - st.x, pz - st.z) < 0.36) return false;
        for (const c of rs.visibleContacts || []) if (Math.hypot(px - c.x, pz - c.z) < 0.36) return false;
        for (const bm of lockedBadges) if (Math.hypot(px - bm.x, pz - bm.z) < 0.34) return false;
        return true;
      };
      for (let i = 0; i < revTrails.length; i++) {
        const tr = trails[i];
        if (!tr || tr.pts.length < 2) {
          revTrailEdges[i].update([], 0.048, 0.013);
          revTrails[i].update([], 0.033, 0.015);
          continue;
        }
        const isRed = tr.team === 'red';
        revTrailEdges[i].mesh.material.color.setHex(isRed ? 0x260908 : 0x291a03);
        revTrailEdges[i].update(tr.pts, tr.isShooter ? 0.053 : 0.048, 0.013 + i * 0.0002);
        revTrails[i].mesh.material.color.setHex(isRed ? 0xf0564a : 0xf6c648);
        revTrails[i].mesh.material.opacity = tr.isShooter ? 0.94 : 0.9;
        const info = revTrails[i].update(tr.pts, tr.isShooter ? 0.038 : 0.033, 0.0145 + i * 0.0002);
        pointCounts.push({ id: tr.id, count: info.count, endZ: info.endZ });
        if (tr.isShooter) {
          shooterPts = tr.pts;
          shooterTrail = tr;
        } else {
          struckTrails.push(tr);
        }
      }
      // Allocate arrows to struck opponent/other trails FIRST so a long shooter never steals every slot
      for (const tr of struckTrails) {
        const isRed = tr.team === 'red';
        let distAcc = 0.25;
        let placed = 0;
        for (let j = 1; j < tr.pts.length && chevIdx < revChevrons.length && placed < 12; j++) {
          const a = tr.pts[j - 1];
          const b = tr.pts[j];
          const seg = Math.hypot(b.x - a.x, b.z - a.z);
          distAcc += seg;
          if (distAcc >= 0.62 && seg > 1e-3 && clearOfEntities(b.x, b.z)) {
            const ch = revChevrons[chevIdx++];
            ch.visible = true;
            ch.position.set(b.x, 0.019, b.z);
            ch.rotation.y = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI;
            ch.material.color.setHex(isRed ? 0xffd2cc : 0xfff0b2);
            distAcc = 0;
            placed += 1;
          }
        }
        chevronsByTrail[tr.id] = placed;
      }
      if (shooterTrail) {
        const isRed = shooterTrail.team === 'red';
        let distAcc = 0.25;
        let placed = 0;
        for (let j = shooterTrail.pts.length - 1; j >= 1 && chevIdx < revChevrons.length && placed < 14; j--) {
          const a = shooterTrail.pts[j - 1];
          const b = shooterTrail.pts[j];
          const seg = Math.hypot(b.x - a.x, b.z - a.z);
          distAcc += seg;
          if (distAcc >= 0.72 && seg > 1e-3 && clearOfEntities(b.x, b.z)) {
            const ch = revChevrons[chevIdx++];
            ch.visible = true;
            ch.position.set(b.x, 0.019, b.z);
            ch.rotation.y = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI;
            ch.material.color.setHex(isRed ? 0xffd2cc : 0xfff0b2);
            distAcc = 0;
            placed += 1;
          }
        }
        chevronsByTrail[shooterTrail.id] = placed;
      }
      // Render EVERY contiguous swept shooter run separately (never bridges across unswept gaps)
      const sweepRuns = [];
      let curRun = [];
      for (const p of shooterPts) {
        if (p.sweeping) curRun.push(p);
        else { if (curRun.length >= 2) sweepRuns.push(curRun); curRun = []; }
      }
      if (curRun.length >= 2) sweepRuns.push(curRun);
      const swInfo = revSweepTrail.updateSegments(sweepRuns, 0.044, 0.016);
      if (rs.anchorStone) {
        revAnchor.visible = true;
        revAnchor.position.set(rs.anchorStone.x, 0.019, rs.anchorStone.z);
      } else {
        revAnchor.visible = false;
      }
      const rest = rs.validNoContactRest || null;
      if (rest) {
        revRestSpoke.update([{ x: 0, z: SHEET.TEE_Z }, { x: rest.x, z: rest.z }], 0.022, 0.02);
      } else {
        revRestSpoke.update([], 0.022, 0.02);
      }
      const vis = rs.visibleContacts || [];
      const markerList = rs.visibleContactMarkers || [];
      const visIdx = [];
      const markerPositions = [];
      for (let i = 0; i < revMarkers.length; i++) {
        const slot = revMarkers[i];
        const c = vis[i];
        if (!c) {
          slot.ring.visible = false;
          slot.badge.visible = false;
          continue;
        }
        visIdx.push(c.index);
        slot.ring.visible = true;
        slot.ring.position.set(c.x, 0.02, c.z);
        const locked = markerList.find((m) => m.index === c.index) || null;
        if (locked && !locked.omitted && Number.isFinite(locked.x) && Number.isFinite(locked.z)) {
          slot.badge.visible = true;
          slot.badge.position.set(locked.x, 0.025, locked.z);
          markerPositions.push({
            index: c.index,
            ring: { x: c.x, z: c.z },
            badge: { x: locked.x, z: locked.z },
            omitted: false,
          });
        } else {
          slot.badge.visible = false;
          markerPositions.push({
            index: c.index,
            ring: { x: c.x, z: c.z },
            badge: null,
            omitted: true,
          });
        }
      }
      revStats = {
        visible: true,
        trailCount: pointCounts.length,
        trailPointCounts: pointCounts,
        visibleMarkerIndices: visIdx,
        markerPositions,
        restSpokeVisible: Boolean(rest && revRestSpoke.mesh.visible),
        restSpokeTarget: rest ? { x: rest.x, z: rest.z, distMeters: rest.distMeters, step: rest.step } : null,
        anchorStoneId: rs.anchorStone ? rs.anchorStone.id : null,
        chevronCount: chevIdx,
        chevronsByTrail,
        sweepSegmentCount: swInfo.drawnSegmentCount,
        sweepPointCount: swInfo.count,
        sweepIndexCount: swInfo.indexCount,
        sweepRanges: swInfo.drawnRanges,
      };
    },
    getReviewOverlayStats: () => ({
      visible: revStats.visible,
      trailCount: revStats.trailCount,
      trailPointCounts: revStats.trailPointCounts.map((x) => ({ ...x })),
      visibleMarkerIndices: [...revStats.visibleMarkerIndices],
      markerPositions: revStats.markerPositions.map((m) => ({
        index: m.index,
        ring: { ...m.ring },
        badge: m.badge ? { ...m.badge } : null,
        omitted: m.omitted,
      })),
      restSpokeVisible: revStats.restSpokeVisible,
      restSpokeTarget: revStats.restSpokeTarget ? { ...revStats.restSpokeTarget } : null,
      anchorStoneId: revStats.anchorStoneId,
      chevronCount: revStats.chevronCount,
      chevronsByTrail: { ...revStats.chevronsByTrail },
      sweepSegmentCount: revStats.sweepSegmentCount,
      sweepPointCount: revStats.sweepPointCount,
      sweepIndexCount: revStats.sweepIndexCount,
      sweepRanges: revStats.sweepRanges.map((r) => ({ ...r })),
    }),
  };
}
