import * as THREE from 'three';
import { Rng, hashSeed } from '../../core/rng';
import type { AnimalClip, AnimalName } from '../animal-catalog';
import type { AnimalBody, AnimalLibrary } from '../animals';
import { ANIMALS } from '../animals.gen';
import { MODELS } from '../assets.gen';
import type { Terrain } from '../terrain/types';

/** Height in the scene: about twice life size next to 2.4 to 3 tall trees, to read from the camera (#9). */
export const ANIMAL_HEIGHT: Record<AnimalName, number> = {
  Deer: 1.6,
  Stag: 2.0,
  Fox: 0.85,
  Wolf: 1.1,
  Donkey: 1.4,
  Alpaca: 1.6,
  Horse: 1.9,
  Cow: 1.6,
  Chamois: 1.3,
  Ibex: 1.7,
  Marmot: 0.6,
  Eagle: 0.9,
  Beaver: 0.55,
};
/** Half width of the diorama when the first animal arrives: larger ones are seen from further. */
const FIRST_EXTENT = 19;

/** Steps per walk cycle, as a share of the body length: keeps the feet from sliding. */
const STRIDE = 0.45;
/** Seconds to blend from one clip to the next, and to turn at the start of a walk. */
const BLEND = 0.4;
const TURN = 0.8;
/** Places visited in turn by each animal. */
const STOPS = 3;
/**
 * A touch of the child (#28): the animal stops, turns towards the camera in TURN_TO seconds
 * (three-quarters, a profile reads better than a face), jumps, gallops a loop around and
 * back (or looks for LOOK seconds where there is no room), faces the child again for REST
 * seconds, turns back and goes on with its day where it left it.
 */
const TURN_TO = 0.5;
const LOOK = 1.2;
const REST = 0.6;
const FACING = 0.75;
/** Ground covered per gallop cycle, as a share of the body length. */
const GALLOP_STRIDE = 0.8;
/**
 * At night (#119), touched, a sleeping animal gets up in RISE seconds, turns to the child,
 * looks for LOOK seconds, turns back and lies down again: no jump, no gallop.
 */
const RISE = 1.2;
/** Height of a lying animal, as a share of its standing height. */
const LYING = 0.5;
/**
 * Asleep, it lies across the view, its left flank (where the head curls round, see
 * `scripts/sleep.py`) towards the camera: headings from SIDEWAYS - TURNED to SIDEWAYS + TURNED.
 */
const SIDEWAYS = -Math.PI / 2 + 0.3;
const TURNED = 0.4;
/**
 * Lying, it rests on the slope under its body (#222), up to the steepest open ground where an
 * animal lives (`openGround`); its body spans LIE_ALONG and LIE_ACROSS of its length each way.
 */
const STEEPEST_LIE = 0.3;
const LIE_ALONG = 0.4;
const LIE_ACROSS = 0.15;
/** Farthest the ground may stray from a lying body, as a share of the standing height. */
const LIE_MISFIT = 0.05;
const LEVEL = { pitch: 0, roll: 0 };
/** Radii of the loop tried, as shares of the body length, largest first. */
const RUN_RADII = [1, 0.75, 0.55];
/** Where the loop may lie, from the side of the camera round to behind the animal. */
const RUN_SIDES = [0, 1, -1, 2, -2, 3, -3, 4].map((k) => (k * Math.PI) / 4);
const TAU = Math.PI * 2;

/**
 * The animal rocket (#172): it tips up onto its tail and shakes for IGNITE seconds, shoots up
 * for ASCENT seconds, loops the loop sideways to the camera in LOOP seconds, coasts on upwards
 * for COAST seconds, slower and slower, then comes down under a parachute in DESCENT seconds,
 * back where it was, swinging less and less.
 */
const IGNITE = 0.5;
const ASCENT = 1;
const LOOP = 1.1;
const COAST = 0.45;
const DESCENT = 2.5;
export const ROCKET_SECONDS = IGNITE + ASCENT + LOOP + COAST + DESCENT;
/** Seconds for the parachute to open, to fold at the landing, and for the animal to sit up. */
const CHUTE_OPEN = 0.35;
const CHUTE_FOLD = 0.35;
const UPRIGHT = 0.4;
const LAND_TURN = 0.6;
/** Climb and loop radius, as shares of the animal's height plus a share of a tree. */
const CLIMB = [7, 6] as const;
const LOOP_RADIUS = [1.1, 0.8] as const;
/** Shortest flight, as a share of the full one, when the sky above the animal is short. */
const LOWEST = 0.35;
/** Cords of the parachute, from the animal's back to the canopy's rim, as shares of its height. */
const CORDS = 1.1;
/** A puff of smoke every SMOKE_STEP seconds from SMOKE_FROM until the top of the climb. */
const SMOKE_FROM = 0.15;
const SMOKE_STEP = 0.08;
export const SMOKE_PUFFS = Math.ceil((IGNITE + ASCENT + LOOP + COAST - SMOKE_FROM) / SMOKE_STEP);

/** Height gained coasting out of the loop, from the loop's speed down to none. */
const coastOf = (radius: number) => ((TAU * radius) / LOOP) * (COAST / 2);

interface Point {
  x: number;
  y: number;
  z: number;
}

/** A stretch of an animal's day: one clip, still or walking from one point to the next. */
interface Leg {
  clip: AnimalClip;
  start: number;
  end: number;
  /** Ground under the path, sampled evenly from `from` to `to` (one point when still). */
  path: Point[];
  yaw: number;
  /** Heading before the leg, to turn smoothly into a walk. */
  previousYaw: number;
}

export interface HerdMember {
  name: AnimalName;
  scale: number;
  legs: Leg[];
  /** Length of the loop, in seconds, and where in it the animal starts. */
  period: number;
  phase: number;
  /** Asleep all night where its day starts. */
  asleep: boolean;
  /** Nose up or down, and rolled (Euler order YXZ): lying, its body follows the ground. */
  tilt: { pitch: number; roll: number };
  /** Level of the water it swims in, for its wake. */
  wake?: number;
}

