// Procedural Canvas textures: pebbled frost ice, granite speckle, cedar planks, and the Northwood snowflake emblem.

import * as THREE from 'three';
import { createRng } from './rng.js';

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

export function createIcePebbleTexture(seed = 101) {
  const rng = createRng(seed);
  const { canvas, ctx } = makeCanvas(512, 512);

  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, '#d5e7f2');
  grad.addColorStop(0.15, '#e8f3fa');
  grad.addColorStop(0.5, '#f1f8fc');
  grad.addColorStop(0.85, '#e8f3fa');
  grad.addColorStop(1, '#d5e7f2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle longitudinal zamboni / ice sheen streaks
  for (let i = 0; i < 65; i++) {
    const x = rng.range(0, 512);
    const w = rng.range(3, 14);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(176,207,227,0.14)';
    ctx.fillRect(x, 0, w, 512);
  }

  // Pebbled water-droplet frost texture
  for (let i = 0; i < 3200; i++) {
    const x = rng.range(0, 512);
    const y = rng.range(0, 512);
    const r = rng.range(0.7, 2.2);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.45)' : 'rgba(164,198,219,0.28)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 9);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createIceBumpTexture(seed = 202) {
  const rng = createRng(seed);
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2400; i++) {
    const x = rng.range(0, 256);
    const y = rng.range(0, 256);
    const r = rng.range(0.8, 2.1);
    const v = rng.int(110, 210);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 16);
  return tex;
}

export function createCedarWoodTexture(seed = 303) {
  const rng = createRng(seed);
  const { canvas, ctx } = makeCanvas(512, 256);
  ctx.fillStyle = '#734525';
  ctx.fillRect(0, 0, 512, 256);

  const plankHeight = 64;
  for (let p = 0; p < 4; p++) {
    const y0 = p * plankHeight;
    const tone = rng.int(-14, 14);
    ctx.fillStyle = `rgb(${115 + tone}, ${69 + Math.round(tone * 0.6)}, ${37 + Math.round(tone * 0.4)})`;
    ctx.fillRect(0, y0, 512, plankHeight);

    for (let g = 0; g < 36; g++) {
      const gy = y0 + rng.range(2, plankHeight - 2);
      ctx.strokeStyle = g % 2 === 0 ? 'rgba(42,20,8,0.22)' : 'rgba(168,112,68,0.16)';
      ctx.lineWidth = rng.range(1, 2.6);
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(170, gy + rng.range(-3, 3), 340, gy + rng.range(-3, 3), 512, gy);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(28,14,6,0.48)';
    ctx.fillRect(0, y0 + plankHeight - 2, 512, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGraniteTexture(seed = 404) {
  const rng = createRng(seed);
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#6d757c';
  ctx.fillRect(0, 0, 256, 256);

  const shades = ['#484f56', '#8a9299', '#adb5bc', '#373d42', '#959086'];
  for (let i = 0; i < 4200; i++) {
    const x = rng.range(0, 256);
    const y = rng.range(0, 256);
    const r = rng.range(0.7, 2.6);
    ctx.fillStyle = rng.pick(shades);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSheetCrestTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  ctx.clearRect(0, 0, 512, 512);

  const cx = 256;
  const cy = 256;

  // Translucent club medallion frozen under the center ice
  ctx.strokeStyle = 'rgba(24, 78, 140, 0.25)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, 198, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(180, 48, 42, 0.22)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 174, 0, Math.PI * 2);
  ctx.stroke();

  // Snowflake compass star
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(24, 78, 140, 0.28)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(0, -135);
    ctx.lineTo(0, 135);
    ctx.stroke();

    ctx.lineWidth = 5;
    for (const d of [65, 102]) {
      ctx.beginPath();
      ctx.moveTo(-22, -d - 18);
      ctx.lineTo(0, -d);
      ctx.lineTo(22, -d - 18);
      ctx.stroke();
    }
  }
  ctx.restore();

  ctx.fillStyle = 'rgba(20, 51, 40, 0.34)';
  ctx.font = 'bold 34px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NORTHWOOD', cx, cy - 134);
  ctx.fillText('SHEET B', cx, cy + 162);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBannerTexture(title, subtitle, bg = '#153629', accent = '#d7b25f') {
  const { canvas, ctx } = makeCanvas(512, 160);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 160);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 140);

  ctx.fillStyle = accent;
  ctx.font = 'bold 38px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 76);

  ctx.fillStyle = '#efe7d2';
  ctx.font = 'bold 22px "Trebuchet MS", sans-serif';
  ctx.fillText(subtitle, 256, 118);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
