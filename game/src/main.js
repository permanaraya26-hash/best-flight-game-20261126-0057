// SKYFERRY main: wires the world, the flight model, the missions, the HUD
// and the sound together, and runs the game loop. Chase camera, title
// screen, pause, landings, crashes and the end screen all live here.
import * as THREE from 'three';
import { MISSIONS, AIRCRAFT } from './config.js';
import { buildWorld, terrainHeight } from './world.js';
import { buildAircraft, animateAircraft } from './aircraft.js';
import { FlightState, msToKt } from './flight.js';
import { MissionRunner } from './missions.js';
import { Hud } from './hud.js';
import { SoundEngine } from './audio.js';

const canvas = document.getElementById('scene');
const hud = new Hud();
const sound = new SoundEngine();

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
} catch {
  document.body.innerHTML = '<p style="padding:40px;font-family:sans-serif">SKYFERRY needs WebGL. Please open it in desktop Chrome.</p>';
  throw new Error('WebGL unavailable');
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.5, 20000);
const world = buildWorld(scene);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---- Game state -----------------------------------------------------------
let state = 'title'; // title | flying | paused | ended
let missionIndex = 0;
let craftIndex = 0;
let flight = null;
let mission = null;
let plane = null;
let timeS = 0;
let endTimer = null;

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot'); // cover | title | race | landed

// ---- Input ----------------------------------------------------------------
const keys = new Set();
let drag = { active: false, x: 0, y: 0 };
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  keys.add(e.code);
  sound.ensure();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyP' && (state === 'flying' || state === 'paused')) togglePause();
  if (e.code === 'KeyR' && (state === 'flying' || state === 'ended' || state === 'paused')) startMission(missionIndex, craftIndex);
  if (e.code === 'KeyM' && state === 'title') { missionIndex = (missionIndex + 1) % MISSIONS.length; refreshPick(); }
  if (e.code === 'KeyG' && flight) { flight.gearDown = !flight.gearDown; hud.toast(flight.gearDown ? 'Gear down' : 'Gear up — mind the belly'); }
  if (e.code === 'Escape' && state !== 'title') showTitle();
  if (e.code === 'Enter' && state === 'title') startMission(missionIndex, craftIndex);
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('pointerdown', (e) => { drag.active = true; drag.x = 0; drag.y = 0; sound.ensure(); });
window.addEventListener('pointermove', (e) => {
  if (!drag.active) return;
  drag.x = Math.max(-1, Math.min(1, drag.x + e.movementX * 0.004));
  drag.y = Math.max(-1, Math.min(1, drag.y + e.movementY * 0.004));
});
window.addEventListener('pointerup', () => { drag.active = false; drag.x = 0; drag.y = 0; });

function readInput() {
  const pitch = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0) - drag.y;
  const bank = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0) + drag.x;
  return {
    throttleUp: keys.has('KeyW'),
    throttleDown: keys.has('KeyS'),
    pitch: Math.max(-1, Math.min(1, pitch)),
    bank: Math.max(-1, Math.min(1, bank)),
  };
}

// ---- Title screen ---------------------------------------------------------
const missionPick = document.getElementById('missionPick');
const craftPick = document.getElementById('craftPick');
MISSIONS.forEach((m, i) => {
  const b = document.createElement('button');
  b.innerHTML = `<div class="t">${m.name} — ${m.short}</div><div class="d">${m.brief}</div>`;
  b.addEventListener('click', () => { missionIndex = i; refreshPick(); });
  missionPick.appendChild(b);
});
AIRCRAFT.forEach((c, i) => {
  const b = document.createElement('button');
  b.innerHTML = `<div class="t">${c.name}</div><div class="d">${c.desc}<br>Max ${c.maxSpeedKt} kt · stall ${c.stallKt} kt</div>`;
  b.addEventListener('click', () => { craftIndex = i; refreshPick(); });
  craftPick.appendChild(b);
});
function refreshPick() {
  [...missionPick.children].forEach((b, i) => b.classList.toggle('sel', i === missionIndex));
  [...craftPick.children].forEach((b, i) => b.classList.toggle('sel', i === craftIndex));
  // Default aircraft follows the mission's suggestion unless the pilot picked.
  const suggested = AIRCRAFT.findIndex((c) => c.id === MISSIONS[missionIndex].craft);
  if (suggested >= 0 && !craftPick.children[craftIndex].classList.contains('picked')) craftIndex = suggested;
  [...craftPick.children].forEach((b, i) => b.classList.toggle('sel', i === craftIndex));
}
craftPick.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) b.classList.add('picked');
});
document.getElementById('flyBtn').addEventListener('click', () => startMission(missionIndex, craftIndex));
document.getElementById('howBtn').addEventListener('click', () => {
  const t = document.getElementById('howText');
  t.hidden = !t.hidden;
});
document.getElementById('againBtn').addEventListener('click', () => startMission(missionIndex, craftIndex));
document.getElementById('menuBtn').addEventListener('click', showTitle);
refreshPick();

