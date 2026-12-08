/**
 * The fireflies write (#172): at night, RAPID_TAPS quick touches where nothing else reacts (the
 * sky, the water, an empty meadow) bring the fireflies together to write the child's first
 * name, facing the camera, then they scatter again. A heart without a name. One dot of light
 * per firefly: half those of the painting at most, the others stay in the meadow, and more made
 * for the time of the writing.
 */

/** Seconds for a firefly to fly to its dot, to stay there, and to fly back. */
export const WRITE_FLY = 1.6;
export const WRITE_HOLD = 3.2;
export const WRITE_BACK = 1.8;
/** Each firefly leaves up to this many seconds after the first one. */
export const WRITE_DELAY = 0.6;
export const WRITE_SECONDS = WRITE_DELAY + WRITE_FLY + WRITE_HOLD + WRITE_BACK;

/** Largest step between two dots, in CSS pixels: a 7-dot capital about 100 px high. */
export const MAX_PITCH = 14;
/** Step between two dots of the heart, smaller than a name. */
const HEART_PITCH = 20;
/** Room left on each side of the screen, clear of the buttons on the right, in CSS pixels. */
const SIDE_PX = 90;
/** Text wider than this many dots goes on two lines, when it has a space or a hyphen. */
const MAX_LINE_DOTS = 60;
/** Dots from the top of a line to the top of the next one: room for the accents. */
const LINE_STEP = 11;
/** Written by hand rather than printed: leaning letters, in steps per step of height. */
const SLANT = 0.22;
/** A line that waves a little, in steps, and how fast along it (radians per step). */
const WAVE = 0.45;
const WAVE_RATE = 0.55;
/** Share of the painting's fireflies that go writing: the others stay in the meadow. */
export const WRITERS_SHARE = 0.5;

/** Capitals in 7 rows of dots (`#`), from the top. */
const GLYPHS: Record<string, readonly string[]> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '#.#.#', '.#.#.'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '-': ['...', '...', '...', '###', '...', '...', '...'],
  "'": ['#', '#', '.', '.', '.', '.', '.'],
  ' ': ['..', '..', '..', '..', '..', '..', '..'],
};

/** Letters written as two (Œ, Æ, ß). */
const LIGATURES: Record<string, string> = { Œ: 'OE', Æ: 'AE', ß: 'SS', '’': "'" };

/** Accents over (rows -3, -2) or under (rows 7, 8) a capital, around its middle column `m`. */
const ACCENTS: Record<string, (m: number) => [number, number][]> = {
  '\u0301': (m) => [
    [m + 1, -3],
    [m, -2],
  ],
  '\u0300': (m) => [
    [m - 1, -3],
    [m, -2],
  ],
  '\u0302': (m) => [
    [m, -3],
    [m - 1, -2],
    [m + 1, -2],
  ],
  '\u0308': (m) => [
    [m - 1, -2],
    [m + 1, -2],
  ],
  '\u0303': (m) => [
    [m - 1, -3],
    [m, -2],
    [m + 1, -3],
    [m + 2, -2],
  ],
  '\u0327': (m) => [
    [m, 7],
    [m - 1, 8],
  ],
};

const HEART = [
  '.##...##.',
  '#..#.#..#',
  '#...#...#',
  '#.......#',
  '.#.....#.',
  '..#...#..',
  '...#.#...',
  '....#....',
];

export interface Dot {
  x: number;
  y: number;
}

/** One line of capitals as dots, in steps: x from 0 to the right, the capitals' top at y = 0. */
function lineDots(line: string): { dots: Dot[]; width: number } {
  const dots: Dot[] = [];
  let x = 0;
  for (const char of line) {
    const [base, ...marks] = [...char.normalize('NFD')];
    for (const letter of LIGATURES[base] ?? base) {
      const glyph = GLYPHS[letter];
      if (!glyph) continue;
      glyph.forEach((row, y) => {
        for (let i = 0; i < row.length; i++) if (row[i] === '#') dots.push({ x: x + i, y });
      });
      const middle = x + Math.floor(glyph[0].length / 2);
      for (const mark of marks) {
        for (const [ax, ay] of ACCENTS[mark]?.(middle) ?? []) dots.push({ x: ax, y: ay });
      }
      x += glyph[0].length + 1;
    }
  }
  return { dots, width: Math.max(0, x - 1) };
}

/**
 * The first name in capitals as dots, in steps, y down; a long one on two lines, cut at the
 * space or hyphen nearest its middle (the hyphen stays at the end of the first line).
 */
