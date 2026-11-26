// SKYFERRY world: the volcanic archipelago at sunset. terrainHeight(x, z)
// is the single source of truth for ground level — the terrain mesh and the
// flight model both call it, so the ground you see is the ground you hit.
import * as THREE from 'three';
import { WORLD, PALETTE, ISLANDS, RUNWAY, STRIP } from './config.js';
import { mulberry32, range, makeNoise1D } from './rng.js';

const noise = makeNoise1D(77);

function islandProfile(island, d) {
  // d: 0 at centre, 1 at the shore. Returns 0..1 of the island's height.
  if (d >= 1) return 0;
  if (island.kind === 'runway') {
    // Flat-topped island: a plateau the runway sits on.
    return Math.min(1, (1 - d) * 2.6);
  }
  if (island.kind === 'sand') {
    return Math.min(1, (1 - d) * 3.2) * 0.9;
  }
  const dome = Math.pow(1 - d * d, 1.35);
  if (island.kind === 'volcano') {
    // Crater dip near the centre.
    const crater = 0.42 + 0.58 * smoothstep(0.06, 0.28, d);
    return dome * crater;
  }
  return dome;
}

function smoothstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export function terrainHeight(x, z) {
  let h = -26; // sea floor, safely below the water
  for (const isl of ISLANDS) {
    const dx = x - isl.x;
    const dz = z - isl.z;
    const d = Math.sqrt(dx * dx + dz * dz) / isl.r;
    if (d >= 1) continue;
    const base = islandProfile(isl, d) * isl.h;
    // Gentle ripples, strongest mid-slope, so ridges read as terrain.
    const ripple = noise(x * 0.004 + isl.x) * noise(z * 0.004 + isl.z) * 10 * Math.sin(d * Math.PI);
    h = Math.max(h, base + ripple);
  }
  return flattenPad(x, z, h);
}

// Flatten the ground under each landing strip so terrain ripples never poke
// through the runway surface.
function flattenPad(x, z, h) {
  for (const s of [RUNWAY, STRIP]) {
    const a = (s.headingDeg * Math.PI) / 180;
    const dx = x - s.x;
    const dz = z - s.z;
    const along = dx * Math.sin(a) - dz * Math.cos(a);
    const across = dx * Math.cos(a) + dz * Math.sin(a);
    const pad = s.y - 2;
    if (Math.abs(along) <= s.length / 2 + 40 && Math.abs(across) <= s.width / 2 + 40) {
      const edge = Math.min((s.length / 2 + 40 - Math.abs(along)) / 40, (s.width / 2 + 40 - Math.abs(across)) / 40, 1);
      const t = Math.max(0, Math.min(1, edge));
      return h + (pad - h) * t;
    }
  }
  return h;
}

function heightColor(h, x, z) {
  const c = new THREE.Color();
  if (h < 3) c.setHex(PALETTE.sand);
  else if (h < 70) c.setHex(PALETTE.grass);
  else if (h < 170) c.setHex(PALETTE.jungle);
  else if (h < 300) c.setHex(PALETTE.rock);
  else c.setHex(PALETTE.volcano);
  // Volcano crater rim glows with lava.
  const v = ISLANDS[0];
  const dv = Math.hypot(x - v.x, z - v.z) / v.r;
  if (h > 260 && dv < 0.3) c.lerp(new THREE.Color(PALETTE.lava), 0.75 * (1 - dv / 0.3));
  // Slight variation so the mesh does not look flat-shaded.
  const v2 = 0.92 + 0.16 * Math.abs(noise(x * 0.02) * noise(z * 0.02));
  c.multiplyScalar(v2);
  return c;
}

function buildSkyDome(scene) {
  const geo = new THREE.SphereGeometry(8800, 32, 18);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const top = new THREE.Color(PALETTE.skyTop);
  const mid = new THREE.Color(PALETTE.skyMid);
  const low = new THREE.Color(PALETTE.skyLow);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 8800; // -1..1
    const c = new THREE.Color();
    if (y > 0.25) c.lerpColors(mid, top, (y - 0.25) / 0.75);
    else if (y > -0.05) c.lerpColors(low, mid, (y + 0.05) / 0.3);
    else c.copy(low);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const dome = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false }));
  scene.add(dome);
}

function buildSun(scene) {
  const sunDir = new THREE.Vector3(-0.55, 0.16, -0.82).normalize();
  const sunPos = sunDir.clone().multiplyScalar(8200);
  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(420, 40),
    new THREE.MeshBasicMaterial({ color: PALETTE.sun, fog: false }),
  );
  sun.position.copy(sunPos);
  sun.lookAt(0, 0, 0);
  scene.add(sun);
  // Warm glow: a radial-gradient sprite around the sun disc.
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255, 210, 122, 0.85)');
  grad.addColorStop(0.5, 'rgba(255, 140, 80, 0.28)');
  grad.addColorStop(1, 'rgba(255, 140, 80, 0)');
  g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(cv);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, fog: false, depthWrite: false }));
  glow.position.copy(sunPos);
  glow.scale.set(2600, 2600, 1);
  scene.add(glow);

  const dir = new THREE.DirectionalLight(0xffc07a, 1.6);
  dir.position.copy(sunPos);
  scene.add(dir);
  scene.add(new THREE.HemisphereLight(0x8a5a8a, 0x1d4e63, 0.9));
  scene.fog = new THREE.Fog(0xc96a55, 2500, 7800);
  return sunDir;
}