function wraps(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/**
 * Where the animals the child bought live and what they do, as a pure function of the seed:
 * the Album replays the same scene. Animals are placed in buying order, each from its own
 * draw, so a newcomer never moves the others. Bought, they are never cut by the quality tier.
 * At night they all sleep where their day starts, but the wolves, who keep watch (#119).
 */
export function planHerd(
  terrain: Terrain,
  animals: readonly AnimalName[],
  seed: number,
  night = false,
): HerdMember[] {
  const members: HerdMember[] = [];
  const homes: Point[] = [];
  const counts = new Map<AnimalName, number>();
  for (const name of animals) {
    const n = counts.get(name) ?? 0;
    counts.set(name, n + 1);
    const rng = new Rng(hashSeed(seed, `animal:${name}:${n}`));
    const member =
      name === 'Wolf' && n === 0 && terrain.perch
        ? planOnPerch(terrain, terrain.perch, rng)
        : planMember(terrain, rng, name, homes);
    if (member) members.push(night && name !== 'Wolf' ? asleep(terrain, member, rng) : member);
  }
  return members;
}

/** Top of the dam's mud mound (`beaverDam`), and how far along it a beaver sits, in dam widths. */
const DAM_TOP = 0.27;
const DAM_SEAT = 0.3;
/** A swimming beaver: the water line on its body, as a share of its height, and its nose up. */
const SWIM_SINK = 0.5;
const SWIMMING = { pitch: -0.15, roll: 0 };
/** Water under a swimmer at least this deep, and its bank this wide, for the beaver ashore. */
const SWIM_DEPTH = 0.35;
const BANK = [0.9, 2.6] as const;
/** In front of the beaver ashore, towards the camera, no tree hides it. */
const HIDING_DEPTH = 9;
const HIDING_WIDTH = 2.2;
/** The tree the beaver ashore has felled: the trunk at its nose, the stump beyond. */
const FELLED_LOG = 0.6;
const FELLED_STUMP = 0.5;

/**
 * The beavers of the dam, who come with their lake (#46): one on the dam, gnawing and looking
 * about, one swimming across the lake, one on its bank, each from its own draw. Awake at
 * night: beavers work in the dark.
 */
export function planBeavers(terrain: Terrain, seed: number): HerdMember[] {
  const dam = terrain.dam;
  const lake = dam && nearest(terrain.ponds, dam);
  if (!dam || !lake) return [];
  const site: BeaverSite = { terrain, dam, lake, ...sizeOf(terrain, 'Beaver') };
  const draw = (label: string) => new Rng(hashSeed(seed, `beaver:${label}`));
  const bank = draw('bank');
  const spot = ashoreSpot(site, bank);
  return [
    onDam(site, draw('dam')),
    swimming(site, draw('swim')),
    spot && ashore(site, bank, spot),
  ].filter((member) => member !== null);
}

/** A log or a stump lying on the ground. */
export interface Lying {
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
}

/** The tree felled by the beaver ashore (`planBeavers`): its trunk, its stump, and the beaver. */
export function felledTree(terrain: Terrain, seed: number): Felled | null {
  const dam = terrain.dam;
  const lake = dam && nearest(terrain.ponds, dam);
  if (!dam || !lake) return null;
  const site: BeaverSite = { terrain, dam, lake, ...sizeOf(terrain, 'Beaver') };
  return ashoreSpot(site, new Rng(hashSeed(seed, 'beaver:bank')))?.felled ?? null;
}

interface BeaverSite {
  terrain: Terrain;
  dam: NonNullable<Terrain['dam']>;
  lake: Terrain['ponds'][number];
  scale: number;
  length: number;
}

function beaver(
  site: BeaverSite,
  rng: Rng,
  stops: Point[],
  paths: Point[][],
  still: () => readonly AnimalClip[],
  gaze?: number,
  tilt = LEVEL,
): HerdMember {
  return {
    name: 'Beaver',
    scale: site.scale,
    asleep: false,
    tilt,
    ...schedule(rng, 'Beaver', stops, paths, site.length, still, gaze),
  };
}

/** On the dam, three-quarters towards the camera, gnawing and looking about. */
function onDam(site: BeaverSite, rng: Rng): HerdMember {
  const { dam } = site;
  const side = rng.chance(0.5) ? 1 : -1;
  const along = side * DAM_SEAT * dam.width;
  const at = {
    x: dam.x + Math.cos(dam.yaw) * along,
    y: dam.y + DAM_TOP * dam.width,
    z: dam.z - Math.sin(dam.yaw) * along,
  };
  const still = () => (rng.chance(0.5) ? (['eat', 'look'] as const) : (['eat', 'idle'] as const));
  return beaver(site, rng, [at], [[at]], still, side * rng.range(0.4, 0.8));
}

/** Across the lake and back, its back and head above the water. */
function swimming(site: BeaverSite, rng: Rng): HerdMember | null {
  const { terrain, lake, length } = site;
  const y = lake.y - SWIM_SINK * (ANIMALS.Beaver.max[1] - ANIMALS.Beaver.min[1]) * site.scale;
  const swim = (a: Point, b: Point): Point[] | null => {
    const steps = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5));
    const path: Point[] = [];
    for (let i = 0; i <= steps; i++) {
      const x = a.x + ((b.x - a.x) * i) / steps;
      const z = a.z + ((b.z - a.z) * i) / steps;
      const under = terrain.surfaceAt(x, z);
      if (under?.kind !== 'water' || under.y > lake.y - SWIM_DEPTH) return null;
      path.push({ x, y, z });
    }
    return path;
  };
  for (let attempt = 0; attempt < 60; attempt++) {
    const stops = [0, 1].map(() => {
      const a = rng.range(0, TAU);
      const d = rng.range(0.2, 0.8) * lake.radius;
      return { x: lake.x + Math.cos(a) * d, y, z: lake.z + Math.sin(a) * d };
    });
    if (Math.hypot(stops[1].x - stops[0].x, stops[1].z - stops[0].z) < 2 * length) continue;
    const there = swim(stops[0], stops[1]);
    const back = there && swim(stops[1], stops[0]);
    if (!there || !back) continue;
    const still = () => ['idle', 'look'] as const;
    return {
      ...beaver(site, rng, stops, [there, back], still, undefined, SWIMMING),
      wake: lake.y,
    };
  }
  return null;
}

interface Felled {
  log: Lying;
  stump: Lying;
  beaver: Point;
}

interface AshoreSpot {
  at: Point;
  gaze: number;
  felled: Felled | null;
}

/**
 * Ashore, on the side of the camera and in its sight when there is room, in profile, gnawing
 * the end of a trunk it has felled, the stump beyond.
 */
