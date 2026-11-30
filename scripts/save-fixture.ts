// Frozen fixture of an exported save (save and Album) of the current version, after a bump of
// SAVE_SCHEMA_VERSION: `npx tsx scripts/save-fixture.ts` → tests/fixtures/saves/schema-<N>.json.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { curriculum } from '../src/core/registry';
import { Rng } from '../src/core/rng';
import { Session } from '../src/core/session';
import { DOMAINS, ORDER } from '../src/domains';
import { exportFile, importFile, type AlbumEntry } from '../src/save/album';
import { SAVE_SCHEMA_VERSION, serializeSave } from '../src/save/save';
import { BIOMES } from '../src/scene/biomes';
import { completed, demoAnimals, demoRares, newPainting, stageFor } from '../src/scene/description';

const dir = new URL('../tests/fixtures/saves/', import.meta.url);
const file = new URL(`schema-${SAVE_SCHEMA_VERSION}.json`, dir);
if (existsSync(file)) throw new Error(`${file.pathname} existe déjà : une fixture est figée.`);

const skills = curriculum(DOMAINS, ORDER);
let day = 20_400;
const session = new Session(
  skills,
  new Rng(11),
  () => day,
  () => ({ vocabulary: BIOMES.clearing.vocabulary }),
);
const rng = new Rng(5);
for (let trail = 0; trail < 60; trail++) {
  session.startTrail();
  let questions = 0;
  let right = 0;
  do {
    const { skill, exercise } = session.ask();
    const ok = rng.chance(0.85);
    session.conclude(skill, exercise, ok, 2000 + rng.int(0, 6000), !ok && rng.chance(0.5));
    questions++;
    if (ok) right++;
  } while (session.advance());
  session.addPlay({ day, kind: 'trail', questions, right, ms: questions * 9000 });
  if (trail % 2 === 1) day++;
}
// A drill and a challenge on the tables.
const tables = skills.find((skill) => skill.id === 'times-tables.products')!;
for (const fact of tables.facts!.all.slice(0, 12)) {
  session.practise(tables, tables.facts!.exercise(fact, rng), true, 1800);
}
session.addPlay({ day, kind: 'drill', questions: 12, right: 12, ms: 30_000 });
session.addAttempt(
  tables.id,
  { kind: 'basket', seconds: 30 },
  { day, score: 9, rate: 0.9, level: 1 },
);
session.addPlay({ day, kind: 'challenge', questions: 10, right: 9, ms: 30_000 });
session.settings.set('mental-math.add', {
  skill: 'mental-math.add',
  mode: 'focus',
  minLevel: 0,
  maxLevel: 3,
  until: day + 5,
});
session.automation = 1.5;

const stage = stageFor(12);
const painting = {
  ...newPainting(4821, 'summer', 'clearing'),
  stage,
  season: 'autumn' as const,
  seasons: ['summer', 'autumn'] as const,
  night: 'owned' as const,
  elements: Array.from({ length: 12 }, (_, i) => ({ slot: i, day: day - 6 + (i % 6) })),
  animals: demoAnimals('clearing', stage).slice(0, 2),
  rares: demoRares('clearing', stage).slice(0, 1),
};
const entry: AlbumEntry = {
  description: {
    ...completed(newPainting(77, 'spring', 'orchard')),
    seasons: ['spring', 'winter'],
  },
  started: day - 30,
  finished: day - 12,
  acquired: ['numbers.write-digits', 'mental-math.sums'],
  automated: ['mental-math.sums:3+4'],
  picture: 'data:image/webp;base64,UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=',
};
const save = serializeSave(
  {
    ...session.snapshot(),
    leaves: 7,
    seeds: 3,
    trailLength: 'normal',
    painting,
    journal: {
      started: day - 12,
      acquired: ['mental-math.complements'],
      automated: session
        .snapshot()
        .facts.slice(0, 2)
        .map((f) => f.fact),
    },
    recommended: { skill: tables.id, group: tables.facts!.groups![1].id },
    name: 'Zébulon',
    shopSeen: true,
    notebook: DOMAINS.flatMap((d) => d.lessons ?? [])
      .slice(0, 2)
      .map((l) => l.id),
    requests: { lesson: null, challenge: tables.id },
    notebookChoices: [],
  },
  new Date('2026-11-30T17:00:00Z'),
);
const text = exportFile(save, [entry]);
const checked = importFile(text, skills);
if (!checked.ok) throw new Error(checked.reason);
mkdirSync(dir, { recursive: true });
writeFileSync(file, `${JSON.stringify(JSON.parse(text), null, 2)}\n`);
console.log(file.pathname);