function buildSea(scene) {
  const sea = new THREE.Mesh(
    new THREE.CircleGeometry(6500, 64),
    new THREE.MeshPhongMaterial({ color: PALETTE.sea, shininess: 90, specular: 0xff9a52, transparent: true, opacity: 0.96 }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = 0;
  scene.add(sea);
  // Sun glitter: a long bright streak on the water toward the sun.
  const streak = new THREE.Mesh(
    new THREE.PlaneGeometry(5200, 700),
    new THREE.MeshBasicMaterial({ color: 0xffb060, transparent: true, opacity: 0.16 }),
  );
  streak.rotation.x = -Math.PI / 2;
  streak.rotation.z = Math.atan2(-0.82, -0.55);
  streak.position.set(-1400, 0.6, -2100);
  scene.add(streak);
}

function buildTerrain(scene) {
  const seg = 170;
  const geo = new THREE.PlaneGeometry(WORLD.size, WORLD.size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = terrainHeight(x, z);
    pos.setY(i, h);
    const c = heightColor(h, x, z);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  scene.add(mesh);
}

function buildStripMesh(scene, strip, isRunway) {
  const group = new THREE.Group();
  const len = strip.length;
  const wid = strip.width;
  const surf = new THREE.Mesh(
    new THREE.BoxGeometry(len, 1.2, wid),
    new THREE.MeshLambertMaterial({ color: PALETTE.runway }),
  );
  surf.position.set(strip.x, strip.y - 0.4, strip.z);
  // Local +X must map to the heading direction (sin θ, -cos θ).
  surf.rotation.y = THREE.MathUtils.degToRad(90 - strip.headingDeg);
  group.add(surf);
  // Centreline dashes.
  const dashGeo = new THREE.BoxGeometry(18, 0.3, 2.4);
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xfff2cc });
  const a = THREE.MathUtils.degToRad(strip.headingDeg);
  const dirX = Math.sin(a);
  const dirZ = -Math.cos(a);
  const acrossX = Math.cos(a);
  const acrossZ = Math.sin(a);
  for (let d = -len / 2 + 24; d < len / 2 - 10; d += 44) {
    const dash = new THREE.Mesh(dashGeo, dashMat);
    dash.rotation.y = THREE.MathUtils.degToRad(90 - strip.headingDeg);
    dash.position.set(strip.x + dirX * d, strip.y + 0.4, strip.z + dirZ * d);
    group.add(dash);
  }
  // Edge lights: small warm-glowing spheres along both edges.
  const lightGeo = new THREE.SphereGeometry(1.6, 8, 6);
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xffc86a });
  for (let d = -len / 2 + 8; d <= len / 2 - 8; d += 32) {
    for (const side of [-1, 1]) {
      const lx = strip.x + dirX * d + acrossX * side * (wid / 2 - 1);
      const lz = strip.z + dirZ * d + acrossZ * side * (wid / 2 - 1);
      const lamp = new THREE.Mesh(lightGeo, lightMat);
      lamp.position.set(lx, strip.y + 1.2, lz);
      group.add(lamp);
    }
  }
  // Windsock at the threshold.
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 0.5, 14, 6),
    new THREE.MeshLambertMaterial({ color: 0xdddddd }),
  );
  pole.position.set(strip.x, strip.y + 7, strip.z + wid / 2 + 12);
  group.add(pole);
  const sock = new THREE.Mesh(
    new THREE.ConeGeometry(2.2, 9, 8),
    new THREE.MeshLambertMaterial({ color: 0xff7a3d }),
  );
  sock.rotation.z = Math.PI / 2;
  sock.position.set(strip.x + 5, strip.y + 13, strip.z + wid / 2 + 12);
  group.add(sock);
  if (isRunway) {
    // A small hangar and a fuel drum row beside the runway.
    const hangar = new THREE.Mesh(
      new THREE.BoxGeometry(34, 16, 26),
      new THREE.MeshLambertMaterial({ color: 0x9a7a5a }),
    );
    hangar.position.set(strip.x - 40, strip.y + 8, strip.z + 52);
    group.add(hangar);
    // Simple gable roof: two sloped slabs meeting at the ridge.
    const roofMat = new THREE.MeshLambertMaterial({ color: 0x6e4a3a });
    for (const side of [-1, 1]) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(36, 1.6, 15), roofMat);
      slab.position.set(strip.x - 40, strip.y + 19, strip.z + 52 + side * 6.4);
      slab.rotation.x = side * 0.42;
      group.add(slab);
    }
  }
  scene.add(group);
  return group;
}

