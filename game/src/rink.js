// 3D Nordic timber curling club arena: explicit paint draw order beneath non-depth-writing
// reflective pebbled ice, restrained 1924 under-ice insignia, cedar walkways, oxblood runners,
// brass stanchions, spare racks, warm sconces, lounge windows, and adjacent sheet context.

import * as THREE from 'three';
import { PALETTE, SHEET } from './config.js';
import {
  createBannerTexture,
  createCedarWoodTexture,
  createClubInsigniaTexture,
  createHouseCraftTexture,
  createIceBumpTexture,
  createIcePebbleTexture,
  createIceStencilTexture,
  createLoungeWindowTexture,
  createRunnerCarpetTexture,
  createSheetCrestTexture,
  createWarmGlowTexture,
} from './textures.js';

function addBox(group, w, h, d, mat, x, y, z, cast = false, recv = false) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = recv;
  group.add(m);
  return m;
}

function addDisc(group, r, color, y, z = SHEET.TEE_Z, x = 0, opacity = 0.98, order = 1) {
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(r, 84),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.renderOrder = order;
  group.add(m);
  return m;
}

function addRing(group, r, w, color, y, opacity = 0.92, order = 2) {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(r - w * 0.5, r + w * 0.5, 84),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(0, y, SHEET.TEE_Z);
  m.renderOrder = order;
  group.add(m);
  return m;
}

function addLine(group, x1, z1, x2, z2, w, color, y, order = 8) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, Math.hypot(x2 - x1, z2 - z1)),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  m.rotation.z = -Math.atan2(x2 - x1, z2 - z1);
  m.position.set((x1 + x2) * 0.5, y, (z1 + z2) * 0.5);
  m.renderOrder = order;
  group.add(m);
  return m;
}

