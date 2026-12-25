// Where you can walk in the studio. Metres, from blueprint/scene_layout.json. No three.js here, so it runs in Node tests.

const BODY = 0.2; // keep this far from walls and furniture
const ROOM = { x: 6.0, z: 4.8 };
const PLATFORM = { minX: -2.4, maxX: 2.4, minZ: -4.4, maxZ: -2.7, height: 0.18 };

// [centre x, centre z, width x, depth z]
const FURNITURE: [number, number, number, number][] = [
  [0, -3.55, 3.6, 0.9], // DJ desk
  [-2.05, -3.75, 0.56, 0.56], // subwoofers
  [2.05, -3.75, 0.56, 0.56],
  [-2.85, -3.95, 0.62, 0.58], // VU racks
  [2.85, -3.95, 0.62, 0.58],
  [-5.35, 0.6, 0.95, 2.8], // couches
  [5.35, 2.0, 0.95, 2.8],
  [-5.35, -2.55, 0.75, 1.5], // synth station
  [5.42, -1.75, 0.56, 0.72], // bass amp
  [5.05, -2.65, 0.42, 0.38], // bass guitar
];

export function canStand(x: number, z: number): boolean {
  if (Math.abs(x) > ROOM.x - BODY || Math.abs(z) > ROOM.z - BODY) return false;
  return !FURNITURE.some(([cx, cz, w, d]) => Math.abs(x - cx) < w / 2 + BODY && Math.abs(z - cz) < d / 2 + BODY);
}

export function floorHeight(x: number, z: number): number {
  const p = PLATFORM;
  return x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ ? p.height : 0;
}

/** One step from (x, z), sliding along anything in the way. */
export function step(x: number, z: number, dx: number, dz: number): { x: number; z: number } {
  // Someone who physically leaned into furniture must still be able to walk out of it.
  if (!canStand(x, z) || canStand(x + dx, z + dz)) return { x: clamp(x + dx, ROOM.x), z: clamp(z + dz, ROOM.z) };
  if (canStand(x + dx, z)) return { x: x + dx, z };
  if (canStand(x, z + dz)) return { x, z: z + dz };
  return { x, z };
}

const clamp = (v: number, limit: number) => Math.max(BODY - limit, Math.min(limit - BODY, v));
