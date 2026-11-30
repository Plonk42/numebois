import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DOMAINS } from '../../src/domains';
import { importFile, parseAlbum } from '../../src/save/album';
import { OLDEST_SAVE_SCHEMA_VERSION } from '../../src/save/migrations';
import { parseSave, SAVE_SCHEMA_VERSION } from '../../src/save/save';

const SKILLS = DOMAINS.flatMap((domain) => domain.skills);
const DIR = new URL('../fixtures/saves/', import.meta.url);
/** Frozen exports (save and Album) of each version the child may have: never edited. */
const FIXTURES = readdirSync(DIR).filter((file) => /^schema-\d+\.json$/.test(file));

interface Fixture {
  version: number;
  leaves: number;
  seeds: number;
  name: string;
  painting: object;
  journal: object;
  progress: { skill: string; stage: string; level: number }[];
  facts: { fact: string }[];
  records: unknown[];
  settings: object[];
  plays: unknown[];
  notebook: string[];
  recommended: object | null;
  requests: object;
  album: { description: object; picture: string }[];
}

describe('anciennes sauvegardes', () => {
  it('keeps a frozen fixture of every version since the child plays', () => {
    const versions = FIXTURES.map((file) => Number(/\d+/.exec(file)![0])).sort((a, b) => a - b);
    expect(versions).toEqual(
      Array.from(
        { length: SAVE_SCHEMA_VERSION - OLDEST_SAVE_SCHEMA_VERSION + 1 },
        (_, i) => OLDEST_SAVE_SCHEMA_VERSION + i,
      ),
    );
  });

  it.each(FIXTURES)('opens %s with the same meaning', (file) => {
    const text = readFileSync(new URL(file, DIR), 'utf8');
    const raw = JSON.parse(text) as Fixture;
    const imported = importFile(text, SKILLS);
    expect(imported).toMatchObject({ ok: true });
    if (!imported.ok) return;
    const saved = parseSave(imported.save, SKILLS);
    expect(saved).toMatchObject({ ok: true });
    if (!saved.ok) return;
    const { data } = saved;
    expect(data).toMatchObject({
      version: SAVE_SCHEMA_VERSION,
      leaves: raw.leaves,
      seeds: raw.seeds,
      name: raw.name,
      painting: raw.painting,
      journal: raw.journal,
      settings: raw.settings,
      notebook: raw.notebook,
      recommended: raw.recommended,
      requests: raw.requests,
    });
    // No notion, level or fact forgotten: ids stay stable, levels are never removed.
    const steps = (list: Fixture['progress']) => list.map((p) => [p.skill, p.stage, p.level]);
    expect(steps(data.progress)).toEqual(steps(raw.progress));
    expect(data.facts.map((f) => f.fact)).toEqual(raw.facts.map((f) => f.fact));
    expect(data.records).toHaveLength(raw.records.length);
    expect(data.plays).toHaveLength(raw.plays.length);

    // The Album as kept in IndexedDB, and as imported.
    const kept = parseAlbum(JSON.stringify({ version: raw.version, entries: raw.album }));
    for (const album of [kept, parseAlbum(imported.album)]) {
      expect(album).toMatchObject({ ok: true });
      if (!album.ok) return;
      expect(album.entries.map((e) => e.picture)).toEqual(raw.album.map((e) => e.picture));
      album.entries.forEach((entry, i) =>
        expect(entry.description).toMatchObject(raw.album[i].description),
      );
    }
  });
});