export function buildCurlingRink(scene) {
  const g = new THREE.Group();
  const iceTex = createIcePebbleTexture();
  const iceBump = createIceBumpTexture();
  const cedarTex = createCedarWoodTexture();
  const carpetTex = createRunnerCarpetTexture();
  const windowTex = createLoungeWindowTexture();
  const crestTex = createSheetCrestTexture();
  const insigniaTex = createClubInsigniaTexture();
  const houseCraftTex = createHouseCraftTexture();
  const glowTex = createWarmGlowTexture();
  const z0 = SHEET.BACKBOARD_Z;
  const z1 = SHEET.HACK_Z + 1.4;
  const len = z1 - z0;
  const cz = (z0 + z1) * 0.5;

  const subFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 38),
    new THREE.MeshStandardMaterial({ color: 0x160f09, roughness: 0.88 })
  );
  subFloor.rotation.x = -Math.PI / 2;
  subFloor.position.set(0, -0.06, cz);
  subFloor.receiveShadow = true;
  g.add(subFloor);

  // Opaque cool base layer under all paint rings (renderOrder 0, writes depth)
  const paintBase = new THREE.Mesh(
    new THREE.PlaneGeometry(SHEET.WIDTH, len),
    new THREE.MeshStandardMaterial({ color: 0xd2e4f0, roughness: 0.48, metalness: 0.03 })
  );
  paintBase.rotation.x = -Math.PI / 2;
  paintBase.position.set(0, -0.008, cz);
  paintBase.receiveShadow = true;
  paintBase.renderOrder = 0;
  g.add(paintBase);

  // Explicit stacked under-ice paint order (orders 1..9) so viewing angles never hide rings
  addDisc(g, SHEET.R_12FT, PALETTE.HOUSE_BLUE, -0.0055, SHEET.TEE_Z, 0, 0.98, 1);
  const houseCraft = new THREE.Mesh(
    new THREE.PlaneGeometry(SHEET.R_12FT * 2, SHEET.R_12FT * 2),
    new THREE.MeshBasicMaterial({ map: houseCraftTex, transparent: true, depthWrite: false })
  );
  houseCraft.rotation.x = -Math.PI / 2;
  houseCraft.position.set(0, -0.0052, SHEET.TEE_Z);
  houseCraft.renderOrder = 2;
  g.add(houseCraft);
  addRing(g, SHEET.R_12FT, 0.034, '#f5fbff', -0.005, 0.92, 2);
  addDisc(g, SHEET.R_8FT, PALETTE.HOUSE_WHITE, -0.0044, SHEET.TEE_Z, 0, 0.98, 3);
  addDisc(g, SHEET.R_4FT, PALETTE.HOUSE_RED, -0.0034, SHEET.TEE_Z, 0, 0.98, 4);
  addRing(g, SHEET.R_4FT, 0.026, '#f5fbff', -0.0029, 0.9, 5);
  addDisc(g, SHEET.R_BUTTON, '#f7fbff', -0.0024, SHEET.TEE_Z, 0, 0.98, 6);
  addRing(g, SHEET.R_BUTTON, 0.018, '#164278', -0.002, 0.72, 7);

  const brass = new THREE.MeshStandardMaterial({ color: 0xd8b158, roughness: 0.28, metalness: 0.82, envMapIntensity: 0.95 });
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.009, 18), brass);
  pin.position.set(0, -0.001, SHEET.TEE_Z);
  pin.renderOrder = 9;
  g.add(pin);

  addLine(g, -SHEET.HALF_W, SHEET.TEE_Z, SHEET.HALF_W, SHEET.TEE_Z, 0.028, '#182736', -0.0016, 8);
  addLine(g, -SHEET.HALF_W, SHEET.BACK_Z, SHEET.HALF_W, SHEET.BACK_Z, 0.028, '#182736', -0.0016, 8);
  addLine(g, -SHEET.HALF_W, SHEET.HOG_Z, SHEET.HALF_W, SHEET.HOG_Z, 0.12, PALETTE.LINE_RED, -0.0016, 8);
  addLine(g, -SHEET.HALF_W, SHEET.RELEASE_Z, SHEET.HALF_W, SHEET.RELEASE_Z, 0.12, PALETTE.LINE_RED, -0.0016, 8);
  addLine(g, 0, SHEET.BACK_Z - 0.55, 0, SHEET.HACK_Z, 0.02, PALETTE.LINE_BLUE, -0.0016, 8);

  const hogStTex = createIceStencilTexture('HOG', 'rgba(138,28,26,0.72)');
  const teeStTex = createIceStencilTexture('TEE', 'rgba(20,52,82,0.62)');
  for (const s of [-1, 1]) {
    const hs = new THREE.Mesh(
      new THREE.PlaneGeometry(0.76, 0.19),
      new THREE.MeshBasicMaterial({ map: hogStTex, transparent: true, depthWrite: false })
    );
    hs.rotation.x = -Math.PI / 2;
    hs.rotation.z = s > 0 ? Math.PI / 2 : -Math.PI / 2;
    hs.position.set(s * 2.16, -0.0012, SHEET.HOG_Z + 0.52);
    hs.renderOrder = 9;
    g.add(hs);
    const ts = new THREE.Mesh(
      new THREE.PlaneGeometry(0.68, 0.17),
      new THREE.MeshBasicMaterial({ map: teeStTex, transparent: true, depthWrite: false })
    );
    ts.rotation.x = -Math.PI / 2;
    ts.rotation.z = s > 0 ? Math.PI / 2 : -Math.PI / 2;
    ts.position.set(s * 2.16, -0.0012, SHEET.TEE_Z + 0.48);
    ts.renderOrder = 9;
    g.add(ts);
  }

  // Restrained flat under-ice 1924 emblem on the far unused side across from the brush lane
  const sideEmblem = new THREE.Mesh(
    new THREE.PlaneGeometry(1.12, 1.12),
    new THREE.MeshBasicMaterial({ map: insigniaTex, transparent: true, opacity: 0.24, depthWrite: false })
  );
  sideEmblem.rotation.x = -Math.PI / 2;
  sideEmblem.rotation.z = Math.PI / 2;
  sideEmblem.position.set(-1.54, -0.0012, 4.65);
  sideEmblem.renderOrder = 9;
  g.add(sideEmblem);

  const crest = new THREE.Mesh(
    new THREE.PlaneGeometry(2.5, 2.5),
    new THREE.MeshBasicMaterial({ map: crestTex, transparent: true, opacity: 0.72, depthWrite: false })
  );
  crest.rotation.x = -Math.PI / 2;
  crest.position.set(0, -0.0011, SHEET.CREST_Z);
  crest.renderOrder = 9;
  g.add(crest);

  // Translucent pebbled ice topcoat: NEVER writes depth ahead of markings (fixes Readback 2)
  const ice = new THREE.Mesh(
    new THREE.PlaneGeometry(SHEET.WIDTH, len),
    new THREE.MeshStandardMaterial({
      map: iceTex,
      bumpMap: iceBump,
      bumpScale: 0.007,
      roughness: 0.16,
      metalness: 0.1,
      envMapIntensity: 0.65,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    })
  );
  ice.rotation.x = -Math.PI / 2;
  ice.position.set(0, 0, cz);
  ice.receiveShadow = true;
  ice.renderOrder = 10;
  g.add(ice);

  const cedar = new THREE.MeshStandardMaterial({ map: cedarTex, roughness: 0.56, metalness: 0.05 });
  const darkC = new THREE.MeshStandardMaterial({ color: 0x351e10, roughness: 0.68, metalness: 0.05 });
  const pine = new THREE.MeshStandardMaterial({ color: 0x0f2d21, roughness: 0.44, metalness: 0.12 });
  const carpet = new THREE.MeshStandardMaterial({ map: carpetTex, roughness: 0.9, metalness: 0.02 });
  const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const sconceMat = new THREE.MeshStandardMaterial({ color: 0xffe098, emissive: 0xffac3e, emissiveIntensity: 1.25, roughness: 0.22 });
  const postGeo = new THREE.CylinderGeometry(0.032, 0.044, 0.66, 12);
  const finGeo = new THREE.SphereGeometry(0.046, 10, 8);
  const glowGeo = new THREE.PlaneGeometry(2.8, 2.8);
  const bt = 0.22;

  for (const s of [-1, 1]) {
    const bx = s * (SHEET.HALF_W + bt * 0.5);
    addBox(g, bt, 0.24, len + 0.4, cedar, bx, 0.11, cz, true, true);
    addBox(g, bt + 0.05, 0.04, len + 0.46, pine, bx, 0.248, cz, false, true);
    for (const mz of [SHEET.BACK_Z, SHEET.TEE_Z, SHEET.R_12FT, SHEET.HOG_Z]) {
      addBox(g, bt + 0.06, 0.016, 0.12, brass, bx, 0.27, mz);
    }
    addBox(g, 0.36, 0.06, len + 1.4, pine, s * 2.84, 0.01, cz, false, true);
    addBox(g, 1.66, 0.14, len + 1.6, cedar, s * 3.84, 0.05, cz, false, true);
    const runner = new THREE.Mesh(new THREE.PlaneGeometry(0.86, len + 0.4), carpet);
    runner.rotation.x = -Math.PI / 2;
    runner.position.set(s * 3.9, 0.124, cz);
    runner.receiveShadow = true;
    g.add(runner);
    addBox(g, 0.065, 0.045, len - 0.6, darkC, s * 2.94, 0.66, cz + 0.4);
    for (let z = -2.4; z <= 15.2; z += 2.9) {
      const post = new THREE.Mesh(postGeo, brass);
      post.position.set(s * 2.94, 0.34, z);
      post.castShadow = true;
      g.add(post);
      const fin = new THREE.Mesh(finGeo, brass);
      fin.position.set(s * 2.94, 0.69, z);
      g.add(fin);
    }
    for (const bz of [-0.6, 9.6]) {
      addBox(g, 0.42, 0.055, 2.2, cedar, s * 4.3, 0.46, bz, true, true);
      for (const lz of [-0.88, 0.88]) addBox(g, 0.36, 0.34, 0.08, darkC, s * 4.3, 0.28, bz + lz);
    }
    addBox(g, 0.24, 1.55, len + 1.8, darkC, s * 4.76, 0.72, cz, false, true);
    addBox(g, 0.32, 0.07, len + 1.9, pine, s * 4.76, 1.52, cz);
    for (let z = -2.2; z <= 14.0; z += 3.2) {
      addBox(g, 0.3, 1.72, 0.3, darkC, s * 4.72, 0.86, z);
      addBox(g, 0.18, 0.08, 0.1, brass, s * 4.54, 1.48, z);
      addBox(g, 0.14, 0.24, 0.14, sconceMat, s * 4.46, 1.58, z);
      const gl = new THREE.Mesh(glowGeo, glowMat);
      gl.rotation.x = -Math.PI / 2;
      gl.position.set(s * 4.02, 0.128, z);
      g.add(gl);
    }
    addBox(g, 0.48, 0.26, 2.2, cedar, s * 3.3, 0.13, 3.6, true, true);
    addBox(g, 0.3, 0.42, 0.72, darkC, s * 3.32, 0.31, 6.2);
    for (let i = 0; i < 3; i++) {
      const h = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.017, 1.05, 8),
        new THREE.MeshStandardMaterial({ color: i === 1 ? 0xd9a129 : 0xc4372d, roughness: 0.35 })
      );
      h.position.set(s * 3.32, 0.65, 5.99 + i * 0.21);
      h.rotation.z = s * 0.14;
      g.add(h);
    }
    const adj = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, len + 6),
      new THREE.MeshStandardMaterial({ color: 0x203745, roughness: 0.3, metalness: 0.08 })
    );
    adj.rotation.x = -Math.PI / 2;
    adj.position.set(s * 7.65, -0.02, cz);
    adj.receiveShadow = true;
    g.add(adj);
    addDisc(g, 1.83, '#17375c', -0.016, SHEET.TEE_Z, s * 7.65, 0.55, 1);
    addDisc(g, 1.22, '#627887', -0.014, SHEET.TEE_Z, s * 7.65, 0.45, 1);
    addDisc(g, 0.61, '#68201e', -0.012, SHEET.TEE_Z, s * 7.65, 0.48, 1);
    for (let z = -3.8; z <= 16.5; z += 4.6) addBox(g, 0.36, 13.8, 0.36, darkC, s * 6.4, 6.85, z);
  }

  addBox(g, SHEET.WIDTH + bt * 2 + 0.24, 0.36, 0.28, cedar, 0, 0.17, SHEET.BACKBOARD_Z - 0.14, true, true);
  addBox(g, SHEET.WIDTH + 0.62, 0.055, 0.32, pine, 0, 0.36, SHEET.BACKBOARD_Z - 0.14);
  addBox(g, 22, 7.6, 0.32, new THREE.MeshStandardMaterial({ color: 0x13241d, roughness: 0.78 }), 0, 3.6, -4.42);
  addBox(g, 22, 1.35, 0.36, darkC, 0, 0.65, -4.34);

  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(2.96, 0.8),
    new THREE.MeshBasicMaterial({ map: createBannerTexture('NORTHWOOD ICE CLUB', 'SHEET B · EST. 1924') })
  );
  banner.position.set(0, 0.98, -4.13);
  g.add(banner);

  for (const wx of [-2.8, 2.8]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 0.94), new THREE.MeshBasicMaterial({ map: windowTex }));
    win.position.set(wx, 1.04, -4.14);
    g.add(win);
    const wg = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.4), glowMat);
    wg.rotation.x = -Math.PI / 2;
    wg.position.set(wx, 0.135, -3.65);
    g.add(wg);
  }
  for (const gx of [-1.72, 1.72]) {
    const gl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), sconceMat);
    gl.position.set(gx, 1.06, -4.1);
    g.add(gl);
  }

  const hackMat = new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.85 });
  for (const hx of [-0.14, 0.14]) addBox(g, 0.14, 0.06, 0.24, hackMat, hx, 0.03, SHEET.HACK_Z);
  for (let z = -3.8; z <= 16.5; z += 4.6) addBox(g, 13.2, 0.34, 0.3, darkC, 0, 13.8, z);

  // Balanced finals-night lighting: crisp cool ice top, warm timber walkways, bloom-free highlights
  scene.add(new THREE.HemisphereLight(0xcfe7ff, 0x362012, 0.72));
  const key = new THREE.DirectionalLight(0xfff2dc, 1.38);
  key.position.set(4.8, 11.2, 6.8);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { near: 2, far: 34, left: -7.5, right: 7.5, top: 18, bottom: -6 });
  key.shadow.bias = -0.00045;
  scene.add(key);

  const fill = new THREE.DirectionalLight(0x9ac8ff, 0.44);
  fill.position.set(-6, 8, -4);
  scene.add(fill);

  const pH = new THREE.PointLight(0xffdca2, 12, 15, 1.5);
  pH.position.set(0, 4.2, 0.3);
  scene.add(pH);
  const pM = new THREE.PointLight(0xd9ebff, 10, 16, 1.5);
  pM.position.set(0, 4.6, 7.6);
  scene.add(pM);

  const sideLights = [];
  for (const sx of [-4.1, 4.1]) {
    const sw = new THREE.PointLight(0xffb45c, 8.5, 9, 1.6);
    sw.position.set(sx, 2.2, 1.2);
    scene.add(sw);
    sideLights.push(sw);
  }
  scene.add(g);
  return { group: g, keyLight: key, sideLights };
}
