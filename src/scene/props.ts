import { Rng } from '../core/rng';
import { shadeOf, swatchUV, type SwatchName } from './atlas';
import { MeshWriter, type MeshData } from './mesh-data';

/**
 * Flowers and mushrooms missing from the free KayKit pack, generated in the same style:
 * a few smooth low-poly shapes coloured by the shared gradient atlas.
 * Petals and caps are mapped on the first accent cell; each instance shifts them to its
 * own colour column. Stems use the leaf row, centres and dots use unshifted cells.
 */

const TAU = Math.PI * 2;

/** Surface of revolution around Y. Profile points are [radius, height], bottom to top. */
function lathe(
  out: MeshWriter,
  profile: readonly (readonly [number, number])[],
  sides: number,
  swatch: SwatchName,
  cx = 0,
  cz = 0,
  shade: (normalY: number, t: number) => number = (ny) => shadeOf(ny),
): void {
  const rings: number[][] = [];
  profile.forEach(([r, y], k) => {
    const prev = profile[Math.max(0, k - 1)];
    const next = profile[Math.min(profile.length - 1, k + 1)];
    // Profile normal (rotated tangent).
    let ny = -(next[0] - prev[0]);
    let nr = next[1] - prev[1];
    const nl = Math.hypot(ny, nr) || 1;
    ny /= nl;
    nr /= nl;
    const t = k / (profile.length - 1);
    if (r < 1e-5) {
      const up = k === 0 ? -1 : 1;
      const [u, v] = swatchUV(swatch, shade(up, t));
      rings.push([out.vertex(cx, y, cz, 0, up, 0, u, v)]);
      return;
    }
    const ring: number[] = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TAU;
      const [u, v] = swatchUV(swatch, shade(ny, t));
      ring.push(
        out.vertex(
          cx + Math.cos(a) * r,
          y,
          cz + Math.sin(a) * r,
          Math.cos(a) * nr,
          ny,
          Math.sin(a) * nr,
          u,
          v,
        ),
      );
    }
    rings.push(ring);
  });
  for (let k = 0; k + 1 < rings.length; k++) {
    const a = rings[k];
    const b = rings[k + 1];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      if (a.length === 1 && b.length > 1) out.triangle(a[0], b[i], b[j]);
      else if (b.length === 1 && a.length > 1) out.triangle(a[i], b[0], a[j]);
      else if (a.length > 1 && b.length > 1) {
        out.triangle(a[i], b[j], a[j]);
        out.triangle(a[i], b[i], b[j]);
      }
    }
  }
}

/** Flat two-sided kite (petal or leaf) from a base point towards a tip. */
function kite(
  out: MeshWriter,
  base: readonly number[],
  tip: readonly number[],
  width: number,
  swatch: SwatchName,
  baseShade: number,
  tipShade: number,
): void {
  const dx = tip[0] - base[0];
  const dy = tip[1] - base[1];
  const dz = tip[2] - base[2];
  // Side direction: horizontal, perpendicular to the petal.
  let sx = -dz;
  let sz = dx;
  const sl = Math.hypot(sx, sz) || 1;
  sx = (sx / sl) * width * 0.5;
  sz = (sz / sl) * width * 0.5;
  const mx = base[0] + dx * 0.55;
  const my = base[1] + dy * 0.55;
  const mz = base[2] + dz * 0.55;
  // Normal: perpendicular to the petal plane, facing up.
  let nx = dy * sz;
  let ny = dz * sx - dx * sz;
  let nz = -dy * sx;
  const nl = Math.hypot(nx, ny, nz) || 1;
  nx /= nl;
  ny /= nl;
  nz /= nl;
  if (ny < 0) {
    nx = -nx;
    ny = -ny;
    nz = -nz;
  }
  const b = swatchUV(swatch, baseShade);
  const m = swatchUV(swatch, (baseShade + tipShade) / 2);
  const t = swatchUV(swatch, tipShade);
  for (const s of [1, -1]) {
    const i0 = out.vertex(base[0], base[1], base[2], nx * s, ny * s, nz * s, b[0], b[1]);
    const i1 = out.vertex(mx + sx, my, mz + sz, nx * s, ny * s, nz * s, m[0], m[1]);
    const i2 = out.vertex(tip[0], tip[1], tip[2], nx * s, ny * s, nz * s, t[0], t[1]);
    const i3 = out.vertex(mx - sx, my, mz - sz, nx * s, ny * s, nz * s, m[0], m[1]);
    // Geometric normal of (base, right, tip) decides the winding of the upper side.
    const gy = (mz + sz - base[2]) * dx - (mx + sx - base[0]) * dz;
    const up = gy * ny > 0;
    if (up === (s === 1)) {
      out.triangle(i0, i1, i2);
      out.triangle(i0, i2, i3);
    } else {
      out.triangle(i0, i2, i1);
      out.triangle(i0, i3, i2);
    }
  }
}

