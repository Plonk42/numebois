import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createPlaceholderAnimals } from '../../src/scene/animals';
import { BIOMES } from '../../src/scene/biomes';
import { composeScene } from '../../src/scene/compose';
import { demoAnimals, LAST_STAGE, parseDescription } from '../../src/scene/description';
import { triangleCount } from '../../src/scene/mesh-data';
import { parachute } from '../../src/scene/props';
import {
  animalState,
  Herd,
  planHerd,
  ROCKET_SECONDS,
  rocketPose,
  SMOKE_PUFFS,
  turned,
  type AnimalState,
  type Flight,
  type Rocket,
} from '../../src/scene/render/ambient-life';
import { QUALITY } from '../../src/scene/render/quality';
import { ambienceFor } from '../../src/scene/render/richness';
import {
  BARE_FALL,
  BARE_REST,
  BARE_SECONDS,
  bareAt,
  pileAt,
  RAPID_GAP,
  RAPID_TAPS,
  TapStreak,
  TREE_TAPS,
  TreeTouches,
  type Pile,
} from '../../src/scene/render/secrets';
import { createClearing } from '../../src/scene/terrain/clearing';
import { buildForestBuffers } from '../../src/scene/trees/forest';
import { createBudgetLibrary } from './helpers';

describe('secrets of the landscape (#172)', () => {
  it('count the quick touches in a row on the same thing', () => {
    const streak = new TapStreak();
    const taps = (key: string, times: number[]) => times.map((t) => streak.tap(key, t));
    expect(taps('tree:3', [0, 0.2, 0.4, 0.6, 0.8])).toEqual([1, 2, 3, 4, RAPID_TAPS]);
    // Too slow: it starts again; another thing too.
    expect(streak.tap('tree:3', 0.8 + RAPID_GAP + 0.01)).toBe(1);
    expect(streak.tap('tree:3', 1.5)).toBe(2);
    expect(streak.tap('animal:0', 1.6)).toBe(1);
    streak.reset();
    expect(streak.tap('animal:0', 1.7)).toBe(1);
  });

  it('tire a tree touch after touch, at any pace, until it loses everything, one tree a minute', () => {
    const trees = new TreeTouches();
    expect([0, 10, 30].map((t) => trees.touch(3, t, true))).toEqual([1, 2, 3]);
    expect(trees.touch(3, 100, true)).toBe(0);
    // Starts again from the beginning.
    expect(trees.touch(3, 101, true)).toBe(1);
    // Another tree, too soon: as tired as can be, until the rest is over.
    expect([102, 103, 104, 105].map((t) => trees.touch(5, t, true))).toEqual([1, 2, 3, 3]);
    expect(trees.touch(5, 100 + BARE_REST - 1, true)).toBe(TREE_TAPS - 1);
    expect(trees.touch(5, 100 + BARE_REST, false)).toBe(TREE_TAPS - 1);
    expect(trees.touch(5, 100 + BARE_REST, true)).toBe(0);
  });

  it('let the crown fall, squash and melt away while the foliage grows back', () => {
    const pile: Pile = { drop: 0, squash: 1, spread: 1 };
    expect(pileAt(0, 2, pile)).toEqual({ drop: 0, squash: 1, spread: 1 });
    expect(bareAt(0)).toBe(1);
    // Bare for a good while before growing back.
    expect(bareAt(2)).toBe(1);
    // On the ground at the end of its fall, then flattened by the landing.
    expect(pileAt(BARE_FALL, 2, pile).drop).toBe(2);
    let flattest = 1;
    for (let t = BARE_FALL; t < BARE_FALL + 0.5; t += 0.01) {
      flattest = Math.min(flattest, pileAt(t, 2, pile).squash);
      expect(pile.spread).toBeGreaterThanOrEqual(1);
    }
    expect(flattest).toBeLessThan(0.35);
    // Gone before the end; the tree whole again, after a little more than whole.
    expect(pileAt(BARE_SECONDS - 0.1, 2, pile).squash).toBe(0);
    expect(bareAt(BARE_SECONDS)).toBeCloseTo(0, 6);
    let fullest = 1;
    for (let t = 0; t <= BARE_SECONDS; t += 0.01) {
      const bare = bareAt(t);
      fullest = Math.min(fullest, bare);
      expect(bare).toBeLessThanOrEqual(1);
      // Smooth: no jump from one frame to the next.
      expect(Math.abs(bareAt(t + 1 / 60) - bare)).toBeLessThan(0.05);
    }
    expect(fullest).toBeLessThan(0);
    expect(fullest).toBeGreaterThan(-0.1);
  });

  it('know where the lowest leaves of each tree are, and its part of the buffers', () => {
    const budget = createBudgetLibrary();
    const description = parseDescription(new URLSearchParams('seed=3&stage=11'));
    const ambience = ambienceFor(description.stage, description.season, BIOMES.clearing);
    const composition = composeScene(description, budget, ambience, QUALITY.high);
    const trees = composition.planting.trees;
    const { writer, infos, ranges, crownBottoms } = buildForestBuffers(
      trees,
      budget,
      description.season,
    );
    let next = 0;
    let crowns = 0;
    ranges.forEach((range, i) => {
      expect(range.start).toBe(next);
      next += range.count;
      expect(crownBottoms[i]).toBeGreaterThanOrEqual(0);
      expect(crownBottoms[i]).toBeLessThan(infos[i].height);
      if (crownBottoms[i] > 0.5) crowns++;
    });
    expect(next).toBe(writer.indexCount);
    // Pines wear their foliage down to the ground; the others hold a crown up.
    expect(crowns).toBeGreaterThan(trees.length / 4);
  });

  it('make a parachute of a few dozen triangles', () => {
    const count = triangleCount(parachute());
    expect(count).toBeGreaterThan(30);
    expect(count).toBeLessThanOrEqual(100);
  });
});

