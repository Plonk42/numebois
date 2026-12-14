import * as THREE from 'three';
import { Rng } from '../core/rng';
import type { AnimalName } from './animal-catalog';
import type { AnimalBody, AnimalLibrary } from './animals';
import { ANIMALS } from './animals.gen';
import type { AssetLibrary } from './assets';
import { MODELS } from './assets.gen';
import { BIOMES } from './biomes';
import { swatchColor, type SwatchName } from './atlas';
import { composeScene, compositionTriangles } from './compose';
import { LAST_STAGE, type SceneDescription } from './description';
import { bufferGeometryOf, triangleCount } from './mesh-data';
import { candidateSlots, childTreeAge } from './populate';
import { GENERATED_DRIFTERS, parachute } from './props';
import { Backdrop, BACKDROP_TRIANGLES } from './render/backdrop';
import { EAGLE_SCALE, soarPose } from './render/soaring';
import { cabin, cabinAt, cablewayMesh, ROPE_OVER } from './cableway';
import { CloudSea, CLOUD_SEA_TRIANGLES } from './render/cloud-sea';
import type { InstanceBatch } from './render/instancing';
import {
  animalState,
  Herd,
  planBeavers,
  planHerd,
  SMOKE_PUFFS,
  type AnimalState,
  type HerdMember,
} from './render/ambient-life';
import { Lighting, nightLightOf, sunDirection } from './render/lighting';
import {
  createMaterials,
  nightLight,
  nightVeil,
  paletteColor,
  veiled,
  type SceneMaterials,
} from './render/materials';
import {
  applyFog,
  Flappers,
  Foam,
  GLOW_BURST,
  GLOW_FIREFLY,
  GLOW_POLLEN,
  GLOW_QUEEN,
  GLOW_SNOW,
  GLOW_SPARKLE,
  RAINBOW_TRIANGLES,
  GlowPoints,
  Lamps,
  Leaves,
  Rainbow,
  Smoke,
  SunRays,
  Wake,
  type Flapper,
  type GlowParticle,
  type Leaf,
} from './render/particles';
import type { QualitySettings } from './render/quality';
import { assignWriters, writingDots, type Dot } from './render/firefly-writing';
import { QUEEN_REACH_PX, queenAt, queenRound } from './render/firefly-queen';
import { ambienceFor, type Ambience } from './render/richness';
import {
  BARE_FALL,
  BARE_SECONDS,
  bareAt,
  EAGLE_LOOP_RADIUS,
  EAGLE_LOOP_SECONDS,
  pileAt,
  RAPID_TAPS,
  TapStreak,
  TreeTouches,
  type Pile,
} from './render/secrets';
import { Clouds, Sky } from './render/sky';
import { APPROACH_ARRIVAL_SECONDS, APPROACH_SECONDS, type Stage } from './render/stage';
import type { Announcement, Drifter, Terrain } from './terrain/types';
import type { Season } from './trees/builder';
import { Forest } from './trees/forest';

const GROWTH_SECONDS = 3.6;
/** Bursts of the grand finale, and time left after the last one for its sparks to fall. */
const FINALE_BURSTS = 8;
const FINALE_LAST_BURST_S = 1.5;
const TAU = Math.PI * 2;
/** Reach of a touch around what it aims at, in CSS pixels at least: a child's finger. */
const TOUCH_PX = 36;
/** The animal rocket flies under the top of the screen by this much, in CSS pixels (#172). */
const SKY_MARGIN_PX = 70;
/** The fireflies write above this share of the screen's height, clear of the trail (#172). */
const WRITE_BOTTOM = 0.62;
/** Size of a firefly writing, in steps between two dots: their glows touch. */
const WRITE_DOT = 1.4;
/** A touched plant sways (squash and stretch) for this long, in seconds. */
const SWAY_SECONDS = 1.4;
/** Places kept for a rare element sold in the shop: the beavers' dam, the windmill… */
const SOLD_RARES: ReadonlySet<Announcement['label']> = new Set([
  'lake',
  'windmill',
  'cablecar',
  'balloon',
]);

/** Wake of the swimming beaver: a streak every WAKE_STEP s back, WAKE_WIDTH times its width. */
const WAKE_STEPS = 8;
const WAKE_STEP = 0.3;
const WAKE_WIDTH = 2;
const WAKE_LIFT = 0.02;

const sway = (t: number) => 0.14 * Math.sin(t * 15) * Math.exp(-t * 3);
/** How hard a tree sways at each touch, as it tires (#172). */
const SWAY_STRENGTH = [1, 1.6, 2.3];

/** Warm light of the lit windows and lamps at night (#85), linear. */
const WINDOW_GLOW = new THREE.Color().setRGB(2.6, 1.4, 0.5);
const LAMP_COLOR = new THREE.Color(0xffb04a);

/** What a touch of the child made react (#28), or the secret that many quick touches set off (#172). */
export type Touched =
  | { kind: 'animal'; name: AnimalName }
  | { kind: 'plant' }
  | { kind: 'rocket'; name: AnimalName }
  | { kind: 'bare' }
  | { kind: 'loop' }
  /** The fireflies write the child's first name, or draw a heart (`text` empty). */
  | { kind: 'write'; text: string };

/** Something the child may touch: its reaction, and its secret if it has one. */
interface Target {
  /** The same thing touched again has the same key. */
  key: string;
  react(): Touched | null;
  secret?(): Touched | null;
  /** Showing its secret: no touch counts. */
  busy?(): boolean;
}

function foliagePalette(season: Season): readonly SwatchName[] {
  switch (season) {
    case 'spring':
      return ['Blossom', 'Blossom', 'Spring'];
    case 'summer':
      return ['Summer'];
    case 'autumn':
      return ['Orange', 'Red', 'Gold', 'Brown'];
    case 'winter':
      return ['Snow'];
  }
}

const PETALS: readonly SwatchName[] = [
  'PetalWhite',
  'PetalPink',
  'PetalYellow',
  'PetalViolet',
  'PetalRed',
  'PetalBlue',
];

export interface PaintingStats {
  /** Triangles of the scene (one pass, without the shadow map). */
  triangles: number;
  treeTriangles: number;
  groundTriangles: number;
  waterTriangles: number;
  /** Instanced vegetation and rocks. */
  instancedTriangles: number;
  cloudTriangles: number;
  /** Animals of the meadow (skinned, one draw call each). */
  animals: number;
  animalTriangles: number;
  trees: number;
  /** Largest tree, in triangles. */
  largestTree: number;
  treeGenerationMs: number;
  instances: number;
  placeholders: boolean;
}

/** Triangles of the small effect meshes (wings, leaves, foam puffs, sky and rays). */
export function effectTriangles(flappers: number, leaves: number, puffs: number): number {
  return flappers * 4 + leaves * 2 + puffs * 20 + 12;
}

/** Upper bound of `effectTriangles` at full quality, for the budget tests. */
export const MAX_EFFECT_TRIANGLES = effectTriangles(30, 150, 80) + RAINBOW_TRIANGLES;