function stem(out: MeshWriter, height: number, radius: number, lean = 0): void {
  lathe(
    out,
    [
      [radius, 0],
      [radius * 0.8, height],
    ],
    3,
    'Summer',
    0,
    0,
    () => 0.5,
  );
  // The lathe is vertical: lean the top ring by moving its vertices.
  if (lean !== 0) {
    for (let i = out.vertexCount - 3; i < out.vertexCount; i++) out.positions[i * 3] += lean;
  }
}

/** Daisy: stem, a crown of petals and a yellow heart. */
export function daisy(): MeshData {
  const out = new MeshWriter(96, 192);
  const h = 0.42;
  stem(out, h, 0.016);
  const petals = 6;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * TAU;
    kite(
      out,
      [Math.cos(a) * 0.02, h, Math.sin(a) * 0.02],
      [Math.cos(a) * 0.15, h + 0.035, Math.sin(a) * 0.15],
      0.095,
      'PetalWhite',
      0.75,
      0.1,
    );
  }
  lathe(
    out,
    [
      [0.045, h + 0.005],
      [0.03, h + 0.04],
      [0, h + 0.05],
    ],
    5,
    'DryGrass',
    0,
    0,
    (ny) => 0.05 + (1 - ny) * 0.3,
  );
  kite(out, [0, 0.03, 0], [0.13, 0.14, 0.05], 0.07, 'Summer', 0.6, 0.25);
  return out.toMeshData();
}

/** Tulip: stem, two leaves and a closed cup. */
export function tulip(): MeshData {
  const out = new MeshWriter(96, 192);
  const h = 0.4;
  stem(out, h, 0.018, 0.02);
  lathe(
    out,
    [
      [0, h - 0.01],
      [0.06, h + 0.04],
      [0.075, h + 0.11],
      [0.05, h + 0.17],
      [0, h + 0.19],
    ],
    5,
    'PetalWhite',
    0.02,
    0,
    (_ny, t) => 0.85 - t * 0.75,
  );
  kite(out, [0, 0.02, 0], [0.12, 0.24, 0.04], 0.075, 'Summer', 0.65, 0.25);
  kite(out, [0, 0.02, 0], [-0.1, 0.2, -0.06], 0.07, 'Summer', 0.65, 0.3);
  return out.toMeshData();
}

/** Bellflower: a stem carrying a spike of small buds. */
export function bellflower(): MeshData {
  const out = new MeshWriter(128, 256);
  const h = 0.55;
  stem(out, h, 0.016);
  for (let i = 0; i < 4; i++) {
    const y = h * (0.52 + 0.14 * i);
    const a = i * 2.4;
    const r = 0.055 - i * 0.006;
    lathe(
      out,
      [
        [0, y - r],
        [r, y],
        [0, y + r * 1.25],
      ],
      4,
      'PetalWhite',
      Math.cos(a) * 0.035,
      Math.sin(a) * 0.035,
      (ny) => 0.15 + (1 - ny) * 0.35,
    );
  }
  kite(out, [0, 0.02, 0], [0.1, 0.2, -0.05], 0.065, 'Summer', 0.65, 0.3);
  return out.toMeshData();
}

