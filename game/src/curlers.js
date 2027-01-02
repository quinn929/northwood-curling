// Stylized 3D Nordic curling athletes: physically grounded two-hand broom grips on the
// exact finite shaft segment (parent-local quaternion conversion), articulated round-joint
// arms, high-contrast ferrule & pale grip band, and bounded sheet-safe / stone-safe stances.

import * as THREE from 'three';
import { SHEET, STONE } from './config.js';
import { createSoftShadowTexture } from './textures.js';

const SHAFT_LEN = 1.125;
const FERRULE_Y = 0.075;
const UP = new THREE.Vector3(0, 1, 0);
const MINUS_Y = new THREE.Vector3(0, -1, 0);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smoothstep01 = (t) => {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
};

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

function distPointToSeg2D(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-9) return Math.hypot(px - ax, pz - az);
  const t = clamp(((px - ax) * vx + (pz - az) * vz) / lenSq, 0, 1);
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

function buildCurlerMesh(team, shadowTex, isSkip = false) {
  const isRed = team === 'red';
  const m = {
    sw: mkMat(isRed ? 0xb5241e : 0xcf9114, 0.72),
    band: mkMat(isRed ? 0x153528 : 0x1a302c, 0.76),
    st: mkMat(0xf1e8d4, 0.74),
    pa: mkMat(isRed ? 0x19222c : 0x1b2424, 0.78),
    bt: mkMat(0x14171a, 0.52, 0.14),
    slider: mkMat(0xc0cbd4, 0.25, 0.45),
    gl: mkMat(0x181e24, 0.65),
    sk: mkMat(0xe2b898, 0.58),
    bn: mkMat(isRed ? 0x8d1814 : 0xa56e0c, 0.78),
    sh: mkMat(isRed ? 0xc22f27 : 0xdca024, 0.28, 0.2),
    gripBand: mkMat(0xf4ecd8, 0.52, 0.04),
    fe: mkMat(0x1b2126, 0.78, 0.15),
    cap: mkMat(0x171d22, 0.72, 0.1),
    hd: mkMat(0x171e24, 0.78),
    pd: mkMat(isRed ? 0xf0ca54 : 0x4bc5ee, 0.68),
  };

  const root = new THREE.Group();
  const shd = new THREE.Mesh(
    new THREE.PlaneGeometry(0.76, 0.68),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
  );
  shd.rotation.x = -Math.PI / 2;
  shd.position.y = 0.003;
  shd.renderOrder = 11;
  root.add(shd);

  const body = new THREE.Group();
  root.add(body);
  const legGeo = new THREE.CapsuleGeometry(0.068, 0.42, 6, 10);
  const bootGeo = new THREE.BoxGeometry(0.11, 0.072, 0.225);
  const sliderGeo = new THREE.BoxGeometry(0.116, 0.014, 0.232);
  for (const [idx, [lx, lz]] of [[-0.095, -0.04], [0.095, 0.08]].entries()) {
    addAt(root, bootGeo, m.bt, lx, 0.04, lz + 0.03, 0, 0, 0, true);
    if (idx === 1) addAt(root, sliderGeo, m.slider, lx, 0.009, lz + 0.03);
    addAt(body, legGeo, m.pa, lx, 0.34, lz, lz < 0 ? 0.14 : -0.14, 0, 0, true);
  }

  const torso = addAt(body, new THREE.CapsuleGeometry(0.165, 0.28, 6, 12), m.sw, 0, 0.84, 0, 0, 0, 0, true);
  torso.scale.set(1.06, 1, 0.78);
  const chestBand = addAt(body, new THREE.CylinderGeometry(0.171, 0.174, 0.09, 14), m.st, 0, 0.9, 0);
  chestBand.scale.set(1.04, 1, 0.78);
  const pineTrim = addAt(body, new THREE.CylinderGeometry(0.172, 0.174, 0.032, 14), m.band, 0, 0.84, 0);
  pineTrim.scale.set(1.04, 1, 0.78);
  addAt(body, new THREE.CylinderGeometry(0.088, 0.11, 0.07, 12), m.st, 0, 1.07, 0.01);
  addAt(body, new THREE.SphereGeometry(0.118, 14, 12), m.sk, 0, 1.21, 0.02, 0, 0, 0, true);
  addAt(body, new THREE.SphereGeometry(0.125, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), m.bn, 0, 1.225, 0.015);
  addAt(body, new THREE.TorusGeometry(0.118, 0.024, 8, 16), m.st, 0, 1.24, 0.018, Math.PI / 2 - 0.1);
  addAt(body, new THREE.SphereGeometry(0.038, 8, 8), m.st, 0, 1.368, 0);

  // Articulated arms: unscaled round shoulder cap, unit-length sleeve along -Y, unscaled cuff & round glove
  const sleeveGeo = new THREE.CylinderGeometry(0.044, 0.038, 1.0, 10);
  sleeveGeo.translate(0, -0.5, 0);
  const capGeo = new THREE.SphereGeometry(0.058, 10, 8);
  const cuffGeo = new THREE.CylinderGeometry(0.043, 0.041, 0.04, 10);
  const gloveGeo = new THREE.SphereGeometry(0.052, 10, 8);
  const arms = [];

  function makeArm(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.185, 0.99, 0.01);
    addAt(pivot, capGeo, m.sw, 0, 0, 0, 0, 0, 0, true);
    const armMesh = new THREE.Mesh(sleeveGeo, m.sw);
    armMesh.castShadow = true;
    pivot.add(armMesh);
    const cuff = addAt(pivot, cuffGeo, m.st, 0, -0.31, 0);
    const glove = addAt(pivot, gloveGeo, m.gl, 0, -0.36, 0, 0, 0, 0, true);
    body.add(pivot);
    const arm = { pivot, armMesh, cuff, glove };
    arms.push(arm);
    return arm;
  }
  makeArm(-1);
  makeArm(1);

  // Fixed-length broom shaft (1.125 m) with dark grippy ferrule, pale club band, and butt cap
  const broom = new THREE.Group();
  addAt(broom, new THREE.BoxGeometry(0.3, 0.044, 0.095), m.hd, 0, 0.028, 0, 0, 0, 0, true);
  addAt(broom, new THREE.BoxGeometry(0.31, 0.022, 0.1), m.pd, 0, 0.011, 0);
  addAt(broom, new THREE.CylinderGeometry(0.025, 0.028, 0.068, 10), m.fe, 0, 0.068, 0);

  const shaftPivot = new THREE.Group();
  shaftPivot.position.set(0, FERRULE_Y, 0);
  const shaftGeo = new THREE.CylinderGeometry(0.017, 0.02, SHAFT_LEN, 10);
  shaftGeo.translate(0, SHAFT_LEN * 0.5, 0);
  const shaftMesh = new THREE.Mesh(shaftGeo, m.sh);
  shaftMesh.castShadow = true;
  shaftPivot.add(shaftMesh);
  addAt(shaftPivot, new THREE.CylinderGeometry(0.0205, 0.0212, 0.16, 10), m.gripBand, 0, 0.46, 0);
  addAt(shaftPivot, new THREE.SphereGeometry(0.021, 8, 8), m.cap, 0, SHAFT_LEN, 0);
  broom.add(shaftPivot);

  if (isSkip) {
    broom.position.set(0.24, 0, 0.25);
    root.add(broom);
  }
  return { root, body, broom, shaftPivot, arms };
}

