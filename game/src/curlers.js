// Stylized 3D Nordic curling athletes with shoulder-pivoted arms, gloved hands on broom,
// stone-clearance avoidance so sweepers never obscure guards, and calling Skip behind the House.

import * as THREE from 'three';
import { createSoftShadowTexture } from './textures.js';

const mkMat = (color, roughness = 0.65, metalness = 0.05) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

function addAt(parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, cast = false) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  if (cast) m.castShadow = true;
  parent.add(m);
  return m;
}

function buildCurlerMesh(team, shadowTex, isSkip = false) {
  const isRed = team === 'red';
  const m = {
    sw: mkMat(isRed ? 0xc22f27 : 0xd99b1e, 0.62),
    st: mkMat(0xf4ecda, 0.68),
    pa: mkMat(isRed ? 0x1e2833 : 0x202c2a, 0.72),
    bt: mkMat(0x161a1d, 0.55, 0.12),
    gl: mkMat(0x1d2329, 0.6),
    sk: mkMat(0xe6be9e, 0.56),
    bn: mkMat(isRed ? 0x99201b : 0xb37912, 0.72),
    sh: mkMat(isRed ? 0xc93b32 : 0xe3a82b, 0.32, 0.22),
    fe: mkMat(0xd9b55c, 0.25, 0.85),
    hd: mkMat(0x1a2127, 0.75),
    pd: mkMat(isRed ? 0xf2cd57 : 0x4cc7f0, 0.65),
  };

  const root = new THREE.Group();
  const shd = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.6),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
  );
  shd.rotation.x = -Math.PI / 2;
  shd.position.y = 0.003;
  root.add(shd);

  const body = new THREE.Group();
  root.add(body);
  const legGeo = new THREE.CapsuleGeometry(0.068, 0.42, 6, 10);
  const bootGeo = new THREE.BoxGeometry(0.11, 0.075, 0.22);
  for (const [lx, lz] of [[-0.095, -0.04], [0.095, 0.08]]) {
    addAt(root, bootGeo, m.bt, lx, 0.038, lz + 0.03, 0, 0, 0, true);
    addAt(body, legGeo, m.pa, lx, 0.34, lz, lz < 0 ? 0.14 : -0.14, 0, 0, true);
  }
  const torso = addAt(body, new THREE.CapsuleGeometry(0.165, 0.28, 6, 12), m.sw, 0, 0.84, 0, 0, 0, 0, true);
  torso.scale.set(1.06, 1, 0.78);
  const stripe = addAt(body, new THREE.CylinderGeometry(0.17, 0.174, 0.09, 14), m.st, 0, 0.9, 0);
  stripe.scale.set(1.04, 1, 0.78);
  addAt(body, new THREE.CylinderGeometry(0.088, 0.11, 0.07, 12), m.st, 0, 1.07, 0.01);
  addAt(body, new THREE.SphereGeometry(0.118, 14, 12), m.sk, 0, 1.21, 0.02, 0, 0, 0, true);
  addAt(body, new THREE.SphereGeometry(0.125, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), m.bn, 0, 1.225, 0.015);
  addAt(body, new THREE.TorusGeometry(0.118, 0.022, 8, 16), m.st, 0, 1.24, 0.018, Math.PI / 2 - 0.1);
  addAt(body, new THREE.SphereGeometry(0.036, 8, 8), m.st, 0, 1.365, 0);

  // Connected shoulder-pivoted arms with rounded shoulder caps & gloved hands
  const armGeo = new THREE.CapsuleGeometry(0.048, 0.3, 5, 8);
  const capGeo = new THREE.SphereGeometry(0.06, 8, 8);
  const gloveGeo = new THREE.SphereGeometry(0.052, 8, 8);
  function makeArm(side, rx, rz) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.185, 0.99, 0.01);
    pivot.rotation.set(rx, 0, rz);
    addAt(pivot, capGeo, m.sw, 0, 0, 0, 0, 0, 0, true);
    addAt(pivot, armGeo, m.sw, 0, -0.175, 0, 0, 0, 0, true);
    addAt(pivot, gloveGeo, m.gl, 0, -0.355, 0, 0, 0, 0, true);
    body.add(pivot);
    return pivot;
  }

  if (isSkip) {
    // Left arm extended gently pointing down the ice, right hand gripping upright club broom
    makeArm(-1, -0.92, -0.18);
    makeArm(1, -0.58, 0.18);
  } else {
    makeArm(-1, -1.08, 0.22);
    makeArm(1, -0.98, -0.24);
  }

  const broom = new THREE.Group();
  addAt(broom, new THREE.BoxGeometry(0.3, 0.044, 0.095), m.hd, 0, 0.028, 0, 0, 0, 0, true);
  addAt(broom, new THREE.BoxGeometry(0.31, 0.022, 0.1), m.pd, 0, 0.011, 0);
  addAt(broom, new THREE.CylinderGeometry(0.024, 0.026, 0.06, 10), m.fe, 0, 0.065, 0);
  addAt(broom, new THREE.CylinderGeometry(0.017, 0.019, 1.18, 10), m.sh, 0, 0.62, -0.06, -0.1, 0, 0, true);
  if (isSkip) {
    // Planted firmly beneath Skip's gloved right hand
    broom.position.set(0.25, 0, 0.27);
    broom.rotation.set(0.05, 0, -0.08);
    root.add(broom);
  }
  return { root, body, broom };
}