function ashoreSpot(site: BeaverSite, rng: Rng): AshoreSpot | null {
  const { terrain, dam, lake } = site;
  const room = site.length * 0.6;
  const clear = (p: Point | null): p is Point =>
    !!p && Math.hypot(p.x - dam.x, p.z - dam.z) > 0.6 * dam.width + room;
  for (let attempt = 0; attempt < 600; attempt++) {
    const a = attempt < 200 ? rng.range(0.15, 0.85) * Math.PI : rng.range(0, TAU);
    const d = lake.radius + rng.range(BANK[0], BANK[1]);
    const turn = (rng.chance(0.5) ? 1 : -1) * (Math.PI / 2 + rng.range(-0.35, 0.35));
    const at = bankGround(terrain, lake.x + Math.cos(a) * d, lake.z + Math.sin(a) * d, room);
    const seen = attempt >= 450;
    if (!clear(at) || (!seen && hidden(terrain, at))) continue;
    for (const gaze of [turn, -turn]) {
      const felled = felledAt(site, at, gaze, clear);
      if (felled && (seen || !hidden(terrain, felled.log))) return { at, gaze, felled };
    }
    // A crowded bank: the beaver alone.
    if (attempt >= 550) return { at, gaze: turn, felled: null };
  }
  return null;
}

/** The trunk lying from the nose of a beaver at `at` heading `gaze`, the stump beyond. */
function felledAt(
  site: BeaverSite,
  at: Point,
  gaze: number,
  clear: (p: Point | null) => p is Point,
): Felled | null {
  const nose = 0.85 * ANIMALS.Beaver.max[2] * site.scale;
  const logHalf = MODELS.Log.max[2] * FELLED_LOG;
  const stumpHalf = MODELS.Stump.max[2] * FELLED_STUMP;
  const ahead = (reach: number) =>
    bankGround(site.terrain, at.x + Math.sin(gaze) * reach, at.z + Math.cos(gaze) * reach, 0.4);
  const trunk = [0, 1, 2].map((k) => ahead(nose + k * logHalf));
  const stump = ahead(nose + 2 * logHalf + stumpHalf);
  if (!trunk.every(clear) || !clear(stump)) return null;
  const ground = Math.min(...trunk.map((p) => p.y));
  return {
    log: { ...trunk[1], y: ground - 0.04, yaw: gaze, scale: FELLED_LOG },
    stump: { ...stump, y: stump.y - 0.04, yaw: gaze, scale: FELLED_STUMP },
    beaver: at,
  };
}

function ashore(site: BeaverSite, rng: Rng, spot: AshoreSpot): HerdMember {
  const still = () => ['eat', 'eat', 'look', 'eat', 'idle'] as const;
  return beaver(site, rng, [spot.at], [[spot.at]], still, spot.gaze);
}

/** A tree or a slot (where a tree may grow) between the camera and this point. */
function hidden(terrain: Terrain, at: Point): boolean {
  const before = (p: { x: number; z: number }) =>
    p.z > at.z && p.z - at.z < HIDING_DEPTH && Math.abs(p.x - at.x) < HIDING_WIDTH;
  return terrain.treeSpots.some(before) || terrain.slots.some(before);
}

function nearest<T extends { x: number; z: number }>(items: readonly T[], to: Point): T | null {
  let best: T | null = null;
  for (const item of items) {
    if (
      !best ||
      Math.hypot(item.x - to.x, item.z - to.z) < Math.hypot(best.x - to.x, best.z - to.z)
    ) {
      best = item;
    }
  }
  return best;
}

/** Grass on a bank, clear of trees, the child's slots and large rocks. */
function bankGround(terrain: Terrain, x: number, z: number, room: number): Point | null {
  for (const tree of terrain.treeSpots) {
    if (Math.hypot(tree.x - x, tree.z - z) < 1 + room * 0.5) return null;
  }
  for (const slot of terrain.slots) {
    if (Math.hypot(slot.x - x, slot.z - z) < 1.4 * slot.size + room * 0.5) return null;
  }
  for (const rock of terrain.staticModels) {
    if (Math.hypot(rock.x - x, rock.z - z) < 2.5 * rock.scale + room) return null;
  }
  const surface = terrain.surfaceAt(x, z);
  if (surface?.kind !== 'grass' || surface.slope > 0.3) return null;
  return { x, y: surface.y, z };
}

/** Lying at the first stop of its day where the ground is even under its body, breathing slowly. */
function asleep(terrain: Terrain, member: HerdMember, rng: Rng): HerdMember {
  const yaw = SIDEWAYS + rng.range(-TURNED, TURNED);
  const info = ANIMALS[member.name];
  const breath = info.clips.sleep;
  const { length } = sizeOf(terrain, member.name);
  const even = LIE_MISFIT * (info.max[1] - info.min[1]) * member.scale;
  const stops = [...new Set(member.legs.filter((l) => l.path.length === 1).map((l) => l.path[0]))];
  let at = stops[0];
  let lie = lieOn(terrain, at, yaw, length);
  for (const stop of stops.slice(1)) {
    if (lie.misfit <= even) break;
    const other = lieOn(terrain, stop, yaw, length);
    if (other.misfit < lie.misfit) [at, lie] = [stop, other];
  }
  const leg: Leg = {
    clip: 'sleep',
    start: 0,
    end: breath,
    path: [{ x: at.x, y: lie.y, z: at.z }],
    yaw,
    previousYaw: yaw,
  };
  return {
    ...member,
    legs: [leg],
    period: breath,
    phase: rng.range(0, breath),
    asleep: true,
    tilt: { pitch: lie.pitch, roll: lie.roll },
  };
}

/**
 * The ground under a body lying at `at` with heading `yaw`: the plane closest to it on a grid
 * over the body, its height under the middle, the angles that lay the body on it, and the
 * farthest the ground strays from it (a step, a bank).
 */
function lieOn(
  terrain: Terrain,
  at: Point,
  yaw: number,
  length: number,
): { y: number; pitch: number; roll: number; misfit: number } {
  const along = LIE_ALONG * length;
  const across = LIE_ACROSS * length;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const grid: [number, number, number][] = [];
  let sum = 0;
  let rise = 0;
  let side = 0;
  for (const u of [-1, 0, 1]) {
    for (const v of [-1, 0, 1]) {
      // Forward is (fx, fz), the body's left (local +x) is (fz, -fx).
      const x = at.x + fx * along * u + fz * across * v;
      const z = at.z + fz * along * u - fx * across * v;
      const y = terrain.surfaceAt(x, z)?.y ?? at.y;
      grid.push([u, v, y]);
      sum += y;
      rise += u * y;
      side += v * y;
    }
  }
  const slope = (s: number) => Math.max(-STEEPEST_LIE, Math.min(STEEPEST_LIE, s));
  // Six points of the grid on each side of the middle line.
  const up = slope(rise / 6 / along);
  const left = slope(side / 6 / across);
  const y = sum / 9;
  const misfit = Math.max(
    ...grid.map(([u, v, g]) => Math.abs(g - (y + up * along * u + left * across * v))),
  );
  return { y, pitch: -Math.atan(up), roll: Math.atan(left), misfit };
}

