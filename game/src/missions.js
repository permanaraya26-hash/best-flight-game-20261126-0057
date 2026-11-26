// SKYFERRY missions: five sorties with different goals, one runner that
// owns the rings, the drifting boat and the score. The flight model reports
// landings and crashes; this module turns them into mission outcomes.
import * as THREE from 'three';
import { SCORE, RUNWAY, STRIP } from './config.js';
import { buildRing, ringPassed, buildBoat } from './world.js';
import { msToKt } from './flight.js';

function dist3(ax, ay, az, bx, by, bz) {
  return Math.hypot(ax - bx, ay - by, az - bz);
}

export class MissionRunner {
  constructor(scene, mission) {
    this.scene = scene;
    this.mission = mission;
    this.score = 0;
    this.ringIndex = 0;
    this.ringMeshes = [];
    this.done = false;
    this.failed = false;
    this.timeLeft = mission.timeLimitS;
    this.photoHold = 0;
    this.boatFound = false;
    this.boatAngle = 0;
    this.lastBoatBearing = null;
    this.boat = null;
    this.boatPos = null;
    this.completeReason = '';
    this.events = [];
  }

  start() {
    const m = this.mission;
    for (const [x, y, z] of m.rings) {
      const ring = buildRing(x, y, z);
      this.scene.add(ring);
      this.ringMeshes.push(ring);
    }
    if (m.id === 'search') {
      this.boat = buildBoat();
      this.boatPos = new THREE.Vector3(-1600, 0, 1100);
      this.boat.position.copy(this.boatPos);
      this.scene.add(this.boat);
    }
    this.updateTargetMarker();
  }

  dispose() {
    for (const r of this.ringMeshes) this.scene.remove(r);
    if (this.boat) this.scene.remove(this.boat);
    this.ringMeshes = [];
    this.boat = null;
  }

  // The current objective point, for the HUD bearing arrow.
  getTarget() {
    const m = this.mission;
    if (m.id === 'search') {
      if (!this.boatFound) return this.boatPos ? { x: this.boatPos.x, y: 40, z: this.boatPos.z, label: 'SEARCH AREA' } : null;
      if (!this.done) return { x: RUNWAY.x, y: RUNWAY.y + 30, z: RUNWAY.z, label: 'RUNWAY' };
    }
    if (this.ringIndex < this.ringMeshes.length) {
      const p = this.ringMeshes[this.ringIndex].position;
      return { x: p.x, y: p.y, z: p.z, label: m.id === 'photo' ? 'PHOTO RING' : `RING ${this.ringIndex + 1}/${this.ringMeshes.length}` };
    }
    if (m.finish === 'runway') return { x: RUNWAY.x, y: RUNWAY.y + 30, z: RUNWAY.z, label: 'RUNWAY' };
    if (m.finish === 'strip') return { x: STRIP.x, y: STRIP.y + 30, z: STRIP.z, label: 'EMERGENCY STRIP' };
    return null;
  }

  updateTargetMarker() {
    // Only the next ring glows bright; passed rings are green, later ones dim.
    this.ringMeshes.forEach((ring, i) => {
      const mat = ring.userData.torus.material;
      if (i < this.ringIndex) return; // already green
      const active = i === this.ringIndex;
      mat.color.setHex(active ? 0xffb347 : 0x8a6a9a);
      ring.userData.halo.material.color.setHex(active ? 0xffb347 : 0x8a6a9a);
      ring.userData.halo.material.opacity = active ? 0.28 : 0.1;
    });
  }

  update(dt, flight, timeS) {
    this.events.length = 0;
    if (this.done || this.failed) return this.events;
    const m = this.mission;
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.failed = true;
      this.events.push({ type: 'timeout' });
      return this.events;
    }

    // Ring pulse + boat drift.
    for (let i = 0; i < this.ringMeshes.length; i++) {
      const ring = this.ringMeshes[i];
      ring.position.y = ring.userData.baseY + Math.sin(timeS * 0.8 + i * 1.3) * 2;
      const s = 1 + 0.03 * Math.sin(timeS * 2 + i);
      ring.scale.setScalar(s);
    }
    if (this.boat) {
      // Drifts downwind (toward 65°) at ~3 m/s, bobbing on the swell.
      this.boatPos.x += Math.sin((65 * Math.PI) / 180) * 3 * dt;
      this.boatPos.z += -Math.cos((65 * Math.PI) / 180) * 3 * dt;
      this.boatPos.y = Math.sin(timeS * 0.9) * 0.8;
      this.boat.position.copy(this.boatPos);
      this.boat.rotation.y = Math.sin(timeS * 0.4) * 0.2;
      this.boat.userData.beacon.material.color.setHex((timeS % 1) < 0.5 ? 0xffd27a : 0xff5a2a);
    }

