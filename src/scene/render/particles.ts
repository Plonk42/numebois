import * as THREE from 'three';
import { Rng } from '../../core/rng';
import { WRITE_BACK, WRITE_DELAY, WRITE_FLY, WRITE_HOLD, WRITE_SECONDS } from './firefly-writing';
import { MOONLIT, nightLight, nightVeil } from './materials';

/** Fog and output for the unlit effect shaders, matching the scene fog. */
export const FOG_PARS = /* glsl */ `
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
varying float vDepth;
vec3 withFog(vec3 color) {
  return mix(color, uFogColor, smoothstep(uFogNear, uFogFar, vDepth));
}
`;

export interface FogUniforms {
  uFogColor: { value: THREE.Color };
  uFogNear: { value: number };
  uFogFar: { value: number };
}

export const GLOW_POLLEN = 0;
export const GLOW_FIREFLY = 1;
export const GLOW_SPARKLE = 2;
export const GLOW_SNOW = 3;
export const GLOW_BURST = 4;
export const GLOW_QUEEN = 5;

const GLOW_VERTEX = /* glsl */ `
attribute vec4 aSeed;
attribute float aKind;
attribute vec3 aColor;
// A firefly writing (#172): its dot on the screen (NDC), and z: -1 none, 0 one of the painting,
// 1 one made for the writing, seen only on its way.
attribute vec3 aTarget;
uniform float uTime;
uniform float uScale;
uniform vec3 uBurstOrigin;
uniform float uBurstTime;
uniform float uWrite;
uniform float uWritePx;
uniform vec2 uWritePitch;
uniform vec3 uQueen;
varying vec4 vColor;
varying float vSoft;
varying float vDepth;

void main() {
  vec3 p = position;
  float size = 1.0;
  float alpha = 1.0;
  float solid = 0.0;
  float t = uTime;
  if (aKind < 0.5) {
    // Pollen: slow drift upwards, looping in a column.
    float loop = fract(t * 0.035 * (0.6 + aSeed.y) + aSeed.z);
    p += vec3(sin(t * 0.31 + aSeed.x * 6.28) * 1.3, loop * 5.0, cos(t * 0.27 + aSeed.w * 6.28) * 1.3);
    alpha = smoothstep(0.0, 0.15, loop) * (1.0 - smoothstep(0.8, 1.0, loop)) * 0.85;
    size = 0.09 + 0.06 * aSeed.x;
    solid = 0.5;
  } else if (aKind < 1.5) {
    // Firefly: wanders around its home and blinks.
    p += vec3(
      sin(t * 0.5 + aSeed.x * 6.28) * 1.3 + sin(t * 1.3 + aSeed.y * 6.28) * 0.4,
      sin(t * 0.7 + aSeed.z * 6.28) * 0.5,
      cos(t * 0.45 + aSeed.w * 6.28) * 1.3 + cos(t * 1.1 + aSeed.x * 6.28) * 0.4);
    alpha = 0.25 + 0.75 * smoothstep(0.1, 0.9, 0.5 + 0.5 * sin(t * 1.9 + aSeed.x * 40.0));
    size = 0.5 + 0.2 * aSeed.y;
  } else if (aKind < 2.5) {
    // Sparkle: twinkles in place.
    alpha = pow(max(0.0, sin(t * (2.5 + aSeed.y * 2.0) + aSeed.x * 40.0)), 6.0);
    p.y += sin(t * 0.8 + aSeed.z * 6.28) * 0.15;
    size = 0.35 + 0.3 * aSeed.w;
  } else if (aKind < 3.5) {
    // Snowflake: falls and sways.
    float loop = fract(t * 0.06 * (0.7 + 0.6 * aSeed.y) + aSeed.z);
    p += vec3(sin(t * 0.6 + aSeed.x * 6.28) * 0.8, (1.0 - loop) * 9.0, cos(t * 0.5 + aSeed.w * 6.28) * 0.8);
    alpha = smoothstep(0.0, 0.1, loop) * (1.0 - smoothstep(0.92, 1.0, loop));
    size = 0.1 + 0.07 * aSeed.x;
    solid = 1.0;
  } else if (aKind < 4.5) {
    // Growth burst: sparks thrown up and out from the new plant.
    float age = t - uBurstTime - aSeed.w * 0.35;
    float life = 1.3 + aSeed.y * 0.9;
    float a = aSeed.x * 6.283;
    vec3 dir = vec3(cos(a), 1.2 + aSeed.z * 1.6, sin(a));
    p = uBurstOrigin + dir * age * (1.6 + aSeed.y * 1.8) * (1.0 - 0.28 * age) + vec3(0.0, -1.1 * age * age, 0.0);
    alpha = (age > 0.0 && age < life) ? (1.0 - smoothstep(life * 0.5, life, age)) : 0.0;
    size = 0.22 + 0.2 * aSeed.z;
  } else {
    // Queen of the fireflies: as large as the others, told apart by her gold and her quick,
    // hard blink only: the child has to look for her.
    p = uQueen;
    float pulse = pow(0.5 + 0.5 * sin(t * 8.5), 2.0);
    alpha = 0.15 + 0.85 * pulse;
    size = 0.8;
  }
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vDepth = -mv.z;
  vec4 clip = projectionMatrix * mv;
  float pointSize = max(1.0, size * uScale / vDepth);
  // No branch: with gl_Position and gl_PointSize rewritten in one, Firefox on NVIDIA drew no firefly.
  float writer = step(0.0, aTarget.z);
  float s = t - uWrite - aSeed.y * ${WRITE_DELAY.toFixed(2)};
  float w = writer * smoothstep(0.0, ${WRITE_FLY.toFixed(2)}, s)
    * (1.0 - smoothstep(${(WRITE_FLY + WRITE_HOLD).toFixed(2)}, ${(WRITE_FLY + WRITE_HOLD + WRITE_BACK).toFixed(2)}, s));
  // Never quite in place: each one a little off its dot and circling it, the word floating
  // like a ribbon (in steps between two dots).
  vec2 off = (aSeed.wz - 0.5) * 0.25
    + 0.18 * vec2(sin(t * (0.9 + aSeed.x) + aSeed.y * 6.28), cos(t * (0.8 + aSeed.z) + aSeed.w * 6.28))
    + vec2(0.0, 0.45 * sin(t * 1.1 - aTarget.x * 3.0));
  vec2 spot = aTarget.xy + uWritePitch * off;
  vec3 from = clip.xyz / max(clip.w, 1e-4);
  // A curve on the way, and in front of everything once there.
  vec2 swirl = (aSeed.zw - 0.5) * 0.25 * sin(3.1416 * w);
  vec4 written = vec4(mix(from.xy, spot, w) + swirl, mix(from.z, -0.999, w), 1.0);
  gl_Position = mix(clip, written, step(1e-4, w));
  gl_PointSize = mix(pointSize, uWritePx * (0.8 + 0.4 * aSeed.z), w);
  alpha = mix(alpha, 0.7 + 0.3 * sin(t * (2.0 + 2.5 * aSeed.y) + aSeed.x * 20.0), w);
  alpha *= mix(1.0, w, max(aTarget.z, 0.0));
  vColor = vec4(aColor, alpha);
  vSoft = solid;
}
`;