function sizeOf(terrain: Terrain, name: AnimalName): { scale: number; length: number } {
  const info = ANIMALS[name];
  const zoom = Math.sqrt(Math.max(1, terrain.extent.x / FIRST_EXTENT));
  const scale = (zoom * ANIMAL_HEIGHT[name]) / (info.max[1] - info.min[1]);
  return { scale, length: (info.max[2] - info.min[2]) * scale };
}

/** The wolf watches over the valley from its ledge, and crosses it now and then. */
function planOnPerch(terrain: Terrain, perch: NonNullable<Terrain['perch']>, rng: Rng): HerdMember {
  const { scale, length } = sizeOf(terrain, 'Wolf');
  // Three-quarters towards the middle of the valley: a profile reads better than a face.
  const gaze = perch.x >= 0 ? -0.9 : 0.9;
  const side = Math.min(perch.radius * 0.55, length * 0.6);
  const at = (s: number): Point => ({
    x: perch.x + Math.cos(gaze) * side * s,
    y: perch.y,
    z: perch.z - Math.sin(gaze) * side * s,
  });
  const stops = [at(1), at(-1)];
  const paths = [
    [stops[0], stops[1]],
    [stops[1], stops[0]],
  ];
  const still = () => ['idle', 'look', 'idle'] as const;
  return {
    name: 'Wolf',
    scale,
    asleep: false,
    tilt: LEVEL,
    ...schedule(rng, 'Wolf', stops, paths, length, still, gaze),
  };
}

const AROUND = Array.from({ length: 8 }, (_, i) => [
  Math.cos((i * Math.PI) / 4),
  Math.sin((i * Math.PI) / 4),
]);
const SIDES = AROUND.filter((_, i) => i % 2 === 0);

/** Open grass, away from water, trees and large rocks, where the camera sees it. */
function openGround(
  terrain: Terrain,
  x: number,
  z: number,
  room: number,
  around = AROUND,
): Point | null {
  const { extent } = terrain;
  if (Math.abs(x) > extent.x * 0.75 || z < -extent.z * 0.45 || z > extent.z * 0.75) return null;
  for (const tree of terrain.treeSpots) {
    if (Math.hypot(tree.x - x, tree.z - z) < 1.2 + room * 0.5) return null;
  }
  // The child's slots stay free, whatever grows there.
  for (const slot of terrain.slots) {
    if (Math.hypot(slot.x - x, slot.z - z) < 1.4 * slot.size + room * 0.5) return null;
  }
  for (const moment of terrain.announcements) {
    if (Math.hypot(moment.x - x, moment.z - z) < moment.radius + room) return null;
  }
  const dam = terrain.dam;
  if (dam && Math.hypot(dam.x - x, dam.z - z) < dam.width + room) return null;
  for (const support of terrain.cableway?.supports ?? []) {
    if (Math.hypot(support.x - x, support.z - z) < 3 + room) return null;
  }
  for (const rock of terrain.staticModels) {
    if (Math.hypot(rock.x - x, rock.z - z) < 2.5 * rock.scale + room) return null;
  }
  const surface = terrain.surfaceAt(x, z);
  if (surface?.kind !== 'grass' || surface.slope > 0.3) return null;
  for (const [dx, dz] of around) {
    const near = terrain.surfaceAt(x + dx * room, z + dz * room);
    if (!near || near.kind === 'water') return null;
  }
  return { x, y: surface.y, z };
}

/** Ground a touched animal may gallop over (#28): looser than where it lives, never wet or rocky. */
function runGround(terrain: Terrain, x: number, z: number, room: number): number | null {
  for (const tree of terrain.treeSpots) {
    if (Math.hypot(tree.x - x, tree.z - z) < 0.9 + room * 0.5) return null;
  }
  for (const slot of terrain.slots) {
    if (Math.hypot(slot.x - x, slot.z - z) < slot.size + room * 0.5) return null;
  }
  for (const moment of terrain.announcements) {
    if (Math.hypot(moment.x - x, moment.z - z) < moment.radius) return null;
  }
  const dam = terrain.dam;
  if (dam && Math.hypot(dam.x - x, dam.z - z) < dam.width + room * 0.5) return null;
  for (const rock of terrain.staticModels) {
    if (Math.hypot(rock.x - x, rock.z - z) < 2 * rock.scale + room * 0.5) return null;
  }
  const surface = terrain.surfaceAt(x, z);
  if (!surface || (surface.kind !== 'grass' && surface.kind !== 'sand') || surface.slope > 0.4) {
    return null;
  }
  return surface.y;
}

function walkable(terrain: Terrain, a: Point, b: Point, room: number): Point[] | null {
  const steps = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.7));
  const path: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = a.x + (b.x - a.x) * t;
    const p = openGround(terrain, x, a.z + (b.z - a.z) * t, room * 0.5, SIDES);
    if (!p) return null;
    path.push(p);
  }
  return path;
}

function planMember(
  terrain: Terrain,
  rng: Rng,
  name: AnimalName,
  homes: Point[],
): HerdMember | null {
  const { scale, length } = sizeOf(terrain, name);
  const room = length * 0.6;
  for (let attempt = 0; attempt < 280; attempt++) {
    const home = openGround(
      terrain,
      rng.range(-0.75, 0.75) * terrain.extent.x,
      // Mostly towards the camera, where animals look larger.
      (-0.45 + 1.2 * Math.sqrt(rng.next())) * terrain.extent.z,
      room,
    );
    if (!home || homes.some((h) => Math.hypot(h.x - home.x, h.z - home.z) < 3.5)) continue;
    const stops = [home];
    // In a crowded meadow, a back-and-forth between two places will do, or grazing in one.
    const count = attempt < 60 ? STOPS : attempt < 120 ? 2 : 1;
    for (let s = 1; s < count && stops.length === s; s++) {
      for (let tries = 0; tries < 16; tries++) {
        const angle = rng.range(0, Math.PI * 2);
        const reach = rng.range(1.5, 3) * length;
        const stop = openGround(
          terrain,
          home.x + Math.cos(angle) * reach,
          home.z + Math.sin(angle) * reach,
          room,
        );
        if (stop && walkable(terrain, stops[s - 1], stop, room)) {
          stops.push(stop);
          break;
        }
      }
    }
    if (stops.length < count || !walkable(terrain, stops[count - 1], home, room)) continue;
    homes.push(home);
    const paths = stops.map((stop, s) => walkable(terrain, stop, stops[(s + 1) % count], room)!);
    const still = () =>
      rng.chance(0.6) ? (['eat', 'idle', 'look'] as const) : (['idle', 'eat'] as const);
    // Grazing in one place, three-quarters towards the camera.
    const gaze = count === 1 ? rng.range(-1, 1) : undefined;
    return {
      name,
      scale,
      asleep: false,
      tilt: LEVEL,
      ...schedule(rng, name, stops, paths, length, still, gaze),
    };
  }
  return null;
}

