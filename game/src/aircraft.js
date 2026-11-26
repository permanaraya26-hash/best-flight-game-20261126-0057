// SKYFERRY aircraft: three courier planes built from simple parts so each
// one reads as a machine, not a drawing — fuselage, wings, tail, canopy,
// gear and nav lights, with a spinning prop on the prop planes.
import * as THREE from 'three';

function mat(color, opts = {}) {
  return new THREE.MeshLambertMaterial({ color, ...opts });
}

function addBox(group, w, h, d, color, x, y, z, opts) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts));
  m.position.set(x, y, z);
  group.add(m);
  return m;
}

function addCyl(group, rTop, rBottom, len, color, x, y, z, rotX = 0, rotZ = 0, seg = 10) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, len, seg), mat(color));
  m.position.set(x, y, z);
  m.rotation.x = rotX; m.rotation.z = rotZ;
  group.add(m);
  return m;
}

// Aircraft forward is +Z in local space (nose at +Z). The flight model
// rotates the group by heading/pitch/bank.
export function buildAircraft(def) {
  const g = new THREE.Group();
  const body = def.color;
  const trim = def.trim;

  // Fuselage: a tapered cylinder nose-to-tail.
  const fus = addCyl(g, 1.1, 1.5, 9.5, body, 0, 0, 0, Math.PI / 2, 0, 12);
  fus.scale.set(1, 1, 1);
  // Nose cone.
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.6, 12), mat(trim));
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0, 6);
  g.add(nose);
  // Tail cone.
  const tail = new THREE.Mesh(new THREE.ConeGeometry(1.5, 3.2, 12), mat(trim));
  tail.rotation.x = -Math.PI / 2;
  tail.position.set(0, 0.15, -6.2);
  g.add(tail);
  // Canopy: a tinted glass bubble the pilot sits under.
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 14, 10),
    new THREE.MeshPhongMaterial({ color: 0x9fd8e8, shininess: 120, specular: 0xffffff, transparent: true, opacity: 0.9 }),
  );
  canopy.scale.set(1, 0.72, 1.9);
  canopy.position.set(0, 0.95, 2.2);
  g.add(canopy);
  // Main wings with slight dihedral.
  const wingL = addBox(g, 7.2, 0.32, 2.6, body, -4.4, 0.15, 0.6);
  wingL.rotation.z = 0.07;
  const wingR = addBox(g, 7.2, 0.32, 2.6, body, 4.4, 0.15, 0.6);
  wingR.rotation.z = -0.07;
  // Wingtip stripes.
  addBox(g, 0.9, 0.36, 2.6, trim, -7.6, 0.42, 0.6);
  addBox(g, 0.9, 0.36, 2.6, trim, 7.6, 0.42, 0.6);
  // Horizontal stabiliser + vertical fin.
  addBox(g, 4.6, 0.26, 1.7, body, 0, 0.35, -6.4);
  const fin = addBox(g, 0.3, 2.6, 2.2, trim, 0, 1.4, -6.6);
  fin.rotation.x = -0.12;
  // Tail stripe along the fuselage.
  addBox(g, 0.2, 0.5, 8.6, trim, 0, -0.7, -0.4);

  let prop = null;
  if (def.kind === 'prop') {
    // Two-blade prop on the nose + spinner.
    prop = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.55, 7.6, 0.22), mat(0x2b2b33));
    prop.add(blade);
    const blade2 = blade.clone();
    blade2.rotation.z = Math.PI / 2;
    prop.add(blade2);
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.4, 10), mat(trim));
    spinner.rotation.x = Math.PI / 2;
    spinner.position.z = 0.5;
    prop.add(spinner);
    prop.position.set(0, 0, 7.5);
    g.add(prop);
  } else if (def.kind === 'jet') {
    // Twin intakes and a jet exhaust.
    addCyl(g, 0.85, 0.95, 2.6, 0x3a3f4a, -1.7, -0.2, 3.4, Math.PI / 2, 0, 10);
    addCyl(g, 0.85, 0.95, 2.6, 0x3a3f4a, 1.7, -0.2, 3.4, Math.PI / 2, 0, 10);
    const nozzle = addCyl(g, 0.8, 0.6, 1.6, 0x222222, 0, 0, -8.2, Math.PI / 2, 0, 10);
    nozzle.material = new THREE.MeshBasicMaterial({ color: 0xff8a3d });
    // Swept wings: rotate the wing boxes back a little.
    wingL.rotation.y = 0.22; wingR.rotation.y = -0.22;
  }
  if (def.floats) {
    // Twin floats on struts, so the Heron can sit on water.
    for (const side of [-1, 1]) {
      const fl = addCyl(g, 0.55, 0.55, 6.4, 0xf2ead8, side * 2.6, -1.7, 1.2, Math.PI / 2, 0, 8);
      fl.scale.set(1, 1, 1);
      addBox(g, 0.24, 1.2, 0.24, 0x555555, side * 2.6, -0.9, 2.6);
      addBox(g, 0.24, 1.2, 0.24, 0x555555, side * 2.6, -0.9, -0.2);
    }
  }
  // Landing gear: two wheels + a nose wheel.
  for (const side of [-1, 1]) {
    addCyl(g, 0.12, 0.12, 1.3, 0x888888, side * 1.4, -1.5, 2.4, 0, 0, 6);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.4, 12), mat(0x1a1a1a));
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * 1.4, -2.1, 2.4);
    g.add(wheel);
  }
  addCyl(g, 0.1, 0.1, 1.1, 0x888888, 0, -1.4, 5.2, 0, 0, 6);
  const noseWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.34, 12), mat(0x1a1a1a));
  noseWheel.rotation.z = Math.PI / 2;
  noseWheel.position.set(0, -1.9, 5.2);
  g.add(noseWheel);

  // Nav lights: red port, green starboard, white tail strobe (lit).
  const navMat = (c) => new THREE.MeshBasicMaterial({ color: c });
  const port = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), navMat(0xff2a2a));
  port.position.set(-8, 0.3, 0.6); g.add(port);
  const star = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), navMat(0x2aff5a));
  star.position.set(8, 0.3, 0.6); g.add(star);
  const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), navMat(0xffffff));
  strobe.position.set(0, 0.4, -7.8); g.add(strobe);

  g.userData.prop = prop;
  g.userData.strobe = strobe;
  g.userData.def = def;
  return g;
}

// Spin the prop with speed, and blink the tail strobe once a second.
export function animateAircraft(group, speedKt, timeS) {
  const prop = group.userData.prop;
  if (prop) prop.rotation.z += (0.25 + speedKt * 0.06);
  const strobe = group.userData.strobe;
  if (strobe) {
    const on = (timeS % 1) < 0.12;
    strobe.material.color.setHex(on ? 0xffffff : 0x554444);
  }
}