    // Next ring.
    if (this.ringIndex < this.ringMeshes.length) {
      const ring = this.ringMeshes[this.ringIndex];
      const d = dist3(flight.x, flight.y, flight.z, ring.position.x, ring.position.y, ring.position.z);
      if (m.id === 'photo') {
        // Photo run: hold steady inside the ring, slow and level.
        const steady = Math.abs(flight.bank) < 0.18 && Math.abs(flight.pitch) < 0.18 && msToKt(flight.speedMs) < 75;
        if (d < 30 && steady) {
          this.photoHold += dt;
          this.events.push({ type: 'photo-hold', hold: this.photoHold });
          if (this.photoHold >= 3) {
            this.score += SCORE.photo;
            this.complete('photo', 'Crater photographed — the survey team has its shot.');
            return this.events;
          }
        } else {
          this.photoHold = Math.max(0, this.photoHold - dt * 2);
        }
      } else if (d < 30) {
        ringPassed(ring);
        this.ringIndex++;
        this.score += SCORE.ring;
        this.events.push({ type: 'ring', n: this.ringIndex, total: this.ringMeshes.length });
        this.updateTargetMarker();
        if (m.finish === 'race' && this.ringIndex >= this.ringMeshes.length) {
          this.score += Math.round(this.timeLeft) * SCORE.timeBonusPerSec;
          this.complete('race', `All 6 rings in ${Math.round(m.timeLimitS - this.timeLeft)} s.`);
          return this.events;
        }
      }
    }

    // Search mission: spot the boat, then circle it.
    if (m.id === 'search' && this.boat) {
      const d = Math.hypot(flight.x - this.boatPos.x, flight.z - this.boatPos.z);
      if (!this.boatFound && d < 260 && flight.y < 320) {
        this.boatFound = true;
        this.score += SCORE.boatFound;
        this.events.push({ type: 'boat-found' });
      } else if (this.boatFound && this.boatAngle < Math.PI * 2 * 0.95) {
        const bearing = Math.atan2(flight.x - this.boatPos.x, -(flight.z - this.boatPos.z));
        if (this.lastBoatBearing !== null) {
          let delta = bearing - this.lastBoatBearing;
          if (delta > Math.PI) delta -= Math.PI * 2;
          if (delta < -Math.PI) delta += Math.PI * 2;
          if (Math.abs(delta) < 0.2) this.boatAngle += Math.abs(delta);
        }
        this.lastBoatBearing = bearing;
        if (this.boatAngle >= Math.PI * 2 * 0.95) {
          this.score += SCORE.boatCircled;
          this.events.push({ type: 'boat-circled' });
        }
      }
    }

    // Landings finish the delivery, search and emergency sorties — but only
    // once the route is flown: landing early is a landing, not a completion.
    if ((m.finish === 'runway' || m.finish === 'search') && flight.ground && flight.outcome && flight.outcome.startsWith('landed')) {
      if (this.ringIndex < this.ringMeshes.length) {
        this.events.push({ type: 'landed-early' });
      } else if (m.finish === 'search' && !this.boatFound) {
        // Landed before finding the boat: a landing, not a completion.
        this.events.push({ type: 'landed-early' });
      } else if (m.finish === 'search' && this.boatAngle < Math.PI * 2 * 0.95) {
        this.events.push({ type: 'landed-early' });
      } else {
        this.score += flight.outcome === 'landed-smooth' ? SCORE.smoothLanding : SCORE.roughLanding;
        this.score += Math.round(flight.fuel) * SCORE.fuelBonusPerPct;
        this.complete('landing', flight.outcome === 'landed-smooth' ? 'Smooth touchdown. Parcel delivered.' : 'Down safe — a rough one, but the parcel survived.');
        return this.events;
      }
    }
    if (m.finish === 'strip' && flight.ground && flight.outcome && flight.outcome.startsWith('landed')) {
      this.score += flight.outcome === 'landed-smooth' ? SCORE.smoothLanding : SCORE.roughLanding;
      this.complete('landing', 'Emergency landing on Coral Spit. You made it.');
      return this.events;
    }
    // Water landing in the Heron also counts as a safe finish for search.
    if (m.id === 'search' && flight.ground && flight.outcome === 'water' && this.boatAngle >= Math.PI * 2 * 0.95) {
      this.score += SCORE.smoothLanding;
      this.complete('landing', 'Water landing beside the boat — supplies delivered.');
      return this.events;
    }
    return this.events;
  }

  complete(kind, reason) {
    this.done = true;
    this.completeReason = reason;
    this.events.push({ type: 'complete', kind, reason });
  }

  progressText() {
    const m = this.mission;
    if (m.id === 'photo') {
      return this.ringIndex >= 0 ? `Hold steady in the ring: ${this.photoHold.toFixed(1)} / 3.0 s` : '';
    }
    if (m.id === 'search') {
      if (!this.boatFound) return 'Scan the water near Twin Peaks…';
      if (this.boatAngle < Math.PI * 2 * 0.95) return `Circle the boat: ${Math.round((this.boatAngle / (Math.PI * 2)) * 100)}%`;
      return 'Boat circled — land on the runway.';
    }
    if (m.id === 'race') return `Rings ${this.ringIndex}/${this.ringMeshes.length} · ${Math.ceil(this.timeLeft)} s left`;
    if (this.ringMeshes.length) return `Rings ${this.ringIndex}/${this.ringMeshes.length} · ${Math.ceil(this.timeLeft)} s left`;
    return `${Math.ceil(this.timeLeft)} s left`;
  }
}
