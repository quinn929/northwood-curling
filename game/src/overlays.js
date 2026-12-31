// Reusable WebGL overlay geometry with explicit renderOrder (no transparent z-fighting):
// aim lines, explicit-phase dashed ribbons w/ dark edge, deflection preview, and dual caliper.

import * as THREE from 'three';
import { SHEET, STONE } from './config.js';
import { evaluateHouseScore } from './rules.js';

const flatRing = (r0, r1, color, opacity = 0.96, seg = 36, order = 12) => {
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

function createRibbon(color, maxSeg, opacity = 0.92, order = 12) {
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
        return;
      }
      d.mesh.visible = true;
      const n = Math.min(pts.length, maxSeg + 1);
      for (let i = 0; i < n; i++) {
        const p0 = pts[Math.max(0, i - 1)];
        const p1 = pts[Math.min(n - 1, i + 1)];
        const dx = p1.x - p0.x;
        const dz = p1.z - p0.z;
        const l = Math.max(1e-5, Math.hypot(dx, dz));
        const nx = -dz / l;
        const nz = dx / l;
        const b = i * 6;
        d.pos[b] = pts[i].x - nx * hw;
        d.pos[b + 1] = y;
        d.pos[b + 2] = pts[i].z - nz * hw;
        d.pos[b + 3] = pts[i].x + nx * hw;
        d.pos[b + 4] = y;
        d.pos[b + 5] = pts[i].z + nz * hw;
      }
      d.attr.needsUpdate = true;
      d.geo.setDrawRange(0, (n - 1) * 6);
    },
  };
}

// Explicit binary dash/gap phase state prevents floating-point modulo stalls; renderOrder keeps fill crisp above border
function createDashRibbon(color, maxDashes = 480, borderColor = 0x0b1f27) {
  const edge = makeDynMesh(maxDashes * 4, maxDashes, borderColor, 0.85, 10);
  const fill = makeDynMesh(maxDashes * 4, maxDashes, color, 0.98, 11);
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
  const out = flatRing(r * 1.15, r * 1.38, border, 0.82, 36, 10);
  out.position.y = -0.001;
  g.add(out);
  g.add(flatRing(r * 0.85, r * 1.17, color, 0.98, 36, 12));
  const tMat = new THREE.MeshBasicMaterial({ color: 0xf4fcff, transparent: true, opacity: 0.96, depthWrite: false });
  const tGeo = new THREE.PlaneGeometry(0.018, 0.075);
  for (let i = 0; i < 4; i++) {
    const t = new THREE.Mesh(tGeo, tMat);
    const ang = (i * Math.PI) / 2;
    t.rotation.x = -Math.PI / 2;
    t.rotation.z = ang;
    t.renderOrder = 13;
    t.position.set(Math.sin(ang) * r * 1.24, 0.002, Math.cos(ang) * r * 1.24);
    g.add(t);
  }
  return g;
}