/**
 * The loop: at each stop a few still clips, then a walk along the path to the next stop.
 * Still, the animal keeps its heading, or turns to `gaze`.
 */
function schedule(
  rng: Rng,
  name: AnimalName,
  stops: Point[],
  paths: Point[][],
  length: number,
  still: () => readonly AnimalClip[],
  gaze?: number,
): Omit<HerdMember, 'name' | 'scale' | 'asleep' | 'tilt'> {
  const clips = ANIMALS[name].clips;
  const speed = (STRIDE * length) / clips.walk;
  const legs: Leg[] = [];
  let time = 0;
  const heading = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z);
  // The loop starts as the last walk ends: back home.
  let yaw = heading(stops[stops.length - 1], stops[0]);
  const add = (clip: AnimalClip, duration: number, path: Point[], heading: number) => {
    legs.push({ clip, start: time, end: time + duration, path, yaw: heading, previousYaw: yaw });
    time += duration;
    yaw = heading;
  };
  for (let s = 0; s < stops.length; s++) {
    const here = stops[s];
    const next = stops[(s + 1) % stops.length];
    for (const clip of still()) {
      const loops = Math.max(1, Math.round(rng.range(3, 7) / clips[clip]));
      add(clip, loops * clips[clip], [here], gaze ?? yaw);
    }
    const distance = Math.hypot(next.x - here.x, next.z - here.z);
    if (distance > 0) add('walk', distance / speed, paths[s], heading(here, next));
  }
  return { legs, period: time, phase: rng.range(0, time) };
}

/** Clip weights and placement of an animal at a time; reused to avoid allocations. */
export interface AnimalState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  clip: AnimalClip;
  clipTime: number;
  /** Previous clip, fading out at the start of a leg (weight 1 - blend). */
  fading: AnimalClip | null;
  fadingTime: number;
  blend: number;
}

export function animalState(member: HerdMember, time: number, out: AnimalState): AnimalState {
  const { legs, period } = member;
  const u = (((time + member.phase) % period) + period) % period;
  let i = 0;
  while (i < legs.length - 1 && u >= legs[i].end) i++;
  const leg = legs[i];
  const local = u - leg.start;
  const t = Math.min(1, local / (leg.end - leg.start));
  const f = t * (leg.path.length - 1);
  const k = Math.min(leg.path.length - 2, Math.floor(f));
  if (leg.path.length === 1) {
    out.x = leg.path[0].x;
    out.y = leg.path[0].y;
    out.z = leg.path[0].z;
  } else {
    const a = leg.path[k];
    const b = leg.path[k + 1];
    const s = f - k;
    out.x = a.x + (b.x - a.x) * s;
    out.y = a.y + (b.y - a.y) * s;
    out.z = a.z + (b.z - a.z) * s;
  }
  const turn = Math.min(1, local / TURN);
  const ease = turn * turn * (3 - 2 * turn);
  out.yaw = leg.previousYaw + wraps(leg.yaw - leg.previousYaw) * ease;
  out.clip = leg.clip;
  out.clipTime = local;
  const previous = legs[(i + legs.length - 1) % legs.length];
  // A clip that goes on (the sleep, night long) never fades towards the rest pose.
  const fades = previous.clip !== leg.clip;
  out.blend = fades ? Math.min(1, local / BLEND) : 1;
  out.fading = fades && out.blend < 1 ? previous.clip : null;
  out.fadingTime = previous.end - previous.start + local;
  return out;
}

/** Triangles of a herd, for the budget. */
export function herdTriangles(members: readonly HerdMember[]): number {
  return members.reduce((sum, m) => sum + ANIMALS[m.name].triangles, 0);
}

/** A loop galloped around a centre, from the animal's place back to it. */
interface Run {
  cx: number;
  cz: number;
  radius: number;
  /** Angle of the start around the centre, and 1 or -1 for the way round. */
  from: number;
  way: number;
  /** Ground height at even steps round the loop, the start repeated at the end. */
  heights: number[];
  seconds: number;
}

/** A loop of open grass through `from`, the nearer the camera the better; null without room. */
function planRun(
  terrain: Terrain,
  name: AnimalName,
  from: Point,
  facing: number,
  way: number,
): Run | null {
  const { length } = sizeOf(terrain, name);
  const room = length * 0.6;
  for (const share of RUN_RADII) {
    const radius = share * length;
    const steps = Math.max(12, Math.ceil((TAU * radius) / 0.5));
    for (const side of RUN_SIDES) {
      const cx = from.x + Math.sin(facing + side) * radius;
      const cz = from.z + Math.cos(facing + side) * radius;
      const start = Math.atan2(from.x - cx, from.z - cz);
      const heights = [from.y];
      for (let i = 1; i < steps; i++) {
        const a = start + (way * TAU * i) / steps;
        const y = runGround(terrain, cx + Math.sin(a) * radius, cz + Math.cos(a) * radius, room);
        if (y === null) break;
        heights.push(y);
      }
      if (heights.length < steps) continue;
      heights.push(from.y);
      const speed = (GALLOP_STRIDE * length) / ANIMALS[name].clips.gallop;
      return { cx, cz, radius, from: start, way, heights, seconds: (TAU * radius) / speed };
    }
  }
  return null;
}

interface Reaction {
  start: number;
  /** Time of the animal's day when it stopped. */
  frozen: number;
  /** Heading towards the camera. */
  yaw: number;
  jump: number;
  run: Run | null;
  length: number;
  /** Woken up at night: it gets up and lies down again. */
  wakes: boolean;
  /** Shot up like a rocket (#172). */
  rocket: Rocket | null;
}

