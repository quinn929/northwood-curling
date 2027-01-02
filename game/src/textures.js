// Procedural Canvas textures: club PMREM reflection env, pebbled frost ice with directional
// grain & fine skate scratches, charcoal granite speckle, cedar planks, oxblood/pine runner
// carpet, lounge windows, strong contact AO shadows, stencils, and 1924 Northwood insignia.

import * as THREE from 'three';
import { createRng } from './rng.js';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { canvas: c, ctx: c.getContext('2d') };
}

function finishTex(canvas, rx = 1, ry = 1, srgb = true) {
  const t = new THREE.CanvasTexture(canvas);
  if (rx > 1 || ry > 1) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
  }
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function drawClubShield(ctx, cx, cy, s, stroke = '#d8b460', pine = '#1a4a38', fill = '#0f281f') {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(0, -48);
  ctx.lineTo(38, -32);
  ctx.lineTo(34, 10);
  ctx.quadraticCurveTo(28, 34, 0, 48);
  ctx.quadraticCurveTo(-28, 34, -34, 10);
  ctx.lineTo(-38, -32);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 5;
  ctx.stroke();

  // Crossed curling brooms
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-22, 22);
  ctx.lineTo(22, -24);
  ctx.moveTo(22, 22);
  ctx.lineTo(-22, -24);
  ctx.stroke();

  // Twin Nordic pines flanking a central granite rock
  ctx.fillStyle = pine;
  for (const sx of [-18, 18]) {
    ctx.beginPath();
    ctx.moveTo(sx, -24);
    ctx.lineTo(sx - 9, -6);
    ctx.lineTo(sx - 4, -6);
    ctx.lineTo(sx - 11, 8);
    ctx.lineTo(sx + 11, 8);
    ctx.lineTo(sx + 4, -6);
    ctx.lineTo(sx + 9, -6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#242b31';
  ctx.strokeStyle = '#ece6d6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 12, 13, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#c41e1d';
  ctx.beginPath();
  ctx.roundRect(-7, 2, 14, 5, 2);
  ctx.fill();
  ctx.restore();
}

export function createClubEnvTexture() {
  const { canvas, ctx } = makeCanvas(512, 256);
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  [
    [0, '#16110c'],
    [0.24, '#2f1e12'],
    [0.45, '#192922'],
    [0.54, '#6d98b6'],
    [0.75, '#a8c7dc'],
    [1, '#7a9ab0'],
  ].forEach(([p, c]) => bg.addColorStop(p, c));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  // Restrained cool overhead skylight strips for shaped speculars without handle blowout
  ctx.fillStyle = 'rgba(178,214,242,0.58)';
  for (let i = 0; i < 4; i++) ctx.fillRect(32 + i * 124, 52, 64, 12);
  for (let i = 0; i < 6; i++) {
    const cx = 42 + i * 84;
    const g = ctx.createRadialGradient(cx, 34, 3, cx, 34, 28);
    g.addColorStop(0, 'rgba(255,228,176,0.78)');
    g.addColorStop(0.5, 'rgba(242,186,104,0.34)');
    g.addColorStop(1, 'rgba(240,165,75,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - 32, 0, 64, 62);
  }
  for (let i = 0; i < 8; i++) {
    const cx = 24 + i * 64;
    const g = ctx.createRadialGradient(cx, 118, 2, cx, 118, 18);
    g.addColorStop(0, 'rgba(248,208,132,0.68)');
    g.addColorStop(1, 'rgba(245,162,72,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - 20, 96, 40, 40);
  }
  const tex = finishTex(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}

export function createSoftShadowTexture() {
  const { canvas, ctx } = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 12, 64, 64, 62);
  g.addColorStop(0, 'rgba(4,12,22,0.78)');
  g.addColorStop(0.46, 'rgba(6,16,28,0.44)');
  g.addColorStop(0.78, 'rgba(10,22,36,0.14)');
  g.addColorStop(1, 'rgba(10,22,36,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return finishTex(canvas, 1, 1, false);
}

export function createWarmGlowTexture() {
  const { canvas, ctx } = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,204,116,0.48)');
  g.addColorStop(0.45, 'rgba(255,164,72,0.2)');
  g.addColorStop(1, 'rgba(255,140,48,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return finishTex(canvas);
}

export function createIcePebbleTexture(seed = 101) {
  const rng = createRng(seed);
  const { canvas, ctx } = makeCanvas(512, 512);
  const g = ctx.createLinearGradient(0, 0, 512, 0);
  [
    [0, '#b5d2e6'],
    [0.08, '#cfe4f2'],
    [0.24, '#e3f0f9'],
    [0.5, '#f0f8fd'],
    [0.76, '#e3f0f9'],
    [0.92, '#cfe4f2'],
    [1, '#b5d2e6'],
  ].forEach(([p, c]) => g.addColorStop(p, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle directional ice grain along the sheet
  for (let i = 0; i < 110; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(128,176,210,0.16)' : 'rgba(255,255,255,0.24)';
    ctx.fillRect(rng.range(0, 512), 0, rng.range(1.5, 9), 512);
  }
  // Delicate longitudinal pebble-wear / skate scratches
  ctx.lineWidth = 0.85;
  for (let i = 0; i < 140; i++) {
    const x = rng.range(12, 500);
    const y0 = rng.range(0, 512);
    const dy = rng.range(28, 120);
    ctx.strokeStyle = i % 3 ? 'rgba(255,255,255,0.28)' : 'rgba(110,156,192,0.18)';
    ctx.beginPath();
    ctx.moveTo(x, y0);
    ctx.lineTo(x + rng.range(-2.2, 2.2), y0 + dy);
    ctx.stroke();
  }
  // Subtle board-edge frost & soft warm lounge window mullion wash (single baked texture)
  const fL = ctx.createLinearGradient(0, 0, 56, 0);
  fL.addColorStop(0, 'rgba(220,238,252,0.34)');
  fL.addColorStop(1, 'rgba(220,238,252,0)');
  ctx.fillStyle = fL;
  ctx.fillRect(0, 0, 56, 512);
  const fR = ctx.createLinearGradient(512, 0, 456, 0);
  fR.addColorStop(0, 'rgba(220,238,252,0.34)');
  fR.addColorStop(1, 'rgba(220,238,252,0)');
  ctx.fillStyle = fR;
  ctx.fillRect(456, 0, 56, 512);
  ctx.fillStyle = 'rgba(255,222,164,0.06)';
  for (const wx of [104, 344]) {
    ctx.fillRect(wx, 18, 28, 34);
    ctx.fillRect(wx + 34, 18, 28, 34);
  }
  // Fine frosted pebble stipple
  for (let i = 0; i < 4600; i++) {
    ctx.fillStyle = i % 3 ? 'rgba(130,175,208,0.28)' : 'rgba(255,255,255,0.48)';
    ctx.beginPath();
    ctx.arc(rng.range(0, 512), rng.range(0, 512), rng.range(0.55, 1.9), 0, Math.PI * 2);
    ctx.fill();
  }
  return finishTex(canvas, 2, 9);
}

export function createIceBumpTexture(seed = 202) {
  const rng = createRng(seed);
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#7e7e7e';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i++) {
    const v = rng.int(92, 238);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.beginPath();
    ctx.arc(rng.range(0, 256), rng.range(0, 256), rng.range(0.65, 1.95), 0, Math.PI * 2);
    ctx.fill();
  }
  return finishTex(canvas, 4, 16, false);
}

export function createCedarWoodTexture(seed = 303) {
  const rng = createRng(seed);
  const { canvas, ctx } = makeCanvas(512, 256);
  for (let p = 0; p < 4; p++) {
    const y0 = p * 64;
    const t = rng.int(-16, 16);
    ctx.fillStyle = `rgb(${112 + t},${65 + Math.round(t * 0.58)},${32 + Math.round(t * 0.36)})`;
    ctx.fillRect(0, y0, 512, 64);
    for (let g = 0; g < 44; g++) {
      const gy = y0 + rng.range(2, 62);
      ctx.strokeStyle = g % 2 ? 'rgba(176,114,62,0.18)' : 'rgba(32,14,5,0.28)';
      ctx.lineWidth = rng.range(0.9, 2.3);
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(170, gy + rng.range(-3, 3), 340, gy + rng.range(-3, 3), 512, gy);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(22,10,4,0.6)';
    ctx.fillRect(0, y0 + 62, 512, 2);
  }
  return finishTex(canvas, 3, 1);
}

export function createRunnerCarpetTexture(seed = 505) {
  const rng = createRng(seed);
  const { canvas, ctx } = makeCanvas(128, 512);
  ctx.fillStyle = '#123225';
  ctx.fillRect(0, 0, 128, 512);
  // Deep oxblood runner center
  ctx.fillStyle = '#5e1a17';
  ctx.fillRect(24, 0, 80, 512);
  // Aged brass double trim
  ctx.fillStyle = '#cfa54a';
  ctx.fillRect(7, 0, 5, 512);
  ctx.fillRect(116, 0, 5, 512);
  ctx.fillStyle = 'rgba(208,166,76,0.45)';
  ctx.fillRect(19, 0, 2, 512);
  ctx.fillRect(107, 0, 2, 512);
  ctx.strokeStyle = 'rgba(228,192,108,0.34)';
  ctx.lineWidth = 2;
  for (let y = 32; y < 512; y += 64) {
    ctx.beginPath();
    ctx.moveTo(64, y - 20);
    ctx.lineTo(86, y);
    ctx.lineTo(64, y + 20);
    ctx.lineTo(42, y);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = 'rgba(207,165,74,0.22)';
    ctx.beginPath();
    ctx.arc(64, y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(255,235,195,0.045)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(rng.range(0, 128), rng.range(0, 512), 2, 2);
  }
  return finishTex(canvas, 1, 5);
}

export function createLoungeWindowTexture() {
  const { canvas, ctx } = makeCanvas(256, 160);
  const g = ctx.createLinearGradient(0, 0, 0, 160);
  g.addColorStop(0, '#ffd994');
  g.addColorStop(0.55, '#e89d47');
  g.addColorStop(1, '#9c5624');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 160);
  for (const lx of [68, 188]) {
    const bg = ctx.createRadialGradient(lx, 44, 4, lx, 44, 46);
    bg.addColorStop(0, 'rgba(255,252,232,0.95)');
    bg.addColorStop(1, 'rgba(255,190,85,0)');
    ctx.fillStyle = bg;
    ctx.fillRect(lx - 48, 0, 96, 92);
  }
  ctx.fillStyle = 'rgba(48,26,14,0.55)';
  ctx.fillRect(0, 118, 256, 42);
  for (const sx of [52, 128, 204]) {
    ctx.beginPath();
    ctx.arc(sx, 112, 13, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#3c2112';
  ctx.lineWidth = 14;
  ctx.strokeRect(0, 0, 256, 160);
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 160);
  ctx.moveTo(0, 82);
  ctx.lineTo(256, 82);
  ctx.stroke();
  return finishTex(canvas);
}

export function createGraniteTexture(seed = 404) {
  const rng = createRng(seed);
  const { canvas, ctx } = makeCanvas(256, 256);
  // Deep charcoal/graphite granite so red & gold collars pop sharply at thumbnail scale
  ctx.fillStyle = '#2d3339';
  ctx.fillRect(0, 0, 256, 256);
  const sh = ['#171c20', '#24292f', '#394149', '#4f5963', '#6c7680', '#8d97a1', '#2c2926', '#565048'];
  for (let i = 0; i < 7200; i++) {
    ctx.fillStyle = rng.pick(sh);
    ctx.beginPath();
    ctx.arc(rng.range(0, 256), rng.range(0, 256), rng.range(0.55, 2.2), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(220,234,246,0.06)';
  ctx.lineWidth = 1.1;
  for (let y = 16; y < 256; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  return finishTex(canvas, 1, 1);
}

export function createIceStencilTexture(label, color = 'rgba(130,36,32,0.52)') {
  const { canvas, ctx } = makeCanvas(256, 64);
  ctx.fillStyle = color;
  ctx.font = 'bold 34px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 34);
  return finishTex(canvas);
}

export function createClubInsigniaTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(22,60,104,0.42)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.stroke();
  drawClubShield(ctx, 128, 120, 1.35, 'rgba(30,66,98,0.58)', 'rgba(18,62,48,0.52)', 'rgba(205,226,240,0.18)');
  ctx.fillStyle = 'rgba(20,48,42,0.58)';
  ctx.font = 'bold 26px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('1924', 128, 214);
  return finishTex(canvas);
}

export function createSheetCrestTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  const cx = 256;
  const cy = 256;
  ctx.strokeStyle = 'rgba(20,66,118,0.22)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, 198, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(166,28,28,0.18)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 174, 0, Math.PI * 2);
  ctx.stroke();
  drawClubShield(ctx, cx, cy, 1.9, 'rgba(20,66,118,0.26)', 'rgba(18,58,44,0.24)', null);
  ctx.fillStyle = 'rgba(18,46,38,0.28)';
  ctx.font = 'bold 30px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NORTHWOOD', cx, cy - 126);
  ctx.fillText('SHEET B · 1924', cx, cy + 156);
  return finishTex(canvas);
}

export function createHouseCraftTexture() {
  const { canvas, ctx } = makeCanvas(1024, 1024);
  const cx = 512;
  const cy = 512;
  const rOuter = 504;
  ctx.clearRect(0, 0, 1024, 1024);

  // Restrained alternating rim ticks just inside the existing 12-ft blue edge (no extra ring)
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const sin = Math.sin(a);
    const cos = Math.cos(a);
    // Keep tee and centerline intersections uncluttered
    if (Math.abs(sin) < 0.06 || Math.abs(cos) < 0.06) continue;
    const r0 = i % 2 === 0 ? rOuter * 0.946 : rOuter * 0.962;
    const r1 = rOuter * 0.99;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(222,242,254,0.26)' : 'rgba(222,242,254,0.16)';
    ctx.lineWidth = i % 2 === 0 ? 4.5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(cx + cos * r0, cy + sin * r0);
    ctx.lineTo(cx + cos * r1, cy + sin * r1);
    ctx.stroke();
  }

  // Subtle curved painted typography seated strictly inside the blue band, clear of tee & button
  function drawArcText(text, radius, centerAngle, spread, flip = false) {
    ctx.save();
    ctx.font = 'bold 46px "Trebuchet MS", sans-serif';
    ctx.fillStyle = 'rgba(224,242,254,0.19)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const n = text.length;
    for (let i = 0; i < n; i++) {
      const f = n === 1 ? 0 : (i / (n - 1) - 0.5) * 2;
      const a = centerAngle + f * spread;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
      ctx.rotate(flip ? a - Math.PI / 2 : a + Math.PI / 2);
      ctx.fillText(text[i], 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }
  drawArcText('NORTHWOOD', rOuter * 0.825, -Math.PI / 2, 0.44, false);
  drawArcText('1924', rOuter * 0.825, Math.PI / 2, -0.21, true);
  return finishTex(canvas);
}

export function createBannerTexture(title, subtitle, bg = '#102c22', accent = '#d9b35b') {
  const { canvas, ctx } = makeCanvas(640, 172);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 640, 172);
  const v = ctx.createRadialGradient(320, 86, 40, 320, 86, 360);
  v.addColorStop(0, 'rgba(255,222,148,0.09)');
  v.addColorStop(1, 'rgba(0,0,0,0.38)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, 640, 172);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 620, 152);
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, 600, 132);
  drawClubShield(ctx, 68, 86, 0.85, accent, '#2a6f54', '#0b1e17');
  drawClubShield(ctx, 572, 86, 0.85, accent, '#2a6f54', '#0b1e17');
  ctx.fillStyle = accent;
  ctx.font = 'bold 40px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 320, 78);
  ctx.fillStyle = '#f5ecd4';
  ctx.font = 'bold 22px "Trebuchet MS", sans-serif';
  ctx.fillText(subtitle, 320, 122);
  return finishTex(canvas);
}