function aimArmToWorld(arm, body, worldTarget, tmpLocal, tmpDir) {
  body.updateMatrixWorld(true);
  tmpLocal.copy(worldTarget);
  body.worldToLocal(tmpLocal);
  tmpDir.subVectors(tmpLocal, arm.pivot.position);
  const reach = Math.max(0.18, tmpDir.length());
  tmpDir.divideScalar(reach);
  arm.pivot.quaternion.setFromUnitVectors(MINUS_Y, tmpDir);
  arm.armMesh.scale.set(1, reach, 1);
  arm.cuff.position.set(0, -Math.max(0.1, reach - 0.055), 0);
  arm.glove.position.set(0, -reach, 0);
}

function poseArmLocal(arm, dx, dy, dz, tmpDir) {
  tmpDir.set(dx, dy, dz);
  const reach = Math.max(0.22, tmpDir.length());
  tmpDir.divideScalar(reach);
  arm.pivot.quaternion.setFromUnitVectors(MINUS_Y, tmpDir);
  arm.armMesh.scale.set(1, reach, 1);
  arm.cuff.position.set(0, -Math.max(0.1, reach - 0.055), 0);
  arm.glove.position.set(0, -reach, 0);
}

function isPadSafe(bx, bz, stones) {
  if (Math.abs(bx) > SHEET.HALF_W - 0.22) return false;
  if (bz < SHEET.BACK_Z - 0.25 || bz > SHEET.RELEASE_Z + 0.5) return false;
  for (const s of stones) {
    if (!s.active) continue;
    if (Math.hypot(bx - s.x, bz - s.z) < 0.34) return false;
  }
  return true;
}