function buildLighthouse(scene) {
  const v = ISLANDS[5];
  const base = terrainHeight(v.x, v.z);
  const tower = new THREE.Mesh(
    new THREE.CylinderGeometry(5, 7, 34, 10),
    new THREE.MeshLambertMaterial({ color: 0xf2ead8 }),
  );
  tower.position.set(v.x, base + 17, v.z);
  scene.add(tower);
  const lampRoom = new THREE.Mesh(
    new THREE.CylinderGeometry(6, 6, 6, 10),
    new THREE.MeshBasicMaterial({ color: 0xffe9a8 }),
  );
  lampRoom.position.set(v.x, base + 37, v.z);
  scene.add(lampRoom);
  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(7, 6, 10),
    new THREE.MeshLambertMaterial({ color: 0x8a2f2f }),
  );
  cap.position.set(v.x, base + 43, v.z);
  scene.add(cap);
}

function buildClouds(scene) {
  const rand = mulberry32(4242);
  // Lit from the sunset: warm basic material so clouds glow instead of
  // shading dark like the terrain.
  const mat = new THREE.MeshBasicMaterial({ color: 0xffc9a0, transparent: true, opacity: 0.5 });
  const clouds = [];
  for (let i = 0; i < 26; i++) {
    const g = new THREE.Group();
    const puffs = 2 + Math.floor(rand() * 3);
    for (let j = 0; j < puffs; j++) {
      const s = range(rand, 40, 110);
      const puff = new THREE.Mesh(new THREE.SphereGeometry(s, 10, 8), mat);
      puff.scale.y = 0.32;
      puff.position.set(j * range(rand, 40, 90) - 60, range(rand, -6, 6), range(rand, -30, 30));
      g.add(puff);
    }
    g.position.set(range(rand, -3200, 3200), range(rand, 480, 820), range(rand, -3200, 3200));
    g.userData.drift = range(rand, 1.5, 4);
    scene.add(g);
    clouds.push(g);
  }
  return clouds;
}

// A glowing target ring. `passed` tints it green so the pilot can read the
// route at a glance.
export function buildRing(x, y, z, radius = 26) {
  const group = new THREE.Group();
  const torus = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 2.4, 10, 40),
    new THREE.MeshBasicMaterial({ color: PALETTE.ring }),
  );
  group.add(torus);
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 5.5, 8, 40),
    new THREE.MeshBasicMaterial({ color: PALETTE.ring, transparent: true, opacity: 0.22 }),
  );
  group.add(halo);
  group.position.set(x, y, z);
  group.userData.torus = torus;
  group.userData.halo = halo;
  group.userData.baseY = y;
  return group;
}

export function ringPassed(ring) {
  ring.userData.torus.material = ring.userData.torus.material.clone();
  ring.userData.torus.material.color.setHex(0x7ddc7d);
  ring.userData.halo.material = ring.userData.halo.material.clone();
  ring.userData.halo.material.color.setHex(0x7ddc7d);
}

export function buildBoat() {
  const group = new THREE.Group();
  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(16, 4, 6),
    new THREE.MeshLambertMaterial({ color: 0x2f6b8a }),
  );
  hull.position.y = 1.5;
  group.add(hull);
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(6, 4, 5),
    new THREE.MeshLambertMaterial({ color: 0xf2ead8 }),
  );
  cabin.position.set(-1, 5, 0);
  group.add(cabin);
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.4, 12, 6),
    new THREE.MeshLambertMaterial({ color: 0x8a6a4a }),
  );
  mast.position.set(2, 9, 0);
  group.add(mast);
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 3),
    new THREE.MeshBasicMaterial({ color: 0xff5a2a, side: THREE.DoubleSide }),
  );
  flag.position.set(4.5, 13, 0);
  group.add(flag);
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(1.4, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffd27a }),
  );
  beacon.position.set(2, 15.5, 0);
  group.add(beacon);
  group.userData.beacon = beacon;
  return group;
}

export function buildWorld(scene) {
  buildSkyDome(scene);
  buildSun(scene);
  buildSea(scene);
  buildTerrain(scene);
  buildStripMesh(scene, RUNWAY, true);
  buildStripMesh(scene, STRIP, false);
  buildLighthouse(scene);
  const clouds = buildClouds(scene);
  return {
    terrainHeight,
    clouds,
    update(dt, timeS) {
      // Clouds drift downwind; the sun glitter stays put.
      for (const c of clouds) {
        c.position.x += c.userData.drift * dt;
        if (c.position.x > 3400) c.position.x = -3400;
      }
    },
  };
}