function mushroomAt(out: MeshWriter, cx: number, cz: number, size: number, dots: boolean): void {
  const h = 0.3 * size;
  const r = 0.2 * size;
  lathe(
    out,
    [
      [0.07 * size, 0],
      [0.05 * size, h * 0.75],
    ],
    5,
    'Birch',
    cx,
    cz,
    () => 0.45,
  );
  lathe(
    out,
    [
      [r * 0.55, h * 0.62],
      [r, h * 0.7],
      [r * 0.72, h * 1.05],
      [0, h * 1.25],
    ],
    7,
    'PetalWhite',
    cx,
    cz,
    (_ny, t) => 0.9 - t * 0.8,
  );
  if (!dots) return;
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + 0.4;
    const d = r * (i === 0 ? 0.1 : 0.55);
    const y = h * (i === 0 ? 1.23 : 1.02);
    lathe(
      out,
      [
        [0.035 * size, y],
        [0, y + 0.035 * size],
      ],
      4,
      'Birch',
      cx + Math.cos(a) * d,
      cz + Math.sin(a) * d,
      () => 0.05,
    );
  }
}

/** Toadstool with white dots. */
export function toadstool(): MeshData {
  const out = new MeshWriter(128, 256);
  mushroomAt(out, 0, 0, 1, true);
  return out.toMeshData();
}

/** Clump of three small mushrooms. */
export function mushroomClump(): MeshData {
  const out = new MeshWriter(128, 256);
  mushroomAt(out, 0, 0, 0.75, false);
  mushroomAt(out, 0.16, 0.06, 0.5, false);
  mushroomAt(out, -0.07, 0.15, 0.4, false);
  return out.toMeshData();
}

/** Log from a to b, not vertical: a prism with light cut ends. `squash` flattens it (mud). */
function log(
  out: MeshWriter,
  a: readonly number[],
  b: readonly number[],
  radius: number,
  swatch: SwatchName,
  sides = 6,
  squash = 1,
): void {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(d[0], d[1], d[2]);
  const ax = d.map((v) => v / len);
  // u horizontal, v = ax × u (downwards for a level log): (u, v, ax) is right-handed.
  const ul = Math.hypot(ax[2], ax[0]) || 1;
  const u = [-ax[2] / ul, 0, ax[0] / ul];
  const v = [ax[1] * u[2] - ax[2] * u[1], ax[2] * u[0] - ax[0] * u[2], ax[0] * u[1] - ax[1] * u[0]];
  const ring = (c: readonly number[]): number[] =>
    Array.from({ length: sides }, (_, i) => {
      const t = (i / sides) * TAU;
      const n = [0, 1, 2].map((k) => Math.cos(t) * u[k] + Math.sin(t) * v[k] * squash);
      const [su, sv] = swatchUV(swatch, 0.35 + 0.5 * shadeOf(n[1]) - 0.06);
      return out.vertex(
        c[0] + n[0] * radius,
        c[1] + n[1] * radius,
        c[2] + n[2] * radius,
        n[0],
        n[1],
        n[2],
        su,
        sv,
      );
    });
  const ra = ring(a);
  const rb = ring(b);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    out.triangle(ra[i], ra[j], rb[i]);
    out.triangle(ra[j], rb[j], rb[i]);
  }
  // Cut ends, lighter.
  const [cu, cv] = swatchUV(swatch, 0.04);
  for (const [c, sign] of [
    [b, 1],
    [a, -1],
  ] as const) {
    const n = ax.map((k) => k * sign);
    const center = out.vertex(c[0], c[1], c[2], n[0], n[1], n[2], cu, cv);
    const rim = Array.from({ length: sides }, (_, i) => {
      const t = (i / sides) * TAU;
      const p = [0, 1, 2].map(
        (k) => c[k] + (Math.cos(t) * u[k] + Math.sin(t) * v[k] * squash) * radius,
      );
      return out.vertex(p[0], p[1], p[2], n[0], n[1], n[2], cu, cv);
    });
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      if (sign > 0) out.triangle(center, rim[i], rim[j]);
      else out.triangle(center, rim[j], rim[i]);
    }
  }
}

