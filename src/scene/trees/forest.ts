import * as THREE from 'three';
import type { AssetLibrary } from '../assets';
import type { SceneMaterials } from '../render/materials';
import { buildTree, TreeWriter, type Season, type TreeInfo, type TreeSpec } from './builder';

export interface PlantedTree extends TreeSpec {
  /** Age at creation, 0 (not sprouted) to 1 (adult). */
  age: number;
  /** The islet's tree in the beavers' lake: nothing is placed around it. */
  islet?: boolean;
  /** Slot of the child holding it. */
  slot?: number;
}

/** Build the merged buffers of a forest (no GPU objects: usable in tests). */
export function buildForestBuffers(
  trees: readonly TreeSpec[],
  assets: AssetLibrary,
  season: Season,
): {
  writer: TreeWriter;
  infos: TreeInfo[];
  /** First index and index count of each tree. */
  ranges: { start: number; count: number }[];
  /** Height of the lowest leaf of each adult tree above its foot. */
  crownBottoms: number[];
} {
  const writer = new TreeWriter(trees.length * 1800, trees.length * 7000);
  const ranges: { start: number; count: number }[] = [];
  const crownBottoms: number[] = [];
  const infos = trees.map((tree, index) => {
    const start = writer.indexCount;
    const first = writer.vertexCount;
    const info = buildTree(writer, tree, assets, season, index);
    ranges.push({ start, count: writer.indexCount - start });
    let bottom = Infinity;
    for (let i = first; i < writer.vertexCount; i++) {
      // Foliage and fruits wobble, the wood never does.
      if (writer.grow[i * 4 + 3] > 64) bottom = Math.min(bottom, writer.positions[i * 3 + 1]);
    }
    crownBottoms.push(Number.isFinite(bottom) ? Math.max(0, bottom - tree.y) : 0);
    return info;
  });
  return { writer, infos, ranges, crownBottoms };
}

/**
 * All the trees of a painting in one draw call. Ages live in a small data texture, so a
 * tree grows without touching the geometry.
 */
export class Forest {
  readonly mesh: THREE.Mesh;
  /** The crown fallen from one tree (#172), drawn from the same buffers; empty otherwise. */
  readonly pile: THREE.Mesh;
  readonly infos: TreeInfo[];
  readonly triangles: number;
  /** Time spent generating the trees, in milliseconds. */
  readonly generationMs: number;
  private readonly data: Float32Array;
  private readonly texture: THREE.DataTexture;
  private readonly count: number;
  private readonly ranges: { start: number; count: number }[];
  private readonly crownBottoms: number[];

  constructor(
    readonly trees: readonly PlantedTree[],
    assets: AssetLibrary,
    season: Season,
    materials: SceneMaterials,
  ) {
    const start = performance.now();
    const { writer, infos, ranges, crownBottoms } = buildForestBuffers(trees, assets, season);
    this.generationMs = performance.now() - start;
    this.infos = infos;
    this.ranges = ranges;
    this.crownBottoms = crownBottoms;
    this.triangles = writer.triangles;
    this.count = Math.max(1, trees.length);

    const geometry = new THREE.BufferGeometry();
    const v = writer.vertexCount;
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(writer.positions.slice(0, v * 3), 3),
    );
    geometry.setAttribute('normal', new THREE.BufferAttribute(writer.normals.slice(0, v * 3), 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(writer.uvs.slice(0, v * 2), 2));
    geometry.setAttribute('aPivot', new THREE.BufferAttribute(writer.pivots.slice(0, v * 3), 3));
    geometry.setAttribute('aGrow', new THREE.BufferAttribute(writer.grow.slice(0, v * 4), 4, true));
    geometry.setAttribute('aTree', new THREE.BufferAttribute(writer.tree.slice(0, v), 1));
    geometry.setIndex(new THREE.BufferAttribute(writer.indices.slice(0, writer.indexCount), 1));
    // Vertices move in the shader: skip culling instead of trusting static bounds.
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);

    this.data = new Float32Array(this.count * 2 * 4);
    trees.forEach((tree, i) => {
      this.data.set([tree.x, tree.y, tree.z, tree.age], i * 4);
      this.data.set([1, ((tree.seed % 1000) / 1000) * 6.283, 0, 0], (this.count + i) * 4);
    });
    this.texture = new THREE.DataTexture(
      this.data,
      this.count,
      2,
      THREE.RGBAFormat,
      THREE.FloatType,
    );
    this.texture.minFilter = THREE.NearestFilter;
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.needsUpdate = true;
    materials.treeData.value = this.texture;

    this.mesh = new THREE.Mesh(geometry, materials.tree);
    this.mesh.customDepthMaterial = materials.treeDepth;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.name = 'forest';

    // Drawn once empty, so its shader is ready before the first fall, then out of sight.
    const pile = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      pile.setAttribute(name, attribute);
    }
    pile.setIndex(geometry.index);
    pile.boundingSphere = geometry.boundingSphere;
    pile.setDrawRange(0, 0);
    this.pile = new THREE.Mesh(pile, materials.treePile);
    this.pile.receiveShadow = true;
    this.pile.frustumCulled = false;
    this.pile.name = 'fallen-crown';
    this.pile.onAfterRender = () => {
      if (pile.drawRange.count === 0) this.pile.visible = false;
    };
  }

  age(index: number): number {
    return this.data[index * 4 + 3];
  }

  setAge(index: number, age: number): void {
    this.data[index * 4 + 3] = age;
    this.texture.needsUpdate = true;
  }

  /** Vertical squash and stretch (1 = none), for the growth animation. */
  setStretch(index: number, stretch: number): void {
    this.data[(this.count + index) * 4] = stretch;
    this.texture.needsUpdate = true;
  }

  /** Share of the foliage gone from the tree: 0 whole, 1 bare (#172). */
  setBare(index: number, bare: number): void {
    this.data[(this.count + index) * 4 + 2] = bare;
    this.texture.needsUpdate = true;
  }

  /** Height of the tree's lowest leaf above its foot, at its age. */
  crownBottom(index: number): number {
    const age = this.age(index);
    return this.crownBottoms[index] * (0.5 + 0.5 * age) * Math.min(1, age * 20);
  }

  /** The fallen crown shows the foliage of tree `index`, or nothing (null). */
  showPile(index: number | null): void {
    const range = index === null ? { start: 0, count: 0 } : this.ranges[index];
    this.pile.geometry.setDrawRange(range.start, range.count);
    this.pile.visible = index !== null;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.pile.geometry.dispose();
    this.texture.dispose();
  }
}