/**
 * A painting: the whole diorama built from its compact description. Building it twice from
 * the same description gives the same scene.
 */
export class Painting {
  readonly root = new THREE.Group();
  readonly stats: PaintingStats;
  readonly ambience: Ambience;
  readonly terrain: Terrain;

  private readonly materials: SceneMaterials;
  private readonly forest: Forest;
  private readonly sky: Sky;
  private readonly backdrop: Backdrop;
  private readonly clouds: Clouds;
  private readonly lighting: Lighting;
  private readonly glow: GlowPoints;
  /** Round of the queen of the fireflies, at night when they are there (#172). */
  private readonly queen: THREE.CatmullRomCurve3 | null;
  private readonly queenPoint = new THREE.Vector3();
  private readonly leaves: Leaves;
  private readonly batch: InstanceBatch;
  private readonly herd: Herd;
  /** The beavers of the dam, who come with their lake: not bought one by one. */
  private readonly beavers: Herd;
  /** Foam behind the swimming beaver, its size, and the age of the streaks being placed. */
  private readonly wake: Wake | null = null;
  private readonly wakeSize: number = 0;
  private wakeAge = 0;
  private readonly addWake = (x: number, y: number, z: number, yaw: number) =>
    this.wake!.add(x, y + WAKE_LIFT, z, yaw, this.wakeAge, this.wakeSize);
  private readonly disposables: { dispose(): void }[] = [];
  private readonly fog: THREE.Fog;
  private readonly fogged: THREE.Object3D[];
  private readonly demo: number[];
  private demoNext = 0;
  /** Trees whose age moves: a sprout stretches as it shoots, the others just grow. */
  private readonly growing: {
    tree: number;
    from: number;
    to: number;
    start: number;
    sprout: boolean;
  }[] = [];
  private readonly slotTrees: Map<number, number>;
  /** Instances of the hidden groves, with their full matrix. */
  private readonly hiddenGroves = new Map<
    number,
    { mesh: THREE.InstancedMesh; index: number; matrix: THREE.Matrix4 }[]
  >();
  /** Instances of the groves placed by the child, with their matrix, to sway when touched. */
  private readonly groves = new Map<
    number,
    { mesh: THREE.InstancedMesh; index: number; matrix: THREE.Matrix4 }[]
  >();
  private readonly swaying: { tree: number; slot: number; start: number; strength: number }[] = [];
  private readonly touchPoint = new THREE.Vector3();
  private readonly streak = new TapStreak();
  private readonly treeTouches = new TreeTouches();
  /** The tree that lost its foliage (#172): one at a time. */
  private bare: { tree: number; start: number; bottom: number; landed: boolean } | null = null;
  private readonly pile: Pile = { drop: 0, squash: 1, spread: 1 };
  private readonly smoke: Smoke;
  private readonly parachute: THREE.Mesh;
  /** Eagles looping the loop (#172): when each started. */
  private readonly loops = new Map<number, number>();
  private readonly sprouting: { slot: number; start: number }[] = [];
  private readonly spinners: { pivot: THREE.Group; speed: number }[] = [];
  private readonly drifters: { mesh: THREE.Mesh; drifter: Drifter }[] = [];
  /** The cable car's two cabins (#154). */
  private readonly cabins: THREE.Mesh[] = [];
  /** The eagles: the animated model, or the generated one without the animals' file. */
  private readonly soarers: {
    object: THREE.Object3D;
    body: AnimalBody | null;
    drifter: Drifter;
  }[] = [];
  private readonly cloudSea: CloudSea | null = null;
  private readonly lamps: Lamps | null = null;
  /** Bursts of the grand finale still to come, the first one last. */
  private readonly finaleBursts: { point: THREE.Vector3; at: number }[] = [];
  private readonly burstOrigin = new THREE.Vector3();
  /** Bought animals still to appear, once the camera has come close (#107). */
  private arriving: { members: HerdMember[]; at: number } | null = null;
  /** The last bought animal, followed by the camera until it has gone back. */
  private followed: { member: HerdMember; until: number } | null = null;
  private readonly followedPoint = new THREE.Vector3();
  private readonly followedState = {} as AnimalState;
  private readonly scratch = new THREE.Matrix4();
  /** Free slots offered for the next element, prepared hidden. */
  readonly candidates: readonly number[];