// Premultiplied output: vSoft = 0 adds light (glow), vSoft = 1 covers what is behind.
const GLOW_FRAGMENT = /* glsl */ `
${FOG_PARS}
varying vec4 vColor;
varying float vSoft;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  float a = (1.0 - smoothstep(0.0, 1.0, r));
  a = a * a + 0.6 * (1.0 - smoothstep(0.0, 0.3, r));
  a = min(1.0, a) * vColor.a;
  gl_FragColor = vec4(vColor.rgb * a, a * vSoft);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export interface GlowParticle {
  x: number;
  y: number;
  z: number;
  kind: number;
  color: THREE.Color;
}

/** A dot of the writing on the screen (NDC), and the firefly that goes there (#172). */
export interface WritingDot {
  /** Index in `fireflies`: the firefly itself, or the one a new firefly starts from. */
  firefly: number;
  x: number;
  y: number;
}

/** Glowing dots in one draw call: pollen, fireflies, sparkles, snow and growth sparks. */
export class GlowPoints {
  readonly points: THREE.Points;
  /** Indices of the fireflies among the particles. */
  readonly fireflies: number[] = [];
  private readonly material: THREE.ShaderMaterial;
  private readonly particles: readonly GlowParticle[];
  private readonly rng: Rng;
  /** Fireflies made for the writing, out of the painting once it is over (#172). */
  private extras: THREE.Points | null = null;
  private writeEnd = -Infinity;

  constructor(
    particles: readonly GlowParticle[],
    seed: number,
    shared: { uTime: { value: number } },
  ) {
    const rng = new Rng(seed).fork('glow');
    this.particles = particles;
    this.rng = new Rng(seed).fork('writing');
    const n = particles.length;
    const position = new Float32Array(n * 3);
    const seeds = new Float32Array(n * 4);
    const kind = new Float32Array(n);
    const color = new Float32Array(n * 3);
    const target = new Float32Array(n * 3);
    particles.forEach((p, i) => {
      position.set([p.x, p.y, p.z], i * 3);
      seeds.set([rng.next(), rng.next(), rng.next(), rng.next()], i * 4);
      kind[i] = p.kind;
      color.set([p.color.r, p.color.g, p.color.b], i * 3);
      target[i * 3 + 2] = -1;
      if (p.kind === GLOW_FIREFLY) this.fireflies.push(i);
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    geometry.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(color, 3));
    geometry.setAttribute('aTarget', new THREE.BufferAttribute(target, 3));
    this.material = new THREE.ShaderMaterial({
      vertexShader: GLOW_VERTEX,
      fragmentShader: GLOW_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        uTime: shared.uTime,
        uScale: { value: 600 },
        uBurstOrigin: { value: new THREE.Vector3() },
        uBurstTime: { value: -100 },
        uWrite: { value: -1000 },
        uWritePx: { value: 1 },
        uWritePitch: { value: new THREE.Vector2() },
        uQueen: { value: new THREE.Vector3(0, -1000, 0) },
        uFogColor: { value: new THREE.Color() },
        uFogNear: { value: 1 },
        uFogFar: { value: 1000 },
      },
    });
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    this.points.name = 'glow';
  }

  /**
   * Point sizes are in world units: give the height of the drawing buffer and the camera.
   * `boost` enlarges the points of a large diorama, seen from further away.
   */
  setViewport(heightPx: number, camera: THREE.PerspectiveCamera, boost = 1): void {
    this.material.uniforms.uScale.value =
      (heightPx / (2 * Math.tan((camera.fov * Math.PI) / 360))) * boost;
  }

  burst(origin: THREE.Vector3, time: number): void {
    this.material.uniforms.uBurstOrigin.value.copy(origin);
    this.material.uniforms.uBurstTime.value = time;
  }

  /** Where the queen of the fireflies flies now (#172). */
  setQueen(at: THREE.Vector3): void {
    this.material.uniforms.uQueen.value.copy(at);
  }

  /** Where the firefly `index` of `fireflies` lives, in the painting. */
  fireflyHome(index: number): GlowParticle {
    return this.particles[this.fireflies[index]];
  }

  /** The fireflies are writing (#172). */
  writing(time: number): boolean {
    return time < this.writeEnd;
  }

  /**
   * The fireflies fly to their dots on the screen (`writers`), new ones made for the writing
   * join them from among them (`extras`), stay a moment, and scatter (#172). `pitch`: step
   * between two dots in NDC; `dotPx`: size of a dot in pixels of the drawing buffer.
   */
  write(
    writers: readonly WritingDot[],
    extras: readonly WritingDot[],
    time: number,
    pitch: { x: number; y: number },
    dotPx: number,
  ): void {
    this.removeExtras();
    const target = this.points.geometry.getAttribute('aTarget') as THREE.BufferAttribute;
    for (const i of this.fireflies) target.setZ(i, -1);
    for (const w of writers) target.setXYZ(this.fireflies[w.firefly], w.x, w.y, 0);
    target.needsUpdate = true;
    const uniforms = this.material.uniforms;
    uniforms.uWrite.value = time;
    uniforms.uWritePx.value = dotPx;
    uniforms.uWritePitch.value.set(pitch.x, pitch.y);
    this.writeEnd = time + WRITE_SECONDS;
    if (extras.length === 0) return;
    const n = extras.length;
    const position = new Float32Array(n * 3);
    const seeds = new Float32Array(n * 4);
    const color = new Float32Array(n * 3);
    const targets = new Float32Array(n * 3);
    const rng = this.rng;
    extras.forEach((e, i) => {
      const home = this.fireflyHome(e.firefly);
      position.set(
        [home.x + rng.range(-1, 1), home.y + rng.range(-0.3, 0.3), home.z + rng.range(-1, 1)],
        i * 3,
      );
      seeds.set([rng.next(), rng.next(), rng.next(), rng.next()], i * 4);
      color.set([home.color.r, home.color.g, home.color.b], i * 3);
      targets.set([e.x, e.y, 1], i * 3);
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    geometry.setAttribute(
      'aKind',
      new THREE.BufferAttribute(new Float32Array(n).fill(GLOW_FIREFLY), 1),
    );
    geometry.setAttribute('aColor', new THREE.BufferAttribute(color, 3));
    geometry.setAttribute('aTarget', new THREE.BufferAttribute(targets, 3));
    this.extras = new THREE.Points(geometry, this.material);
    this.extras.frustumCulled = false;
    this.extras.renderOrder = this.points.renderOrder;
    this.extras.name = 'writing';
    this.points.add(this.extras);
  }

  /** Per frame: the fireflies made for the writing leave once it is over. */
  update(time: number): void {
    if (this.extras && time >= this.writeEnd) this.removeExtras();
  }

  private removeExtras(): void {
    if (!this.extras) return;
    this.points.remove(this.extras);
    this.extras.geometry.dispose();
    this.extras = null;
  }

  dispose(): void {
    this.removeExtras();
    this.points.geometry.dispose();
    this.material.dispose();
  }
}

const FLAP_VERTEX = /* glsl */ `
attribute vec3 aHome;
attribute vec4 aParams; // phase, radius, speed, size
attribute vec3 aColor;
attribute float aBird;
uniform float uTime;
varying vec3 vColor;
varying float vDepth;

