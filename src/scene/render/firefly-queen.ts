import * as THREE from 'three';

/**
 * The queen of the fireflies (#172, the owner's idea): as large as the others, told apart only
 * by her gold and her quick, hard blink, she wanders around the meadow at night; a touch on her
 * and the fireflies write the child's first name.
 */

/** Her speed along her round, in units per second: slow enough for a child's finger. */
export const QUEEN_SPEED = 0.8;
/** Reach of a touch around her, in CSS pixels: she wins over what is behind her. */
export const QUEEN_REACH_PX = 48;
/** Homes of fireflies she passes by, spread around the meadow. */
const STOPS = 7;
/** She flies a little above the fireflies, clear of the bushes. */
const LIFT = 0.6;

interface Point {
  x: number;
  y: number;
  z: number;
}

/** Her round: a closed curve through some fireflies' homes, in turn around the meadow. */
export function queenRound(homes: readonly Point[]): THREE.CatmullRomCurve3 | null {
  if (homes.length === 0) return null;
  const cx = homes.reduce((s, h) => s + h.x, 0) / homes.length;
  const cz = homes.reduce((s, h) => s + h.z, 0) / homes.length;
  const around = [...homes].sort(
    (a, b) => Math.atan2(a.z - cz, a.x - cx) - Math.atan2(b.z - cz, b.x - cx),
  );
  const stops =
    around.length >= 3
      ? Array.from({ length: Math.min(STOPS, around.length) }, (_, i) => {
          const h = around[Math.floor((i * around.length) / Math.min(STOPS, around.length))];
          return new THREE.Vector3(h.x, h.y + LIFT, h.z);
        })
      : // Too few fireflies: a small round about the first one.
        Array.from({ length: 6 }, (_, i) => {
          const a = (i / 6) * Math.PI * 2;
          const h = homes[0];
          return new THREE.Vector3(h.x + 3 * Math.cos(a), h.y + LIFT, h.z + 3 * Math.sin(a));
        });
  return new THREE.CatmullRomCurve3(stops, true, 'centripetal');
}

/** Where she is at `time`: a pure function of the time, bobbing a little. */
export function queenAt(round: THREE.CatmullRomCurve3, time: number, out: THREE.Vector3) {
  const u = ((((time * QUEEN_SPEED) / round.getLength()) % 1) + 1) % 1;
  round.getPointAt(u, out);
  out.y += 0.25 * Math.sin(time * 1.7);
  return out;
}
