// SKYFERRY flight model: arcade flight with real trade-offs. Speed follows
// throttle, bank turns the nose, pitch trades speed for height, and below
// stall speed the wing stops flying and the nose drops. Fuel, wind and the
// ground are all decisions, not decoration.
import { WORLD, RUNWAY, STRIP } from './config.js';

export const MS_PER_KT = 0.514444;
export const ktToMs = (kt) => kt * MS_PER_KT;
export const msToKt = (ms) => ms / MS_PER_KT;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function windVector(timeS) {
  // Wind blows TOWARDS windFromDeg+180; gusts breathe with a slow sine.
  const from = (WORLD.windFromDeg * Math.PI) / 180;
  const gust = 1 + 0.35 * Math.sin(timeS * 0.23) + 0.15 * Math.sin(timeS * 0.71);
  const speedMs = ktToMs(WORLD.windBaseKt) * gust;
  // Direction the wind travels: from 245° means it pushes toward 65°.
  const to = from + Math.PI;
  return { x: Math.sin(to) * speedMs, z: -Math.cos(to) * speedMs, kt: msToKt(speedMs) };
}

function onStrip(x, z, strip) {
  // Heading direction in (x, z) is (sin θ, -cos θ); across is (cos θ, sin θ).
  const a = (strip.headingDeg * Math.PI) / 180;
  const dx = x - strip.x;
  const dz = z - strip.z;
  const along = dx * Math.sin(a) - dz * Math.cos(a);
  const across = dx * Math.cos(a) + dz * Math.sin(a);
  return Math.abs(along) <= strip.length / 2 && Math.abs(across) <= strip.width / 2;
}

export class FlightState {
  constructor(def, start) {
    this.def = def;
    this.x = start.x; this.y = start.y; this.z = start.z;
    this.heading = (start.headingDeg * Math.PI) / 180;
    this.pitch = 0;          // rad, + = nose up
    this.bank = 0;           // rad, + = right wing down
    this.speedMs = ktToMs(start.speedKt);
    this.throttle = 0.62;
    this.fuel = 100;
    this.damage = 0;
    this.gearDown = true;
    this.verticalSpeed = 0;
    this.stalled = false;
    this.engineOut = false;
    this.ground = false;     // true once landed or crashed
    this.outcome = null;     // 'landed-smooth' | 'landed-rough' | 'water' | 'crashed-terrain' | 'crashed-water'
    this.events = [];
  }

