/**
 * Secrets of the landscape (#172): many quick touches in a row on the same thing set off a
 * surprise, always the same for the same gesture. A single touch keeps its reaction (#28).
 */

/** Touches in a row on the same thing that set off its secret. */
export const RAPID_TAPS = 5;
/** Longest pause between two of them, in seconds of the scene. */
export const RAPID_GAP = 0.6;

/** Counts the quick touches in a row on the same thing. */
export class TapStreak {
  private key = '';
  private last = -Infinity;
  private count = 0;

  /** A touch on `key` at `time`: how many quick touches in a row it makes. */
  tap(key: string, time: number): number {
    this.count = key === this.key && time - this.last <= RAPID_GAP ? this.count + 1 : 1;
    this.key = key;
    this.last = time;
    return this.count;
  }

  reset(): void {
    this.key = '';
    this.count = 0;
  }
}

/**
 * The tree that loses everything: its crown falls in one piece in BARE_FALL seconds, squashes
 * on the ground and bounces, then melts away while the foliage grows back on the tree.
 */
export const BARE_FALL = 0.45;
const REGROW_START = 2.2;
const REGROW_SECONDS = 1.8;
const PILE_FADE_START = 1.8;
const PILE_FADE_END = 2.8;
/** Squashed height of the fallen crown once it has settled, as a share of its height. */
const PILE_REST = 0.6;
/** Seconds of the landing's squash. */
const PILE_IMPACT = 0.22;
export const BARE_SECONDS = REGROW_START + REGROW_SECONDS;

/** Seconds for an eagle to loop the loop, and its radius as a share of the eagle's size. */
export const EAGLE_LOOP_SECONDS = 1.6;
export const EAGLE_LOOP_RADIUS = 1.4;

/** Shape of the fallen crown: how far it has dropped, its height and width as shares. */
export interface Pile {
  drop: number;
  squash: number;
  spread: number;
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

/** The fallen crown `t` seconds after the touch, its lowest leaves `bottom` above the foot. */
export function pileAt(t: number, bottom: number, out: Pile): Pile {
  if (t < BARE_FALL) {
    out.drop = bottom * (t / BARE_FALL) ** 2;
    out.squash = 1;
    out.spread = 1;
    return out;
  }
  const a = t - BARE_FALL;
  // Squashed flat by the landing, a bounce, and it settles.
  const impact = a < PILE_IMPACT ? 0.3 * Math.sin((Math.PI * a) / PILE_IMPACT) : 0;
  const squash = PILE_REST + (1 - PILE_REST) * Math.exp(-a * 6) * Math.cos(a * 14) - impact;
  const fade = smooth(clamp01((t - PILE_FADE_START) / (PILE_FADE_END - PILE_FADE_START)));
  out.drop = bottom;
  out.squash = squash * (1 - fade);
  out.spread = Math.min(1.4, 1 / Math.sqrt(squash)) * (1 - 0.3 * fade);
  return out;
}

/** Share of the foliage gone from the tree: 1 bare, 0 whole, a little under 0 as it overshoots. */
export function bareAt(t: number): number {
  if (t < REGROW_START) return 1;
  const u = clamp01((t - REGROW_START) / REGROW_SECONDS) - 1;
  return -(2.4 * u ** 3 + 1.4 * u ** 2);
}