  constructor(
    private readonly stage: Stage,
    assets: AssetLibrary,
    animals: AnimalLibrary,
    readonly description: SceneDescription,
    quality: QualitySettings,
  ) {
    const { seed, season } = description;
    const ambienceAt = (night: boolean) =>
      ambienceFor(description.stage, season, BIOMES[description.biome], night, description.rares);
    const ambience = ambienceAt(description.night === 'shown');
    this.ambience = ambience;
    const composition = composeScene(description, assets, ambience, quality);
    const { terrain, ground, water, planting, population } = composition;
    this.terrain = terrain;
    const materials = createMaterials(assets.atlas, seed);
    this.materials = materials;
    materials.shared.uWindStrength.value = quality.wind ? ambience.wind : 0;
    materials.waterUniforms.uWave.value = quality.waterWaves ? 1 : 0;
    materials.waterUniforms.uSparkle.value = ambience.sparkle;
    nightVeil.value = ambience.veil;
    if (ambience.night) nightLightOf(ambience, ambienceAt(false), nightLight.value);
    else nightLight.value.setRGB(1, 1, 1);
    if (ambience.night) {
      materials.windowGlow.value.copy(WINDOW_GLOW);
      this.lamps = new Lamps(LAMP_COLOR);
    }
    if (season === 'winter') {
      materials.waterUniforms.uDeep.value.copy(paletteColor('HexWaterLight', 0.6));
      materials.waterUniforms.uShallow.value.copy(paletteColor('HexCloud', 0.7));
    }

    // Static scenery: ground and large rocks, one mesh.
    const groundMesh = new THREE.Mesh(ground.toGeometry(), materials.solid);
    groundMesh.castShadow = true;
    groundMesh.receiveShadow = true;
    groundMesh.name = 'ground';
    this.root.add(groundMesh);

    const waterMesh = water.build(materials.water);
    this.root.add(waterMesh);

    for (const s of terrain.spinners) {
      const { min, max } = MODELS[s.model];
      const hub = new THREE.Vector3(
        (min[0] + max[0]) / 2,
        (min[1] + max[1]) / 2,
        (min[2] + max[2]) / 2,
      );
      const mesh = new THREE.Mesh(assets.geometry(s.model), materials.solid);
      mesh.position.copy(hub).negate();
      mesh.castShadow = true;
      const pivot = new THREE.Group();
      pivot.position.copy(hub);
      pivot.add(mesh);
      const holder = new THREE.Group();
      holder.position.set(s.x, s.y, s.z);
      holder.rotation.y = s.yaw;
      holder.scale.setScalar(s.scale);
      holder.add(pivot);
      this.root.add(holder);
      this.spinners.push({ pivot, speed: s.speed * TAU });
    }
    let drifterTriangles = 0;
    // At night, the burner lights the balloon from inside.
    const lit = this.lamps
      ? veiled(
          new THREE.MeshLambertMaterial({
            map: assets.atlas,
            emissive: LAMP_COLOR,
            emissiveIntensity: 0.18,
          }),
        )
      : null;
    if (lit) this.disposables.push(lit);
    for (const drifter of terrain.drifters) {
      if (drifter.model === 'eagle' && !animals.placeholders) {
        const body = animals.create('Eagle');
        body.object.scale.setScalar(drifter.scale * EAGLE_SCALE);
        body.object.rotation.order = 'YXZ';
        drifterTriangles += body.triangles;
        this.root.add(body.object);
        this.soarers.push({ object: body.object, body, drifter });
        continue;
      }
      const data = GENERATED_DRIFTERS[drifter.model]();
      drifterTriangles += triangleCount(data);
      const balloon = drifter.model === 'balloon';
      const mesh = new THREE.Mesh(
        bufferGeometryOf(data),
        balloon ? (lit ?? materials.solid) : materials.solid,
      );
      mesh.castShadow = true;
      mesh.scale.setScalar(drifter.scale);
      mesh.name = drifter.model;
      // Heading, then banked into the turn around its own length.
      mesh.rotation.order = 'YXZ';
      if (this.lamps && balloon) mesh.add(this.lamps.burner());
      this.disposables.push({ dispose: () => mesh.geometry.dispose() });
      if (drifter.model === 'eagle') {
        // The generated eagle faces +x, the animals +z.
        const holder = new THREE.Group();
        holder.rotation.order = 'YXZ';
        mesh.rotation.set(0, -Math.PI / 2, 0);
        holder.add(mesh);
        this.root.add(holder);
        this.soarers.push({ object: holder, body: null, drifter });
        continue;
      }
      this.root.add(mesh);
      this.drifters.push({ mesh, drifter });
    }
    const { cableway } = terrain;
    if (cableway) {
      const line = cablewayMesh(cableway);
      const cabinData = cabin();
      drifterTriangles += triangleCount(line) + 2 * triangleCount(cabinData);
      const lineMesh = new THREE.Mesh(bufferGeometryOf(line), materials.solid);
      lineMesh.castShadow = true;
      lineMesh.name = 'cableway';
      const cabinGeometry = bufferGeometryOf(cabinData);
      this.disposables.push(
        { dispose: () => lineMesh.geometry.dispose() },
        { dispose: () => cabinGeometry.dispose() },
      );
      this.root.add(lineMesh);
      for (let i = 0; i < 2; i++) {
        // Lit from inside at night, like the balloon.
        const mesh = new THREE.Mesh(cabinGeometry, lit ?? materials.solid);
        mesh.castShadow = true;
        mesh.name = 'cabin';
        mesh.rotation.order = 'YXZ';
        this.root.add(mesh);
        this.cabins.push(mesh);
      }
      for (const s of this.lamps ? [cableway.supports[0], cableway.supports.at(-1)!] : []) {
        this.root.add(this.lamps!.haloAt(s.x, s.y - ROPE_OVER.bottom + 0.8, s.z, 1.8));
      }
    }
    // Lit buildings: a warm halo on the side of the camera, its windows glow (`windowGlow`).
    for (const m of this.lamps ? terrain.staticModels : []) {
      const { kind, max } = MODELS[m.model];
      if (kind !== 'building') continue;
      const tall = max[1] * (m.scaleY ?? m.scale);
      this.root.add(this.lamps!.haloAt(m.x, m.y + tall * 0.3, m.z + max[2] * m.scale, tall * 1.1));
    }

    this.demo = planting.demo;
    this.slotTrees = planting.slotTrees;
    this.candidates = candidateSlots(terrain, description);
    this.forest = new Forest(planting.trees, assets, season, materials);
    this.root.add(this.forest.mesh, this.forest.pile);

    this.batch = composition.batch;
    // Small rocks, logs and bushes cast no shadow: barely visible from the camera, and costly.
    const instanced = this.batch.build((model) =>
      /^(Rock|Log|Stump)/.test(model) || model === 'gen:shadow' || model === 'gen:dam'
        ? materials.solid
        : materials.vegetation,
    );
    this.root.add(...instanced);
    const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
    const placed = new Set(description.elements.map((element) => element.slot));
    for (const [slot, pieces] of population.groves) {
      const candidate = this.candidates.includes(slot);
      if (!candidate && !placed.has(slot)) continue;
      (candidate ? this.hiddenGroves : this.groves).set(
        slot,
        pieces.map(({ model, index }) => {
          const mesh = instanced.find((m) => m.name === model)!;
          const matrix = new THREE.Matrix4();
          mesh.getMatrixAt(index, matrix);
          if (candidate) {
            mesh.setMatrixAt(index, hidden);
            mesh.instanceMatrix.needsUpdate = true;
          }
          return { mesh, index, matrix };
        }),
      );
    }

    // The animal rocket's parachute and smoke (#172): out of sight until one flies.
    this.smoke = new Smoke(SMOKE_PUFFS + 2, seed, materials.shared);
    this.parachute = new THREE.Mesh(bufferGeometryOf(parachute()), materials.solid);
    this.parachute.name = 'parachute';
    this.disposables.push(this.smoke, { dispose: () => this.parachute.geometry.dispose() });
    this.herd = new Herd(
      animals,
      planHerd(terrain, description.animals, seed, ambience.night),
      terrain,
      {
        parachute: this.parachute,
        blow: (x, y, z, size, time) => this.smoke.blow(x, y, z, size, time),
      },
    );
    this.root.add(this.herd.group);
    const beavers = planBeavers(terrain, seed);
    this.beavers = new Herd(animals, beavers, terrain);
    this.root.add(this.beavers.group);
    const swimmer = beavers.find((member) => member.wake !== undefined);
    if (swimmer && quality.wakes) {
      this.wake = new Wake(2 * WAKE_STEPS);
      this.wakeSize = 2 * ANIMALS.Beaver.max[0] * swimmer.scale * WAKE_WIDTH;
      this.disposables.push(this.wake);
    }

    this.sky = new Sky(ambience);
    this.root.add(this.sky.mesh);
    this.backdrop = new Backdrop(
      seed,
      season,
      terrain.chain,
      assets.atlas,
      ambience,
      materials.shared,
    );
    this.root.add(this.backdrop.root);
    const radius = Math.max(terrain.extent.x, terrain.extent.z);
    this.clouds = new Clouds(assets, materials.solid, seed, composition.clouds, radius);
    this.root.add(...this.clouds.meshes);
    if (terrain.cloudSea !== null) {
      this.cloudSea = new CloudSea(terrain.cloudSea, ambience, materials.shared, quality.cloudSea);
      this.root.add(this.cloudSea.mesh);
    }

    const center = new THREE.Vector3(...terrain.shadow.center);
    this.lighting = new Lighting(ambience, center, terrain.shadow.radius, quality);
    this.lighting.addTo(stage.scene);
    const fog = new THREE.Fog(ambience.fog.color, 1, 1000);
    this.fog = fog;
    stage.scene.fog = fog;

    // Ambient life, in proportion to the diorama.
    // One generator per kind of life, so the lake filling only changes its own.
    const drawn = (label: string) => new Rng(seed).fork(`life:${label}`);
    let rng = drawn('pollen');
    const shared = materials.shared;
    const life = terrain.cover * quality.particles;
    const size = terrain.extent.x / 20;
    const meadow = (lift: number, spread = 0.8): { x: number; y: number; z: number } | null => {
      for (let attempt = 0; attempt < 12; attempt++) {
        const x = rng.range(-terrain.extent.x, terrain.extent.x) * spread;
        const z = rng.range(-terrain.extent.z, terrain.extent.z) * spread;
        const surface = terrain.surfaceAt(x, z);
        if (surface) return { x, y: surface.y + lift, z };
      }
      return null;
    };
    const particles: GlowParticle[] = [];
    const winter = season === 'winter';
    const pollenColor = winter
      ? new THREE.Color(0xffffff)
      : new THREE.Color(description.stage === LAST_STAGE ? 0xffe9a8 : 0xfff6d0);
    const pollen = Math.round((winter ? 200 : 110) * ambience.pollen * life);
    for (let i = 0; i < pollen; i++) {
      const p = meadow(winter ? 0 : rng.range(0.2, 2.5), 1);
      if (p) particles.push({ ...p, kind: winter ? GLOW_SNOW : GLOW_POLLEN, color: pollenColor });
    }
    const fireflies = Math.round(54 * ambience.fireflies * life);
    rng = drawn('fireflies');
    for (let i = 0; i < fireflies; i++) {
      const p = meadow(rng.range(0.5, 2.4));
      if (p) particles.push({ ...p, kind: GLOW_FIREFLY, color: new THREE.Color(0xf3ff8e) });
    }
    if (fireflies > 0) {
      particles.push({ x: 0, y: -1000, z: 0, kind: GLOW_QUEEN, color: new THREE.Color(0xffc23d) });
    }
    if (ambience.sparkle >= 0.3) {
      rng = drawn('falls');
      const perFall = Math.round(26 * ambience.sparkle * Math.max(0.5, quality.particles));
      for (const fall of terrain.waterfalls) {
        for (let i = 0; i < perFall; i++) {
          const t = Math.pow(rng.next(), 1.6);
          particles.push({
            x:
              fall.foot[0] + (fall.top[0] - fall.foot[0]) * t + rng.range(-1, 1) * fall.width * 0.9,
            y: fall.foot[1] + (fall.top[1] - fall.foot[1]) * t + rng.range(0.1, 1.2),
            z:
              fall.foot[2] + (fall.top[2] - fall.foot[2]) * t + rng.range(-1, 1) * fall.width * 0.9,
            kind: GLOW_SPARKLE,
            color: new THREE.Color(rng.chance(0.5) ? 0xffffff : 0xffe8a0),
          });
        }
      }
    }
    // Grand moments coming at the next stage: golden sparkles float over them. Not over a rare
    // element for sale: the shop calls for it already, and they would stay until it is bought.
    for (const a of terrain.announcements) {
      if (SOLD_RARES.has(a.label)) continue;
      rng = drawn(a.label);
      for (let i = 0; i < 26; i++) {
        const angle = rng.range(0, TAU);
        const d = a.radius * Math.sqrt(rng.next());
        particles.push({
          x: a.x + Math.cos(angle) * d,
          y: a.y + rng.range(-0.3, 1.4),
          z: a.z + Math.sin(angle) * d,
          kind: GLOW_SPARKLE,
          color: new THREE.Color(rng.chance(0.35) ? 0xffffff : 0xffe08a),
        });
      }
    }
    // Sparks of the growth burst: always there, growth effects are never cut.
    rng = drawn('burst');
    for (let i = 0; i < 48; i++) {
      particles.push({
        x: 0,
        y: -100,
        z: 0,
        kind: GLOW_BURST,
        color: new THREE.Color(rng.chance(0.6) ? 0xfff2a8 : 0xffffff),
      });
    }
    this.glow = new GlowPoints(particles, seed, shared);
    this.root.add(this.glow.points);
    this.queen = queenRound(this.glow.fireflies.map((_, i) => this.glow.fireflyHome(i)));

    const effects: THREE.Object3D[] = [];
    const flappers: Flapper[] = [];
    const butterflies = Math.round(14 * ambience.butterflies * life);
    rng = drawn('butterflies');
    for (let i = 0; i < butterflies && population.flowerSpots.length > 0; i++) {
      const spot = rng.pick(population.flowerSpots);
      const [r, g, b] = swatchColor(rng.pick(PETALS), 0.35);
      flappers.push({
        x: spot.x,
        y: spot.y + rng.range(0.7, 1.5),
        z: spot.z,
        radius: rng.range(0.8, 2.2),
        speed: rng.range(0.45, 0.9),
        size: rng.range(0.2, 0.3) * Math.sqrt(size),
        color: new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace),
        bird: false,
      });
    }
    const birds = Math.round(4 * ambience.birds * Math.sqrt(terrain.cover));
    rng = drawn('birds');
    for (let i = 0; i < birds; i++) {
      flappers.push({
        x: rng.range(-6, 6) * size,
        y: terrain.frame.center[1] + rng.range(9, 13) * size,
        z: rng.range(-8, 2) * size,
        radius: rng.range(12, 19) * size,
        speed: rng.range(0.14, 0.22),
        size: rng.range(0.55, 0.75) * Math.sqrt(size),
        color: new THREE.Color(rng.chance(0.5) ? 0x3c4a60 : 0xf4f6fa),
        bird: true,
      });
    }
    if (flappers.length > 0) {
      const mesh = new Flappers(flappers, seed, shared);
      this.disposables.push(mesh);
      effects.push(mesh.mesh);
    }