describe('the animal rocket (#172)', () => {
  const rocket: Rocket = {
    from: { x: 2, y: 1, z: 3 },
    fromYaw: 0.4,
    home: { x: 1, y: 1.2, z: 2.5 },
    homeYaw: -0.3,
    yaw: Math.PI / 2,
    center: { y: 0.8, z: 0.3 },
    lift: 0.4,
    rise: 6,
    radius: 2,
    cords: 1.8,
    tail: -0.7,
  };
  const flight = (): Flight => ({ x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, chute: 0 });

  it('takes off where it is, loops the loop and lands at its place, upright', () => {
    const start = rocketPose(rocket, 0, flight());
    expect([start.x, start.y, start.z]).toEqual([2, 1, 3]);
    expect(start.pitch).toBeCloseTo(0, 9);
    expect(start.yaw).toBe(0.4);
    expect(start.roll).toBe(0);
    const end = rocketPose(rocket, ROCKET_SECONDS, flight());
    expect(end.x).toBeCloseTo(1, 6);
    expect(end.y).toBeCloseTo(1.2, 6);
    expect(end.z).toBeCloseTo(2.5, 6);
    expect(end.pitch).toBeCloseTo(0, 6);
    expect(end.yaw).toBeCloseTo(-0.3, 6);
    expect(end.roll).toBeCloseTo(0, 6);
    expect(end.chute).toBeCloseTo(0, 6);
  });

  it('moves smoothly, high above, its parachute open only on the way down', () => {
    const step = 1 / 60;
    let previous = rocketPose(rocket, 0, flight());
    let highest = 0;
    let headDown = false;
    let chuted = 0;
    for (let t = step; t <= ROCKET_SECONDS; t += step) {
      const f = rocketPose(rocket, t, flight());
      expect(Math.hypot(f.x - previous.x, f.y - previous.y, f.z - previous.z)).toBeLessThan(0.6);
      // The same orientation from one frame to the next, whatever the angles say.
      const nose = turned(f.pitch, f.yaw, f.roll, { x: 0, y: 0, z: 1 });
      const before = turned(previous.pitch, previous.yaw, previous.roll, { x: 0, y: 0, z: 1 });
      expect(nose.x * before.x + nose.y * before.y + nose.z * before.z).toBeGreaterThan(0.9);
      // The centre of the body never goes under the ground.
      const c = turned(f.pitch, f.yaw, f.roll, { x: 0, ...rocket.center });
      expect(f.y + c.y).toBeGreaterThan(1);
      highest = Math.max(highest, f.y);
      if (nose.y < -0.9) headDown = true;
      if (f.chute > 0.5) chuted += step;
      previous = f;
    }
    expect(highest).toBeGreaterThan(1 + rocket.rise);
    expect(headDown).toBe(true);
    expect(chuted).toBeGreaterThan(1.2);
    expect(rocketPose(rocket, 2, flight()).chute).toBe(0);
  });

  it('climbs straight on out of the loop, slower and slower, before its parachute opens', () => {
    let open = 0;
    while (rocketPose(rocket, open, flight()).chute === 0) open += 0.01;
    const coasting = [0.4, 0.25, 0.1].map((before) => rocketPose(rocket, open - before, flight()));
    for (const f of coasting) {
      expect(turned(f.pitch, f.yaw, f.roll, { x: 0, y: 0, z: 1 }).y).toBeGreaterThan(0.99);
      expect(f.x).toBeCloseTo(coasting[0].x, 6);
      expect(f.z).toBeCloseTo(coasting[0].z, 6);
    }
    const [a, b, c] = coasting.map((f) => f.y);
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
    expect(c - b).toBeLessThan(b - a);
  });

  it('flies lower where the sky that shows is short', () => {
    const terrain = createClearing(7, LAST_STAGE);
    const members = planHerd(terrain, demoAnimals('clearing', LAST_STAGE), 7);
    const highest = (room: number) => {
      const herd = new Herd(createPlaceholderAnimals(), members, terrain);
      herd.update(3);
      const ground = herd.spots()[0].y;
      herd.rocket(0, 3, { x: 0, z: 80 }, room);
      let top = -Infinity;
      for (let t = 3; t < 3 + ROCKET_SECONDS; t += 1 / 30) {
        herd.update(t);
        top = Math.max(top, herd.spots()[0].y + herd.spots()[0].height);
      }
      return top - ground;
    };
    const free = highest(Infinity);
    const short = highest(free / 2);
    expect(short).toBeLessThan(free / 2);
    expect(short).toBeGreaterThan(free / 5);
  });

  it('flies one at a time, blows its smoke, then the animal goes on with its day', () => {
    const terrain = createClearing(7, LAST_STAGE);
    const members = planHerd(terrain, demoAnimals('clearing', LAST_STAGE), 7);
    const parachuteMesh = new THREE.Object3D();
    const puffs: number[] = [];
    const herd = new Herd(createPlaceholderAnimals(), members, terrain, {
      parachute: parachuteMesh,
      blow: (_x, _y, _z, _size, time) => puffs.push(time),
    });
    const camera = { x: 0, z: 80 };
    herd.update(3);
    // Touched first: it jumps; the rocket takes over.
    expect(herd.react(0, 3, camera)).toBeGreaterThan(0);
    herd.update(3.5);
    expect(herd.rocket(0, 3.5, camera)).toBe(true);
    expect(herd.flying(0, 4)).toBe(true);
    expect(herd.react(0, 4, camera)).toBe(0);
    expect(herd.rocket(1, 4, camera)).toBe(false);
    const ground = herd.spots()[0].y;
    let highest = -Infinity;
    for (let t = 3.5; t < 3.5 + ROCKET_SECONDS; t += 1 / 30) {
      herd.update(t);
      highest = Math.max(highest, herd.spots()[0].y);
    }
    expect(highest - ground).toBeGreaterThan(4);
    expect(puffs).toHaveLength(SMOKE_PUFFS);
    expect(parachuteMesh.parent).toBe(herd.group);
    herd.update(3.5 + ROCKET_SECONDS + 0.01);
    expect(parachuteMesh.parent).toBeNull();
    expect(herd.flying(0, 3.5 + ROCKET_SECONDS + 0.01)).toBe(false);
    // Back where its day stopped, late by its two reactions.
    const state = {} as AnimalState;
    const late = 0.5 + ROCKET_SECONDS;
    herd.update(20);
    animalState(members[0], 20 - late, state);
    expect(herd.spots()[0].x).toBeCloseTo(state.x, 5);
    expect(herd.spots()[0].z).toBeCloseTo(state.z, 5);
    expect(herd.group.children[0].rotation.x).toBe(0);
    expect(herd.rocket(1, 20, camera)).toBe(true);
  });
});
