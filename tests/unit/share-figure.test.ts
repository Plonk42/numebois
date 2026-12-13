import { describe, expect, it } from 'vitest';
import { BIOMES } from '../../src/scene/biomes';
import { GROUP_ART, ITEM_ART } from '../../src/ui/widgets/share-art';
import { rowOf } from '../../src/ui/widgets/share';

describe('figure de partager et grouper (#241)', () => {
  it('draws every thing and every group of every decor', () => {
    for (const biome of Object.values(BIOMES)) {
      for (const { item, group } of biome.vocabulary.groups) {
        expect(ITEM_ART[item.one], `${biome.id} : ${item.one}`).toBeDefined();
        expect(GROUP_ART[group.one], `${biome.id} : ${group.one}`).toBeDefined();
      }
    }
  });

  it('never leaves a single thing on the last row, 6 things at most in a row', () => {
    for (let a = 2; a <= 6; a++) {
      for (let b = 2; b <= 6; b++) {
        const row = rowOf(a * b);
        expect(row).toBeLessThanOrEqual(6);
        expect((a * b) % row, `${a * b} par ${row}`).not.toBe(1);
      }
    }
    expect(rowOf(6)).toBe(6);
    expect(rowOf(12)).toBe(5);
  });
});