    const palette = foliagePalette(season);
    rng = drawn('leaves');
    const leafColor = (names = palette) => {
      const [r, g, b] = swatchColor(rng.pick(names), rng.range(0.1, 0.45));
      return new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);
    };
    const leaves: Leaf[] = [];
    const grown = planting.trees
      .map((tree, i) => ({ tree, info: this.forest.infos[i] }))
      .filter((t) => t.tree.age > 0.6 && t.tree.family !== 'Pine' && !t.tree.islet);
    const falling = Math.round(46 * ambience.fallingLeaves * life);
    for (let i = 0; i < falling && grown.length > 0; i++) {
      const { tree, info } = rng.pick(grown);
      const fall = info.height * 0.7;
      leaves.push({
        x: tree.x + rng.range(-1.6, 1.6),
        y: tree.y + fall,
        z: tree.z + rng.range(-1.6, 1.6),
        fall,
        color: leafColor(),
        burst: false,
      });
    }
    // Trees in blossom shed their petals in the wind.
    const blossoming = grown.filter((t) => t.tree.foliage?.includes('Blossom'));
    const petals = Math.round(70 * life * Math.min(1, blossoming.length / 12));
    for (let i = 0; i < petals; i++) {
      const { tree, info } = rng.pick(blossoming);
      const fall = info.height * 0.8;
      leaves.push({
        x: tree.x + rng.range(-1.4, 1.4),
        y: tree.y + fall,
        z: tree.z + rng.range(-1.4, 1.4),
        fall,
        color: leafColor(['Blossom', 'PetalPink', 'PetalWhite']),
        burst: false,
      });
    }
    for (let i = 0; i < 28; i++) {
      leaves.push({ x: 0, y: -100, z: 0, fall: 0, color: leafColor(), burst: true });
    }
    this.leaves = new Leaves(leaves, seed, shared);
    effects.push(this.leaves.mesh);

    const puffs: { x: number; y: number; z: number }[] = [];
    rng = drawn('foam');
    for (const fall of terrain.waterfalls) {
      const count = Math.max(4, Math.round(6.5 * fall.width * quality.particles));
      for (let i = 0; i < count; i++) {
        // With spray, half the puffs float up around the foot, wider than the fall.
        const spray = fall.spray && i % 2 === 1;
        const spread = spray ? 1.6 : 0.5;
        puffs.push({
          x: fall.foot[0] + rng.range(-spread, spread) * fall.width,
          y:
            fall.foot[1] +
            (spray ? rng.range(0.4, 1.6) : fall.splash ? 0.02 : rng.range(-0.6, 0.6)),
          z: fall.foot[2] + rng.range(-spread, spread) * fall.width,
        });
      }
    }
    const foam = new Foam(puffs, seed, shared);
    this.disposables.push(foam);
    effects.push(foam.mesh, this.smoke.mesh);
    if (this.wake) effects.push(this.wake.mesh);

    if (ambience.sunRays > 0 && quality.sunRays) {
      const rays = new SunRays(
        seed,
        sunDirection(ambience),
        stage.viewOffset,
        terrain.extent,
        new THREE.Color(ambience.sun.color),
        0.075 * ambience.sunRays,
        shared,
      );
      this.disposables.push(rays);
      this.root.add(rays.mesh);
    }
    // Rainbow over the widest fall landing in water.
    const cascade = terrain.waterfalls
      .filter((fall) => fall.splash)
      .sort((a, b) => b.width - a.width)[0];
    let rainbowTriangles = 0;
    if (ambience.rainbow > 0 && quality.rainbow && cascade) {
      const rainbow = new Rainbow(
        new THREE.Vector3(cascade.foot[0], cascade.foot[1] - 1.5, cascade.foot[2] + 1.5),
        Math.max(6, (cascade.top[1] - cascade.foot[1]) * 1.9),
        0.5 * ambience.rainbow,
        shared,
      );
      this.disposables.push(rainbow);
      this.root.add(rainbow.mesh);
      rainbowTriangles = RAINBOW_TRIANGLES;
    }
    this.root.add(...effects);
    this.fogged = [...effects, this.glow.points, ...(this.cloudSea ? [this.cloudSea.mesh] : [])];

    stage.scene.add(this.root);

    const infos = this.forest.infos;
    const parts = compositionTriangles(composition, assets);
    this.stats = {
      triangles:
        parts.ground +
        parts.water +
        this.forest.triangles +
        parts.instances +
        parts.clouds +
        this.herd.triangles +
        this.beavers.triangles +
        (this.wake ? 2 * WAKE_STEPS * Wake.TRIANGLES : 0) +
        effectTriangles(flappers.length, leaves.length, puffs.length) +
        rainbowTriangles +
        drifterTriangles +
        (this.cloudSea ? CLOUD_SEA_TRIANGLES : 0) +
        BACKDROP_TRIANGLES,
      treeTriangles: this.forest.triangles,
      groundTriangles: parts.ground,
      waterTriangles: parts.water,
      instancedTriangles: parts.instances,
      cloudTriangles: parts.clouds,
      animals: this.herd.group.children.length,
      animalTriangles: this.herd.triangles + this.beavers.triangles,
      trees: planting.trees.length,
      largestTree: infos.reduce((max, info) => Math.max(max, info.triangles), 0),
      treeGenerationMs: this.forest.generationMs,
      instances: instanced.reduce((sum, mesh) => sum + mesh.count, 0),
      placeholders: assets.placeholders,
    };
    this.disposables.push(
      { dispose: () => groundMesh.geometry.dispose() },
      { dispose: () => waterMesh.geometry.dispose() },
      { dispose: () => instanced.forEach((mesh) => mesh.dispose()) },
    );
  }

  /** Family, detail and triangle count of each tree. */
  treeInfos(): { family: string; detail: string; triangles: number }[] {
    return this.forest.trees.map((tree, i) => ({
      family: tree.family,
      detail: tree.detail,
      triangles: this.forest.infos[i].triangles,
    }));
  }

  /** Call after framing or a resize: sprites and fog depend on the camera distance. */
  resized(): void {
    const height = this.stage.renderer.domElement.height;
    this.glow.setViewport(
      height,
      this.stage.camera,
      Math.sqrt(Math.max(1, this.terrain.extent.x / 20)),
    );
    this.sky.setAspect(this.stage.camera.aspect);
    this.backdrop.place(this.stage.home, this.stage.distance, height);
    this.fog.near = this.ambience.fog.near * this.stage.distance;
    this.fog.far = this.ambience.fog.far * this.stage.distance;
    applyFog(this.fogged, this.fog);
  }

  /**
   * Growth demonstration: the next demo tree sprouts with a stretch, a burst of sparks and
   * leaves, and a slight camera move. A visual effect, not a game mechanic.
   */
  grow(time: number): void {
    if (this.demo.length === 0) return;
    const tree = this.demo[this.demoNext++ % this.demo.length];
    this.forest.setAge(tree, 0);
    this.startGrowth(tree, 0, 1, time, true);
    const spec = this.forest.trees[tree];
    this.celebrate(spec.x, spec.y, spec.z, time);
  }

  /** Ground point of a slot of the painting, null when it is not open. */
  slotPoint(slot: number): THREE.Vector3 | null {
    const spot = this.terrain.slots.find((s) => s.index === slot);
    const surface = spot && this.terrain.surfaceAt(spot.x, spot.z);
    return spot && surface ? new THREE.Vector3(spot.x, surface.y, spot.z) : null;
  }

  /**
   * The child's new element sprouts in a candidate slot, with a stretch, a burst of sparks
   * and leaves and a slight camera move; the trees placed before grow a little older.
   * `next` is the description with the element. False when the slot was not prepared.
   */
  plant(next: SceneDescription, slot: number, time: number): boolean {
    const point = this.slotPoint(slot);
    const tree = this.slotTrees.get(slot);
    if (!point || !this.candidates.includes(slot)) return false;
    if (tree !== undefined) {
      this.startGrowth(tree, 0, childTreeAge(next, slot), time, true);
    } else if (this.hiddenGroves.has(slot)) {
      this.sprouting.push({ slot, start: time });
      this.groves.set(slot, this.hiddenGroves.get(slot)!);
    } else {
      return false;
    }
    for (const [other, index] of this.slotTrees) {
      const age = this.forest.age(index);
      if (other !== slot && age > 0) {
        this.startGrowth(index, age, childTreeAge(next, other), time, false);
      }
    }
    this.celebrate(point.x, point.y, point.z, time);
    return true;
  }

  /**
   * A bought animal comes into the meadow, where its own draw puts it: the camera comes close
   * to that place, the animal appears with a burst of sparks (`arrive`), then the camera goes
   * back. `next` is the description with the animal. False when it found no place.
   */
  adopt(next: SceneDescription, time: number): boolean {
    this.arrive(time);
    const plan = planHerd(this.terrain, next.animals, next.seed, this.ambience.night);
    if (plan.length <= this.herd.size) return false;
    const members = plan.slice(this.herd.size);
    this.arriving = { members, at: time + APPROACH_ARRIVAL_SECONDS };
    this.followed = { member: members.at(-1)!, until: time + APPROACH_SECONDS };
    this.follow(time);
    this.stage.approach(this.followedPoint, time);
    return true;
  }

  /** The bought animals appear, if they have not yet. */
  arrive(time: number): void {
    const arriving = this.arriving;
    if (!arriving) return;
    this.arriving = null;
    const before = this.herd.triangles;
    for (const member of arriving.members) this.herd.add(member);
    this.stats.animals = this.herd.size;
    this.stats.animalTriangles = this.herd.triangles + this.beavers.triangles;
    this.stats.triangles += this.herd.triangles - before;
    const at = animalState(arriving.members.at(-1)!, time, this.followedState);
    this.burst(at.x, at.y, at.z, time);
  }

  /** Where the camera looks while it comes close to the bought animal: its body. */
  private follow(time: number): void {
    if (!this.followed) return;
    const s = animalState(this.followed.member, time, this.followedState);
    this.followedPoint.set(s.x, s.y + 0.6, s.z);
  }

  /**
   * The grand finale of a complete painting (#33): sparks and leaves burst over its elements
   * one after the other, from left to right while the camera tours it (`Stage.tour`).
   */
  finale(time: number, seconds: number): void {
    const points = this.description.elements
      .map((element) => this.slotPoint(element.slot))
      .filter((point) => point !== null)
      .sort((a, b) => a.x - b.x);
    const count = Math.min(FINALE_BURSTS, points.length);
    const step = (seconds - FINALE_LAST_BURST_S) / Math.max(1, count);
    this.finaleBursts.length = 0;
    for (let i = count - 1; i >= 0; i--) {
      const point = points[Math.floor(((i + 0.5) * points.length) / count)];
      this.finaleBursts.push({ point, at: time + step * (i + 0.5) });
    }
  }

  /** Where the animals stand, and how tall they are. */
  animalSpots(): ReturnType<Herd['spots']> {
    return this.herd.spots();
  }

  /** Where the beavers of the dam are. */
  beaverSpots(): ReturnType<Herd['spots']> {
    return this.beavers.spots();
  }

  /** Where the eagles fly (or sleep, at night). */
  eagleSpots(): THREE.Vector3[] {
    return this.soarers.map(({ object }) => object.position.clone());
  }

  /** Where the queen of the fireflies flies at `time`, null without fireflies (#172). */
  queenSpot(time: number): THREE.Vector3 | null {
    return this.queen && queenAt(this.queen, time, new THREE.Vector3());
  }

  /**
   * A touch of the child at (x, y), CSS pixels on the canvas (#28): the animal or the plant
   * nearest to it reacts. An animal jumps (`Herd.react`); a tree or a grove sways and throws
   * a few leaves. RAPID_TAPS quick touches in a row on the same thing set off its secret
   * (#172): the animal shoots up like a rocket, the tree loses all its foliage, the eagle
   * loops the loop. A touch on the queen of the fireflies, at night, has them write `name`
   * (#172): she wins over what is behind her. Null when nothing reacts or it already does.
   */
  touch(x: number, y: number, time: number, name = ''): Touched | null {
    const camera = this.stage.camera;
    const width = this.stage.canvas.clientWidth;
    const height = this.stage.canvas.clientHeight;
    const p = this.touchPoint;
    const best = { score: 1, target: null as Target | null };
    /**
     * Distance from the touch to the upright stroke `tall` high at (px, py, pz), in reaches:
     * `girth` of its length on the screen around it (an animal is as long as it is tall).
     */
    const consider = (
      px: number,
      py: number,
      pz: number,
      tall: number,
      girth: number,
      target: Target,
    ) => {
      p.set(px, py, pz).project(camera);
      if (p.z > 1) return;
      const fx = ((p.x + 1) / 2) * width;
      const fy = ((1 - p.y) / 2) * height;
      p.set(px, py + tall, pz).project(camera);
      const tx = ((p.x + 1) / 2) * width;
      const ty = ((1 - p.y) / 2) * height;
      const length = Math.hypot(tx - fx, ty - fy);
      const along =
        length > 0
          ? Math.max(0, Math.min(1, ((x - fx) * (tx - fx) + (y - fy) * (ty - fy)) / length ** 2))
          : 0;
      const distance = Math.hypot(x - fx - (tx - fx) * along, y - fy - (ty - fy) * along);
      const score = distance / Math.max(TOUCH_PX, girth * length);
      if (score < best.score) {
        best.score = score;
        best.target = target;
      }
    };
    // Animals first: they win a tie.
    this.herd.spots().forEach((spot, i) =>
      consider(spot.x, spot.y, spot.z, spot.height, 0.8, {
        key: `animal:${i}`,
        react: () =>
          this.herd.react(i, time, camera.position) ? { kind: 'animal', name: spot.name } : null,
        secret: () =>
          this.herd.rocket(i, time, camera.position, this.skyRoom(spot.x, spot.y, spot.z))
            ? { kind: 'rocket', name: spot.name }
            : null,
        busy: () => this.herd.flying(i, time),
      }),
    );
    // The beavers react too, but keep their secret to the animals of the meadow.
    this.beavers.spots().forEach((spot, i) =>
      consider(spot.x, spot.y, spot.z, spot.height, 0.8, {
        key: `beaver:${i}`,
        react: () =>
          this.beavers.react(i, time, camera.position) ? { kind: 'animal', name: spot.name } : null,
      }),
    );
    this.forest.trees.forEach((tree, i) => {
      const age = this.forest.age(i);
      if (age <= 0.05) return;
      const tall = this.forest.infos[i].height * Math.max(0.3, Math.min(1, age));
      consider(tree.x, tree.y, tree.z, tall, 0.3, {
        key: `tree:${i}`,
        react: () => this.touchTree(i, tall, time),
        busy: () => this.bare?.tree === i,
      });
    });
    for (const slot of this.groves.keys()) {
      const point = this.slotPoint(slot);
      if (point) {
        consider(point.x, point.y, point.z, 1.5, 0.6, {
          key: `grove:${slot}`,
          react: () => this.sway(-1, slot, 1.5, time),
        });
      }
    }
    // Asleep on their summits at night, they are left in peace.
    if (!this.ambience.night) {
      this.soarers.forEach(({ object, drifter }, i) => {
        const size = drifter.scale * EAGLE_SCALE * 2;
        const { x: ex, y: ey, z: ez } = object.position;
        consider(ex, ey - size / 2, ez, size, 0.8, {
          key: `eagle:${i}`,
          react: () => null,
          secret: () => this.loopTheLoop(i, time),
          busy: () => this.loops.has(i),
        });
      });
    }
    let target = best.target;
    if (this.queen) {
      queenAt(this.queen, time, p).project(camera);
      const qx = ((p.x + 1) / 2) * width;
      const qy = ((1 - p.y) / 2) * height;
      if (p.z <= 1 && Math.hypot(x - qx, y - qy) <= QUEEN_REACH_PX) {
        target = {
          key: 'queen',
          react: () => this.write(qx, qy, time, name),
          busy: () => this.glow.writing(time),
        };
      }
    }
    if (!target) return null;
    // Touches during its secret do not count towards the next one: no secret in a loop.
    if (target.busy?.()) {
      this.streak.reset();
      return null;
    }
    if (target.secret && this.streak.tap(target.key, time) >= RAPID_TAPS) {
      const secret = target.secret();
      if (secret) {
        this.streak.reset();
        return secret;
      }
    }
    return target.react();
  }

  /** A touched tree sways harder and harder, then loses all its foliage (#172). */
  private touchTree(tree: number, tall: number, time: number): Touched | null {
    const growing = this.growing.some((g) => g.tree === tree);
    const tired = this.treeTouches.touch(tree, time, !growing && !this.bare);
    return tired === 0 ? this.strip(tree, time) : this.sway(tree, -1, tall, time, tired);
  }

  /**
   * The tree loses all its foliage at once (#172): the crown falls in a heap at its foot,
   * squashes and bounces, then melts away while the foliage grows back. One tree at a time.
   */
  private strip(tree: number, time: number): Touched | null {
    if (this.bare || this.growing.some((g) => g.tree === tree)) return null;
    for (let i = this.swaying.length - 1; i >= 0; i--) {
      if (this.swaying[i].tree === tree) this.swaying.splice(i, 1);
    }
    this.forest.setStretch(tree, 1);
    this.bare = { tree, start: time, bottom: this.forest.crownBottom(tree), landed: false };
    this.forest.showPile(tree);
    this.updateBare(time);
    return { kind: 'bare' };
  }

  private updateBare(time: number): void {
    const bare = this.bare;
    if (!bare) return;
    const t = time - bare.start;
    if (t >= BARE_SECONDS) {
      this.forest.setBare(bare.tree, 0);
      this.forest.showPile(null);
      this.bare = null;
      return;
    }
    const pile = pileAt(t, bare.bottom, this.pile);
    this.materials.pile.value.set(pile.drop, pile.squash, pile.spread);
    this.forest.setBare(bare.tree, bareAt(t));
    if (!bare.landed && t >= BARE_FALL) {
      // Plop: a few leaves fly up from the heap.
      bare.landed = true;
      const spot = this.forest.trees[bare.tree];
      this.burstOrigin.set(spot.x, spot.y + 0.3, spot.z);
      this.leaves.burst(this.burstOrigin, time);
    }
  }

  /** The eagle loops the loop where it flies (#172). */
  private loopTheLoop(index: number, time: number): Touched | null {
    this.loops.set(index, time);
    return { kind: 'loop' };
  }

  /**
   * The fireflies come together around the touch at (x, y) to write `name` facing the camera,
   * as large as fits on the screen, or draw a heart, then scatter (#172).
   */
  private write(x: number, y: number, time: number, name: string): Touched | null {
    const canvas = this.stage.canvas;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const view = { width, height, x, y, top: SKY_MARGIN_PX, bottom: height * WRITE_BOTTOM };
    const { dots, pitch } = writingDots(name, view);
    const p = this.touchPoint;
    const screen = this.glow.fireflies.map((_, i): Dot => {
      const home = this.glow.fireflyHome(i);
      p.set(home.x, home.y, home.z).project(this.stage.camera);
      // Behind the camera: chosen last.
      if (p.z > 1) return { x: 1e6, y: 1e6 };
      return { x: ((p.x + 1) / 2) * width, y: ((1 - p.y) / 2) * height };
    });
    const { writers, extras } = assignWriters(screen, dots);
    const ndc = (dot: number, firefly: number) => ({
      firefly,
      x: (dots[dot].x / width) * 2 - 1,
      y: 1 - (dots[dot].y / height) * 2,
    });
    this.glow.write(
      writers.map((w) => ndc(w.dot, w.firefly)),
      extras.map((e) => ndc(e.dot, e.near)),
      time,
      { x: (2 * pitch) / width, y: (2 * pitch) / height },
      WRITE_DOT * pitch * (this.stage.renderer.domElement.height / height),
    );
    return { kind: 'write', text: name };
  }

  /** Height above (x, y, z) still on the screen, under the buttons at its top (#172). */
  private skyRoom(x: number, y: number, z: number): number {
    const p = this.touchPoint;
    const top = 1 - (2 * SKY_MARGIN_PX) / this.stage.canvas.clientHeight;
    let low = 0;
    let high = 200;
    for (let i = 0; i < 20; i++) {
      const mid = (low + high) / 2;
      p.set(x, y + mid, z).project(this.stage.camera);
      if (p.y < top && p.z < 1) low = mid;
      else high = mid;
    }
    return low;
  }

  /**
   * A tree (or a grove: `slot`) sways and a few leaves fly out of it; touched again while it
   * sways, it starts again only to sway harder.
   */
  private sway(
    tree: number,
    slot: number,
    tall: number,
    time: number,
    strength = 1,
  ): Touched | null {
    const before = this.swaying.findIndex((s) => s.tree === tree && s.slot === slot);
    if (before >= 0 && this.swaying[before].strength >= strength) return null;
    if (this.growing.some((g) => g.tree === tree) || this.sprouting.some((s) => s.slot === slot)) {
      return null;
    }
    if (before >= 0) this.swaying.splice(before, 1);
    this.swaying.push({ tree, slot, start: time, strength });
    const spot = tree >= 0 ? this.forest.trees[tree] : this.slotPoint(slot)!;
    this.burstOrigin.set(spot.x, spot.y + tall * 0.6, spot.z);
    this.leaves.burst(this.burstOrigin, time);
    return { kind: 'plant' };
  }

  private startGrowth(tree: number, from: number, to: number, time: number, sprout: boolean) {
    for (let i = this.growing.length - 1; i >= 0; i--) {
      if (this.growing[i].tree === tree) this.growing.splice(i, 1);
    }
    if (to !== from) this.growing.push({ tree, from, to, start: time, sprout });
  }

  /** Sparks, leaves and the camera leaning towards what grows. */
  private celebrate(x: number, y: number, z: number, time: number): void {
    this.burst(x, y, z, time);
    this.burstOrigin.y += 1.6;
    this.stage.focus(this.burstOrigin, time);
  }

  /** Sparks and leaves. */
  private burst(x: number, y: number, z: number, time: number): void {
    this.burstOrigin.set(x, y + 0.4, z);
    this.glow.burst(this.burstOrigin, time);
    this.leaves.burst(this.burstOrigin, time);
  }

  /** Per-frame update: uniforms and a few matrices only, no allocation. */
  update(time: number): void {
    this.materials.shared.uTime.value = time;
    this.clouds.update(time);
    if (this.arriving && time >= this.arriving.at) this.arrive(time);
    if (this.followed && time > this.followed.until) this.followed = null;
    this.follow(time);
    this.herd.update(time);
    this.beavers.update(time);
    if (this.wake) {
      this.wake.begin();
      for (let k = 0; k < WAKE_STEPS; k++) {
        this.wakeAge = k / WAKE_STEPS;
        this.beavers.wakes(time, k * WAKE_STEP, this.addWake);
      }
      this.wake.end();
    }
    this.smoke.update(time);
    this.glow.update(time);
    if (this.queen) this.glow.setQueen(queenAt(this.queen, time, this.queenPoint));
    this.updateBare(time);
    for (const s of this.spinners) s.pivot.rotation.z = time * s.speed;
    this.cabins.forEach((mesh, index) => {
      const pose = cabinAt(this.terrain.cableway!, index, time);
      mesh.position.set(pose.x, pose.y, pose.z);
      mesh.rotation.set(pose.swing, pose.yaw, 0);
    });
    this.soarers.forEach(({ object, body, drifter }, index) => {
      const pose = soarPose(drifter, index, time, this.ambience.night);
      const loop = this.loops.get(index);
      if (loop !== undefined) {
        // Round in the plane of its flight, nose first: a dive, under and up again, since
        // eagles fly near the top of the view.
        const u = Math.min(1, (time - loop) / EAGLE_LOOP_SECONDS);
        const a = TAU * u * u * (3 - 2 * u);
        const radius = EAGLE_LOOP_RADIUS * drifter.scale * EAGLE_SCALE * 2;
        pose.x += Math.sin(pose.yaw) * radius * Math.sin(a);
        pose.y -= radius * (1 - Math.cos(a));
        pose.z += Math.cos(pose.yaw) * radius * Math.sin(a);
        pose.pitch += a;
        if (u >= 1) this.loops.delete(index);
      }
      object.position.set(pose.x, pose.y, pose.z);
      object.rotation.set(pose.pitch, pose.yaw, pose.roll);
      if (!body) return;
      for (const { clip, weight } of pose.clips) body.pose(clip, time, weight);
      body.apply();
    });
    for (const { mesh, drifter: d } of this.drifters) {
      const a = time * d.speed * TAU;
      mesh.position.set(
        d.x + Math.cos(a) * d.rx,
        d.y + Math.sin(time * 0.6) * 0.35,
        d.z + Math.sin(a) * d.rz,
      );
      mesh.rotation.y = a * 0.5;
    }
    const burst = this.finaleBursts.at(-1);
    if (burst && time >= burst.at) {
      this.finaleBursts.pop();
      this.burstOrigin.copy(burst.point).y += 0.4;
      this.glow.burst(this.burstOrigin, time);
      this.leaves.burst(this.burstOrigin, time);
    }
    for (let i = this.growing.length - 1; i >= 0; i--) {
      const g = this.growing[i];
      const a = Math.min(1, Math.max(0, (time - g.start) / GROWTH_SECONDS));
      // Fast sprout, slow finish; stretched upwards while it shoots, with a small bounce.
      const eased = 1 - Math.pow(1 - a, 2.6);
      this.forest.setAge(g.tree, g.from + (g.to - g.from) * eased);
      if (g.sprout) {
        const stretch =
          1 +
          0.32 * Math.sin(Math.PI * Math.min(1, a * 1.5)) * (1 - a) +
          0.05 * Math.sin(a * 22) * (1 - a) * (1 - a);
        this.forest.setStretch(g.tree, stretch);
      }
      if (a >= 1) this.growing.splice(i, 1);
    }
    for (let i = this.sprouting.length - 1; i >= 0; i--) {
      const s = this.sprouting[i];
      const a = Math.min(1, Math.max(0, (time - s.start) / (GROWTH_SECONDS * 0.7)));
      // Out of the ground with a little overshoot.
      const scale = a >= 1 ? 1 : 1 + 2.4 * Math.pow(a - 1, 3) + 1.4 * Math.pow(a - 1, 2);
      for (const piece of this.hiddenGroves.get(s.slot)!) {
        this.scratch.makeScale(scale, scale, scale).premultiply(piece.matrix);
        piece.mesh.setMatrixAt(piece.index, this.scratch);
        piece.mesh.instanceMatrix.needsUpdate = true;
      }
      if (a >= 1) this.sprouting.splice(i, 1);
    }
    for (let i = this.swaying.length - 1; i >= 0; i--) {
      const s = this.swaying[i];
      const t = time - s.start;
      const stretch = t >= SWAY_SECONDS ? 1 : 1 + sway(t) * SWAY_STRENGTH[s.strength - 1];
      if (s.tree >= 0) {
        this.forest.setStretch(s.tree, stretch);
      } else {
        for (const piece of this.groves.get(s.slot)!) {
          this.scratch.makeScale(2 - stretch, stretch, 2 - stretch).premultiply(piece.matrix);
          piece.mesh.setMatrixAt(piece.index, this.scratch);
          piece.mesh.instanceMatrix.needsUpdate = true;
        }
      }
      if (t >= SWAY_SECONDS) this.swaying.splice(i, 1);
    }
    this.lighting.beforeRender(this.stage.renderer);
  }

  dispose(): void {
    this.stage.scene.remove(this.root);
    this.stage.scene.remove(this.lighting.hemisphere, this.lighting.sun, this.lighting.sun.target);
    this.stage.scene.fog = null;
    this.forest.dispose();
    this.sky.dispose();
    this.backdrop.dispose();
    this.clouds.dispose();
    this.cloudSea?.dispose();
    this.lamps?.dispose();
    this.lighting.dispose();
    this.glow.dispose();
    this.leaves.dispose();
    this.batch.dispose();
    this.herd.dispose();
    this.beavers.dispose();
    for (const { body } of this.soarers) body?.dispose();
    for (const d of this.disposables) d.dispose();
    this.materials.dispose();
  }
}