/** The flight of the animal rocket, from where it takes off back to its place (#172). */
export interface Rocket {
  /** Feet and heading at the take-off, wherever its reaction to a touch had taken it. */
  from: Point;
  fromYaw: number;
  /** Feet and heading at its place in its day, where it lands. */
  home: Point;
  homeYaw: number;
  /** Heading of the flight: sideways to the camera, towards the middle of the painting. */
  yaw: number;
  /** Centre of the body above the feet and ahead of them, standing. */
  center: { y: number; z: number };
  /** Lift of the centre once on its tail, so that the tail stays above the ground. */
  lift: number;
  rise: number;
  radius: number;
  /** From the back to the parachute's canopy. */
  cords: number;
  /** Back of the body, behind the feet: where the smoke comes from. */
  tail: number;
}

/** Where the rocket is: its feet, its angles (order YXZ), and how open its parachute is. */
export interface Flight {
  x: number;
  y: number;
  z: number;
  pitch: number;
  yaw: number;
  roll: number;
  /** 0 without the parachute, 1 open (a little more as it pops). */
  chute: number;
}

/** `v` turned by the angles of a body (Euler order YXZ, as `rotation.order`). */
export function turned(
  pitch: number,
  yaw: number,
  roll: number,
  v: { x: number; y: number; z: number },
): { x: number; y: number; z: number } {
  // Roll around z, then pitch around x, then heading around y.
  const x1 = v.x * Math.cos(roll) - v.y * Math.sin(roll);
  const y1 = v.x * Math.sin(roll) + v.y * Math.cos(roll);
  const y2 = y1 * Math.cos(pitch) - v.z * Math.sin(pitch);
  const z2 = y1 * Math.sin(pitch) + v.z * Math.cos(pitch);
  return {
    x: x1 * Math.cos(yaw) + z2 * Math.sin(yaw),
    y: y2,
    z: -x1 * Math.sin(yaw) + z2 * Math.cos(yaw),
  };
}

/** The rocket `local` seconds after the touch: a pure function of the time. */
export function rocketPose(r: Rocket, local: number, out: Flight): Flight {
  const t = Math.max(0, Math.min(ROCKET_SECONDS, local));
  const start = turned(0, r.fromYaw, 0, { x: 0, ...r.center });
  const lifted = { x: r.from.x + start.x, y: r.from.y + start.y, z: r.from.z + start.z };
  const forward = { x: Math.sin(r.yaw), z: Math.cos(r.yaw) };
  let cx: number;
  let cy: number;
  let cz: number;
  let pitch: number;
  let yaw = r.yaw;
  let roll = 0;
  out.chute = 0;
  if (t < IGNITE) {
    // On its tail, shaking.
    const k = smooth(t / IGNITE);
    yaw = r.fromYaw + wraps(r.yaw - r.fromYaw) * k;
    pitch = (-Math.PI / 2) * k;
    const shake = 0.04 * r.center.y * Math.sin(t * 70) * k;
    cx = lifted.x + forward.z * shake;
    cy = lifted.y + r.lift * k;
    cz = lifted.z - forward.x * shake;
  } else if (t < IGNITE + ASCENT) {
    const u = (t - IGNITE) / ASCENT;
    pitch = -Math.PI / 2;
    cx = lifted.x;
    cy = lifted.y + r.lift + r.rise * u * u;
    cz = lifted.z;
  } else if (t < IGNITE + ASCENT + LOOP) {
    // Up, over towards `forward`, down and up again: the body follows the circle.
    const a = (TAU * (t - IGNITE - ASCENT)) / LOOP;
    pitch = a - Math.PI / 2;
    const ahead = r.radius * (1 - Math.cos(a));
    cx = lifted.x + forward.x * ahead;
    cy = lifted.y + r.lift + r.rise + r.radius * Math.sin(a);
    cz = lifted.z + forward.z * ahead;
  } else if (t < IGNITE + ASCENT + LOOP + COAST) {
    // Straight up out of the loop, nose first, slowing down to the top.
    const u = (t - IGNITE - ASCENT - LOOP) / COAST;
    pitch = -Math.PI / 2;
    cx = lifted.x;
    cy = lifted.y + r.lift + r.rise + coastOf(r.radius) * u * (2 - u);
    cz = lifted.z;
  } else {
    const local = t - IGNITE - ASCENT - LOOP - COAST;
    const u = local / DESCENT;
    // It sits up, the way it turned round the loop.
    pitch = -Math.PI / 2 + (Math.PI / 2) * smooth(Math.min(1, local / UPRIGHT));
    yaw =
      r.yaw + wraps(r.homeYaw - r.yaw) * smooth(clamp01((local - DESCENT + LAND_TURN) / LAND_TURN));
    const end = turned(0, r.homeYaw, 0, { x: 0, ...r.center });
    // Slower and slower down to the ground: a soft landing.
    const e = 1 - (1 - u) * (1 - u);
    const top = { x: lifted.x, y: lifted.y + r.lift + r.rise + coastOf(r.radius), z: lifted.z };
    // Swinging under the canopy, less and less.
    roll = 0.35 * Math.sin(u * TAU * 1.5) * (1 - u);
    const reach = r.cords + r.center.y;
    const side = reach * Math.sin(roll);
    cx = top.x + (r.home.x + end.x - top.x) * e + Math.cos(yaw) * side;
    cy = top.y + (r.home.y + end.y - top.y) * e + reach * (1 - Math.cos(roll));
    cz = top.z + (r.home.z + end.z - top.z) * e - Math.sin(yaw) * side;
    const open = Math.min(1, local / CHUTE_OPEN);
    // Pops open with an overshoot, folds as the feet touch the ground.
    const pop = 1 + 2.7 * (open - 1) ** 3 + 1.7 * (open - 1) ** 2;
    out.chute = pop * (1 - smooth(clamp01((local - DESCENT + CHUTE_FOLD) / CHUTE_FOLD)));
  }
  const c = turned(pitch, yaw, roll, { x: 0, ...r.center });
  out.x = cx - c.x;
  out.y = cy - c.y;
  out.z = cz - c.z;
  out.pitch = pitch;
  out.yaw = yaw;
  out.roll = roll;
  return out;
}

/** What the animal rocket needs to show its flight: a parachute and smoke (#172). */
export interface RocketKit {
  /** The parachute model, its harness at the origin and 1 high to the rim. */
  parachute: THREE.Object3D;
  blow(x: number, y: number, z: number, size: number, time: number): void;
}

interface HerdEntry {
  member: HerdMember;
  body: AnimalBody;
  /** Time spent reacting to touches, out of the animal's day. */
  held: number;
  reaction: Reaction | null;
  /** Puffs of smoke blown by its rocket so far. */
  puffs: number;
}