function resolveClearPosition(baseX, baseZ, sideSign, px, pz, ux, uz, stoneId, allStones) {
  let sx = baseX;
  let sz = baseZ;
  if (!allStones) return { x: sx, z: sz };
  for (let pass = 0; pass < 4; pass++) {
    for (const o of allStones) {
      if (!o.active || o.id === stoneId) continue;
      const d = Math.hypot(sx - o.x, sz - o.z);
      // Generous 0.86 m clearance keeps sweepers cleanly behind/beside guards (zero occlusion of p1)
      if (d < 0.86) {
        const push = 0.92 - d;
        sx += px * sideSign * push * 0.72 + ux * push * 0.55;
        sz += pz * sideSign * push * 0.72 + uz * push * 0.55;
      }
    }
  }
  return { x: sx, z: sz };
}

export function createCurlersRig(scene) {
  const shadowTex = createSoftShadowTexture();
  const group = new THREE.Group();
  scene.add(group);
  const sets = {};
  for (const tid of ['red', 'gold']) {
    const s = {
      left: buildCurlerMesh(tid, shadowTex, false),
      right: buildCurlerMesh(tid, shadowTex, false),
      skip: buildCurlerMesh(tid, shadowTex, true),
    };
    for (const k of ['left', 'right']) {
      s[k].root.visible = false;
      s[k].broom.visible = false;
      group.add(s[k].root, s[k].broom);
    }
    s.skip.root.visible = false;
    group.add(s.skip.root);
    sets[tid] = s;
  }

  let sweepPhase = 0;

  function hideSweepers() {
    for (const tid of ['red', 'gold']) {
      sets[tid].left.root.visible = false;
      sets[tid].right.root.visible = false;
      sets[tid].left.broom.visible = false;
      sets[tid].right.broom.visible = false;
    }
  }

  function poseSweepersAt(stone, team, phase, allStones = null) {
    hideSweepers();
    if (!stone || !stone.active) return;
    const spd = Math.max(0.1, Math.hypot(stone.vx, stone.vz));
    const ux = stone.vx / spd;
    const uz = stone.vz / spd;
    const px = -uz;
    const pz = ux;
    const osc = Math.sin(phase) * 0.1;
    const activeSet = sets[team === 'gold' ? 'gold' : 'red'];
    // Left (far side) and Right (near side): clear guard stones generously without hiding shooter or p1
    const cfgs = [
      { key: 'left', side: -1, ahead: 0.42, lat: 0.62, bAhead: 0.38, bLat: -0.09 + osc },
      { key: 'right', side: 1, ahead: 0.56, lat: 0.72, bAhead: 0.52, bLat: 0.1 - osc },
    ];
    for (const c of cfgs) {
      const m = activeSet[c.key];
      const rawX = stone.x + ux * c.ahead + px * (c.side * c.lat);
      const rawZ = stone.z + uz * c.ahead + pz * (c.side * c.lat);
      const pos = resolveClearPosition(rawX, rawZ, c.side, px, pz, ux, uz, stone.id, allStones);
      const bx = stone.x + ux * c.bAhead + px * c.bLat;
      const bz = stone.z + uz * c.bAhead + pz * c.bLat;
      m.root.visible = true;
      m.root.position.set(pos.x, 0, pos.z);
      m.root.rotation.y = Math.atan2(bx - pos.x, bz - pos.z);
      m.body.rotation.x = 0.24 + Math.abs(osc) * 0.2;
      m.broom.visible = true;
      m.broom.position.set(bx, 0, bz);
      m.broom.rotation.y = Math.atan2(pos.x - bx, pos.z - bz);
      m.broom.rotation.x = -0.22;
    }
  }

  function updateSweepers(stone, sweeping, team, dt, allStones = null) {
    if (!sweeping || !stone || !stone.active || Math.hypot(stone.vx, stone.vz) < 0.08) {
      hideSweepers();
      return;
    }
    sweepPhase += dt * 18;
    poseSweepersAt(stone, team, sweepPhase, allStones);
  }

  function updateSkip(visible, team, aimX = 0, phase = 'aim') {
    for (const tid of ['red', 'gold']) sets[tid].skip.root.visible = false;
    if (!visible) return;
    const sk = sets[team === 'gold' ? 'gold' : 'red'].skip;
    sk.root.visible = true;
    const sx = Math.max(-1.55, Math.min(1.55, aimX * 0.62));
    const sz = phase === 'aim' ? -2.35 : -2.48;
    sk.root.position.set(sx, 0, sz);
    sk.root.rotation.y = Math.atan2(-sx * 0.15, 1);
    sk.body.rotation.x = phase === 'aim' ? 0.16 : 0.04;
  }

  return { updateSweepers, poseSweepersAt, hideSweepers, updateSkip };
}
