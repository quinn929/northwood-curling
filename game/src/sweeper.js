// Frosted-ice brush trail overlay texture (chevron broom strokes & smooth unswept sheen),
// crystalline ice-mist shards, and expanding collision shockwave ring.

import * as THREE from 'three';
import { SHEET } from './config.js';

export function createSweeperEffects(scene) {
  const root = new THREE.Group();
  scene.add(root);
  const minZ = SHEET.BACKBOARD_Z;
  const spanZ = SHEET.RELEASE_Z + 0.8 - minZ;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 1536;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const trail = new THREE.Mesh(
    new THREE.PlaneGeometry(SHEET.WIDTH, spanZ),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  trail.rotation.x = -Math.PI / 2;
  trail.position.set(0, 0.0025, minZ + spanZ * 0.5);
  trail.renderOrder = 14;
  root.add(trail);

  const pGeo = new THREE.OctahedronGeometry(0.02, 0);
  const parts = [];
  for (let i = 0; i < 64; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xf4fcff, transparent: true, opacity: 0, depthWrite: false });
    const mesh = new THREE.Mesh(pGeo, mat);
    mesh.visible = false;
    root.add(mesh);
    parts.push({ mesh, mat, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, life: 0, maxLife: 0.4 });
  }

  const mkWave = (r0, col) => {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(r0, 1, 48),
      new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false })
    );
    m.rotation.x = -Math.PI / 2;
    m.visible = false;
    m.renderOrder = 16;
    root.add(m);
    return m;
  };
  const shockRing = mkWave(0.78, 0xffe08a);
  const shockInner = mkWave(0.84, 0xe6f8ff);

  let shockLife = 0;
  let lastPt = null;
  let lastSweeping = null;
  let tick = 0;
  let cursor = 0;
  const w2c = (x, z) => ({
    cx: ((x + SHEET.HALF_W) / SHEET.WIDTH) * 512,
    cy: ((z - minZ) / spanZ) * 1536,
  });

  function drawSeg(a, b, sweeping) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const dx = b.cx - a.cx;
    const dy = b.cy - a.cy;
    const len = Math.max(0.5, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;
    const stroke = (style, w) => {
      ctx.strokeStyle = style;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(a.cx, a.cy);
      ctx.lineTo(b.cx, b.cy);
      ctx.stroke();
    };
    if (sweeping) {
      stroke('rgba(8,52,72,0.48)', 35);
      stroke('rgba(46,192,255,0.79)', 30);
      stroke('rgba(248,254,255,0.88)', 10.5);
      tick++;
      const n = Math.max(1, Math.round(len / 5.0));
      for (let s = 0; s < n; s++) {
        const f = s / n;
        const px = a.cx + dx * f;
        const py = a.cy + dy * f;
        const k = tick * 7 + s;
        const sp = 13 + (k % 5) * 2.2;
        const sl = 7.0;
        // Crisp cross-hatched bristle X-strokes clearly distinct from smooth persistent lanes
        ctx.strokeStyle = k % 2 ? 'rgba(116,220,255,0.84)' : 'rgba(248,254,255,0.94)';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(px - nx * sp + (dx / len) * sl, py - ny * sp + (dy / len) * sl);
        ctx.lineTo(px + nx * sp - (dx / len) * sl, py + ny * sp - (dy / len) * sl);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(218,248,255,0.6)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(px - nx * sp - (dx / len) * sl, py - ny * sp - (dy / len) * sl);
        ctx.lineTo(px + nx * sp + (dx / len) * sl, py + ny * sp + (dy / len) * sl);
        ctx.stroke();
        if (k % 3 === 0) {
          const sd = k % 6 ? -1 : 1;
          ctx.fillStyle = 'rgba(236,251,255,0.86)';
          ctx.beginPath();
          ctx.arc(px + nx * sd * (16 + (k % 7)), py + ny * sd * (16 + (k % 7)), 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      stroke('rgba(120,178,212,0.28)', 8.5);
      stroke('rgba(255,255,255,0.45)', 3.5);
    }
    ctx.restore();
  }

  function spawn(x, y, z, vx, vy, vz, col = 0xf2fbff, life = 0.42, sc = 1) {
    const p = parts[cursor];
    cursor = (cursor + 1) % parts.length;
    p.mesh.position.set(x, y, z);
    p.mesh.scale.set(sc * 1.4, sc * 0.7, sc * 0.9);
    Object.assign(p, { vx, vy, vz, rx: (vx + vz) * 4, ry: (vy - vx) * 5, life, maxLife: life });
    p.mat.color.setHex(col);
    p.mat.opacity = 0.92;
    p.mesh.visible = true;
  }

  return {
    recordMotion(st, sweeping) {
      if (!st?.active) {
        lastPt = null;
        lastSweeping = null;
        return;
      }
      const spd = Math.hypot(st.vx, st.vz);
      if (spd < 0.08) return;
      if (sweeping && Math.random() < 0.55) {
        const ux = st.vx / spd;
        const uz = st.vz / spd;
        const px = -uz;
        const pz = ux;
        const sd = Math.random() < 0.5 ? -1 : 1;
        spawn(
          st.x + ux * 0.42 + px * sd * Math.random() * 0.16,
          0.03,
          st.z + uz * 0.42 + pz * sd * Math.random() * 0.16,
          px * sd * (0.3 + Math.random() * 0.55),
          0.35 + Math.random() * 0.35,
          pz * sd * (0.3 + Math.random() * 0.55),
          0xf2fbff,
          0.34,
          0.72
        );
      }
      const pt = w2c(st.x, st.z);
      if (!lastPt || (lastSweeping !== null && sweeping !== lastSweeping)) {
        // Break stroke across sweep transitions so disconnected brush marks are never joined.
        lastPt = pt;
        lastSweeping = sweeping;
        return;
      }
      if (Math.hypot(pt.cx - lastPt.cx, pt.cy - lastPt.cy) > 1.2) {
        drawSeg(lastPt, pt, sweeping);
        tex.needsUpdate = true;
        lastPt = pt;
        lastSweeping = sweeping;
      }
    },
    paintStaticTrail(pts) {
      if (!pts || pts.length < 2) return;
      tick = 0;
      for (let i = 1; i < pts.length; i++) {
        const a = w2c(pts[i - 1].x, pts[i - 1].z);
        const b = w2c(pts[i].x, pts[i].z);
        drawSeg(a, b, pts[i].sweeping);
        lastPt = b;
      }
      tex.needsUpdate = true;
    },
    paintStoneTrail(pts, color = 'rgba(242,198,86,0.58)', width = 7.5) {
      if (!pts || pts.length < 2) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      const p0 = w2c(pts[0].x, pts[0].z);
      ctx.moveTo(p0.cx, p0.cy);
      for (let i = 1; i < pts.length; i++) {
        const pi = w2c(pts[i].x, pts[i].z);
        ctx.lineTo(pi.cx, pi.cy);
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,250,235,0.6)';
      ctx.lineWidth = width * 0.36;
      ctx.stroke();
      ctx.restore();
      tex.needsUpdate = true;
    },
    emitSweepMist(st, count = 14) {
      if (!st) return;
      const spd = Math.max(0.1, Math.hypot(st.vx, st.vz));
      const ux = st.vx / spd;
      const uz = st.vz / spd;
      const px = -uz;
      const pz = ux;
      for (let i = 0; i < count; i++) {
        const f = i / Math.max(1, count - 1);
        const sd = i % 2 ? -1 : 1;
        spawn(
          st.x + ux * (0.28 + f * 0.36) + px * sd * (0.08 + (i % 4) * 0.06),
          0.04 + (i % 3) * 0.03,
          st.z + uz * (0.28 + f * 0.36) + pz * sd * (0.08 + (i % 4) * 0.06),
          px * sd * (0.45 + (i % 3) * 0.25),
          0.55 + (i % 3) * 0.28,
          pz * sd * (0.45 + (i % 3) * 0.25),
          i % 3 ? 0xffffff : 0xb4ecff,
          0.38,
          0.72 + (i % 3) * 0.22
        );
      }
    },
    emitImpactBurst(x, z, intensity = 1) {
      const n = Math.min(28, Math.max(10, Math.round(intensity * 13)));
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2 + (i % 3) * 0.19;
        const spd = 1.15 + (i % 4) * 0.52;
        spawn(
          x,
          0.08,
          z,
          Math.cos(ang) * spd,
          0.95 + (i % 3) * 0.42,
          Math.sin(ang) * spd,
          i % 3 === 0 ? 0xffd76a : i % 2 ? 0xffffff : 0x62d9ff,
          0.46,
          0.85 + (i % 3) * 0.25
        );
      }
      shockRing.position.set(x, 0.016, z);
      shockRing.scale.setScalar(0.18);
      shockRing.material.opacity = 0.92;
      shockRing.visible = true;
      shockInner.position.set(x, 0.018, z);
      shockInner.scale.setScalar(0.12);
      shockInner.material.opacity = 0.95;
      shockInner.visible = true;
      shockLife = 0.42;
    },
    updateParticles(dt) {
      for (const p of parts) {
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.mesh.visible = false;
          p.mat.opacity = 0;
          continue;
        }
        p.vy -= 2.8 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y = Math.max(0.01, p.mesh.position.y + p.vy * dt);
        p.mesh.position.z += p.vz * dt;
        p.mesh.rotation.x += p.rx * dt;
        p.mesh.rotation.y += p.ry * dt;
        p.mat.opacity = (p.life / p.maxLife) * 0.92;
      }
      if (shockLife > 0) {
        shockLife -= dt;
        if (shockLife <= 0) {
          shockRing.visible = false;
          shockInner.visible = false;
          shockRing.material.opacity = 0;
          shockInner.material.opacity = 0;
        } else {
          const k = 1 - shockLife / 0.42;
          shockRing.scale.setScalar(0.2 + k * 0.92);
          shockRing.material.opacity = (1 - k) * 0.9;
          shockInner.scale.setScalar(0.14 + k * 0.62);
          shockInner.material.opacity = (1 - k) * 0.88;
        }
      }
    },
    resetTrail() {
      ctx.clearRect(0, 0, 512, 1536);
      tex.needsUpdate = true;
      lastPt = null;
      lastSweeping = null;
      tick = 0;
      shockLife = 0;
      shockRing.visible = false;
      shockInner.visible = false;
      for (const p of parts) {
        p.life = 0;
        p.mat.opacity = 0;
        p.mesh.visible = false;
      }
    },
    beginNewShot() {
      ctx.clearRect(0, 0, 512, 1536);
      tex.needsUpdate = true;
      lastPt = null;
      lastSweeping = null;
      tick = 0;
      shockLife = 0;
      shockRing.visible = false;
      shockInner.visible = false;
    },
    setVisible(v) {
      root.visible = Boolean(v);
    },
  };
}
