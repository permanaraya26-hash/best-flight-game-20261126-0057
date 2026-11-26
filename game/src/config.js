// SKYFERRY configuration: the archipelago, the aircraft and the five
// missions. All positions are in world metres; the terrain height function
// in world.js is the single source of truth for ground level.
export const WORLD = {
  size: 7000,            // terrain plane spans -3500..3500 on x and z
  seaLevel: 0,
  seed: 20261126,
  // One shared wind: direction the wind blows TOWARDS (deg) and base speed.
  windFromDeg: 245,
  windBaseKt: 12,
  gravitySink: 9,        // m/s of sink when fully stalled
};

export const PALETTE = {
  skyTop: 0x2b1b4d,
  skyMid: 0x7a3b5e,
  skyLow: 0xff9a52,
  sun: 0xffd27a,
  sea: 0x1d4e63,
  seaDeep: 0x123344,
  sand: 0xe8c98f,
  grass: 0x5d8a4a,
  jungle: 0x2f6b3a,
  rock: 0x6e5560,
  volcano: 0x4a3542,
  lava: 0xff5a2a,
  runway: 0x3a3f4a,
  ring: 0xffb347,
};

// Islands: x, z, radius, peak height, kind. The volcano is the landmark the
// whole archipelago is recognised by; the flat-top island holds the runway.
export const ISLANDS = [
  { name: 'Mount Kala', x: -900, z: -1100, r: 950, h: 420, kind: 'volcano' },
  { name: 'Palm Bay', x: 1100, z: -500, r: 800, h: 170, kind: 'green' },
  { name: 'Runway Isle', x: 300, z: 1300, r: 700, h: 60, kind: 'runway' },
  { name: 'Twin Peaks', x: -1900, z: 900, r: 750, h: 260, kind: 'green' },
  { name: 'Coral Spit', x: 2100, z: 1500, r: 520, h: 40, kind: 'sand' },
  { name: 'Fog Rock', x: 300, z: -2300, r: 420, h: 210, kind: 'rock' },
];

// Runway on Runway Isle: a flat strip, heading 090 (east-west).
export const RUNWAY = {
  x: 300, z: 1300, y: 62, headingDeg: 90, length: 420, width: 34,
};
// Short emergency strip on Coral Spit, heading 020.
export const STRIP = {
  x: 2100, z: 1500, y: 42, headingDeg: 20, length: 260, width: 26,
};

export const AIRCRAFT = [
  {
    id: 'kestrel', name: 'Kestrel 180', kind: 'prop',
    desc: 'Trusty single-prop courier. Forgiving, sips fuel.',
    maxSpeedKt: 118, stallKt: 42, climbRate: 9, fuelBurn: 0.55,
    accel: 0.9, turnRate: 1.0, color: 0xffc94d, trim: 0x8a2f2f,
  },
  {
    id: 'heron', name: 'Heron Amphibian', kind: 'float',
    desc: 'Floats under the wings — land on calm water too.',
    maxSpeedKt: 96, stallKt: 38, climbRate: 7, fuelBurn: 0.5,
    accel: 0.8, turnRate: 0.9, color: 0x7fd4e8, trim: 0xffffff,
    floats: true,
  },
  {
    id: 'swift', name: 'Swift Dart', kind: 'jet',
    desc: 'Light jet. Fast and thirsty — watch the gauge.',
    maxSpeedKt: 165, stallKt: 58, climbRate: 14, fuelBurn: 1.0,
    accel: 1.35, turnRate: 1.25, color: 0xd8dce2, trim: 0xff6a2a,
  },
];

// Missions: five sorties with different goals. Rings are [x, y, z] targets;
// the game flies them in order. `start` is the spawn point.
export const MISSIONS = [
  {
    id: 'parcel', name: '1 · The First Parcel', short: 'Deliver the parcel',
    brief: 'A birthday parcel for the lighthouse keeper on Fog Rock. Thread the rings, then land on Runway Isle.',
    objective: 'Fly through 3 rings, then land on the runway.',
    craft: 'kestrel',
    start: { x: 300, y: 190, z: 2050, headingDeg: 0, speedKt: 80 },
    rings: [[300, 220, 1300], [-300, 260, 200], [300, 300, -1600]],
    finish: 'runway', timeLimitS: 420, fuel: 100,
    tip: 'Gentle banks keep speed. Full throttle in a steep turn bleeds it away.',
  },
  {
    id: 'photo', name: '2 · Volcano Photo Run', short: 'Photograph Mount Kala',
    brief: 'The survey team needs one steady shot of the crater at sunset. Hold level flight inside the photo ring for 3 seconds.',
    objective: 'Reach the photo ring over Mount Kala and hold steady for 3 s.',
    craft: 'kestrel',
    start: { x: 300, y: 240, z: 2050, headingDeg: 350, speedKt: 85 },
    rings: [[-900, 560, -1100]],
    finish: 'photo', timeLimitS: 300, fuel: 100,
    tip: 'Slow to 60 kt and wings level inside the ring — the camera needs a steady platform.',
  },
  {
    id: 'search', name: '3 · Lost Fishing Boat', short: 'Find the drifting boat',
    brief: 'A fishing boat lost power near Twin Peaks and is drifting with the wind. Find it, circle it once, then land to drop supplies.',
    objective: 'Find the drifting boat, circle it, then land on the runway.',
    craft: 'heron',
    start: { x: 300, y: 200, z: 2050, headingDeg: 300, speedKt: 80 },
    rings: [],
    finish: 'search', timeLimitS: 480, fuel: 100,
    tip: 'The boat drifts downwind from Twin Peaks — scan the water, not the land.',
  },
  {
    id: 'race', name: '4 · Sunset Ring Race', short: 'Race 6 rings vs the clock',
    brief: 'Six rings, one clock, no excuses. The Swift Dart is fuelled and waiting — beat 150 seconds.',
    objective: 'Fly all 6 rings before the clock runs out.',
    craft: 'swift',
    start: { x: 300, y: 180, z: 2050, headingDeg: 0, speedKt: 110 },
    rings: [[300, 200, 1300], [900, 220, 400], [1100, 240, -500], [-200, 300, -1100], [-1400, 240, 0], [300, 200, 1300]],
    finish: 'race', timeLimitS: 150, fuel: 100,
    tip: 'Cut the corners between rings, but never below 60 kt — a stall costs more than a wide turn.',
  },
  {
    id: 'emergency', name: '5 · Emergency Landing', short: 'Low fuel — land now',
    brief: 'A fuel line split over the sea. You have 22% fuel and one short strip on Coral Spit. No second chances.',
    objective: 'Land on the short strip on Coral Spit before the fuel runs out.',
    craft: 'swift',
    start: { x: -600, y: 320, z: 2400, headingDeg: 115, speedKt: 120 },
    rings: [],
    finish: 'strip', timeLimitS: 240, fuel: 22,
    tip: 'Glide: throttle to idle, nose slightly down, and keep 70 kt. Speed is life, fuel is time.',
  },
];

export const SCORE = {
  ring: 100,
  photo: 300,
  boatFound: 150,
  boatCircled: 200,
  smoothLanding: 250,
  roughLanding: 80,
  timeBonusPerSec: 2,
  fuelBonusPerPct: 3,
};
