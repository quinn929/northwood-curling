// Procedural Canvas textures: club PMREM reflection env, pebbled frost ice, granite speckle,
// cedar planks, woven Nordic runner carpet, lounge windows, AO shadows, stencils, and club crest.

import * as THREE from 'three';
import { createRng } from './rng.js';

function makeCanvas(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return { canvas: c, ctx: c.getContext('2d') };
}
function finishTex(canvas, rx = 1, ry = 1, srgb = true) {
  const t = new THREE.CanvasTexture(canvas);
  if (rx > 1 || ry > 1) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); }
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createClubEnvTexture() {
  const { canvas, ctx } = makeCanvas(512, 256);
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  [[0,'#1e1610'],[0.26,'#3a2617'],[0.46,'#22332d'],[0.54,'#8db5cf'],[0.75,'#cde2f0'],[1,'#9cb9cd']].forEach(([p, c]) => bg.addColorStop(p, c));
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = 'rgba(205,232,255,0.85)';
  for (let i = 0; i < 4; i++) ctx.fillRect(28 + i * 124, 54, 72, 16);
  for (let i = 0; i < 6; i++) {
    const cx = 42 + i * 84, g = ctx.createRadialGradient(cx, 34, 4, cx, 34, 34);
    g.addColorStop(0, 'rgba(255,242,204,1)'); g.addColorStop(0.45, 'rgba(255,200,118,0.65)'); g.addColorStop(1, 'rgba(255,175,80,0)');
    ctx.fillStyle = g; ctx.fillRect(cx - 36, 0, 72, 68);
  }
  for (let i = 0; i < 8; i++) {
    const cx = 24 + i * 64, g = ctx.createRadialGradient(cx, 116, 2, cx, 116, 22);
    g.addColorStop(0, 'rgba(255,222,150,0.95)'); g.addColorStop(1, 'rgba(255,168,76,0)');
    ctx.fillStyle = g; ctx.fillRect(cx - 24, 92, 48, 48);
  }
  const tex = finishTex(canvas); tex.mapping = THREE.EquirectangularReflectionMapping; return tex;
}

export function createSoftShadowTexture() {
  const { canvas, ctx } = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
  g.addColorStop(0, 'rgba(8,22,34,0.56)'); g.addColorStop(0.55, 'rgba(10,26,40,0.28)'); g.addColorStop(0.82, 'rgba(12,30,44,0.08)'); g.addColorStop(1, 'rgba(12,30,44,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  return finishTex(canvas, 1, 1, false);
}

export function createWarmGlowTexture() {
  const { canvas, ctx } = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,214,132,0.52)'); g.addColorStop(0.45, 'rgba(255,178,86,0.22)'); g.addColorStop(1, 'rgba(255,150,60,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  return finishTex(canvas);
}

export function createIcePebbleTexture(seed = 101) {
  const rng = createRng(seed), { canvas, ctx } = makeCanvas(512, 512);
  const g = ctx.createLinearGradient(0, 0, 512, 0);
  [[0,'#bdd8ea'],[0.09,'#d5e9f5'],[0.24,'#e6f2fa'],[0.5,'#f2f9fd'],[0.76,'#e6f2fa'],[0.91,'#d5e9f5'],[1,'#bdd8ea']].forEach(([p, c]) => g.addColorStop(p, c));
  ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 82; i++) { ctx.fillStyle = i % 2 ? 'rgba(148,190,218,0.18)' : 'rgba(255,255,255,0.22)'; ctx.fillRect(rng.range(0, 512), 0, rng.range(2.5, 13), 512); }
  for (let i = 0; i < 4200; i++) { ctx.fillStyle = i % 3 ? 'rgba(142,185,214,0.34)' : 'rgba(255,255,255,0.52)'; ctx.beginPath(); ctx.arc(rng.range(0, 512), rng.range(0, 512), rng.range(0.6, 2.1), 0, Math.PI * 2); ctx.fill(); }
  return finishTex(canvas, 2, 9);
}

