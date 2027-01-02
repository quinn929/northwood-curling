// Sculpted LatheGeometry curling stones: beveled running base, rounded granite cheek,
// polished striking band, glossy team collar, steel bolt ring, ergonomic gooseneck handle,
// soft radial AO shadow, and spare stones on the closer cedar walkway racks.

import * as THREE from 'three';
import { SHEET, STONE, TEAMS } from './config.js';
import { createGraniteTexture, createSoftShadowTexture } from './textures.js';

export function createStoneManager(scene) {
  const graniteTex = createGraniteTexture();
  const shadowTex = createSoftShadowTexture();
  const stoneGroup = new THREE.Group();
  scene.add(stoneGroup);
  const meshes = new Map();
  const R = STONE.RADIUS;
  const H = STONE.HEIGHT;

  // Authentic rounded curling stone lathe profile
  const bodyPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(R * 0.62, 0.0),
    new THREE.Vector2(R * 0.78, H * 0.08),
    new THREE.Vector2(R * 0.96, H * 0.22),
    new THREE.Vector2(R * 1.0, H * 0.42),
    new THREE.Vector2(R * 0.95, H * 0.66),
    new THREE.Vector2(R * 0.78, H * 0.84),
    new THREE.Vector2(R * 0.56, H * 0.90),
    new THREE.Vector2(0.0, H * 0.90),
  ];
  const bodyGeo = new THREE.LatheGeometry(bodyPts, 32);
  const bandGeo = new THREE.CylinderGeometry(R * 1.008, R * 1.008, H * 0.22, 32, 1, true);
  const collarGeo = new THREE.CylinderGeometry(R * 0.54, R * 0.70, H * 0.14, 28);
  const boltGeo = new THREE.CylinderGeometry(R * 0.19, R * 0.21, H * 0.06, 18);
  const shadowGeo = new THREE.PlaneGeometry(R * 2.65, R * 2.65);
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, H * 0.94, 0.02),
    new THREE.Vector3(0, H * 1.15, 0.045),
    new THREE.Vector3(0, H * 1.24, 0.0),
    new THREE.Vector3(0, H * 1.22, -0.095),
  ]);
  const handleGeo = new THREE.TubeGeometry(handleCurve, 14, 0.017, 10, false);
  const tipGeo = new THREE.SphereGeometry(0.021, 10, 8);

  const graniteMat = new THREE.MeshStandardMaterial({
    map: graniteTex,
    roughness: 0.28,
    metalness: 0.14,
    envMapIntensity: 0.82,
  });
  const bandMat = new THREE.MeshStandardMaterial({
    color: 0x9aa4ac,
    roughness: 0.18,
    metalness: 0.38,
    envMapIntensity: 0.98,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xc8d0d7,
    roughness: 0.22,
    metalness: 0.82,
  });
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
  });
  const teamMats = {
    red: new THREE.MeshStandardMaterial({
      color: 0xc2221c,
      emissive: 0x3b0706,
      emissiveIntensity: 0.18,
      roughness: 0.16,
      metalness: 0.14,
      envMapIntensity: 0.72,
    }),
    gold: new THREE.MeshStandardMaterial({
      color: 0xdba018,
      emissive: 0x3e2604,
      emissiveIntensity: 0.18,
      roughness: 0.16,
      metalness: 0.14,
      envMapIntensity: 0.72,
    }),
  };

  function buildStoneMesh(team) {
    const root = new THREE.Group();
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.002;
    shadow.renderOrder = 11;
    root.add(shadow);
    const body = new THREE.Mesh(bodyGeo, graniteMat);
    body.castShadow = true;
    body.receiveShadow = true;
    root.add(body);
    const band = new THREE.Mesh(bandGeo, bandMat);
    band.position.y = H * 0.42;
    root.add(band);
    const collar = new THREE.Mesh(collarGeo, teamMats[team]);
    collar.position.y = H * 0.88;
    collar.castShadow = true;
    root.add(collar);
    const bolt = new THREE.Mesh(boltGeo, steelMat);
    bolt.position.y = H * 0.96;
    root.add(bolt);
    const handle = new THREE.Mesh(handleGeo, teamMats[team]);
    handle.castShadow = true;
    root.add(handle);
    const tip = new THREE.Mesh(tipGeo, teamMats[team]);
    tip.position.set(0, H * 1.22, -0.095);
    root.add(tip);
    return root;
  }

  // Spare granite stones on the closer Sheet B walkway racks (z = 2.9..4.3)
  const rackGroup = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const rMesh = buildStoneMesh('red');
    rMesh.position.set(-3.3, 0.26, 2.92 + i * 0.45);
    rackGroup.add(rMesh);
    const gMesh = buildStoneMesh('gold');
    gMesh.position.set(3.3, 0.26, 2.92 + i * 0.45);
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
    for (const mesh of meshes.values()) stoneGroup.remove(mesh);
    meshes.clear();
  }

  function setEnvMap(tex) {
    for (const mat of [graniteMat, bandMat, teamMats.red, teamMats.gold]) {
      mat.envMap = tex;
      mat.needsUpdate = true;
    }
  }

  return { sync, clear, buildStoneMesh, setEnvMap };
}
