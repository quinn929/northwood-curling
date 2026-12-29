// Twin animated brooms, live ice brush-trail overlay texture, and crisp ice/collision particles.

import * as THREE from 'three';
import { SHEET } from './config.js';

function createBroomMesh(handleColor = 0xd9483b) {
  const group = new THREE.Group();

  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.29, 0.045, 0.095),
    new THREE.MeshStandardMaterial({ color: 0x1e252b, roughness: 0.72 })
  );
  head.position.y = 0.025;
  head.castShadow = true;
  group.add(head);

  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.022, 0.1),
    new THREE.MeshStandardMaterial({ color: 0xf0c954, roughness: 0.65 })
  );
  pad.position.y = 0.011;
  group.add(pad);

  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.018, 1.18, 10),
    new THREE.MeshStandardMaterial({ color: handleColor, roughness: 0.42, metalness: 0.12 })
  );
  shaft.position.set(0, 0.56, 0.24);
  shaft.rotation.x = 0.42;
  shaft.castShadow = true;
  group.add(shaft);

  return group;
}

export function createSweeperEffects(scene) {
  const root = new THREE.Group();
  scene.add(root);

  // Brush-trail overlay canvas covering the playable sheet
  const minZ = SHEET.BACKBOARD_Z;
  const maxZ = SHEET.RELEASE_Z + 0.8;
  const spanZ = maxZ - minZ;

  const trailCanvas = document.createElement('canvas');
  trailCanvas.width = 512;
  trailCanvas.height = 1536;
  const ctx = trailCanvas.getContext('2d');

  const trailTex = new THREE.CanvasTexture(trailCanvas);
  trailTex.colorSpace = THREE.SRGBColorSpace;
  trailTex.anisotropy = 4;

  const trailMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(SHEET.WIDTH, spanZ),
    new THREE.MeshBasicMaterial({
      map: trailTex,
      transparent: true,
      depthWrite: false,
    })
  );
  trailMesh.rotation.x = -Math.PI / 2;
  trailMesh.position.set(0, 0.0025, (minZ + maxZ) * 0.5);
  root.add(trailMesh);

  // Twin brooms positioned in front of an actively swept stone
  const broomLeft = createBroomMesh(0xc9332b);
  const broomRight = createBroomMesh(0xe0a326);
  broomLeft.visible = false;
  broomRight.visible = false;
  root.add(broomLeft);
  root.add(broomRight);

  // Lightweight particle pool for swept ice mist and granite hit sparks
  const particles = [];
  const pGeo = new THREE.SphereGeometry(0.036, 6, 6);
  for (let i = 0; i < 48; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(pGeo, mat);
    mesh.visible = false;
    root.add(mesh);
    particles.push({ mesh, mat, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.4 });
  }

  let sweepPhase = 0;
  let lastTrailPt = null;
  let brushTick = 0;
  let particleCursor = 0;

  function worldToCanvas(x, z) {
    const u = (x + SHEET.HALF_W) / SHEET.WIDTH;
    const v = (z - minZ) / spanZ;
    return {
      cx: u * trailCanvas.width,
      cy: v * trailCanvas.height,
    };
  }

  function spawnParticle(x, y, z, vx, vy, vz, colorHex = 0xeaf7ff, maxLife = 0.45) {
    const p = particles[particleCursor];
    particleCursor = (particleCursor + 1) % particles.length;
    p.mesh.position.set(x, y, z);
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.mat.color.setHex(colorHex);
    p.mat.opacity = 0.9;
    p.mesh.scale.setScalar(1);
    p.mesh.visible = true;
  }

  function emitImpactBurst(x, z, intensity = 1) {
    const count = Math.min(24, Math.max(8, Math.round(intensity * 12)));
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (i % 3) * 0.2;
      const spd = 1.05 + (i % 4) * 0.55;
      spawnParticle(
        x,
        0.07,
        z,
        Math.cos(ang) * spd,
        0.85 + (i % 3) * 0.4,
        Math.sin(ang) * spd,
        i % 3 === 0 ? 0xffd15c : i % 2 === 0 ? 0x3ec5ff : 0xffffff,
        0.48
      );
    }
  }

  function recordMotion(stone, sweeping, dt) {
    if (!stone || !stone.active) {
      broomLeft.visible = false;
      broomRight.visible = false;
      lastTrailPt = null;
      return;
    }

    const speed = Math.hypot(stone.vx, stone.vz);
    if (speed < 0.08) {
      broomLeft.visible = false;
      broomRight.visible = false;
      return;
    }

    const ux = stone.vx / speed;
    const uz = stone.vz / speed;
    const px = -uz;
    const pz = ux;

    // Position and scrub-animate brooms ahead of the sliding stone
    if (sweeping) {
      sweepPhase += dt * 22;
      const osc = Math.sin(sweepPhase) * 0.14;
      const ahead = 0.42;

      broomLeft.visible = true;
      broomRight.visible = true;
      broomLeft.position.set(
        stone.x + ux * ahead + px * (-0.17 + osc),
        0,
        stone.z + uz * ahead + pz * (-0.17 + osc)
      );
      broomRight.position.set(
        stone.x + ux * (ahead + 0.14) + px * (0.17 - osc),
        0,
        stone.z + uz * (ahead + 0.14) + pz * (0.17 - osc)
      );
      const yaw = Math.atan2(ux, uz);
      broomLeft.rotation.y = yaw + 0.18;
      broomRight.rotation.y = yaw - 0.18;

      if (Math.random() < 0.65) {
        spawnParticle(
          stone.x + ux * ahead + px * osc,
          0.03,
          stone.z + uz * ahead + pz * osc,
          px * (Math.random() - 0.5) * 0.8,
          0.35 + Math.random() * 0.35,
          pz * (Math.random() - 0.5) * 0.8,
          0xf2fbff,
          0.35
        );
      }
    } else {
      broomLeft.visible = false;
      broomRight.visible = false;
    }

    // Paint frost trail onto ice canvas
    const pt = worldToCanvas(stone.x, stone.z);
    if (lastTrailPt) {
      const distPx = Math.hypot(pt.cx - lastTrailPt.cx, pt.cy - lastTrailPt.cy);
      if (distPx > 1.2) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (sweeping) {
          // Outer ice-blue polished glow
          ctx.strokeStyle = 'rgba(72, 182, 245, 0.58)';
          ctx.lineWidth = 28;
          ctx.beginPath();
          ctx.moveTo(lastTrailPt.cx, lastTrailPt.cy);
          ctx.lineTo(pt.cx, pt.cy);
          ctx.stroke();

          // Bright frost-cleared core ribbon
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.86)';
          ctx.lineWidth = 13;
          ctx.beginPath();
          ctx.moveTo(lastTrailPt.cx, lastTrailPt.cy);
          ctx.lineTo(pt.cx, pt.cy);
          ctx.stroke();

          // Rhythmic perpendicular brush bristle scrub marks
          brushTick++;
          if (brushTick % 2 === 0) {
            const dx = pt.cx - lastTrailPt.cx;
            const dy = pt.cy - lastTrailPt.cy;
            const len = Math.max(1, Math.hypot(dx, dy));
            const nx = -dy / len;
            const ny = dx / len;
            ctx.strokeStyle = 'rgba(218, 246, 255, 0.92)';
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.moveTo(pt.cx - nx * 16, pt.cy - ny * 16);
            ctx.lineTo(pt.cx + nx * 16, pt.cy + ny * 16);
            ctx.stroke();
          }
        } else {
          // Subtle natural stone slide track
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
          ctx.lineWidth = 9;
          ctx.beginPath();
          ctx.moveTo(lastTrailPt.cx, lastTrailPt.cy);
          ctx.lineTo(pt.cx, pt.cy);
          ctx.stroke();
        }
        ctx.restore();
        trailTex.needsUpdate = true;
        lastTrailPt = pt;
      }
    } else {
      lastTrailPt = pt;
    }
  }

  function paintStaticTrail(points) {
    if (!points || points.length < 2) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < points.length; i++) {
      const a = worldToCanvas(points[i - 1].x, points[i - 1].z);
      const b = worldToCanvas(points[i].x, points[i].z);
      if (points[i].sweeping) {
        ctx.strokeStyle = 'rgba(72, 182, 245, 0.62)';
        ctx.lineWidth = 28;
        ctx.beginPath();
        ctx.moveTo(a.cx, a.cy);
        ctx.lineTo(b.cx, b.cy);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
        ctx.lineWidth = 13;
        ctx.beginPath();
        ctx.moveTo(a.cx, a.cy);
        ctx.lineTo(b.cx, b.cy);
        ctx.stroke();

        if (i % 2 === 0) {
          const dx = b.cx - a.cx;
          const dy = b.cy - a.cy;
          const len = Math.max(1, Math.hypot(dx, dy));
          const nx = -dy / len;
          const ny = dx / len;
          ctx.strokeStyle = 'rgba(218, 246, 255, 0.94)';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(b.cx - nx * 16, b.cy - ny * 16);
          ctx.lineTo(b.cx + nx * 16, b.cy + ny * 16);
          ctx.stroke();
        }
      } else {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(a.cx, a.cy);
        ctx.lineTo(b.cx, b.cy);
        ctx.stroke();
      }
    }
    ctx.restore();
    trailTex.needsUpdate = true;
  }

  function showBroomsAt(stone, phase = 0.5) {
    if (!stone) return;
    const speed = Math.max(0.1, Math.hypot(stone.vx, stone.vz));
    const ux = stone.vx / speed;
    const uz = stone.vz / speed;
    const px = -uz;
    const pz = ux;
    const osc = Math.sin(phase) * 0.14;
    const ahead = 0.44;
    broomLeft.visible = true;
    broomRight.visible = true;
    broomLeft.position.set(
      stone.x + ux * ahead + px * (-0.17 + osc),
      0,
      stone.z + uz * ahead + pz * (-0.17 + osc)
    );
    broomRight.position.set(
      stone.x + ux * (ahead + 0.14) + px * (0.17 - osc),
      0,
      stone.z + uz * (ahead + 0.14) + pz * (0.17 - osc)
    );
    const yaw = Math.atan2(ux, uz);
    broomLeft.rotation.y = yaw + 0.18;
    broomRight.rotation.y = yaw - 0.18;
  }

  function updateParticles(dt) {
    for (const p of particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vy -= 2.8 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.01, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      const t = p.life / p.maxLife;
      p.mat.opacity = t * 0.9;
      p.mesh.scale.setScalar(0.5 + 0.7 * t);
    }
  }

  function resetTrail() {
    ctx.clearRect(0, 0, trailCanvas.width, trailCanvas.height);
    trailTex.needsUpdate = true;
    lastTrailPt = null;
    broomLeft.visible = false;
    broomRight.visible = false;
  }

  function beginNewShot() {
    // Fade previous trails slightly so the newest brush trail stands out cleanly
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, trailCanvas.width, trailCanvas.height);
    ctx.restore();
    trailTex.needsUpdate = true;
    lastTrailPt = null;
    broomLeft.visible = false;
    broomRight.visible = false;
  }

  return {
    recordMotion,
    paintStaticTrail,
    showBroomsAt,
    emitImpactBurst,
    updateParticles,
    resetTrail,
    beginNewShot,
  };
}