void main() {
  float phase = aParams.x * 6.283;
  float t = uTime * aParams.z + phase;
  float r = aParams.y;
  // Looping path around the home point, and its direction of travel.
  vec3 path = vec3(cos(t) * r, 0.0, sin(t * 1.3 + phase) * r * 0.7);
  vec3 vel = vec3(-sin(t) * r, 0.0, cos(t * 1.3 + phase) * r * 0.91);
  path.y = mix(sin(uTime * 2.1 + phase) * 0.35 + sin(uTime * 5.3 + phase) * 0.08, sin(t * 0.7) * 0.8, aBird);
  vec2 fwd = normalize(vel.xz + vec2(1e-4, 0.0));
  float flap = sin(uTime * mix(15.0, 7.0, aBird) + phase * 3.0) * mix(1.0, 0.7, aBird);
  // The wing tip (|x| = 1) rotates around the body axis (z).
  vec3 local = position;
  // Birds have long narrow wings.
  local.xz *= mix(vec2(1.0), vec2(2.0, 0.45), aBird);
  float side = sign(local.x);
  float reach = abs(local.x);
  local.x = side * reach * cos(flap);
  local.y += reach * sin(flap);
  local *= aParams.w;
  vec3 world = aHome + path + vec3(fwd.y * local.x + fwd.x * local.z, local.y, -fwd.x * local.x + fwd.y * local.z);
  vColor = aColor * (0.82 + 0.18 * cos(flap));
  vec4 mv = modelViewMatrix * vec4(world, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

// Unlit, they take the moonlight as the lit materials do (#223): `nightLight`, then the veil.
const FLAT_FRAGMENT = /* glsl */ `
${FOG_PARS}
${MOONLIT}
uniform vec3 uNightLight;
varying vec3 vColor;
void main() {
  gl_FragColor = vec4(withFog(moonlit(vColor * uNightLight)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export interface Flapper {
  x: number;
  y: number;
  z: number;
  radius: number;
  speed: number;
  size: number;
  color: THREE.Color;
  bird: boolean;
}

export function fogUniforms(): FogUniforms {
  return {
    uFogColor: { value: new THREE.Color() },
    uFogNear: { value: 1 },
    uFogFar: { value: 1000 },
  };
}

function flatUniforms() {
  return { ...fogUniforms(), uNightVeil: nightVeil, uNightLight: nightLight };
}

/** Butterflies and simple birds: two flapping wings, animated in the vertex shader. */
export class Flappers {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;

  constructor(items: readonly Flapper[], seed: number, shared: { uTime: { value: number } }) {
    const rng = new Rng(seed).fork('flappers');
    const geometry = new THREE.InstancedBufferGeometry();
    // Two wings of two triangles each, joined on the body axis.
    const wing = [0, 0, 0.5, 1, 0, 0.75, 0.9, 0, -0.1, 0, 0, 0.5, 0.9, 0, -0.1, 0, 0, -0.45];
    const vertices: number[] = [];
    for (const side of [1, -1]) {
      for (let i = 0; i < wing.length; i += 3)
        vertices.push(wing[i] * side, wing[i + 1], wing[i + 2]);
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertices), 3));
    const n = items.length;
    const home = new Float32Array(n * 3);
    const params = new Float32Array(n * 4);
    const color = new Float32Array(n * 3);
    const bird = new Float32Array(n);
    items.forEach((f, i) => {
      home.set([f.x, f.y, f.z], i * 3);
      params.set([rng.next(), f.radius, f.speed * (rng.chance(0.5) ? 1 : -1), f.size], i * 4);
      color.set([f.color.r, f.color.g, f.color.b], i * 3);
      bird[i] = f.bird ? 1 : 0;
    });
    geometry.setAttribute('aHome', new THREE.InstancedBufferAttribute(home, 3));
    geometry.setAttribute('aParams', new THREE.InstancedBufferAttribute(params, 4));
    geometry.setAttribute('aColor', new THREE.InstancedBufferAttribute(color, 3));
    geometry.setAttribute('aBird', new THREE.InstancedBufferAttribute(bird, 1));
    geometry.instanceCount = n;
    this.material = new THREE.ShaderMaterial({
      vertexShader: FLAP_VERTEX,
      fragmentShader: FLAT_FRAGMENT,
      side: THREE.DoubleSide,
      uniforms: { uTime: shared.uTime, ...flatUniforms() },
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'flappers';
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

const LEAF_VERTEX = /* glsl */ `
attribute vec3 aHome;
attribute vec4 aSeed;
attribute vec3 aColor;
attribute float aFall;
uniform float uTime;
uniform vec2 uWindDir;
uniform vec3 uBurstOrigin;
uniform float uBurstTime;
varying vec3 vColor;
varying float vDepth;

void main() {
  vec3 center;
  float scale;
  float spin;
  if (aFall >= 0.0) {
    // Ambient leaf: falls from the canopy with the wind, looping.
    float loop = fract(uTime * 0.07 * (0.7 + 0.6 * aSeed.y) + aSeed.z);
    center = vec3(aHome.x, aHome.y - loop * loop * aFall, aHome.z);
    center.xz += uWindDir * loop * 3.0 + vec2(sin(uTime * 1.3 + aSeed.x * 6.28), cos(uTime * 1.1 + aSeed.w * 6.28)) * 0.5 * loop;
    scale = smoothstep(0.0, 0.08, loop) * (1.0 - smoothstep(0.93, 1.0, loop));
    spin = uTime * (2.0 + aSeed.x * 2.0) + aSeed.w * 6.28;
  } else {
    // Growth burst: leaves thrown around the new plant, then falling.
    float age = uTime - uBurstTime - aSeed.w * 0.3;
    float a = aSeed.x * 6.283;
    vec3 dir = vec3(cos(a), 1.4 + aSeed.z * 1.2, sin(a));
    center = uBurstOrigin + dir * age * (1.8 + aSeed.y * 1.6) * (1.0 - 0.22 * age) + vec3(0.0, -1.6 * age * age, 0.0);
    scale = (age > 0.0 && age < 2.6) ? smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(1.7, 2.6, age)) : 0.0;
    spin = age * (5.0 + aSeed.y * 4.0) + aSeed.z * 6.28;
  }
  // Tumbling: rotate the flat leaf around a tilted axis.
  float c = cos(spin);
  float s = sin(spin);
  vec3 local = position * (0.16 + 0.1 * aSeed.y) * scale;
  local = vec3(local.x * c - local.y * s, local.x * s + local.y * c, local.z);
  float c2 = cos(spin * 0.7 + aSeed.x);
  float s2 = sin(spin * 0.7 + aSeed.x);
  local = vec3(local.x, local.y * c2 - local.z * s2, local.y * s2 + local.z * c2);
  vColor = aColor * (0.8 + 0.2 * c2);
  vec4 mv = modelViewMatrix * vec4(center + local, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

export interface Leaf {
  /** Point of the canopy the leaf falls from (ignored for burst leaves). */
  x: number;
  y: number;
  z: number;
  /** Height it falls, down to the ground. */
  fall: number;
  color: THREE.Color;
  /** Leaf of the growth burst instead of an ambient falling leaf. */
  burst: boolean;
}

/** Falling leaves and the leaves of the growth burst: small opaque tumbling shapes. */
export class Leaves {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;

  constructor(
    items: readonly Leaf[],
    seed: number,
    shared: { uTime: { value: number }; uWindDir: { value: THREE.Vector2 } },
  ) {
    const rng = new Rng(seed).fork('leaves');
    const geometry = new THREE.InstancedBufferGeometry();
    // A pointed leaf: two triangles.
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array([0, -1, 0, 0.55, 0, 0, 0, 1, 0, 0, -1, 0, 0, 1, 0, -0.55, 0, 0]),
        3,
      ),
    );
    const n = items.length;
    const home = new Float32Array(n * 3);
    const seeds = new Float32Array(n * 4);
    const color = new Float32Array(n * 3);
    const fall = new Float32Array(n);
    items.forEach((leaf, i) => {
      home.set([leaf.x, leaf.y, leaf.z], i * 3);
      seeds.set([rng.next(), rng.next(), rng.next(), rng.next()], i * 4);
      color.set([leaf.color.r, leaf.color.g, leaf.color.b], i * 3);
      fall[i] = leaf.burst ? -1 : leaf.fall;
    });
    geometry.setAttribute('aHome', new THREE.InstancedBufferAttribute(home, 3));
    geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    geometry.setAttribute('aColor', new THREE.InstancedBufferAttribute(color, 3));
    geometry.setAttribute('aFall', new THREE.InstancedBufferAttribute(fall, 1));
    geometry.instanceCount = n;
    this.material = new THREE.ShaderMaterial({
      vertexShader: LEAF_VERTEX,
      fragmentShader: FLAT_FRAGMENT,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: shared.uTime,
        uWindDir: shared.uWindDir,
        uBurstOrigin: { value: new THREE.Vector3() },
        uBurstTime: { value: -100 },
        ...flatUniforms(),
      },
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'leaves';
  }

  burst(origin: THREE.Vector3, time: number): void {
    this.material.uniforms.uBurstOrigin.value.copy(origin);
    this.material.uniforms.uBurstTime.value = time;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

const FOAM_VERTEX = /* glsl */ `
attribute vec3 aHome;
attribute vec4 aSeed;
uniform float uTime;
varying vec3 vColor;
varying float vDepth;

void main() {
  // Each puff swells, drifts away from the fall and shrinks, in a loop.
  float loop = fract(uTime * (0.35 + 0.3 * aSeed.x) + aSeed.y);
  float a = aSeed.z * 6.283;
  float swell = sin(loop * 3.1416);
  vec3 center = aHome + vec3(cos(a), 0.0, sin(a)) * loop * (0.5 + aSeed.w * 0.9) + vec3(0.0, swell * 0.28, 0.0);
  vec3 world = center + position * swell * (0.2 + 0.22 * aSeed.w);
  vColor = mix(vec3(0.74, 0.88, 0.97), vec3(1.0), 0.5 + 0.5 * normal.y);
  vec4 mv = modelViewMatrix * vec4(world, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

/** Foam at the foot of the waterfalls: opaque low-poly puffs, like tiny KayKit clouds. */
export class Foam {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;

  constructor(
    homes: readonly { x: number; y: number; z: number }[],
    seed: number,
    shared: { uTime: { value: number } },
  ) {
    const rng = new Rng(seed).fork('foam');
    const base = new THREE.IcosahedronGeometry(1, 0);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', base.getAttribute('position'));
    geometry.setAttribute('normal', base.getAttribute('normal'));
    base.dispose();
    const n = homes.length;
    const home = new Float32Array(n * 3);
    const seeds = new Float32Array(n * 4);
    homes.forEach((h, i) => {
      home.set([h.x, h.y, h.z], i * 3);
      seeds.set([rng.next(), rng.next(), rng.next(), rng.next()], i * 4);
    });
    geometry.setAttribute('aHome', new THREE.InstancedBufferAttribute(home, 3));
    geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    geometry.instanceCount = n;
    this.material = new THREE.ShaderMaterial({
      vertexShader: FOAM_VERTEX,
      fragmentShader: FLAT_FRAGMENT,
      uniforms: { uTime: shared.uTime, ...flatUniforms() },
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'foam';
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

const WAKE_VERTEX = /* glsl */ `
varying vec3 vColor;
varying float vDepth;

void main() {
  vColor = vec3(0.84, 0.93, 1.0);
  vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;
/** Angle of each arm of the V off the way back, and how far its streaks spread. */
const WAKE_ARM = 0.42;
const WAKE_SPREAD = [0.1, 1.4] as const;

/**
 * The V of foam behind a swimmer: flat opaque streaks on the water, along the arms of the V,
 * smaller as they get older. Placed again every frame from where its head was.
 */
export class Wake {
  readonly mesh: THREE.InstancedMesh;
  private used = 0;
  private readonly matrix = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly rotation = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor(count: number) {
    // A flat lozenge along z, 1 long.
    const rim = [
      [0, 0.5],
      [0.2, 0.2],
      [0.2, -0.2],
      [0, -0.5],
      [-0.2, -0.2],
      [-0.2, 0.2],
    ];
    const vertices: number[] = [];
    rim.forEach(([x, z], i) => {
      const [nx, nz] = rim[(i + 1) % rim.length];
      vertices.push(0, 0, 0, nx, 0, nz, x, 0, z);
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertices), 3));
    const material = new THREE.ShaderMaterial({
      vertexShader: WAKE_VERTEX,
      fragmentShader: FLAT_FRAGMENT,
      uniforms: flatUniforms(),
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.name = 'wake';
  }

  /** Triangles of one streak. */
  static readonly TRIANGLES = 6;

  begin(): void {
    this.used = 0;
  }

  /** The two streaks of the V where the head was, `age` from 0 (just now) to 1 (gone). */
  add(x: number, y: number, z: number, yaw: number, age: number, size: number): void {
    const spread = size * (WAKE_SPREAD[0] + (WAKE_SPREAD[1] - WAKE_SPREAD[0]) * age);
    const length = size * 0.6 * (1 - 0.75 * age);
    for (const side of [1, -1]) {
      if (this.used >= this.mesh.instanceMatrix.count || length <= 0) return;
      const arm = yaw + side * WAKE_ARM;
      // Out to the side of the way it went, along its arm of the V.
      this.position.set(x + Math.cos(yaw) * spread * side, y, z - Math.sin(yaw) * spread * side);
      this.rotation.setFromAxisAngle(this.up, arm);
      this.scale.set(length, 1, length);
      this.matrix.compose(this.position, this.rotation, this.scale);
      this.mesh.setMatrixAt(this.used++, this.matrix);
    }
  }

  end(): void {
    this.mesh.count = this.used;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

const SMOKE_LIFE = 1.3;
const SMOKE_VERTEX = /* glsl */ `
attribute vec4 aPuff;
attribute vec2 aSeed;
uniform float uTime;
uniform float uSize;
varying vec3 vColor;
varying float vDepth;

void main() {
  // Blown at aPuff.xyz at time aPuff.w: swells, rises and drifts away, then shrinks.
  float age = uTime - aPuff.w;
  float grow = age >= 0.0 && age < ${SMOKE_LIFE.toFixed(1)}
    ? (0.35 + 0.65 * smoothstep(0.0, 0.35, age)) * (1.0 - smoothstep(0.5, ${SMOKE_LIFE.toFixed(1)}, age))
    : 0.0;
  float a = aSeed.x * 6.283;
  vec3 center = aPuff.xyz + vec3(cos(a) * 0.4, 0.5 + 0.3 * aSeed.y, sin(a) * 0.4) * age * uSize;
  vec3 world = center + position * grow * uSize * (0.7 + 0.5 * aSeed.y);
  vColor = mix(vec3(0.66, 0.68, 0.74), vec3(1.0), 0.45 + 0.55 * normal.y);
  vec4 mv = modelViewMatrix * vec4(world, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

/**
 * Puffs of smoke blown one by one along a path (the animal rocket, #172): opaque low-poly
 * puffs like the foam. Drawn once empty, so the shader is ready before the first one, then
 * only while one lives.
 */
export class Smoke {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;
  private readonly geometry: THREE.InstancedBufferGeometry;
  private readonly puffs: THREE.InstancedBufferAttribute;
  private next = 0;
  private until = -Infinity;

  constructor(
    readonly count: number,
    seed: number,
    shared: { uTime: { value: number } },
  ) {
    const rng = new Rng(seed).fork('smoke');
    const base = new THREE.IcosahedronGeometry(1, 0);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', base.getAttribute('position'));
    geometry.setAttribute('normal', base.getAttribute('normal'));
    base.dispose();
    const puffs = new Float32Array(count * 4);
    const seeds = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      puffs[i * 4 + 3] = -100;
      seeds.set([rng.next(), rng.next()], i * 2);
    }
    this.puffs = new THREE.InstancedBufferAttribute(puffs, 4);
    geometry.setAttribute('aPuff', this.puffs);
    geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 2));
    geometry.instanceCount = 0;
    this.geometry = geometry;
    this.material = new THREE.ShaderMaterial({
      vertexShader: SMOKE_VERTEX,
      fragmentShader: FLAT_FRAGMENT,
      uniforms: { uTime: shared.uTime, uSize: { value: 1 }, ...flatUniforms() },
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'smoke';
    this.mesh.onAfterRender = () => {
      if (geometry.instanceCount === 0) this.mesh.visible = false;
    };
  }

  /** A puff `size` wide blown at (x, y, z) at `time`, in place of the oldest one. */
  blow(x: number, y: number, z: number, size: number, time: number): void {
    this.puffs.setXYZW(this.next, x, y, z, time);
    this.puffs.needsUpdate = true;
    this.next = (this.next + 1) % this.count;
    this.material.uniforms.uSize.value = size;
    this.until = Math.max(this.until, time + SMOKE_LIFE);
    this.geometry.instanceCount = this.count;
    this.mesh.visible = true;
  }

  /** Per frame: nothing drawn once the last puff is gone. */
  update(time: number): void {
    if (time > this.until && this.geometry.instanceCount > 0) {
      this.geometry.instanceCount = 0;
      this.mesh.visible = false;
    }
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

const RAY_VERTEX = /* glsl */ `
attribute float aPhase;
varying vec2 vUv;
varying float vPhase;
void main() {
  vUv = uv;
  vPhase = aPhase;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const RAY_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform vec3 uColor;
uniform float uStrength;
varying vec2 vUv;
varying float vPhase;
void main() {
  // Soft across the ray, fading at both ends, slowly breathing.
  float across = 1.0 - abs(vUv.x * 2.0 - 1.0);
  float along = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
  float pulse = 0.65 + 0.35 * sin(uTime * 0.35 + vPhase * 6.283);
  float a = across * across * along * pulse * uStrength;
  gl_FragColor = vec4(uColor * a, 0.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Sun rays: long additive quads slanted along the light, turned to the (nearly fixed)
 * camera. Sprites, not a full-screen pass.
 */
export class SunRays {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;

  constructor(
    seed: number,
    sunDir: THREE.Vector3,
    viewDir: THREE.Vector3,
    extent: { x: number; z: number },
    color: THREE.Color,
    strength: number,
    shared: { uTime: { value: number } },
  ) {
    const rng = new Rng(seed).fork('rays');
    const count = 4;
    const position: number[] = [];
    const uv: number[] = [];
    const phase: number[] = [];
    const index: number[] = [];
    // Width axis: perpendicular to the ray and to the view direction.
    const side = new THREE.Vector3().crossVectors(sunDir, viewDir).normalize();
    // Rays stay above the diorama: they end about 9 units over the ground.
    const size = extent.x / 20;
    const reach = Math.min(16, 9 / Math.max(0.2, sunDir.y)) * size;
    for (let i = 0; i < count; i++) {
      const gx = rng.range(-extent.x * 0.45, extent.x * 0.45) + sunDir.x * -3;
      const gz = rng.range(-extent.z * 0.5, extent.z * 0.35);
      const length = reach * rng.range(0.8, 1);
      const width = rng.range(1.0, 2.0) * size;
      const ph = rng.next();
      const base = position.length / 3;
      for (const [u, v] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ]) {
        const w = (u - 0.5) * width * (0.7 + 0.6 * v);
        position.push(
          gx + sunDir.x * length * v + side.x * w,
          -0.5 + sunDir.y * length * v + side.y * w,
          gz + sunDir.z * length * v + side.z * w,
        );
        uv.push(u, v);
        phase.push(ph);
      }
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(position), 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(phase), 1));
    geometry.setIndex(index);
    this.material = new THREE.ShaderMaterial({
      vertexShader: RAY_VERTEX,
      fragmentShader: RAY_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      uniforms: {
        uTime: shared.uTime,
        uColor: { value: color },
        uStrength: { value: strength },
      },
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9;
    this.mesh.name = 'sun-rays';
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

const RAINBOW_SEGMENTS = 40;
export const RAINBOW_TRIANGLES = RAINBOW_SEGMENTS * 2;

const RAINBOW_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// uv = (along the arc, across the band from the inside).
const RAINBOW_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uStrength;
varying vec2 vUv;
void main() {
  // Hue from red on the outside to violet on the inside, in soft pastel bands.
  float h = (1.0 - vUv.y) * 0.8;
  vec3 col = clamp(vec3(abs(h * 6.0 - 3.0) - 1.0, 2.0 - abs(h * 6.0 - 2.0), 2.0 - abs(h * 6.0 - 4.0)), 0.0, 1.0);
  col = mix(col, vec3(1.0), 0.3);
  float band = smoothstep(0.0, 0.2, vUv.y) * (1.0 - smoothstep(0.8, 1.0, vUv.y));
  float ends = smoothstep(0.02, 0.3, vUv.x) * (1.0 - smoothstep(0.7, 0.98, vUv.x));
  float a = band * ends * uStrength * (0.88 + 0.12 * sin(uTime * 0.4));
  gl_FragColor = vec4(col * a, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** Rainbow of the last stage: one translucent arc facing the (nearly fixed) camera. */
export class Rainbow {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;

  constructor(
    center: THREE.Vector3,
    radius: number,
    strength: number,
    shared: { uTime: { value: number } },
  ) {
    const position: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    const width = radius * 0.11;
    for (let i = 0; i <= RAINBOW_SEGMENTS; i++) {
      const t = i / RAINBOW_SEGMENTS;
      const c = Math.cos(t * Math.PI);
      const s = Math.sin(t * Math.PI);
      for (const side of [0, 1]) {
        const r = radius + (side - 0.5) * width;
        position.push(center.x + c * r, center.y + s * r, center.z);
        uv.push(t, side);
      }
      if (i > 0) {
        const b = i * 2;
        index.push(b - 2, b - 1, b, b, b - 1, b + 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(position), 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    geometry.setIndex(index);
    this.material = new THREE.ShaderMaterial({
      vertexShader: RAINBOW_VERTEX,
      fragmentShader: RAINBOW_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uTime: shared.uTime, uStrength: { value: strength } },
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
    this.mesh.name = 'rainbow';
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

/** Copy the scene fog into the unlit effect materials. */
export function applyFog(objects: readonly THREE.Object3D[], fog: THREE.Fog): void {
  for (const object of objects) {
    const material = (object as THREE.Mesh).material as THREE.ShaderMaterial | undefined;
    const uniforms = material?.uniforms as Partial<FogUniforms> | undefined;
    if (!uniforms?.uFogColor || !uniforms.uFogNear || !uniforms.uFogFar) continue;
    uniforms.uFogColor.value.copy(fog.color);
    uniforms.uFogNear.value = fog.near;
    uniforms.uFogFar.value = fog.far;
  }
}

/** Side of the halo texture, in texels. */
const HALO_SIZE = 64;

/**
 * Warm lights of the night (#85): a soft halo around a lit building or the burner of the
 * balloon (a sprite each, steady, never blinking), and the burner's flame.
 */
export class Lamps {
  private readonly texture: THREE.DataTexture;
  private readonly halo: THREE.SpriteMaterial;
  private readonly flame: THREE.MeshBasicMaterial;
  private readonly flameGeometry = new THREE.ConeGeometry(0.07, 0.26, 6);

  constructor(color: THREE.Color) {
    const data = new Uint8Array(HALO_SIZE * HALO_SIZE * 4);
    for (let y = 0; y < HALO_SIZE; y++) {
      for (let x = 0; x < HALO_SIZE; x++) {
        const r = Math.hypot(x + 0.5 - HALO_SIZE / 2, y + 0.5 - HALO_SIZE / 2) / (HALO_SIZE / 2);
        const a = Math.max(0, 1 - r) ** 2;
        data.set([255, 255, 255, Math.round(255 * a)], (y * HALO_SIZE + x) * 4);
      }
    }
    this.texture = new THREE.DataTexture(data, HALO_SIZE, HALO_SIZE);
    this.texture.needsUpdate = true;
    this.halo = new THREE.SpriteMaterial({
      map: this.texture,
      color,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.flame = new THREE.MeshBasicMaterial({ color: 0xffc35a, fog: false });
  }

  /** A halo `size` wide. */
  haloAt(x: number, y: number, z: number, size: number): THREE.Sprite {
    const sprite = new THREE.Sprite(this.halo);
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(size);
    sprite.renderOrder = 9;
    sprite.name = 'halo';
    return sprite;
  }

  /** The lit burner of a balloon 1 wide, to add to its mesh: flame and halo. */
  burner(): THREE.Group {
    const group = new THREE.Group();
    const flame = new THREE.Mesh(this.flameGeometry, this.flame);
    flame.position.y = -0.22;
    group.add(flame, this.haloAt(0, -0.1, 0, 2.4));
    return group;
  }

  dispose(): void {
    this.texture.dispose();
    this.halo.dispose();
    this.flame.dispose();
    this.flameGeometry.dispose();
  }
}