  step(dt, input, terrainHeight, timeS) {
    this.events.length = 0;
    if (this.ground) {
      // A safe landing is not the end of the sortie: power up to take off
      // again. A crash stays a crash.
      const safe = this.outcome === 'landed-smooth' || this.outcome === 'landed-rough' || this.outcome === 'water';
      if (safe) {
        if (input.throttleUp) this.throttle = clamp(this.throttle + 0.55 * dt, 0, 1);
        if (input.throttleDown) this.throttle = clamp(this.throttle - 0.55 * dt, 0, 1);
        const target = ktToMs(this.def.maxSpeedKt) * (0.12 + 0.88 * this.throttle);
        this.speedMs += clamp(target - this.speedMs, -8 * dt, 10 * dt);
        if (this.throttle > 0.75 && this.speedMs > ktToMs(this.def.stallKt) + 3) {
          this.ground = false;
          this.outcome = null;
          this.y += 2;
          this.events.push('takeoff');
        }
      }
      return this.events;
    }
    const def = this.def;

    // Throttle.
    if (input.throttleUp) this.throttle = clamp(this.throttle + 0.55 * dt, 0, 1);
    if (input.throttleDown) this.throttle = clamp(this.throttle - 0.55 * dt, 0, 1);
    if (this.fuel <= 0 && !this.engineOut) {
      this.engineOut = true;
      this.throttle = 0;
      this.events.push('fuel-empty');
    }

    // Fuel burn: throttle is the big lever, speed is the small one.
    if (this.fuel > 0) {
      this.fuel = Math.max(0, this.fuel - def.fuelBurn * (0.1 + this.throttle) * 0.45 * dt);
    }

    // Speed chases the throttle, slower when climbing.
    const target = ktToMs(def.maxSpeedKt) * (0.12 + 0.88 * this.throttle);
    const climbPenalty = Math.max(0, Math.sin(this.pitch)) * 14;
    const rate = def.accel * (target > this.speedMs ? 1 : 0.7);
    this.speedMs += clamp(target - climbPenalty - this.speedMs, -rate * 22 * dt, rate * 14 * dt);
    this.speedMs = Math.max(0, this.speedMs);

    // Pitch and bank ease toward the pilot's input.
    const pitchTarget = clamp(input.pitch * 0.55, -0.55, 0.55);
    this.pitch += clamp(pitchTarget - this.pitch, -0.9 * dt, 0.9 * dt);
    const bankTarget = clamp(input.bank * 1.02, -1.02, 1.02);
    this.bank += clamp(bankTarget - this.bank, -1.6 * dt, 1.6 * dt);

    // Coordinated turn: heading rate from bank and speed. Banking right
    // (right wing down) turns the nose right, so heading grows.
    const turnRate = (9.81 * Math.tan(this.bank)) / Math.max(this.speedMs, 12);
    this.heading += turnRate * dt;

    // Stall: below stall speed the wing quits and the nose drops.
    const stallMs = ktToMs(def.stallKt);
    this.stalled = this.speedMs < stallMs;
    if (this.stalled) {
      this.pitch -= 0.25 * dt;
      this.pitch = Math.max(this.pitch, -0.4);
    }

    // Vertical speed: pitch component minus stall sink. A trimmed plane
    // still sinks when the power is pulled back, so throttling down is a
    // real way to come down.
    let vy = Math.sin(this.pitch) * this.speedMs;
    if (this.throttle < 0.5) vy -= (0.5 - this.throttle) * 3.0;
    if (this.stalled) vy -= (stallMs - this.speedMs) * 0.35 + 2.5;
    vy -= this.engineOut ? 1.2 : 0;
    this.verticalSpeed = vy;

    // Move: forward speed, pitch component, plus wind drift.
    const w = windVector(timeS);
    const fwd = this.speedMs * Math.cos(this.pitch);
    this.x += (Math.sin(this.heading) * fwd + w.x) * dt;
    this.z += (-Math.cos(this.heading) * fwd + w.z) * dt;
    this.y += vy * dt;
    // Soft world edge: steer back in with a message, never a wall.
    const r = Math.hypot(this.x, this.z);
    if (r > 3400) {
      const pull = (r - 3400) / 400;
      this.x -= (this.x / r) * pull * 40 * dt;
      this.z -= (this.z / r) * pull * 40 * dt;
      if (!this.events.includes('edge')) this.events.push('edge');
    }

    // Ground and water contact.
    const ground = terrainHeight(this.x, this.z);
    const overRunway = onStrip(this.x, this.z, RUNWAY);
    const overStrip = onStrip(this.x, this.z, STRIP);
    const groundY = overRunway ? RUNWAY.y : overStrip ? STRIP.y : ground;
    if (this.y <= groundY + 1.8) {
      this.y = groundY + 1.8;
      const descent = -vy;
      const speedKt = msToKt(this.speedMs);
      const onLandingSurface = overRunway || overStrip;
      if (onLandingSurface && descent < 5.5 && speedKt < 72) {
        // Landed. Smooth if gentle and slow; gear-up is a belly landing.
        const smooth = descent < 2.8 && speedKt < 58 && this.gearDown;
        this.ground = true;
        this.outcome = smooth ? 'landed-smooth' : 'landed-rough';
        if (!smooth) this.damage = Math.min(100, this.damage + 30);
        this.events.push(this.outcome);
        this.events.push(onLandingSurface ? (overRunway ? 'on-runway' : 'on-strip') : 'on-ground');
      } else if (ground <= 0.5 && this.def.floats && descent < 3.5 && speedKt < 55) {
        // Amphibian water landing.
        this.ground = true;
        this.outcome = 'water';
        this.events.push('water-landing');
      } else if (ground <= 0.5) {
        this.ground = true;
        this.outcome = 'crashed-water';
        this.events.push('crashed-water');
      } else {
        this.ground = true;
        this.outcome = 'crashed-terrain';
        this.damage = 100;
        this.events.push('crashed-terrain');
      }
    }
    return this.events;
  }

  // Readouts for the HUD, in the units a pilot reads.
  get altitudeFt() { return Math.max(0, Math.round(this.y * 3.28084)); }
  get speedKt() { return Math.round(msToKt(this.speedMs)); }
  get headingDeg() {
    const d = ((this.heading * 180) / Math.PI) % 360;
    return Math.round((d + 360) % 360);
  }
  get windKt() { return Math.round(WORLD.windBaseKt); }
}