function showTitle() {
  state = 'title';
  clearTimeout(endTimer);
  document.getElementById('endScreen').hidden = true;
  document.getElementById('titleScreen').hidden = false;
  document.getElementById('hud').style.visibility = 'hidden';
  if (mission) mission.dispose();
  mission = null;
  if (plane) { scene.remove(plane); plane = null; }
  // Park a plane on the runway as the title backdrop.
  plane = buildAircraft(AIRCRAFT[craftIndex]);
  plane.position.set(300, 64, 1420);
  plane.rotation.set(0, Math.PI / 2, 0);
  scene.add(plane);
  hud.announce('SKYFERRY title screen. Choose a mission and an aircraft, then fly.');
}

// ---- Mission lifecycle ----------------------------------------------------
function startMission(mi, ci) {
  missionIndex = mi;
  craftIndex = ci;
  clearTimeout(endTimer);
  const m = MISSIONS[mi];
  const craft = AIRCRAFT[ci];
  if (mission) mission.dispose();
  if (plane) scene.remove(plane);
  document.getElementById('titleScreen').hidden = true;
  document.getElementById('endScreen').hidden = true;
  document.getElementById('hud').style.visibility = 'visible';
  flight = new FlightState(craft, m.start);
  flight.fuel = m.fuel;
  mission = new MissionRunner(scene, m);
  mission.start();
  plane = buildAircraft(craft);
  scene.add(plane);
  hud.setMission(m, craft.name);
  hud.banner(m.name, m.tip, 3600);
  hud.announce(`${m.name}. ${m.objective}`);
  state = 'flying';
  sound.ensure();
}

function togglePause() {
  if (state === 'flying') {
    state = 'paused';
    hud.banner('PAUSED', 'Press P to keep flying', 999999);
  } else if (state === 'paused') {
    state = 'flying';
    document.getElementById('banner').classList.remove('show');
  }
}

function showEnd(title, sub, statsHtml) {
  state = 'ended';
  document.getElementById('endTitle').textContent = title;
  document.getElementById('endSub').textContent = sub;
  document.getElementById('endStats').innerHTML = statsHtml;
  document.getElementById('endScreen').hidden = false;
}

function endStatsHtml(extra) {
  const m = MISSIONS[missionIndex];
  return [
    `MISSION&nbsp;&nbsp;<b>${m.name}</b>`,
    `SCORE&nbsp;&nbsp;&nbsp;&nbsp;<b>${mission.score}</b>`,
    `FUEL LEFT&nbsp;<b>${Math.round(flight.fuel)}%</b>`,
    `TIME LEFT&nbsp;<b>${Math.max(0, Math.ceil(mission.timeLeft))} s</b>`,
    extra || '',
  ].join('<br>');
}

// ---- Flight events --------------------------------------------------------
function handleFlightEvents(events) {
  for (const ev of events) {
    if (ev === 'fuel-empty') hud.toast('⚠ Fuel empty — gliding now. Find a runway!', 5000);
    if (ev === 'edge') hud.toast('Turn back — you are leaving the archipelago.');
    if (ev === 'crashed-terrain') {
      sound.crash();
      endTimer = setTimeout(() => showEnd('CRASHED', 'You hit the terrain. The courier service sends its regards — and a bill.', endStatsHtml('DAMAGE&nbsp;&nbsp;<b>100% — airframe lost</b>')), 900);
    }
    if (ev === 'crashed-water') {
      sound.crash();
      endTimer = setTimeout(() => showEnd('DITCHED', 'Into the sea. The parcel is soaked, the pilot is swimming.', endStatsHtml('DAMAGE&nbsp;&nbsp;<b>100% — airframe lost</b>')), 900);
    }
    if (ev === 'landed-smooth' || ev === 'landed-rough') {
      if (ev === 'landed-smooth') sound.success();
      hud.toast(ev === 'landed-smooth' ? 'Smooth touchdown!' : 'Down — a rough one. Check the airframe.');
    }
    if (ev === 'water-landing') sound.success();
    if (ev === 'takeoff') { sound.success(); hud.toast('Airborne again — keep flying the mission.'); }
  }
}