export function textDots(name: string): Dot[] {
  const text = name.toLocaleUpperCase('fr');
  const whole = lineDots(text);
  if (whole.width <= MAX_LINE_DOTS) return whole.dots;
  const breaks = [...text].flatMap((char, i) => (char === ' ' || char === '-' ? [i] : []));
  if (breaks.length === 0) return whole.dots;
  const chars = [...text];
  const middle = chars.length / 2;
  const cut = breaks.reduce(
    (a, b) => (Math.abs(b + 0.5 - middle) < Math.abs(a + 0.5 - middle) ? b : a),
    breaks[0],
  );
  const first = lineDots(chars.slice(0, chars[cut] === '-' ? cut + 1 : cut).join(''));
  const second = lineDots(chars.slice(cut + 1).join(''));
  const shift = (line: { dots: Dot[]; width: number }, dy: number, width: number) =>
    line.dots.map((d) => ({ x: d.x + (width - line.width) / 2, y: d.y + dy }));
  const width = Math.max(first.width, second.width);
  return [...shift(first, 0, width), ...shift(second, LINE_STEP, width)];
}

/** The heart the fireflies draw when they know no name. */
export function heartDots(): Dot[] {
  return HEART.flatMap((row, y) => [...row].flatMap((c, x) => (c === '#' ? [{ x, y }] : [])));
}

/** The screen in CSS pixels, the touch, and the band where the text may go (`top`, `bottom`). */
export interface WritingView {
  width: number;
  height: number;
  x: number;
  y: number;
  top: number;
  bottom: number;
}

/**
 * Where each firefly goes, in CSS pixels, and the step between two dots: the name as large as
 * fits up to MAX_PITCH (or a heart), centred on the touch, moved in only as far as needed to
 * stay whole on the screen, between `top` and `bottom`.
 */
export function writingDots(name: string, view: WritingView): { dots: Dot[]; pitch: number } {
  let cells = textDots(name);
  const heart = cells.length === 0;
  if (heart) cells = heartDots();
  else {
    cells = cells.map((d) => ({
      x: d.x - SLANT * (d.y - 3),
      y: d.y + WAVE * Math.sin(d.x * WAVE_RATE),
    }));
  }
  const xs = cells.map((d) => d.x);
  const ys = cells.map((d) => d.y);
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [high, low] = [Math.min(...ys), Math.max(...ys)];
  const pitch = Math.min(
    heart ? HEART_PITCH : MAX_PITCH,
    (view.width - 2 * SIDE_PX) / Math.max(1, right - left),
    (view.bottom - view.top) / Math.max(1, low - high),
  );
  const halfWidth = ((right - left) * pitch) / 2;
  const halfHeight = ((low - high) * pitch) / 2;
  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
  const cx = clamp(view.x, SIDE_PX + halfWidth, view.width - SIDE_PX - halfWidth);
  const cy = clamp(view.y, view.top + halfHeight, view.bottom - halfHeight);
  const dots = cells.map((d) => ({
    x: cx + (d.x - (left + right) / 2) * pitch,
    y: cy + (d.y - (high + low) / 2) * pitch,
  }));
  return { dots, pitch };
}

/**
 * Which firefly goes to which dot, from where they are on the screen: the fireflies nearest to
 * the text, as many as there are dots but WRITERS_SHARE of them at most, in order from left to
 * right so that their paths hardly cross. Dots left over get new fireflies (`extras`), each
 * starting from the home of the one that goes to the dot nearest in that order (`near`).
 */
export function assignWriters(
  fireflies: readonly Dot[],
  dots: readonly Dot[],
): { writers: { firefly: number; dot: number }[]; extras: { dot: number; near: number }[] } {
  const center = dots.reduce(
    (c, d) => ({ x: c.x + d.x / dots.length, y: c.y + d.y / dots.length }),
    {
      x: 0,
      y: 0,
    },
  );
  const byX = (a: Dot, b: Dot) => a.x - b.x || a.y - b.y;
  const chosen = fireflies
    .map((f, i) => ({ i, d: Math.hypot(f.x - center.x, f.y - center.y) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, Math.min(dots.length, Math.ceil(fireflies.length * WRITERS_SHARE)))
    .map(({ i }) => i)
    .sort((a, b) => byX(fireflies[a], fireflies[b]));
  const order = dots.map((_, i) => i).sort((a, b) => byX(dots[a], dots[b]));
  const writers: { firefly: number; dot: number }[] = [];
  const extras: { dot: number; near: number }[] = [];
  if (chosen.length === 0) return { writers, extras };
  // The chosen fireflies spread evenly along the dots, the new ones in between.
  const slot = order.map(() => -1);
  chosen.forEach((firefly, k) => {
    slot[Math.floor(((k + 0.5) * order.length) / chosen.length)] = firefly;
  });
  let near = chosen[0];
  order.forEach((dot, k) => {
    if (slot[k] >= 0) {
      near = slot[k];
      writers.push({ firefly: slot[k], dot });
    } else {
      extras.push({ dot, near });
    }
  });
  return { writers, extras };
}