/**
 * Beaver dam, 1 wide across the flow (x), the lake upstream (-z): a mound of mud, higher in
 * the middle, under branches criss-crossed every way, a few poking up.
 */
export function beaverDam(): MeshData {
  const out = new MeshWriter(1024, 2048);
  log(out, [-0.6, 0.02, 0.02], [0.6, 0.02, 0.02], 0.17, 'Earth', 7, 0.6);
  log(out, [-0.36, 0.07, 0.0], [0.36, 0.07, 0.0], 0.2, 'Earth', 7, 0.6);
  const rng = new Rng(7);
  const count = 24;
  for (let i = 0; i < count; i++) {
    const x = -0.52 + (i / (count - 1)) * 1.04 + rng.range(-0.03, 0.03);
    const turn = (i % 2 === 0 ? 1 : -1) * rng.range(0.3, 1.1);
    const half = rng.range(0.12, 0.22);
    const y = 0.13 + 0.09 * (1 - (x / 0.6) ** 2) + rng.range(0, 0.04);
    const rise = rng.chance(0.3) ? rng.range(0.12, 0.22) : rng.range(-0.03, 0.05);
    const dx = Math.cos(turn) * half;
    const dz = Math.sin(turn) * half;
    const z = rng.range(-0.08, 0.08);
    log(
      out,
      [x - dx, y - rise / 2, z - dz],
      [x + dx, y + rise / 2, z + dz],
      rng.range(0.014, 0.024),
      'DarkBark',
      4,
    );
  }
  return out.toMeshData();
}

export const GENERATED_PROPS = {
  'gen:daisy': daisy,
  'gen:tulip': tulip,
  'gen:bellflower': bellflower,
  'gen:toadstool': toadstool,
  'gen:mushrooms': mushroomClump,
} as const;

type Vec = readonly [number, number, number];

/** Square beam from a to b: four flat sides, `w` wide across horizontally and `h` high. */
export function beam(
  out: MeshWriter,
  a: Vec,
  b: Vec,
  w: number,
  h: number,
  swatch: SwatchName,
): void {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  const t = [dx / len, dy / len, dz / len];
  // Across: horizontal and perpendicular to the beam, or x for a vertical one.
  const hl = Math.hypot(t[0], t[2]);
  const s = hl > 1e-3 ? [-t[2] / hl, 0, t[0] / hl] : [1, 0, 0];
  const u = [t[1] * s[2] - t[2] * s[1], t[2] * s[0] - t[0] * s[2], t[0] * s[1] - t[1] * s[0]];
  const corner = (p: Vec, i: number, j: number): Vec => [
    p[0] + s[0] * w * i + u[0] * h * j,
    p[1] + s[1] * w * i + u[1] * h * j,
    p[2] + s[2] * w * i + u[2] * h * j,
  ];
  const ring = [
    [-0.5, -0.5],
    [0.5, -0.5],
    [0.5, 0.5],
    [-0.5, 0.5],
  ];
  for (let k = 0; k < 4; k++) {
    const [i0, j0] = ring[k];
    const [i1, j1] = ring[(k + 1) % 4];
    const n = [0, 1, 2].map((c) => s[c] * (i0 + i1) + u[c] * (j0 + j1));
    const uv = swatchUV(swatch, shadeOf(n[1] / (Math.hypot(n[0], n[1], n[2]) || 1)));
    outward(
      out,
      [corner(a, i0, j0), corner(a, i1, j1), corner(b, i1, j1), corner(b, i0, j0)],
      n,
      uv,
    );
  }
}