const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

const smooth = (t: number) => t * t * (3 - 2 * t);

/** The animals of a painting, posed every frame from the time alone. */
export class Herd {
  readonly group = new THREE.Group();
  triangles = 0;
  private readonly bodies: HerdEntry[] = [];
  private readonly state: AnimalState = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    clip: 'idle',
    clipTime: 0,
    fading: null,
    fadingTime: 0,
    blend: 1,
  };
  private readonly flight: Flight = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, chute: 0 };
  private readonly puff: Flight = { ...this.flight };

  constructor(
    private readonly library: AnimalLibrary,
    members: readonly HerdMember[],
    private readonly terrain: Terrain,
    private readonly kit: RocketKit | null = null,
  ) {
    this.group.name = 'herd';
    for (const member of members) this.add(member);
  }

  get size(): number {
    return this.bodies.length;
  }

  add(member: HerdMember): void {
    const body = this.library.create(member.name);
    body.object.scale.setScalar(member.scale);
    // Heading, then nose up or down, then rolled: the rocket needs all three (#172).
    body.object.rotation.order = 'YXZ';
    this.group.add(body.object);
    this.bodies.push({ member, body, held: 0, reaction: null, puffs: 0 });
    this.triangles += body.triangles;
  }

  /**
   * Where the head of each swimmer was `ago` seconds before `time`, on the water, while it
   * swam along: its wake, a pure function of the time.
   */
  wakes(
    time: number,
    ago: number,
    out: (x: number, y: number, z: number, yaw: number) => void,
  ): void {
    for (const entry of this.bodies) {
      const { member } = entry;
      if (member.wake === undefined || entry.reaction) continue;
      const s = animalState(member, time - entry.held - ago, this.state);
      if (s.clip !== 'walk') continue;
      const nose = ANIMALS[member.name].max[2] * member.scale * 0.8;
      out(s.x + Math.sin(s.yaw) * nose, member.wake, s.z + Math.cos(s.yaw) * nose, s.yaw);
    }
  }

  /** Where each animal stands and how tall it is, to find the one the child touches. */
  spots(): {
    name: AnimalName;
    x: number;
    y: number;
    z: number;
    height: number;
    asleep: boolean;
  }[] {
    return this.bodies.map(({ member, body, reaction }) => {
      const { min, max } = ANIMALS[member.name];
      const lying = member.asleep && !reaction;
      return {
        name: member.name,
        x: body.object.position.x,
        y: body.object.position.y,
        z: body.object.position.z,
        height: (max[1] - min[1]) * member.scale * (lying ? LYING : 1),
        asleep: lying,
      };
    });
  }

  /**
   * The animal `index` reacts to a touch, turning towards `toward`: the length of its
   * reaction in seconds, 0 while it already reacts.
   */
  react(index: number, time: number, toward: { x: number; z: number }): number {
    const entry = this.bodies[index];
    if (!entry || (entry.reaction && time < entry.reaction.start + entry.reaction.length)) {
      return 0;
    }
    if (entry.reaction) entry.held += entry.reaction.length;
    const frozen = time - entry.held;
    const s = animalState(entry.member, frozen, this.state);
    const face = Math.atan2(toward.x - s.x, toward.z - s.z);
    const yaw = s.yaw + wraps(face - s.yaw) * FACING;
    const { name } = entry.member;
    if (entry.member.asleep) {
      const length = 2 * (RISE + TURN_TO) + LOOK;
      entry.reaction = {
        start: time,
        frozen,
        yaw,
        jump: 0,
        run: null,
        length,
        wakes: true,
        rocket: null,
      };
      return length;
    }
    const run = planRun(this.terrain, name, s, yaw, index % 2 === 0 ? 1 : -1);
    const jump = ANIMALS[name].clips.jump;
    entry.reaction = {
      start: time,
      frozen,
      yaw,
      jump,
      run,
      length: 2 * TURN_TO + jump + (run ? run.seconds + REST : LOOK),
      wakes: false,
      rocket: null,
    };
    return entry.reaction.length;
  }

  /** Whether the animal `index` is flying as a rocket. */
  flying(index: number, time: number): boolean {
    const r = this.bodies[index]?.reaction;
    return !!r?.rocket && time < r.start + r.length;
  }

  /**
   * The animal `index` shoots up like a rocket (#172), even in the middle of its reaction to a
   * touch, loops the loop sideways to `toward` and comes back to its place under a parachute;
   * lower when the sky above its feet is less than `room` high. False while a rocket flies:
   * one at a time in the sky.
   */
  rocket(index: number, time: number, toward: { x: number; z: number }, room = Infinity): boolean {
    const entry = this.bodies[index];
    if (!entry || this.bodies.some((_, i) => this.flying(i, time))) return false;
    const { member, body } = entry;
    const old = entry.reaction;
    // Its day stays stopped where the touch found it.
    if (old) entry.held += Math.min(time - old.start, old.length);
    const frozen = time - entry.held;
    const s = animalState(member, frozen, this.state);
    const from = { ...body.object.position };
    // Sideways to the camera, towards the middle of the painting.
    const dx = toward.x - from.x;
    const dz = toward.z - from.z;
    const d = Math.hypot(dx, dz) || 1;
    const way = dz * from.x - dx * from.z > 0 ? -1 : 1;
    const info = ANIMALS[member.name];
    const height = (info.max[1] - info.min[1]) * member.scale;
    const center = {
      y: ((info.min[1] + info.max[1]) / 2) * member.scale,
      z: ((info.min[2] + info.max[2]) / 2) * member.scale,
    };
    const half = ((info.max[2] - info.min[2]) / 2) * member.scale;
    const tree = Math.sqrt(Math.max(1, this.terrain.extent.x / FIRST_EXTENT));
    const lift = Math.max(0, half - center.y) + 0.05 * height;
    const cords = CORDS * height;
    let rise = CLIMB[0] * height + CLIMB[1] * tree;
    let radius = LOOP_RADIUS[0] * height + LOOP_RADIUS[1] * tree;
    // The top of the loop, or of the open parachute, stays in the sky that shows.
    const above = 2 * center.y + lift + cords * 1.4;
    const peak = rise + Math.max(2 * radius, coastOf(radius));
    const shrink = Math.max(LOWEST, Math.min(1, (room - above) / peak));
    rise *= shrink;
    radius *= shrink;
    entry.puffs = 0;
    entry.reaction = {
      start: time,
      frozen,
      yaw: s.yaw,
      jump: ANIMALS[member.name].clips.jump,
      run: null,
      length: ROCKET_SECONDS,
      wakes: false,
      rocket: {
        from,
        fromYaw: body.object.rotation.y,
        home: { x: s.x, y: s.y, z: s.z },
        homeYaw: s.yaw,
        yaw: Math.atan2((way * dz) / d, (-way * dx) / d),
        center,
        lift,
        rise,
        radius,
        cords,
        tail: info.min[2] * member.scale,
      },
    };
    if (this.kit) this.group.add(this.kit.parachute);
    return true;
  }

  update(time: number): void {
    const s = this.state;
    for (const entry of this.bodies) {
      const { member, body, reaction } = entry;
      if (reaction && time >= reaction.start + reaction.length) {
        entry.held += reaction.length;
        entry.reaction = null;
        if (reaction.rocket && this.kit) this.group.remove(this.kit.parachute);
      }
      const r = entry.reaction;
      animalState(member, r ? r.frozen : time - entry.held, s);
      body.object.position.set(s.x, s.y, s.z);
      if (r) {
        if (r.rocket) this.poseRocket(entry, r, r.rocket, time, s);
        else if (r.wakes) this.poseWaking(body, member.tilt, r, time - r.start, s);
        else this.poseReaction(body, r, time - r.start, s);
        continue;
      }
      body.object.rotation.set(member.tilt.pitch, s.yaw, member.tilt.roll);
      body.pose(s.clip, s.clipTime, s.blend);
      if (s.fading) body.pose(s.fading, s.fadingTime, 1 - s.blend);
      body.apply();
    }
  }

  /**
   * The clip it was playing fades into a jump, then a gallop round the loop, between idles;
   * it turns to the child, runs, faces the child again and turns back.
   */
  private poseReaction(body: AnimalBody, r: Reaction, local: number, s: AnimalState): void {
    const left = r.length - local;
    const runStart = TURN_TO + r.jump;
    const runEnd = runStart + (r.run?.seconds ?? 0);
    let yaw: number;
    let gallop = 0;
    const run = r.run;
    if (!run || local < runStart) {
      yaw = s.yaw + wraps(r.yaw - s.yaw) * smooth(clamp01(local / TURN_TO));
    } else {
      const u = clamp01((local - runStart) / run.seconds);
      const a = run.from + run.way * TAU * u;
      const tangent = a + (run.way * Math.PI) / 2;
      const f = u * (run.heights.length - 1);
      const k = Math.min(run.heights.length - 2, Math.floor(f));
      const y = run.heights[k] + (run.heights[k + 1] - run.heights[k]) * (f - k);
      body.object.position.set(
        run.cx + Math.sin(a) * run.radius,
        y,
        run.cz + Math.cos(a) * run.radius,
      );
      yaw =
        local < runEnd
          ? r.yaw + wraps(tangent - r.yaw) * smooth(clamp01((local - runStart) / 0.3))
          : tangent + wraps(r.yaw - tangent) * smooth(clamp01((local - runEnd) / 0.4));
    }
    if (run) gallop = clamp01(Math.min((local - runStart + 0.2) / 0.25, (runEnd - local) / 0.35));
    if (left < TURN_TO) yaw = s.yaw + wraps(yaw - s.yaw) * smooth(clamp01(left / TURN_TO));
    body.object.rotation.y = yaw;
    const own = clamp01(Math.min(local / BLEND, left / BLEND));
    const jumpTime = local - TURN_TO;
    const jump = clamp01(Math.min((jumpTime + 0.15) / 0.15, (r.jump - jumpTime) / 0.25));
    gallop = Math.min(gallop, 1 - jump);
    body.pose(s.clip, s.clipTime, 1 - own);
    body.pose('idle', local, own * (1 - jump - gallop));
    body.pose('jump', Math.max(0, Math.min(jumpTime, r.jump - 1e-3)), own * jump);
    body.pose('gallop', Math.max(0, local - runStart + 0.2), own * gallop);
    body.apply();
  }

  /** Up, round and down under its parachute, in mid-jump, blowing smoke until the parachute. */
  private poseRocket(
    entry: HerdEntry,
    r: Reaction,
    rocket: Rocket,
    time: number,
    s: AnimalState,
  ): void {
    const { body } = entry;
    const local = time - r.start;
    const f = rocketPose(rocket, local, this.flight);
    body.object.position.set(f.x, f.y, f.z);
    body.object.rotation.set(f.pitch, f.yaw, f.roll);
    const own = clamp01(Math.min(local / BLEND, (r.length - local) / BLEND));
    body.pose(s.clip, s.clipTime, 1 - own);
    body.pose('jump', r.jump * 0.45, own);
    body.apply();
    if (!this.kit) return;
    const size = 0.9 * rocket.center.y;
    for (; entry.puffs < SMOKE_PUFFS; entry.puffs++) {
      const at = SMOKE_FROM + entry.puffs * SMOKE_STEP;
      if (at > local) break;
      const p = rocketPose(rocket, at, this.puff);
      const tail = turned(p.pitch, p.yaw, p.roll, { x: 0, y: rocket.center.y, z: rocket.tail });
      this.kit.blow(p.x + tail.x, p.y + tail.y, p.z + tail.z, size, r.start + at);
    }
    const chute = this.kit.parachute;
    chute.visible = f.chute > 0.01;
    if (!chute.visible) return;
    const back = turned(f.pitch, f.yaw, f.roll, { x: 0, y: rocket.center.y * 1.7, z: 0 });
    chute.position.set(f.x + back.x, f.y + back.y, f.z + back.z);
    chute.rotation.set(f.pitch, f.yaw, f.roll, 'YXZ');
    chute.scale.setScalar(rocket.cords * f.chute);
  }

  /** Up from its sleep, a look at the child, and down again: the blend of the clips does it. */
  private poseWaking(
    body: AnimalBody,
    tilt: HerdMember['tilt'],
    r: Reaction,
    local: number,
    s: AnimalState,
  ): void {
    const left = r.length - local;
    const up = smooth(clamp01(Math.min(local, left) / RISE));
    const facing = smooth(clamp01((Math.min(local, left) - RISE) / TURN_TO));
    body.object.rotation.set(
      tilt.pitch * (1 - up),
      s.yaw + wraps(r.yaw - s.yaw) * facing,
      tilt.roll * (1 - up),
    );
    body.pose('sleep', s.clipTime, 1 - up);
    body.pose('idle', local, up);
    body.apply();
  }

  dispose(): void {
    for (const { body } of this.bodies) body.dispose();
  }
}