function handleMissionEvents(events) {
  for (const ev of events) {
    if (ev.type === 'ring') {
      sound.ring();
      hud.toast(`Ring ${ev.n}/${ev.total} — +100`);
      hud.announce(`Ring ${ev.n} of ${ev.total}.`);
    }
    if (ev.type === 'photo-hold') {
      // Small progress readout in the mission card is enough; keep it quiet.
    }
    if (ev.type === 'boat-found') {
      sound.ring();
      hud.banner('BOAT SPOTTED', 'Circle it once so the crew knows you see them', 3000);
    }
    if (ev.type === 'boat-circled') {
      sound.ring();
      hud.banner('BOAT CIRCLED', 'They see you — now land and drop the supplies', 3000);
    }
    if (ev.type === 'landed-early') {
      hud.toast('Landed — but the mission is not finished yet. Take off and keep flying!');
    }
    if (ev.type === 'timeout') {
      sound.crash();
      showEnd('TIME UP', 'The clock ran out. The archipelago keeps its secrets for today.', endStatsHtml(''));
    }
    if (ev.type === 'complete') {
      sound.success();
      const reason = ev.reason;
      endTimer = setTimeout(() => showEnd('MISSION COMPLETE', reason, endStatsHtml('REPUTATION <b>★★★★☆ — the islands talk</b>')), 1400);
    }
  }
}

// ---- Camera ----------------------------------------------------------------
const camTarget = new THREE.Vector3();
const camPos = new THREE.Vector3();
let camInit = false;

function updateCamera(dt) {
  if (!plane || !flight) return;
  const fwd = new THREE.Vector3(Math.sin(flight.heading), 0, -Math.cos(flight.heading));
  const up = new THREE.Vector3(0, 1, 0);
  // Chase: behind and above, slightly to the side so the wing reads.
  const desired = new THREE.Vector3(flight.x, flight.y, flight.z)
    .addScaledVector(fwd, -30)
    .addScaledVector(up, 9)
    .add(new THREE.Vector3(Math.cos(flight.heading), 0, Math.sin(flight.heading)).multiplyScalar(-4));
  const look = new THREE.Vector3(flight.x, flight.y, flight.z).addScaledVector(fwd, 55);
  if (!camInit) {
    camPos.copy(desired);
    camTarget.copy(look);
    camInit = true;
  }
  camPos.lerp(desired, 1 - Math.pow(0.001, dt));
  camTarget.lerp(look, 1 - Math.pow(0.0005, dt));
  camera.position.copy(camPos);
  camera.lookAt(camTarget);
}

function updateTitleCamera(dt) {
  // Slow orbit over the archipelago with the volcano in frame.
  const a = timeS * 0.03;
  camera.position.set(Math.sin(a) * 2400, 620 + Math.sin(timeS * 0.05) * 60, Math.cos(a) * 2400);
  camera.lookAt(-600, 180, -800);
}

// ---- Main loop --------------------------------------------------------------
const clock = new THREE.Clock();
let readyFlagSet = false;

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  timeS += dt;
  world.update(dt, timeS);

  if (state === 'flying' && flight && mission) {
    const input = readInput();
    const fevents = flight.step(dt, input, terrainHeight, timeS);
    handleFlightEvents(fevents);
    const mevents = mission.update(dt, flight, timeS);
    handleMissionEvents(mevents);
    // Keep the plane mesh on the flight state.
    plane.position.set(flight.x, flight.y, flight.z);
    plane.rotation.order = 'YXZ';
    plane.rotation.set(-flight.pitch, Math.PI - flight.heading, -flight.bank);
    animateAircraft(plane, flight.speedKt, timeS);
    hud.update(flight, mission, mission.score, mission.getTarget());
    sound.update(flight.throttle, flight.speedKt, true);
    updateCamera(dt);
    if (flight.stalled && Math.floor(timeS * 2) % 2 === 0) hud.announce('Stall — lower the nose, add throttle.');
  } else if (state === 'title') {
    updateTitleCamera(dt);
    if (plane) animateAircraft(plane, 0, timeS);
    sound.update(0, 0, false);
  } else if (state === 'ended' && flight && plane) {
    plane.position.set(flight.x, flight.y, flight.z);
    plane.rotation.order = 'YXZ';
    plane.rotation.set(-flight.pitch, Math.PI - flight.heading, -flight.bank);
    animateAircraft(plane, 0, timeS);
    // Camera stays where the end screen staged it; no chase updates.
    sound.update(0, 0, false);
  }
  // Paused: render the frozen frame, no simulation.

  renderer.render(scene, camera);
  if (!readyFlagSet) {
    readyFlagSet = true;
    window.__skyferryReady = true;
    window.__skyferryState = () => ({ state, mission: missionIndex, score: mission ? mission.score : 0, fuel: flight ? Math.round(flight.fuel) : null, bank: flight ? +flight.bank.toFixed(2) : null, pitch: flight ? +flight.pitch.toFixed(2) : null, heading: flight ? flight.headingDeg : null });
    // Test hook for the maker's own play-test script; inert unless called.
    window.__skyferryDebug = () => ({ flight, mission, state });
  }
}