/** A flat quad as two facets, wound so they face along `n`. */
export function outward(
  out: MeshWriter,
  [p0, p1, p2, p3]: readonly Vec[],
  n: readonly number[],
  uv: [number, number],
): void {
  const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
  const e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  const c = [
    e1[1] * e2[2] - e1[2] * e2[1],
    e1[2] * e2[0] - e1[0] * e2[2],
    e1[0] * e2[1] - e1[1] * e2[0],
  ];
  if (c[0] * n[0] + c[1] * n[1] + c[2] * n[2] >= 0) {
    out.facet(p0, p1, p2, uv);
    out.facet(p0, p2, p3, uv);
  } else {
    out.facet(p0, p2, p1, uv);
    out.facet(p0, p3, p2, uv);
  }
}

/** Profile of the balloon's envelope, [radius, height], from its mouth to its crown. */
const ENVELOPE: readonly (readonly [number, number])[] = [
  [0.16, 0],
  [0.42, 0.3],
  [0.86, 0.95],
  [1.02, 1.45],
  [0.95, 1.95],
  [0.62, 2.35],
  [0, 2.5],
];
const ENVELOPE_SIDES = 12;

/** Hot-air balloon, 1 wide: a striped envelope, ropes and a wicker basket under it. */
export function balloon(): MeshData {
  const out = new MeshWriter(512, 1024);
  const stripes: readonly SwatchName[] = ['PetalRed', 'PetalYellow'];
  for (let k = 0; k + 1 < ENVELOPE.length; k++) {
    const [r0, y0] = ENVELOPE[k];
    const [r1, y1] = ENVELOPE[k + 1];
    for (let s = 0; s < ENVELOPE_SIDES; s++) {
      const a0 = (s / ENVELOPE_SIDES) * TAU;
      const a1 = ((s + 1) / ENVELOPE_SIDES) * TAU;
      const p = (r: number, y: number, a: number): Vec => [Math.cos(a) * r, y, Math.sin(a) * r];
      const am = (a0 + a1) / 2;
      // Outward: radial, tilted by the slope of the profile.
      const n = [Math.cos(am) * (y1 - y0), r0 - r1, Math.sin(am) * (y1 - y0)];
      const uv = swatchUV(stripes[s % 2], 0.15 + 0.5 * shadeOf(n[1] / Math.hypot(...n)));
      outward(out, [p(r0, y0, a0), p(r0, y0, a1), p(r1, y1, a1), p(r1, y1, a0)], n, uv);
    }
  }
  const basket: Vec = [0, -0.62, 0];
  beam(out, [0, -0.78, 0], [0, -0.46, 0], 0.4, 0.4, 'Earth');
  for (const [x, z] of [
    [-0.16, -0.16],
    [0.16, -0.16],
    [0.16, 0.16],
    [-0.16, 0.16],
  ]) {
    beam(out, [x, basket[1] + 0.16, z], [x * 0.9, 0.02, z * 0.9], 0.03, 0.03, 'DarkBark');
  }
  return out.toMeshData();
}

/** Body of the eagle along x, tail to beak: [x, half width, half height, swatch]. */
const EAGLE_BODY: readonly (readonly [number, number, number, SwatchName])[] = [
  [-0.42, 0.04, 0.03, 'Brown'],
  [-0.3, 0.11, 0.09, 'Brown'],
  [-0.05, 0.14, 0.12, 'Brown'],
  [0.18, 0.11, 0.1, 'Brown'],
  [0.27, 0.08, 0.08, 'Gold'],
  [0.38, 0.075, 0.075, 'Gold'],
  [0.45, 0.04, 0.045, 'Gold'],
];
const EAGLE_SIDES = 6;

/**
 * Golden eagle gliding, 2 wide from tip to tip, beak towards +x: a lofted body with a golden
 * head, broad wings raised in a slight V with their fingered tips, a fanned tail.
 */
