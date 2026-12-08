import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { QUEEN_SPEED, queenAt, queenRound } from '../../src/scene/render/firefly-queen';

describe('the queen of the fireflies (#172)', () => {
  const homes = Array.from({ length: 40 }, (_, i) => ({
    x: 12 * Math.cos(i * 2.4),
    y: 1 + (i % 3) * 0.5,
    z: 9 * Math.sin(i * 2.4),
  }));

  it('flies a closed round among the fireflies, a pure function of the time', () => {
    const round = queenRound(homes)!;
    const at = (t: number) => queenAt(round, t, new THREE.Vector3());
    const loop = round.getLength() / QUEEN_SPEED;
    // Back where she started after a round (bobbing aside).
    const [a, b] = [at(10), at(10 + loop)];
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(1e-6);
    expect(at(3.2).distanceTo(at(3.2))).toBe(0);
    // Slow enough for a finger: a little under a unit a second.
    expect(at(1).distanceTo(at(2))).toBeLessThan(1.2);
    // Around the meadow, among the fireflies, never far above them.
    for (let t = 0; t < loop; t += loop / 50) {
      const p = at(t);
      expect(Math.hypot(p.x / 12, p.z / 9)).toBeLessThan(1.4);
      expect(p.y).toBeGreaterThan(0.5);
      expect(p.y).toBeLessThan(3.5);
    }
  });

  it('keeps a small round with too few fireflies, none without them', () => {
    const round = queenRound(homes.slice(0, 2))!;
    const p = queenAt(round, 5, new THREE.Vector3());
    expect(Math.hypot(p.x - homes[0].x, p.z - homes[0].z)).toBeLessThan(4);
    expect(queenRound([])).toBeNull();
  });
});
