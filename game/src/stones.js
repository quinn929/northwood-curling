// 3D curling stone modeling: speckled granite body, striking band, team-colored dome & handle,
// soft contact shadow, and live synchronization with physics state.

import * as THREE from 'three';
import { SHEET, STONE, TEAMS } from './config.js';
import { createGraniteTexture } from './textures.js';

export function createStoneManager(scene) {
  const graniteTex = createGraniteTexture();
  const stoneGroup = new THREE.Group();
  scene.add(stoneGroup);

  const meshes = new Map();

  // Shared geometries
  const bodyGeo = new THREE.CylinderGeometry(STONE.RADIUS * 0.94, STONE.RADIUS * 0.96, STONE.HEIGHT * 0.62, 28);
  const bandGeo = new THREE.CylinderGeometry(STONE.RADIUS, STONE.RADIUS, STONE.HEIGHT * 0.28, 28);
  const capGeo = new THREE.CylinderGeometry(STONE.RADIUS * 0.64, STONE.RADIUS * 0.78, STONE.HEIGHT * 0.24, 24);
  const handleBaseGeo = new THREE.BoxGeometry(0.055, 0.032, 0.14);
  const handleGripGeo = new THREE.BoxGeometry(0.042, 0.024, 0.11);
  const shadowGeo = new THREE.CircleGeometry(STONE.RADIUS * 1.18, 24);

  const graniteMat = new THREE.MeshStandardMaterial({
    map: graniteTex,
    roughness: 0.42,
    metalness: 0.08,
  });
  const bandMat = new THREE.MeshStandardMaterial({
    color: 0x9aa2a8,
    roughness: 0.22,
    metalness: 0.18,
  });
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x0b1a26,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });

  const teamMats = {
    red: new THREE.MeshStandardMaterial({
      color: TEAMS.red.hex,
      emissive: 0x450907,
      emissiveIntensity: 0.35,
      roughness: 0.24,
      metalness: 0.15,
    }),
    gold: new THREE.MeshStandardMaterial({
      color: TEAMS.gold.hex,
      emissive: 0x4d3205,
      emissiveIntensity: 0.35,
      roughness: 0.24,
      metalness: 0.15,
    }),
  };

  function buildStoneMesh(team) {
    const root = new THREE.Group();

    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.002;
    root.add(shadow);

    const lowerBody = new THREE.Mesh(bodyGeo, graniteMat);
    lowerBody.position.y = STONE.HEIGHT * 0.36;
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;
    root.add(lowerBody);

    const strikeBand = new THREE.Mesh(bandGeo, bandMat);
    strikeBand.position.y = STONE.HEIGHT * 0.38;
    root.add(strikeBand);

    const cap = new THREE.Mesh(capGeo, teamMats[team]);
    cap.position.y = STONE.HEIGHT * 0.74;
    cap.castShadow = true;
    root.add(cap);

    const handleGroup = new THREE.Group();
    const stem = new THREE.Mesh(handleBaseGeo, teamMats[team]);
    stem.position.set(0, STONE.HEIGHT * 0.94, 0.01);
    handleGroup.add(stem);

    const grip = new THREE.Mesh(handleGripGeo, teamMats[team]);
    grip.position.set(0, STONE.HEIGHT * 1.12, -0.02);
    handleGroup.add(grip);

    root.add(handleGroup);
    return root;
  }

  // Waiting stones sitting on side cedar racks (pure visual atmosphere)
  const rackGroup = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const rMesh = buildStoneMesh('red');
    rMesh.position.set(-(SHEET.HALF_W + 0.78), 0.26, SHEET.HOG_Z + 4.35 + i * 0.48);
    rackGroup.add(rMesh);

    const gMesh = buildStoneMesh('gold');
    gMesh.position.set(SHEET.HALF_W + 0.78, 0.26, SHEET.HOG_Z + 4.35 + i * 0.48);
    rackGroup.add(gMesh);
  }
  scene.add(rackGroup);

  function sync(stones) {
    const alive = new Set();

    for (const s of stones) {
      if (!s.active) continue;
      alive.add(s.id);
      let mesh = meshes.get(s.id);
      if (!mesh) {
        mesh = buildStoneMesh(s.team);
        stoneGroup.add(mesh);
        meshes.set(s.id, mesh);
      }
      mesh.position.set(s.x, 0, s.z);
      mesh.rotation.y = s.angle;
    }

    for (const [id, mesh] of meshes.entries()) {
      if (!alive.has(id)) {
        stoneGroup.remove(mesh);
        meshes.delete(id);
      }
    }
  }

  function clear() {
    for (const mesh of meshes.values()) {
      stoneGroup.remove(mesh);
    }
    meshes.clear();
  }

  return { sync, clear, buildStoneMesh };
}