// ---- Screenshot hooks -------------------------------------------------------
// ?shot=cover|race|landed|search — deterministic staged states so the
// screenshots show the real game mid-flight, with no human input.
function applyShot() {
  if (!shotMode || shotMode === 'title') {
    showTitle();
    return;
  }
  const fixed = (fn, steps = 150) => {
    for (let i = 0; i < steps; i++) fn();
  };
  if (shotMode === 'cover') {
    startMission(0, 0);
    // Fly the parcel route a little: ring 1 and the runway dead ahead.
    flight.x = 300; flight.y = 235; flight.z = 1750;
    flight.heading = 0; flight.pitch = 0.02; flight.bank = 0.05;
    flight.speedMs = 42; flight.throttle = 0.72;
    fixed(() => { flight.step(1 / 60, { throttleUp: false, throttleDown: false, pitch: 0, bank: 0 }, terrainHeight, timeS); });
    mission.update(0.1, flight, timeS);
  } else if (shotMode === 'race') {
    startMission(3, 2);
    flight.x = 300; flight.y = 210; flight.z = 1750;
    flight.heading = 0.05; flight.pitch = 0; flight.bank = -0.08;
    flight.speedMs = 55; flight.throttle = 0.9;
    fixed(() => { flight.step(1 / 60, { throttleUp: false, throttleDown: false, pitch: 0, bank: 0 }, terrainHeight, timeS); });
    mission.update(0.1, flight, timeS);
  } else if (shotMode === 'search') {
    startMission(2, 1);
    flight.x = -1150; flight.y = 190; flight.z = 800;
    flight.heading = 2.4; flight.pitch = -0.03; flight.bank = 0.2;
    flight.speedMs = 40; flight.throttle = 0.6;
    fixed(() => { flight.step(1 / 60, { throttleUp: false, throttleDown: false, pitch: 0, bank: 0 }, terrainHeight, timeS); });
    mission.update(0.1, flight, timeS);
  } else if (shotMode === 'landed') {
    startMission(0, 0);
    // Stage a completed delivery: parked on the runway, end screen up.
    flight.x = RUNWAY_X; flight.y = 64; flight.z = 1300;
    flight.heading = Math.PI / 2; // parked along the runway (heading 090)
    flight.ground = true;
    flight.outcome = 'landed-smooth';
    flight.speedMs = 0;
    flight.throttle = 0;
    mission.ringIndex = mission.ringMeshes.length;
    mission.score = 550;
    mission.done = true;
    mission.completeReason = 'Smooth touchdown. Parcel delivered.';
    plane.position.set(flight.x, flight.y, flight.z);
    plane.rotation.order = 'YXZ';
    plane.rotation.set(0, Math.PI - flight.heading, 0);
    hud.update(flight, mission, mission.score, mission.getTarget());
    // Frame the parked plane from a low three-quarter angle, with the end
    // card shifted right so the aircraft stays visible on the left.
    camera.position.set(flight.x - 62, flight.y + 26, flight.z + 44);
    camera.lookAt(flight.x + 8, flight.y + 2, flight.z - 4);
    document.querySelector('#endScreen .card').style.transform = 'translateX(190px)';
    showEnd('MISSION COMPLETE', mission.completeReason, endStatsHtml('REPUTATION <b>★★★★☆ — the islands talk</b>'));
    state = 'ended';
    return;
  }
  // Frame the chase camera on the staged flight before the first shot.
  plane.position.set(flight.x, flight.y, flight.z);
  plane.rotation.order = 'YXZ';
  plane.rotation.set(-flight.pitch, Math.PI - flight.heading, -flight.bank);
  camInit = false;
  updateCamera(1);
  hud.update(flight, mission, mission.score, mission.getTarget());
}
const RUNWAY_X = 300;

applyShot();
if (!shotMode) showTitle();
frame();