export function createIceBumpTexture(seed = 202) {
  const rng = createRng(seed), { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#7e7e7e'; ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) { const v = rng.int(100, 232); ctx.fillStyle = `rgb(${v},${v},${v})`; ctx.beginPath(); ctx.arc(rng.range(0, 256), rng.range(0, 256), rng.range(0.7, 2.0), 0, Math.PI * 2); ctx.fill(); }
  return finishTex(canvas, 4, 16, false);
}

export function createCedarWoodTexture(seed = 303) {
  const rng = createRng(seed), { canvas, ctx } = makeCanvas(512, 256);
  for (let p = 0; p < 4; p++) {
    const y0 = p * 64, t = rng.int(-16, 16);
    ctx.fillStyle = `rgb(${118 + t},${70 + Math.round(t * 0.6)},${36 + Math.round(t * 0.4)})`;
    ctx.fillRect(0, y0, 512, 64);
    for (let g = 0; g < 40; g++) {
      const gy = y0 + rng.range(2, 62);
      ctx.strokeStyle = g % 2 ? 'rgba(182,122,72,0.19)' : 'rgba(38,18,7,0.24)';
      ctx.lineWidth = rng.range(0.9, 2.4);
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.bezierCurveTo(170, gy + rng.range(-3, 3), 340, gy + rng.range(-3, 3), 512, gy); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(26,12,5,0.55)'; ctx.fillRect(0, y0 + 62, 512, 2);
  }
  return finishTex(canvas, 3, 1);
}

export function createRunnerCarpetTexture(seed = 505) {
  const rng = createRng(seed), { canvas, ctx } = makeCanvas(128, 512);
  ctx.fillStyle = '#183b2e'; ctx.fillRect(0, 0, 128, 512);
  ctx.fillStyle = '#6f231e'; ctx.fillRect(26, 0, 76, 512);
  ctx.fillStyle = '#d0a74e'; ctx.fillRect(8, 0, 5, 512); ctx.fillRect(115, 0, 5, 512);
  ctx.fillStyle = 'rgba(212,175,89,0.35)'; ctx.fillRect(22, 0, 2, 512); ctx.fillRect(104, 0, 2, 512);
  ctx.strokeStyle = 'rgba(232,198,120,0.32)'; ctx.lineWidth = 2;
  for (let y = 32; y < 512; y += 64) { ctx.beginPath(); ctx.moveTo(64, y - 20); ctx.lineTo(86, y); ctx.lineTo(64, y + 20); ctx.lineTo(42, y); ctx.closePath(); ctx.stroke(); }
  for (let i = 0; i < 600; i++) { ctx.fillStyle = i % 2 ? 'rgba(255,240,210,0.05)' : 'rgba(0,0,0,0.08)'; ctx.fillRect(rng.range(0, 128), rng.range(0, 512), 2, 2); }
  return finishTex(canvas, 1, 5);
}

export function createLoungeWindowTexture() {
  const { canvas, ctx } = makeCanvas(256, 160);
  const g = ctx.createLinearGradient(0, 0, 0, 160);
  g.addColorStop(0, '#ffd994'); g.addColorStop(0.55, '#e89d47'); g.addColorStop(1, '#9c5624');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 160);
  for (const lx of [68, 188]) {
    const bg = ctx.createRadialGradient(lx, 44, 4, lx, 44, 46);
    bg.addColorStop(0, 'rgba(255,252,232,0.95)'); bg.addColorStop(1, 'rgba(255,190,85,0)');
    ctx.fillStyle = bg; ctx.fillRect(lx - 48, 0, 96, 92);
  }
  ctx.fillStyle = 'rgba(48,26,14,0.55)'; ctx.fillRect(0, 118, 256, 42);
  for (const sx of [52, 128, 204]) { ctx.beginPath(); ctx.arc(sx, 112, 13, 0, Math.PI * 2); ctx.fill(); }
  ctx.strokeStyle = '#3c2112'; ctx.lineWidth = 14; ctx.strokeRect(0, 0, 256, 160);
  ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(128, 0); ctx.lineTo(128, 160); ctx.moveTo(0, 82); ctx.lineTo(256, 82); ctx.stroke();
  return finishTex(canvas);
}

export function createGraniteTexture(seed = 404) {
  const rng = createRng(seed), { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#6c747b'; ctx.fillRect(0, 0, 256, 256);
  const sh = ['#3a4046', '#555d65', '#8e969e', '#b6bec6', '#2e3338', '#9c9589', '#cfd5da'];
  for (let i = 0; i < 6500; i++) { ctx.fillStyle = rng.pick(sh); ctx.beginPath(); ctx.arc(rng.range(0, 256), rng.range(0, 256), rng.range(0.55, 2.3), 0, Math.PI * 2); ctx.fill(); }
  ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 1.2;
  for (let y = 16; y < 256; y += 22) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke(); }
  return finishTex(canvas, 1, 1);
}

export function createIceStencilTexture(label, color = 'rgba(130,36,32,0.52)') {
  const { canvas, ctx } = makeCanvas(256, 64);
  ctx.fillStyle = color; ctx.font = 'bold 34px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 34); return finishTex(canvas);
}

export function createSheetCrestTexture() {
  const { canvas, ctx } = makeCanvas(512, 512), cx = 256, cy = 256;
  ctx.strokeStyle = 'rgba(24,78,140,0.30)'; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(cx, cy, 198, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(180,48,42,0.25)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx, cy, 174, 0, Math.PI * 2); ctx.stroke();
  ctx.save(); ctx.translate(cx, cy); ctx.strokeStyle = 'rgba(24,78,140,0.30)'; ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3); ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(0, -135); ctx.lineTo(0, 135); ctx.stroke();
    ctx.lineWidth = 5; for (const d of [65, 102]) { ctx.beginPath(); ctx.moveTo(-22, -d - 18); ctx.lineTo(0, -d); ctx.lineTo(22, -d - 18); ctx.stroke(); }
  }
  ctx.restore();
  ctx.fillStyle = 'rgba(20,51,40,0.38)'; ctx.font = 'bold 34px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('NORTHWOOD', cx, cy - 134); ctx.fillText('SHEET B', cx, cy + 162);
  return finishTex(canvas);
}

export function createBannerTexture(title, subtitle, bg = '#123126', accent = '#e0bb63') {
  const { canvas, ctx } = makeCanvas(640, 172);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 640, 172);
  const v = ctx.createRadialGradient(320, 86, 40, 320, 86, 360);
  v.addColorStop(0, 'rgba(255,225,150,0.10)'); v.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, 640, 172);
  ctx.strokeStyle = accent; ctx.lineWidth = 8; ctx.strokeRect(10, 10, 620, 152);
  ctx.lineWidth = 2; ctx.strokeRect(20, 20, 600, 132);
  for (const ex of [64, 576]) {
    ctx.strokeStyle = accent; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(ex - 16, 104); ctx.lineTo(ex + 16, 68); ctx.moveTo(ex + 16, 104); ctx.lineTo(ex - 16, 68); ctx.stroke();
    ctx.fillStyle = '#cf3e35'; ctx.beginPath(); ctx.arc(ex, 86, 8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = accent; ctx.font = 'bold 40px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.fillText(title, 320, 78);
  ctx.fillStyle = '#f5ecd4'; ctx.font = 'bold 22px "Trebuchet MS", sans-serif'; ctx.fillText(subtitle, 320, 122);
  return finishTex(canvas);
}