function isStanceSafe(sx, sz, bx, bz, stones, otherBody) {
  if (Math.abs(sx) > SHEET.HALF_W - 0.3) return false;
  if (sz < SHEET.BACKBOARD_Z + 0.45 || sz > SHEET.RELEASE_Z + 0.6) return false;
  const padDist = Math.hypot(sx - bx, sz - bz);
  if (padDist < 0.56 || padDist > 0.84) return false;
  if (otherBody && Math.hypot(sx - otherBody.x, sz - otherBody.z) < 0.62) return false;
  for (const s of stones) {
    if (!s.active) continue;
    if (Math.hypot(sx - s.x, sz - s.z) < 0.52) return false;
    if (distPointToSeg2D(s.x, s.z, sx, sz, bx, bz) < STONE.RADIUS + 0.06) return false;
  }
  return true;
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
  // Stone-relative stance memory prevents cross-board teleports and cross-shot leakage.
  const prevRel = { left: null, right: null };
  const lastState = {
    left: { visible: false, sx: null, sz: null, bx: null, bz: null, relJump: null, hideReason: 'hidden' },
    right: { visible: false, sx: null, sz: null, bx: null, bz: null, relJump: null, hideReason: 'hidden' },
    skip: { visible: false, x: null, z: null },
  };
  const _ferruleW = new THREE.Vector3();
  const _gripW = new THREE.Vector3();
  const _axisW = new THREE.Vector3();
  const _axisLocal = new THREE.Vector3();
  const _qInv = new THREE.Quaternion();
  const _upperW = new THREE.Vector3();
  const _lowerW = new THREE.Vector3();
  const _tmpLocal = new THREE.Vector3();
  const _tmpDir = new THREE.Vector3();

  // Deterministic offset candidates for bounded pad & stance search
  const PAD_CANDIDATES = [
    [0, 0], [0.08, 0], [0.16, 0], [0, -0.14], [0, 0.14], [0.12, -0.18], [0.12, 0.18], [0.22, 0], [-0.05, 0],
  ];
  const STANCE_RADII = [0.68, 0.62, 0.74, 0.79];
  const STANCE_ANGLES = [0, 0.21, -0.21, 0.42, -0.42, 0.63, -0.63, 0.84, -0.84, 1.05, -1.05, 1.26, -1.26, 1.47, -1.47];

  function solvePadAndStance(stone, sideSign, baseAhead, baseBLat, ux, uz, px, pz, stones, prevRelVec, otherBody, otherPad) {
    const baseNomAngle = Math.atan2(pz * sideSign, px * sideSign);
    let firstLegalPadSeen = false;
    let overallBest = null;
    let overallBestScore = Infinity;

    for (const [dAhead, dLat] of PAD_CANDIDATES) {
      const bx = stone.x + ux * (baseAhead + dAhead) + px * (baseBLat + dLat);
      const bz = stone.z + uz * (baseAhead + dAhead) + pz * (baseBLat + dLat);
      if (!isPadSafe(bx, bz, stones)) continue;
      if (otherPad && Math.hypot(bx - otherPad.x, bz - otherPad.z) < 0.14) continue;
      const adjNomAngle = baseNomAngle - sideSign * 1.56 * smoothstep01((sideSign * bx - 1.10) / 0.86);
      const nomX = bx + Math.cos(adjNomAngle) * 0.68;
      const nomZ = bz + Math.sin(adjNomAngle) * 0.68;
      let padBest = null;
      let padBestScore = Infinity;

      for (const r of STANCE_RADII) {
        for (const da of STANCE_ANGLES) {
          const ang = adjNomAngle + da;
          const sx = bx + Math.cos(ang) * r;
          const sz = bz + Math.sin(ang) * r;
          if ((sx - stone.x) * ux + (sz - stone.z) * uz < 0.10) continue;
          if (!isStanceSafe(sx, sz, bx, bz, stones, otherBody)) continue;
          const prefErr = Math.abs(r - 0.68) * 1.4;
          const nomErr = Math.hypot(sx - nomX, sz - nomZ) * 0.55;
          const angErr = Math.abs(da) * 0.4;
          const relJump = prevRelVec ? Math.hypot((sx - stone.x) - prevRelVec.dx, (sz - stone.z) - prevRelVec.dz) : 0;
          const jumpPenalty = prevRelVec ? 2.8 * Math.max(0, relJump - 0.30) : 0;
          const score = prefErr + nomErr + angErr + relJump * 0.65 + Math.hypot(dAhead, dLat) * 0.8 + jumpPenalty;
          if (score < padBestScore) {
            padBestScore = score;
            padBest = { sx, sz, bx, bz, relJump };
          }
        }
      }
      if (!padBest) continue;
      if (!firstLegalPadSeen) {
        firstLegalPadSeen = true;
        if (!prevRelVec || padBest.relJump < 0.30) {
          return { sol: padBest, hideReason: 'ok', relJump: padBest.relJump };
        }
      }
      if (padBestScore < overallBestScore) {
        overallBestScore = padBestScore;
        overallBest = padBest;
      }
    }
    if (!overallBest) return { sol: null, hideReason: 'no_legal_pose', relJump: null };
    if (prevRelVec && overallBest.relJump > 0.48) {
      return { sol: null, hideReason: 'jump_exceeded', relJump: overallBest.relJump };
    }
    return { sol: overallBest, hideReason: 'ok', relJump: overallBest.relJump };
  }

  function hideSweepers() {
    prevRel.left = null;
    prevRel.right = null;
    lastState.left = { visible: false, sx: null, sz: null, bx: null, bz: null, relJump: null, hideReason: 'hidden' };
    lastState.right = { visible: false, sx: null, sz: null, bx: null, bz: null, relJump: null, hideReason: 'hidden' };
    for (const tid of ['red', 'gold']) {
      sets[tid].left.root.visible = false;
      sets[tid].right.root.visible = false;
      sets[tid].left.broom.visible = false;
      sets[tid].right.broom.visible = false;
    }
  }

  function poseSweepersAt(stone, team, phase, allStones = null) {
    for (const tid of ['red', 'gold']) {
      sets[tid].left.root.visible = false;
      sets[tid].right.root.visible = false;
      sets[tid].left.broom.visible = false;
      sets[tid].right.broom.visible = false;
    }
    if (!stone || !stone.active) {
      prevRel.left = null;
      prevRel.right = null;
      lastState.left = { visible: false, sx: null, sz: null, bx: null, bz: null, relJump: null, hideReason: 'inactive_stone' };
      lastState.right = { visible: false, sx: null, sz: null, bx: null, bz: null, relJump: null, hideReason: 'inactive_stone' };
      return;
    }
    const stones = allStones || [stone];
    const spd = Math.max(0.1, Math.hypot(stone.vx, stone.vz));
    const ux = stone.vx / spd;
    const uz = stone.vz / spd;
    const px = -uz;
    const pz = ux;
    const osc = Math.sin(phase) * 0.08;
    const activeSet = sets[team === 'gold' ? 'gold' : 'red'];
    const padYaw = Math.atan2(ux, uz);
    const cfgs = [
      { key: 'left', side: -1, ahead: 0.42, bLat: -0.09 + osc },
      { key: 'right', side: 1, ahead: 0.56, bLat: 0.1 - osc },
    ];
    let placedBody = null;
    let placedPad = null;
    for (const c of cfgs) {
      const m = activeSet[c.key];
      const res = solvePadAndStance(stone, c.side, c.ahead, c.bLat, ux, uz, px, pz, stones, prevRel[c.key], placedBody, placedPad);
      if (!res.sol) {
        // Safely withdraw affected sweeper & broom when trapped or continuous jump exceeds 0.48 m.
        prevRel[c.key] = null;
        lastState[c.key] = { visible: false, sx: null, sz: null, bx: null, bz: null, relJump: res.relJump, hideReason: res.hideReason };
        m.root.visible = false;
        m.broom.visible = false;
        continue;
      }
      const sol = res.sol;
      prevRel[c.key] = { dx: sol.sx - stone.x, dz: sol.sz - stone.z };
      lastState[c.key] = { visible: true, sx: sol.sx, sz: sol.sz, bx: sol.bx, bz: sol.bz, relJump: sol.relJump, hideReason: 'ok' };
      placedBody = { x: sol.sx, z: sol.sz };
      placedPad = { x: sol.bx, z: sol.bz };

      m.root.visible = true;
      m.root.position.set(sol.sx, 0, sol.sz);
      m.root.rotation.y = Math.atan2(sol.bx - sol.sx, sol.bz - sol.sz);
      m.body.rotation.x = 0.28 + Math.abs(osc) * 0.14;
      m.root.updateMatrixWorld(true);

      m.broom.visible = true;
      m.broom.position.set(sol.bx, 0, sol.bz);
      m.broom.rotation.set(0, padYaw, 0);
      m.broom.updateMatrixWorld(true);

      // Compute exact world axis from ferrule to natural two-hand grip target
      _ferruleW.set(0, FERRULE_Y, 0).applyMatrix4(m.broom.matrixWorld);
      _gripW.set(0.025, 0.72, 0.423).applyMatrix4(m.root.matrixWorld);
      _axisW.subVectors(_gripW, _ferruleW);
      const gripDist = _axisW.length();
      if (gripDist < 0.1) continue;
      _axisW.divideScalar(gripDist);

      // Convert world axis into broom parent-local coordinates before rotating shaftPivot
      m.broom.getWorldQuaternion(_qInv).invert();
      _axisLocal.copy(_axisW).applyQuaternion(_qInv).normalize();
      m.shaftPivot.quaternion.setFromUnitVectors(UP, _axisLocal);
      m.shaftPivot.scale.set(1, 1, 1);

      // Place BOTH staggered gloves strictly on the finite world shaft segment [0, SHAFT_LEN]
      const span = clamp(gripDist, 0.56, 0.9);
      const tUpper = clamp(span + 0.078, 0.24, SHAFT_LEN - 0.06);
      const tLower = clamp(span - 0.078, 0.14, SHAFT_LEN - 0.22);
      _upperW.copy(_ferruleW).addScaledVector(_axisW, tUpper);
      _lowerW.copy(_ferruleW).addScaledVector(_axisW, tLower);

      const upperArm = c.side < 0 ? m.arms[0] : m.arms[1];
      const lowerArm = c.side < 0 ? m.arms[1] : m.arms[0];
      aimArmToWorld(upperArm, m.body, _upperW, _tmpLocal, _tmpDir);
      aimArmToWorld(lowerArm, m.body, _lowerW, _tmpLocal, _tmpDir);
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
    if (!visible) {
      lastState.skip = { visible: false, x: null, z: null };
      return;
    }
    const sk = sets[team === 'gold' ? 'gold' : 'red'].skip;
    sk.root.visible = true;
    const sx = clamp(aimX * 0.62, -1.55, 1.55);
    const sz = phase === 'aim' ? -2.35 : -2.48;
    lastState.skip = { visible: true, x: sx, z: sz };
    sk.root.position.set(sx, 0, sz);
    sk.root.rotation.y = Math.atan2(-sx * 0.15, 1);
    sk.body.rotation.x = phase === 'aim' ? 0.14 : 0.04;
    sk.broom.position.set(0.24, 0, 0.25);
    sk.broom.rotation.set(0, 0, 0);
    sk.root.updateMatrixWorld(true);

    // Parent-local shaft alignment for Skip's planted broom + exact right-hand grip
    _ferruleW.set(0, FERRULE_Y, 0).applyMatrix4(sk.broom.matrixWorld);
    _gripW.set(0.24, 0.74, 0.3).applyMatrix4(sk.root.matrixWorld);
    _axisW.subVectors(_gripW, _ferruleW);
    const gripDist = _axisW.length();
    if (gripDist > 0.1) {
      _axisW.divideScalar(gripDist);
      sk.broom.getWorldQuaternion(_qInv).invert();
      _axisLocal.copy(_axisW).applyQuaternion(_qInv).normalize();
      sk.shaftPivot.quaternion.setFromUnitVectors(UP, _axisLocal);
      sk.shaftPivot.scale.set(1, 1, 1);
      const tHand = clamp(gripDist, 0.55, 0.92);
      _upperW.copy(_ferruleW).addScaledVector(_axisW, tHand);
      aimArmToWorld(sk.arms[1], sk.body, _upperW, _tmpLocal, _tmpDir);
    }
    // Natural calling left arm
    poseArmLocal(sk.arms[0], -0.14, -0.24, phase === 'aim' ? 0.26 : 0.14, _tmpDir);
  }

  function getVisiblePlayerPositions() {
    const out = [];
    if (lastState.left.visible && lastState.left.sx !== null && lastState.left.sz !== null) {
      out.push({ x: lastState.left.sx, z: lastState.left.sz });
    }
    if (lastState.right.visible && lastState.right.sx !== null && lastState.right.sz !== null) {
      out.push({ x: lastState.right.sx, z: lastState.right.sz });
    }
    if (lastState.skip.visible && lastState.skip.x !== null && lastState.skip.z !== null) {
      out.push({ x: lastState.skip.x, z: lastState.skip.z });
    }
    return out;
  }

  return {
    updateSweepers,
    poseSweepersAt,
    hideSweepers,
    updateSkip,
    getSweepersState: () => ({ left: { ...lastState.left }, right: { ...lastState.right } }),
    getVisiblePlayerPositions,
  };
}