export function buildOverlayVisuals(scene) {
  const R = STONE.RADIUS;
  const aimGroup = new THREE.Group();
  scene.add(aimGroup);
  const skipTarget = new THREE.Group();
  const tr = flatRing(0.11, 0.16, 0xffd564, 0.96, 32, 12);
  tr.position.y = 0.012;
  skipTarget.add(tr);
  const bh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.08), new THREE.MeshStandardMaterial({ color: 0x1d252b, roughness: 0.7 }));
  bh.position.y = 0.025;
  const bp = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 1.05, 8), new THREE.MeshStandardMaterial({ color: 0xe6a632, roughness: 0.35 }));
  bp.position.set(0, 0.52, -0.05);
  bp.rotation.x = -0.12;
  skipTarget.add(bh, bp);
  aimGroup.add(skipTarget);

  const natRib = createRibbon(0xffbe3b, 600, 0.9, 10);
  const swRib = createRibbon(0x4be3ff, 600, 0.96, 11);
  const natStop = flatRing(R * 0.84, R * 1.15, 0xffbe3b, 0.94, 32, 12);
  natStop.position.y = 0.012;
  const swStop = makeFinishRing(0x4be3ff, R);
  swStop.position.y = 0.016;
  const aimDefDash = createDashRibbon(0xf5c342, 360, 0x3b2605);
  const aimDefStop = makeFinishRing(0xf5c342, R, 0x3b2605);
  aimDefStop.position.y = 0.016;
  aimGroup.add(natRib.mesh, swRib.mesh, natStop, swStop, aimDefDash.group, aimDefStop);

  const predGroup = new THREE.Group();
  predGroup.visible = false;
  scene.add(predGroup);
  const predDash = createDashRibbon(0x52e2ff, 480, 0x0b222c);
  const predStop = makeFinishRing(0x52e2ff, R);
  predStop.position.y = 0.018;
  const predDefDash = createDashRibbon(0xf5c342, 360, 0x3b2605);
  const predDefStop = makeFinishRing(0xf5c342, R, 0x3b2605);
  predDefStop.position.y = 0.018;
  predGroup.add(predDash.group, predStop, predDefDash.group, predDefStop);

  const shotRock = flatRing(R * 1.16, R * 1.46, 0xf6cf65, 0.92, 36, 9);
  shotRock.position.y = 0.01;
  shotRock.visible = false;
  scene.add(shotRock);

  const calGroup = new THREE.Group();
  calGroup.visible = false;
  scene.add(calGroup);
  const calRing = flatRing(0.945, 1.0, 0xf6cf55, 0.98, 84, 14);
  calRing.position.set(0, 0.016, SHEET.TEE_Z);
  const oppRing = flatRing(0.96, 1.0, 0xffdf80, 0.88, 84, 14);
  oppRing.position.set(0, 0.015, SHEET.TEE_Z);
  const spA = createRibbon(0xf05246, 4, 0.98, 15);
  const spB = createRibbon(0xffcc44, 4, 0.98, 15);
  const brA = flatRing(R * 1.16, R * 1.56, 0xf05246, 0.98, 36, 16);
  brA.position.y = 0.02;
  const brB = flatRing(R * 1.16, R * 1.56, 0xffcc44, 0.98, 36, 16);
  brB.position.y = 0.02;
  calGroup.add(calRing, oppRing, spA.mesh, spB.mesh, brA, brB);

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
    setAimPaths({ aimX, naturalPath, naturalEnd, sweptPath, sweptEnd, deflectedPath = null, visible }) {
      aimGroup.visible = visible;
      if (!visible) return;
      skipTarget.position.set(aimX, 0, SHEET.TEE_Z);
      natRib.update(naturalPath, 0.028, 0.012);
      swRib.update(sweptPath, 0.026, 0.015);
      natStop.visible = Boolean(naturalEnd?.active);
      if (natStop.visible) natStop.position.set(naturalEnd.x, 0.012, naturalEnd.z);
      swStop.visible = Boolean(sweptEnd?.active);
      if (swStop.visible) swStop.position.set(sweptEnd.x, 0.016, sweptEnd.z);
      setDef(aimDefDash, aimDefStop, deflectedPath);
    },
    setDeliveryPrediction(path, finalStone, visible, deflectedPath = null) {
      predGroup.visible = visible && Boolean((path && path.length >= 2) || (deflectedPath && deflectedPath.length >= 2));
      if (!predGroup.visible) return;
      predDash.update(path || [], 0.031, 0.016, 0.24, 0.15);
      predStop.visible = Boolean(finalStone?.active && path && path.length >= 2);
      if (predStop.visible) predStop.position.set(finalStone.x, 0.018, finalStone.z);
      setDef(predDefDash, predDefStop, deflectedPath);
    },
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
        return;
      }
      const h = evaluateHouseScore(stones);
      if (!h.ordered.length) {
        calGroup.visible = false;
        return;
      }
      calGroup.visible = true;
      const last = sum.boundaryPair
        ? sum.boundaryPair.lastCounting
        : h.ordered[Math.min(h.ordered.length - 1, Math.max(0, sum.points - 1))];
      const rA = Math.max(0.08, last.dist);
      calRing.scale.set(rA, rA, 1);
      if (sum.boundaryPair) {
        const bp = sum.boundaryPair;
        const rB = Math.max(0.08, bp.firstOpponent.dist);
        oppRing.visible = true;
        oppRing.scale.set(rB, rB, 1);
        const sA = bp.lastCounting.stone;
        const sB = bp.firstOpponent.stone;
        spA.update([{ x: 0, z: SHEET.TEE_Z }, { x: sA.x, z: sA.z }], 0.028, 0.018);
        spB.update([{ x: 0, z: SHEET.TEE_Z }, { x: sB.x, z: sB.z }], 0.028, 0.017);
        spA.mesh.material.color.setHex(sA.team === 'red' ? 0xf05246 : 0xffcc44);
        spB.mesh.material.color.setHex(sB.team === 'red' ? 0xf05246 : 0xffcc44);
        brA.visible = true;
        brB.visible = true;
        brA.position.set(sA.x, 0.02, sA.z);
        brB.position.set(sB.x, 0.02, sB.z);
        brA.material.color.setHex(sA.team === 'red' ? 0xf05246 : 0xffcc44);
        brB.material.color.setHex(sB.team === 'red' ? 0xf05246 : 0xffcc44);
      } else {
        oppRing.visible = false;
        spA.update([], 0.028, 0.018);
        spB.update([], 0.028, 0.017);
        brA.visible = false;
        brB.visible = false;
      }
    },
  };
}