export function eagle(): MeshData {
  const out = new MeshWriter(256, 512);
  const ring = (x: number, w: number, h: number): Vec[] =>
    Array.from({ length: EAGLE_SIDES }, (_, i) => {
      const a = (i / EAGLE_SIDES) * TAU;
      return [x, Math.sin(a) * h, Math.cos(a) * w];
    });
  for (let k = 0; k + 1 < EAGLE_BODY.length; k++) {
    const [x0, w0, h0] = EAGLE_BODY[k];
    const [x1, w1, h1, swatch] = EAGLE_BODY[k + 1];
    const a = ring(x0, w0, h0);
    const b = ring(x1, w1, h1);
    for (let i = 0; i < EAGLE_SIDES; i++) {
      const j = (i + 1) % EAGLE_SIDES;
      const am = ((i + 0.5) / EAGLE_SIDES) * TAU;
      const n = [0, Math.sin(am), Math.cos(am)];
      outward(out, [a[i], a[j], b[j], b[i]], n, swatchUV(swatch, shadeOf(n[1]) * 0.8));
    }
  }
  // Closed at the tail, and a hooked yellow beak.
  const [tx, tw, th] = EAGLE_BODY[0];
  const tail = ring(tx, tw, th);
  for (let i = 0; i < EAGLE_SIDES; i++) {
    const j = (i + 1) % EAGLE_SIDES;
    facing(out, [tail[i], tail[j], [tx - 0.02, 0, 0]], [-1, 0, 0], swatchUV('Brown', 0.6));
  }
  const [bx, bw, bh] = EAGLE_BODY.at(-1)!;
  const tip: Vec = [bx + 0.13, -0.04, 0];
  const beak = ring(bx, bw, bh);
  for (let i = 0; i < EAGLE_SIDES; i++) {
    const j = (i + 1) % EAGLE_SIDES;
    const am = ((i + 0.5) / EAGLE_SIDES) * TAU;
    const n = [0.5, Math.sin(am), Math.cos(am)];
    facing(out, [beak[i], beak[j], tip], n, swatchUV('PetalYellow', shadeOf(n[1]) * 0.7));
  }
  // Wings: an arm and a hand, thick at the leading edge, thin at the trailing one.
  for (const side of [1, -1]) {
    // [x of the leading edge, x of the trailing edge, z, y] from the shoulder to the tip.
    const span: readonly (readonly [number, number, number, number])[] = [
      [0.12, -0.2, 0.08, 0.04],
      [0.14, -0.26, 0.5, 0.12],
      [0.06, -0.24, 0.82, 0.2],
      [-0.06, -0.18, 1, 0.24],
    ];
    for (let k = 0; k + 1 < span.length; k++) {
      const [l0, t0, z0, y0] = span[k];
      const [l1, t1, z1, y1] = span[k + 1];
      const thick = 0.035 * (1 - k / span.length);
      const swatch: SwatchName = k === span.length - 2 ? 'DarkBark' : 'Brown';
      const le0: Vec = [l0, y0 + thick, z0 * side];
      const le1: Vec = [l1, y1 + thick * 0.7, z1 * side];
      const lb0: Vec = [l0, y0 - thick, z0 * side];
      const lb1: Vec = [l1, y1 - thick * 0.7, z1 * side];
      const te0: Vec = [t0, y0, z0 * side];
      const te1: Vec = [t1, y1, z1 * side];
      outward(out, [le0, le1, te1, te0], [0, 1, 0], swatchUV(swatch, 0.25));
      outward(out, [lb0, te0, te1, lb1], [0, -1, 0], swatchUV(swatch, 0.75));
      outward(out, [le0, lb0, lb1, le1], [1, 0, 0], swatchUV(swatch, 0.45));
    }
    // Fingered tip: three primaries spread past the hand.
    const [l, t, z, y] = span.at(-1)!;
    for (let f = 0; f < 3; f++) {
      const x = lerpNumber(l, t, (f + 0.5) / 3);
      const root: Vec = [x + 0.03, y, z * side];
      const root2: Vec = [x - 0.03, y, z * side];
      const end: Vec = [x - 0.06 * f, y + 0.03 + 0.02 * f, (z + 0.16 - 0.03 * f) * side];
      facing(out, [root, end, root2], [0, 1, 0], swatchUV('DarkBark', 0.3));
      facing(out, [root, root2, end], [0, -1, 0], swatchUV('DarkBark', 0.7));
    }
  }
  // Fanned tail.
  const tailTop: Vec[] = [
    [-0.34, 0.02, 0.07],
    [-0.62, 0.01, 0.17],
    [-0.62, 0.01, -0.17],
    [-0.34, 0.02, -0.07],
  ];
  outward(out, tailTop, [0, 1, 0], swatchUV('Brown', 0.35));
  outward(out, tailTop, [0, -1, 0], swatchUV('Brown', 0.7));
  return out.toMeshData();
}

