// 3D Nordic timber curling club arena: pebbled ice sheet, painted House rings, lines,
// cedar sideboards, stone racks, club banners, overhead trusses, and skylight lighting.

import * as THREE from 'three';
import { PALETTE, SHEET } from './config.js';
import {
  createBannerTexture,
  createCedarWoodTexture,
  createIceBumpTexture,
  createIcePebbleTexture,
  createSheetCrestTexture,
} from './textures.js';

function addRingDisc(group, radius, color, yOffset) {
  const geo = new THREE.CircleGeometry(radius, 72);
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, yOffset, SHEET.TEE_Z);
  group.add(mesh);
}

function addIceLine(group, x1, z1, x2, z2, width, color, yOffset) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  const geo = new THREE.PlaneGeometry(width, len);
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.z = -Math.atan2(x2 - x1, z2 - z1);
  mesh.position.set((x1 + x2) * 0.5, yOffset, (z1 + z2) * 0.5);
  group.add(mesh);
}

export function buildCurlingRink(scene) {
  const group = new THREE.Group();

  const iceTex = createIcePebbleTexture();
  const iceBump = createIceBumpTexture();
  const cedarTex = createCedarWoodTexture();
  const crestTex = createSheetCrestTexture();

  // Sheet lengths
  const sheetStartZ = SHEET.BACKBOARD_Z;
  const sheetEndZ = SHEET.HACK_Z + 1.4;
  const sheetLen = sheetEndZ - sheetStartZ;
  const sheetCenterZ = (sheetStartZ + sheetEndZ) * 0.5;

  // Under-ice painted concrete/sheet layer
  const paintBase = new THREE.Mesh(
    new THREE.PlaneGeometry(SHEET.WIDTH, sheetLen),
    new THREE.MeshStandardMaterial({
      color: 0xeaf4fa,
      roughness: 0.72,
      metalness: 0.02,
    })
  );
  paintBase.rotation.x = -Math.PI / 2;
  paintBase.position.set(0, -0.008, sheetCenterZ);
  paintBase.receiveShadow = true;
  group.add(paintBase);

  // House rings painted directly under the translucent ice surface
  addRingDisc(group, SHEET.R_12FT, PALETTE.HOUSE_BLUE, -0.005);
  addRingDisc(group, SHEET.R_8FT, PALETTE.HOUSE_WHITE, -0.004);
  addRingDisc(group, SHEET.R_4FT, PALETTE.HOUSE_RED, -0.003);
  addRingDisc(group, SHEET.R_BUTTON, '#ffffff', -0.002);

  // Brass center pin
  const pin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.022, 0.008, 16),
    new THREE.MeshStandardMaterial({ color: 0xd4ad52, metalness: 0.75, roughness: 0.28 })
  );
  pin.position.set(0, -0.001, SHEET.TEE_Z);
  group.add(pin);

  // Painted curling lines: Tee, Back, Hog (far & near), Center
  addIceLine(group, -SHEET.HALF_W, SHEET.TEE_Z, SHEET.HALF_W, SHEET.TEE_Z, 0.026, '#1f2b36', -0.0015);
  addIceLine(group, -SHEET.HALF_W, SHEET.BACK_Z, SHEET.HALF_W, SHEET.BACK_Z, 0.026, '#1f2b36', -0.0015);
  addIceLine(group, -SHEET.HALF_W, SHEET.HOG_Z, SHEET.HALF_W, SHEET.HOG_Z, 0.11, PALETTE.LINE_RED, -0.0015);
  addIceLine(group, -SHEET.HALF_W, SHEET.RELEASE_Z, SHEET.HALF_W, SHEET.RELEASE_Z, 0.11, PALETTE.LINE_RED, -0.0015);
  addIceLine(group, 0, SHEET.BACK_Z - 0.5, 0, SHEET.HACK_Z, 0.018, PALETTE.LINE_BLUE, -0.0015);

  // Subtle frozen Northwood snowflake emblem on mid-sheet (well clear of the House)
  const crestMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 2.6),
    new THREE.MeshBasicMaterial({
      map: crestTex,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    })
  );
  crestMesh.rotation.x = -Math.PI / 2;
  crestMesh.position.set(0, -0.001, SHEET.CREST_Z);
  group.add(crestMesh);

  // Pebbled translucent ice sheet top coat
  const iceSurface = new THREE.Mesh(
    new THREE.PlaneGeometry(SHEET.WIDTH, sheetLen),
    new THREE.MeshStandardMaterial({
      map: iceTex,
      bumpMap: iceBump,
      bumpScale: 0.0035,
      roughness: 0.22,
      metalness: 0.06,
      transparent: true,
      opacity: 0.34,
    })
  );
  iceSurface.rotation.x = -Math.PI / 2;
  iceSurface.position.set(0, 0.0, sheetCenterZ);
  iceSurface.receiveShadow = true;
  group.add(iceSurface);

  // Adjacent practice ice strips (Sheets A and C) to give authentic multi-sheet club scale
  const sideIceMat = new THREE.MeshStandardMaterial({
    color: 0xd1e2ec,
    roughness: 0.28,
    metalness: 0.04,
  });
  for (const sideSign of [-1, 1]) {
    const adj = new THREE.Mesh(new THREE.PlaneGeometry(4.2, sheetLen + 4), sideIceMat);
    adj.rotation.x = -Math.PI / 2;
    adj.position.set(sideSign * (SHEET.HALF_W + 2.38), -0.025, sheetCenterZ);
    adj.receiveShadow = true;
    group.add(adj);
  }

  // Cedar sideboards with pine trim & brass corner caps
  const cedarMat = new THREE.MeshStandardMaterial({
    map: cedarTex,
    roughness: 0.62,
    metalness: 0.05,
  });
  const pineTrimMat = new THREE.MeshStandardMaterial({
    color: 0x153629,
    roughness: 0.5,
    metalness: 0.12,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd5b05c,
    roughness: 0.32,
    metalness: 0.78,
  });

  const boardH = 0.24;
  const boardT = 0.22;
  for (const sideSign of [-1, 1]) {
    const bx = sideSign * (SHEET.HALF_W + boardT * 0.5);
    const board = new THREE.Mesh(new THREE.BoxGeometry(boardT, boardH, sheetLen + 0.4), cedarMat);
    board.position.set(bx, boardH * 0.5 - 0.01, sheetCenterZ);
    board.castShadow = true;
    board.receiveShadow = true;
    group.add(board);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(boardT + 0.04, 0.035, sheetLen + 0.44), pineTrimMat);
    rail.position.set(bx, boardH + 0.005, sheetCenterZ);
    group.add(rail);
  }

  // Backboard & Hack bumper
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(SHEET.WIDTH + boardT * 2 + 0.2, 0.36, 0.28), cedarMat);
  backWall.position.set(0, 0.17, SHEET.BACKBOARD_Z - 0.14);
  backWall.castShadow = true;
  group.add(backWall);

  const backTrim = new THREE.Mesh(new THREE.BoxGeometry(SHEET.WIDTH + 0.6, 0.05, 0.32), pineTrimMat);
  backTrim.position.set(0, 0.36, SHEET.BACKBOARD_Z - 0.14);
  group.add(backTrim);

  // Rubber hacks at delivery end
  for (const hx of [-0.14, 0.14]) {
    const hack = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.06, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.85 })
    );
    hack.position.set(hx, 0.03, SHEET.HACK_Z);
    group.add(hack);
  }

  // Club Banners at the House Backboard and Side Wall
  const mainBannerTex = createBannerTexture('NORTHWOOD ICE CLUB', 'SHEET B · EST. 1924');
  const mainBanner = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 0.96),
    new THREE.MeshBasicMaterial({ map: mainBannerTex })
  );
  mainBanner.position.set(0, 1.38, SHEET.BACKBOARD_Z - 0.25);
  group.add(mainBanner);

  // Timber columns & high overhead roof trusses (above all camera altitudes so sightlines stay 100% clear)
  const beamMat = new THREE.MeshStandardMaterial({ color: 0x5c351c, roughness: 0.72 });
  const sconceMat = new THREE.MeshStandardMaterial({
    color: 0xffd782,
    emissive: 0xffb347,
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });
  for (let z = -3.6; z <= 16.5; z += 4.2) {
    for (const sideSign of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.32, 13.8, 0.32), beamMat);
      col.position.set(sideSign * (SHEET.HALF_W + 2.85), 6.85, z);
      col.castShadow = true;
      group.add(col);

      // Warm brass-and-amber wall sconce lantern on inner column face
      const sconce = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.14), sconceMat);
      sconce.position.set(sideSign * (SHEET.HALF_W + 2.66), 2.1, z);
      group.add(sconce);
    }

    // High timber crossbeam above camera altitude (y = 13.6)
    const truss = new THREE.Mesh(new THREE.BoxGeometry(SHEET.WIDTH + 6.4, 0.34, 0.3), beamMat);
    truss.position.set(0, 13.6, z);
    group.add(truss);
  }

  // Warm timber walkway & spectator benches on sides
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x4b2e1b, roughness: 0.75 });
  for (const sideSign of [-1, 1]) {
    const walkway = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.16, sheetLen + 2), deckMat);
    walkway.position.set(sideSign * (SHEET.HALF_W + 3.6), 0.06, sheetCenterZ);
    walkway.receiveShadow = true;
    group.add(walkway);

    // Brass stanchion posts along walkway
    for (let z = -1.5; z <= 13.5; z += 3.0) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.62, 10), brassMat);
      post.position.set(sideSign * (SHEET.HALF_W + 2.75), 0.34, z);
      group.add(post);
    }
  }

  // Side timber stone racks near delivery end
  for (const sideSign of [-1, 1]) {
    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.26, 2.3), cedarMat);
    rack.position.set(sideSign * (SHEET.HALF_W + 0.78), 0.13, SHEET.HOG_Z + 5.2);
    rack.castShadow = true;
    group.add(rack);
  }

  // Warm club wall backdrop behind backboard
  const backBackdrop = new THREE.Mesh(
    new THREE.BoxGeometry(16, 6.2, 0.3),
    new THREE.MeshStandardMaterial({ color: 0x162822, roughness: 0.85 })
  );
  backBackdrop.position.set(0, 2.9, SHEET.BACKBOARD_Z - 1.2);
  group.add(backBackdrop);

  // Lighting: cool Nordic skylight + warm timber club pendant accents
  const hemi = new THREE.HemisphereLight(0xeef6ff, 0x3b2a1e, 1.15);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff4e2, 1.35);
  keyLight.position.set(4.5, 11.5, 7.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 32;
  keyLight.shadow.camera.left = -6.5;
  keyLight.shadow.camera.right = 6.5;
  keyLight.shadow.camera.top = 18;
  keyLight.shadow.camera.bottom = -6;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const houseSpot = new THREE.PointLight(0xfff0d4, 18, 16, 1.5);
  houseSpot.position.set(0, 4.4, 0.4);
  scene.add(houseSpot);

  const midSpot = new THREE.PointLight(0xd9ecff, 14, 18, 1.5);
  midSpot.position.set(0, 4.8, 8.2);
  scene.add(midSpot);

  scene.add(group);
  return group;
}