function lerpNumber(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** A single facet, wound so it faces along `n`. */
export function facing(
  out: MeshWriter,
  [p0, p1, p2]: readonly Vec[],
  n: readonly number[],
  uv: [number, number],
): void {
  const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
  const e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  const c = [
    e1[1] * e2[2] - e1[2] * e2[1],
    e1[2] * e2[0] - e1[0] * e2[2],
    e1[0] * e2[1] - e1[1] * e2[0],
  ];
  if (c[0] * n[0] + c[1] * n[1] + c[2] * n[2] >= 0) out.facet(p0, p1, p2, uv);
  else out.facet(p0, p2, p1, uv);
}

/** Profile of the parachute's canopy, [radius, height], from its rim to its top. */
const CANOPY: readonly (readonly [number, number])[] = [
  [0.95, 0.95],
  [0.72, 1.25],
  [0, 1.36],
];
const CANOPY_SIDES = 8;

/**
 * Parachute of the animal rocket (#172), the harness at the origin: a striped canopy 1.9 wide
 * seen from above and below, and four cords; about eighty triangles.
 */
export function parachute(): MeshData {
  const out = new MeshWriter(256, 512);
  const stripes: readonly SwatchName[] = ['PetalRed', 'PetalWhite'];
  const p = (r: number, y: number, a: number): Vec => [Math.cos(a) * r, y, Math.sin(a) * r];
  for (let k = 0; k + 1 < CANOPY.length; k++) {
    const [r0, y0] = CANOPY[k];
    const [r1, y1] = CANOPY[k + 1];
    for (let s = 0; s < CANOPY_SIDES; s++) {
      const a0 = (s / CANOPY_SIDES) * TAU;
      const a1 = ((s + 1) / CANOPY_SIDES) * TAU;
      const am = (a0 + a1) / 2;
      const n = [Math.cos(am) * (y1 - y0), r0 - r1, Math.sin(am) * (y1 - y0)];
      const ny = n[1] / Math.hypot(...n);
      const swatch = stripes[s % 2];
      if (r1 === 0) {
        const corners = [p(r0, y0, a0), p(r0, y0, a1), [0, y1, 0] as Vec];
        facing(out, corners, n, swatchUV(swatch, 0.15 + 0.5 * shadeOf(ny)));
        facing(
          out,
          corners,
          n.map((v) => -v),
          swatchUV(swatch, 0.75),
        );
        continue;
      }
      const corners = [p(r0, y0, a0), p(r0, y0, a1), p(r1, y1, a1), p(r1, y1, a0)];
      outward(out, corners, n, swatchUV(swatch, 0.15 + 0.5 * shadeOf(ny)));
      outward(
        out,
        corners,
        n.map((v) => -v),
        swatchUV(swatch, 0.75),
      );
    }
  }
  const [rim, height] = CANOPY[0];
  for (let s = 0; s < 4; s++) {
    beam(out, [0, 0, 0], p(rim, height, ((s + 0.5) / 4) * TAU), 0.03, 0.03, 'DarkBark');
  }
  return out.toMeshData();
}

export const GENERATED_DRIFTERS = { balloon, eagle } as const;
