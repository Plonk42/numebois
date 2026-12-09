/**
 * The child's report, presented by Plume, for the parent: a PDF made from an exported save
 * (rhythm, notions, facts, challenges, astuces, advice), with a photo of the painting in progress
 * taken in the game. Written under `assets-private/reports/` (ignored: it holds the first name).
 *
 *   npm run report -- <save.json> [--out <file.pdf>] [--url http://127.0.0.1:5173/numebois/]
 *
 * Without a server at `--url`, the script starts Vite for the photo.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { dayLabel } from '../src/core/day';
import { leavesPerElement } from '../src/core/economy';
import { AUTOMATED_DAYS, isKnown, type FactProgress } from '../src/core/facts';
import { ACQUIRE_RATE, isAcquired, masteryRate, type SkillProgress } from '../src/core/mastery';
import type { ChallengeRecord } from '../src/core/records';
import { curriculum } from '../src/core/registry';
import { Rng } from '../src/core/rng';
import type { Play } from '../src/core/session';
import { LOW_RATE, MAX_LEARNING } from '../src/core/trail';
import type { Lesson, Skill } from '../src/core/types';
import { DOMAINS, ORDER } from '../src/domains';
import { importFile } from '../src/save/album';
import { parseSave } from '../src/save/save';
import { ALBUM_KEY, SAVE_KEY } from '../src/save/store';
import { BIOMES } from '../src/scene/biomes';
import { MAX_ELEMENTS, stageFor } from '../src/scene/description';

const DAY_MS = 86_400_000;
const root = resolve(import.meta.dirname, '..');

function option(name: string, fallback: string): string {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

const input = process.argv[2];
if (!input || input.startsWith('--')) {
  console.error('npm run report -- <sauvegarde.json> [--out <fichier.pdf>] [--url <jeu>]');
  process.exit(1);
}

// ---------------------------------------------------------------------------------------------
// The save, read by the game's own code.

const skills = curriculum(DOMAINS, ORDER);
const imported = importFile(readFileSync(input, 'utf8'), skills);
if (!imported.ok) throw new Error(`sauvegarde refusée : ${imported.reason}`);
const parsed = parseSave(imported.save, skills);
if (!parsed.ok) throw new Error(`sauvegarde refusée : ${parsed.reason}`);
const data = parsed.data;
const savedAt = new Date(data.savedAt);
const today = Math.floor((savedAt.getTime() - savedAt.getTimezoneOffset() * 60_000) / DAY_MS);
const name = data.name.trim() || 'l’enfant';
const out = resolve(
  option('out', join(root, 'assets-private', 'reports', `bilan-${isoDate(today)}.pdf`)),
);

// ---------------------------------------------------------------------------------------------
// Small helpers.

function isoDate(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}
const esc = (text: string) =>
  text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const pct = (rate: number) => `${Math.round(rate * 100)}\u00a0%`;
const plural = (n: number, one: string, many = `${one}s`) => `${n}\u00a0${n > 1 ? many : one}`;
const quote = (text: string) => `«\u00a0${text}\u00a0»`;
const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);
const median = (values: readonly number[]) => [...values].sort((a, b) => a - b)[values.length >> 1];
const weekday = (day: number) =>
  new Date(day * DAY_MS).toLocaleDateString('fr-FR', { weekday: 'long', timeZone: 'UTC' });
function list(items: readonly string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} et ${items.at(-1)}`;
}
const rateOf = (plays: readonly Play[]) => {
  const questions = sum(plays.map((p) => p.questions));
  return questions === 0 ? null : sum(plays.map((p) => p.right)) / questions;
};
const minutesOf = (plays: readonly Play[]) => sum(plays.map((p) => p.ms)) / 60_000;

// ---------------------------------------------------------------------------------------------
// Rhythm.

const plays = data.plays;
const trails = plays.filter((p) => p.kind === 'trail');
const first = plays.length > 0 ? Math.min(...plays.map((p) => p.day)) : data.journal.started;
const span = today - first + 1;
const playDays = [...new Set(plays.map((p) => p.day))].sort((a, b) => a - b);
const totalMinutes = minutesOf(plays);
const history = data.history;
const recentRate = history.length > 0 ? history.filter(Boolean).length / history.length : null;
const struggling = recentRate !== null && recentRate < LOW_RATE;
const third = Math.max(1, Math.ceil(trails.length / 3));
const earlyRate = rateOf(trails.slice(0, third));
const lateRate = rateOf(trails.slice(-third));
const favouriteDays = (() => {
  const counts = new Map<string, number>();
  for (const day of playDays) counts.set(weekday(day), (counts.get(weekday(day)) ?? 0) + 1);
  return [...counts].filter(([, n]) => n >= 2).map(([day]) => day);
})();

// ---------------------------------------------------------------------------------------------
// Notions.

const progress = new Map<string, SkillProgress>(data.progress.map((p) => [p.skill, p]));
const acquired = skills.filter((s) => isAcquired(progress.get(s.id)));
const learning = skills.filter((s) => progress.get(s.id)?.stage === 'learning');
const waiting = skills.filter((s) => (progress.get(s.id)?.stage ?? 'discovery') === 'discovery');
const nextUp = waiting.filter((s) => s.prerequisites.every((id) => isAcquired(progress.get(id))));
const vocabulary = BIOMES[data.painting.biome].vocabulary;

type Kind = 'acquired' | 'almost' | 'good' | 'wall' | 'hesitant' | 'starting';
interface Diagnosis {
  kind: Kind;
  text: string;
  /** The level where the notion resists. */
  level?: number;
  /** Right and wrong alternate at that level: it neither rises nor falls. */
  alternating?: boolean;
}
const KIND_LABELS: Record<Kind, string> = {
  acquired: 'Acquise',
  almost: 'Presque acquise',
  good: 'Avance bien',
  wall: 'Bute',
  hesitant: 'Hésite',
  starting: 'Commence',
};

function diagnose(skill: Skill, p: SkillProgress): Diagnosis {
  const { recent } = p;
  const at = (level: number) => recent.filter((a) => a.level === level);
  const right = (answers: readonly { right: boolean }[]) => answers.filter((a) => a.right).length;
  const score = (answers: readonly { right: boolean }[]) =>
    `${right(answers)} juste${right(answers) > 1 ? 's' : ''} sur ${answers.length}`;
  const of = (level: number) => `niveau ${level + 1} sur ${skill.levels}`;
  if (isAcquired(p)) return { kind: 'acquired', text: `Acquise : ${score(recent)} récemment.` };
  if (recent.length < 4)
    return { kind: 'starting', text: `Vient de commencer : ${score(recent)}.` };
  const rate = masteryRate(p);
  if (p.level === skill.levels - 1 && rate >= ACQUIRE_RATE) {
    return { kind: 'almost', text: `Dernier niveau atteint, ${score(recent)} : bientôt acquise.` };
  }
  const levels = [...new Set(recent.map((a) => a.level))].sort((a, b) => a - b);
  const wall = levels.find((l) => at(l).length >= 3 && right(at(l)) / at(l).length < 0.5);
  if (wall !== undefined && wall > 0 && at(wall - 1).length > 0) {
    if (right(at(wall - 1)) / at(wall - 1).length >= 0.6) {
      return {
        kind: 'wall',
        level: wall,
        text: `Réussit le ${of(wall - 1)}, bute au niveau ${wall + 1} : ${score(at(wall))}.`,
      };
    }
  }
  if (rate >= LOW_RATE) return { kind: 'good', text: `Au ${of(p.level)}, ${score(recent)}.` };
  const here = at(p.level).map((a) => a.right);
  const alternating =
    here.length >= 4 && here.every((r, i) => i < 2 || !(r === here[i - 1] && r === here[i - 2]));
  return {
    kind: 'hesitant',
    level: p.level,
    alternating,
    text: `Hésite au ${of(p.level)} : ${score(at(p.level))}${alternating ? ', en alternance' : ''}.`,
  };
}

/** A question of the notion at that level, as the child sees it, with its answer. */
function example(skill: Skill, level: number): string {
  const exercise = skill.generate(new Rng(level * 7 + 3), level, { vocabulary });
  const unit = 'unit' in exercise && typeof exercise.unit === 'string' ? ` ${exercise.unit}` : '';
  const statement = exercise.statement.replace(/\s+/g, ' ').trim();
  const short = statement.length > 70 ? `${statement.slice(0, 68)}…` : statement;
  return `${short} → ${exercise.answer}${unit}`;
}

const diagnoses = new Map(
  [...learning, ...acquired].map((s) => [s.id, diagnose(s, progress.get(s.id)!)]),
);
const ofKind = (...kinds: Kind[]) =>
  learning.filter((s) => kinds.includes(diagnoses.get(s.id)!.kind));
const blocked = ofKind('wall', 'hesitant');
const almost = ofKind('almost');

const schoolEnd = (() => {
  const date = new Date(today * DAY_MS);
  const year = date.getUTCFullYear() + (date.getUTCMonth() >= 7 ? 1 : 0);
  return Math.floor(Date.UTC(year, 6, 4) / DAY_MS);
})();
const weeksLeft = Math.max(1, (schoolEnd - today) / 7);
const remaining = skills.length - acquired.length;

// ---------------------------------------------------------------------------------------------
// Facts known by heart.

const factProgress = new Map<string, FactProgress>(data.facts.map((f) => [f.fact, f]));
type FactState = 'known' | 'near' | 'error' | 'slow' | 'ok' | 'unseen';
const FACT_LABELS: Record<FactState, string> = {
  known: 'par cœur',
  near: 'presque (un jour rapide de plus)',
  ok: 'juste',
  slow: 'juste mais lent (plus de 2 fois le temps visé)',
  error: 'souvent faux',
  unseen: 'pas encore vu',
};

function factState(skill: Skill, fact: FactProgress | undefined): FactState {
  if (!fact || fact.tries === 0) return 'unseen';
  if (isKnown(fact)) return 'known';
  if (fact.fastDays.length === AUTOMATED_DAYS - 1) return 'near';
  if (fact.right / fact.tries < 0.75) return 'error';
  if (median(fact.times) > 2 * skill.facts!.seconds * 1000) return 'slow';
  return 'ok';
}
const keyOf = (fact: string) => fact.slice(fact.indexOf(':') + 1);
const factText = (fact: string) =>
  keyOf(fact).replace('x', '\u00a0×\u00a0').replace('+', '\u00a0+\u00a0');

const factSkills = skills
  .filter((s) => s.facts?.all.some((f) => (factProgress.get(f)?.tries ?? 0) > 0))
  .map((skill) => {
    const states = new Map(skill.facts!.all.map((f) => [f, factState(skill, factProgress.get(f))]));
    const having = (state: FactState) => skill.facts!.all.filter((f) => states.get(f) === state);
    const tried = skill.facts!.all.filter((f) => states.get(f) !== 'unseen');
    const answers = sum(tried.map((f) => factProgress.get(f)!.tries));
    const right = sum(tried.map((f) => factProgress.get(f)!.right));
    const level = progress.get(skill.id)?.level ?? 0;
    // Facts of levels already passed, still slow or wrong: the level rose before they were known.
    const behind = [...having('slow'), ...having('error')].filter(
      (f) => skill.facts!.exercise(f, new Rng(1)).level < level,
    );
    return { skill, states, having, tried, accuracy: answers ? right / answers : 0, behind };
  });

// ---------------------------------------------------------------------------------------------
// Astuces, painting, challenges.

const lessons: Lesson[] = DOMAINS.flatMap((d) => d.lessons ?? []);
const seen = new Set(data.notebook);
const opened = skills.filter((s) => diagnoses.has(s.id));
const lessonsOf = (skill: Skill) => lessons.filter((l) => l.skill === skill.id);
const unseenFor = (skill: Skill) => lessonsOf(skill).filter((l) => !seen.has(l.id));
const blockedWithout = blocked.filter((s) => lessonsOf(s).length === 0);

const biome = BIOMES[data.painting.biome];
const placed = data.painting.elements.length;
const stage = data.painting.stage;
let toFinish = 0;
for (let n = placed; n < MAX_ELEMENTS; n++) toFinish += leavesPerElement(stageFor(n));
const leavesMissing = Math.max(0, toFinish - data.leaves);
const rightPerTrail = trails.length ? sum(trails.map((t) => t.right)) / trails.length : 0;
const trailsToFinish = rightPerTrail > 0 ? Math.ceil(leavesMissing / rightPerTrail) : null;

const records: ChallengeRecord[] = data.records.filter((r) => r.attempts.length > 0);
const isRace = (record: ChallengeRecord) => record.format.startsWith('race');
const formatLabel = (record: ChallengeRecord) => {
  const n = record.format.split('-')[1];
  return isRace(record) ? `Course de la feuille, ${n} questions` : `Panier de glands, ${n} s`;
};
const scoreText = (record: ChallengeRecord, score: number) =>
  isRace(record) ? `${Math.round(score / 1000)} s` : `${score}`;
const skillName = (id: string) => skills.find((s) => s.id === id)?.name ?? id;

// ---------------------------------------------------------------------------------------------
// What Plume says.

const names = (list_: readonly Skill[]) => list(list_.map((s) => quote(s.name)));
/** The first facts of a list, ending the sentence. */
const few = (facts: readonly string[]) =>
  facts.length > 6
    ? `${facts.slice(0, 6).map(factText).join(', ')}…`
    : `${list(facts.map(factText))}.`;

const cover = [
  `Bonjour ! Je suis Plume, la chouette qui accompagne ${esc(name)} dans sa forêt.`,
  `Depuis le ${dayLabel(first)}, ${esc(name)} a joué ${plural(playDays.length, 'jour')} sur ${span}, ` +
    `${Math.round(totalMinutes)} minutes en tout. Voici ce que j’ai observé.`,
];

const rhythmSays: string[] = [];
rhythmSays.push(
  `${plural(playDays.length, 'jour')} de jeu sur ${span}, ` +
    `${Math.round(totalMinutes / Math.max(1, playDays.length))} minutes en moyenne ces jours-là` +
    (favouriteDays.length > 0 ? `, surtout ${list(favouriteDays.map((d) => `le ${d}`))}.` : '.') +
    ' Des séances courtes et régulières : c’est exactement ce qu’il faut.',
);
if (earlyRate !== null && lateRate !== null && lateRate < earlyRate - 0.1) {
  rhythmSays.push(
    `La réussite des sentiers baisse : ${pct(earlyRate)} au début, ${pct(lateRate)} ces derniers temps. ` +
      'Les notions deviennent plus difficiles.',
  );
} else if (lateRate !== null) {
  rhythmSays.push(`La réussite des sentiers tient bien : ${pct(lateRate)} ces derniers temps.`);
}
if (struggling) {
  rhythmSays.push(
    `Sur les ${history.length} dernières réponses, ${pct(recentRate!)} sont justes du premier coup. ` +
      `Sous ${pct(LOW_RATE)}, je ralentis : questions plus faciles, et pas de nouvelle notion.`,
  );
}
rhythmSays.push(
  placed >= MAX_ELEMENTS
    ? 'Le tableau est complet !'
    : `Le tableau a ${placed} éléments sur ${MAX_ELEMENTS}` +
        (trailsToFinish !== null
          ? ` : encore environ ${plural(trailsToFinish, 'sentier')} avant le grand final et l’Album.`
          : '.'),
);

const notionSays: string[] = [
  `${plural(acquired.length, 'notion acquise', 'notions acquises')}, ${learning.length} en cours, ` +
    `sur les ${skills.length} du programme.`,
];
if (learning.length >= MAX_LEARNING) {
  notionSays.push(
    `${learning.length} notions en cours, c’est le maximum : la suivante s’ouvrira dès qu’une de celles-ci sera acquise.`,
  );
}
if (almost.length > 0) {
  notionSays.push(`${names(almost)} ${almost.length > 1 ? 'sont' : 'est'} presque là.`);
}
if (blocked.length > 0) {
  notionSays.push(`${names(blocked)} ${blocked.length > 1 ? 'résistent' : 'résiste'}.`);
}
notionSays.push(
  `Il reste ${remaining} notions pour environ ${Math.round(weeksLeft)} semaines d’école : ` +
    `à peu près ${(remaining / weeksLeft).toFixed(1).replace('.', ',')} par semaine.`,
);

const factSays = factSkills.map(({ skill, having, tried, accuracy }) => {
  const slow = [...having('slow'), ...having('error')];
  return (
    `${quote(skill.name)} : ${tried.length} faits vus sur ${skill.facts!.all.length}, ` +
    `${having('known').length} par cœur, ${having('near').length} presque, ${pct(accuracy)} de justes. ` +
    (slow.length > 0 ? `Encore lents ou fragiles : ${few(slow)}` : '')
  );
});
for (const record of records.filter(isRace)) {
  const scores = record.attempts.map((a) => a.score);
  if (scores.length > 1 && Math.min(...scores) < scores[0]) {
    factSays.push(
      `À la course de la feuille (${skillName(record.skill).toLowerCase()}), ` +
        `${Math.round(scores[0] / 1000)} s puis ${Math.round(Math.min(...scores) / 1000)} s : quel progrès !`,
    );
  }
}

const lessonSays: string[] = [
  `${esc(name)} a vu ${plural(seen.size, 'astuce')} sur ${lessons.length} ; elles restent dans son Carnet.`,
];
for (const skill of blocked) {
  const unseen = unseenFor(skill);
  if (unseen.length > 0) {
    lessonSays.push(
      `Pour ${quote(skill.name)}, l’astuce ${quote(unseen[0].title)} n’a pas encore été vue, alors qu’elle aiderait.`,
    );
  }
}
if (blockedWithout.length > 0) {
  lessonSays.push(`Je n’ai encore aucune astuce pour ${names(blockedWithout)}.`);
}

const advice: string[] = [];
if (blocked.length >= 2) {
  advice.push(
    `Dans l’espace parent (devoirs de la semaine), mettre en focus ${names(blocked.slice(0, 3))} ` +
      'pendant une semaine : moins de notions à la fois, plus de répétitions.',
  );
}
for (const skill of blocked) {
  const unseen = unseenFor(skill);
  if (unseen.length > 0) {
    advice.push(`Proposer l’astuce ${quote(unseen[0].title)} depuis l’espace parent.`);
  }
}
for (const { skill, having } of factSkills) {
  const near = having('near');
  if (near.length > 0) {
    advice.push(
      `${plural(near.length, 'fait')} de ${quote(skill.name)} presque par cœur : ${few(near)} ` +
        'Une rafale un autre jour suffit.',
    );
  }
}
if (trailsToFinish !== null && placed < MAX_ELEMENTS && placed >= MAX_ELEMENTS - 8) {
  advice.push(
    'Le grand final du tableau approche : un beau moment à partager, puis le choix du décor suivant.',
  );
}
const improved = records.filter(
  (r) => isRace(r) && r.attempts.length > 1 && r.attempts.at(-1)!.score < r.attempts[0].score,
);
if (improved.length > 0)
  advice.push('Lui montrer ses progrès aux défis : la feuille va plus vite !');

const workshop: string[] = [];
if (learning.length >= MAX_LEARNING && blocked.length >= 3) {
  workshop.push(
    `${blocked.length} des ${learning.length} notions en cours résistent en même temps : ` +
      `\`MAX_LEARNING\` (${MAX_LEARNING}) est peut-être trop haut pour cet enfant.`,
  );
}
for (const skill of blockedWithout) {
  workshop.push(`Écrire une astuce pour ${quote(skill.name)} (skill \`write-lesson\`).`);
}
for (const { skill, behind } of factSkills) {
  if (behind.length >= 2 && learning.includes(skill)) {
    workshop.push(
      `${quote(skill.name)} : niveaux franchis sans automatisme, ${few(behind)} ` +
        'Passer un niveau demande 3 justes d’affilée, sans condition de temps.',
    );
  }
}
for (const skill of blocked.filter((s) => diagnoses.get(s.id)!.alternating)) {
  workshop.push(
    `${quote(skill.name)} : juste et faux en alternance, le niveau ne monte ni ne descend (3 échecs d’affilée pour redescendre).`,
  );
}
for (const { skill, having, tried, accuracy } of factSkills) {
  if (having('known').length === 0 && tried.length >= 20 && accuracy >= 0.9) {
    workshop.push(
      `${quote(skill.name)} : ${pct(accuracy)} de justes mais aucun fait par cœur ; ` +
        `le seuil de ${skill.facts!.seconds} s convient-il à la saisie sur la tablette ?`,
    );
  }
}

// ---------------------------------------------------------------------------------------------
// Charts, in SVG.

const COLORS = {
  ink: '#2f4a3a',
  green: '#4e9a35',
  dark: '#2f6e27',
  gold: '#e2b93b',
  blue: '#4a7fc1',
  orange: '#e07b39',
  pale: '#e6f1dc',
  grid: '#e3dccb',
};

function dayChart(): string {
  const width = 640;
  const height = 240;
  const left = 34;
  const right = 34;
  const top = 14;
  const bottom = 34;
  const days = Array.from({ length: span }, (_, i) => first + i);
  const perDay = days.map((day) => plays.filter((p) => p.day === day));
  const max = Math.max(10, Math.ceil(Math.max(...perDay.map(minutesOf)) / 10) * 10);
  const step = (width - left - right) / days.length;
  const y = (minutes: number) => height - bottom - (minutes / max) * (height - top - bottom);
  const yRate = (rate: number) => height - bottom - rate * (height - top - bottom);
  const parts: string[] = [];
  for (let m = 0; m <= max; m += max / 2) {
    parts.push(
      `<line x1="${left}" x2="${width - right}" y1="${y(m)}" y2="${y(m)}" stroke="${COLORS.grid}"/>`,
      `<text x="${left - 6}" y="${y(m) + 4}" text-anchor="end" class="axis">${m} min</text>`,
    );
  }
  for (const rate of [0, 0.5, 1]) {
    parts.push(
      `<text x="${width - right + 6}" y="${yRate(rate) + 4}" class="axis">${pct(rate)}</text>`,
    );
  }
  parts.push(
    `<line x1="${left}" x2="${width - right}" y1="${yRate(LOW_RATE)}" y2="${yRate(LOW_RATE)}" stroke="${COLORS.orange}" stroke-dasharray="5 4"/>`,
  );
  const every = Math.ceil(days.length / 24);
  const points: string[] = [];
  days.forEach((day, i) => {
    const x = left + i * step;
    let base = 0;
    for (const [kind, color] of [
      ['trail', COLORS.green],
      ['drill', COLORS.gold],
      ['challenge', COLORS.blue],
    ] as const) {
      const minutes = minutesOf(perDay[i].filter((p) => p.kind === kind));
      if (minutes > 0) {
        parts.push(
          `<rect x="${x + step * 0.15}" y="${y(base + minutes)}" width="${step * 0.7}" height="${y(base) - y(base + minutes)}" rx="2" fill="${color}"/>`,
        );
      }
      base += minutes;
    }
    const rate = rateOf(perDay[i].filter((p) => p.kind === 'trail'));
    if (rate !== null) points.push(`${x + step / 2},${yRate(rate)}`);
    if (i % every === 0) {
      const date = new Date(day * DAY_MS);
      const letter = 'DLMMJVS'[date.getUTCDay()];
      parts.push(
        `<text x="${x + step / 2}" y="${height - bottom + 13}" text-anchor="middle" class="axis">${date.getUTCDate()}</text>`,
        `<text x="${x + step / 2}" y="${height - bottom + 25}" text-anchor="middle" class="axis light">${letter}</text>`,
      );
    }
  });
  parts.push(
    `<polyline points="${points.join(' ')}" fill="none" stroke="${COLORS.dark}" stroke-width="2"/>`,
    ...points.map((p) => {
      const [cx, cy] = p.split(',');
      return `<circle cx="${cx}" cy="${cy}" r="4" fill="#fff" stroke="${COLORS.dark}" stroke-width="2"/>`;
    }),
  );
  return `<svg viewBox="0 0 ${width} ${height}" class="chart">${parts.join('')}</svg>`;
}

function trailChart(): string {
  const shown = trails.slice(-60);
  const width = 640;
  const height = 200;
  const left = 34;
  const top = 22;
  const bottom = 16;
  const step = (width - left - 10) / Math.max(1, shown.length);
  const y = (rate: number) => height - bottom - rate * (height - top - bottom);
  const parts: string[] = [];
  for (const rate of [0, 0.5, 1]) {
    parts.push(
      `<line x1="${left}" x2="${width - 10}" y1="${y(rate)}" y2="${y(rate)}" stroke="${COLORS.grid}"/>`,
      `<text x="${left - 6}" y="${y(rate) + 4}" text-anchor="end" class="axis">${pct(rate)}</text>`,
    );
  }
  parts.push(
    `<line x1="${left}" x2="${width - 10}" y1="${y(LOW_RATE)}" y2="${y(LOW_RATE)}" stroke="${COLORS.orange}" stroke-dasharray="5 4"/>`,
  );
  let labelled = -Infinity;
  shown.forEach((trail, i) => {
    if (i === 0 || trail.day !== shown[i - 1].day) {
      const x = left + i * step;
      const date = new Date(trail.day * DAY_MS);
      parts.push(
        `<line x1="${x}" x2="${x}" y1="${top - 8}" y2="${height - bottom}" stroke="${COLORS.grid}"/>`,
      );
      if (x - labelled >= 34) {
        labelled = x;
        parts.push(
          `<text x="${x + 3}" y="${top - 10}" class="axis">${date.getUTCDate()}/${date.getUTCMonth() + 1}</text>`,
        );
      }
    }
  });
  const points = shown.map((t, i) => [left + (i + 0.5) * step, y(t.right / t.questions)] as const);
  parts.push(
    `<polyline points="${points.map((p) => p.join(',')).join(' ')}" fill="none" stroke="#b9c9b2" stroke-width="1.5"/>`,
    ...points.map(([cx, cy], i) => {
      const good = shown[i].right / shown[i].questions >= LOW_RATE;
      return `<circle cx="${cx}" cy="${cy}" r="4.5" fill="${good ? COLORS.green : COLORS.orange}"/>`;
    }),
  );
  return `<svg viewBox="0 0 ${width} ${height}" class="chart">${parts.join('')}</svg>`;
}

function donut(): string {
  const radius = 52;
  const length = 2 * Math.PI * radius;
  let offset = 0;
  const arcs = [
    [acquired.length, COLORS.green],
    [learning.length, COLORS.gold],
    [skills.length - acquired.length - learning.length, '#ece5d3'],
  ] as const;
  const circles = arcs.map(([count, color]) => {
    const dash = (count / skills.length) * length;
    const arc = `<circle r="${radius}" cx="70" cy="70" fill="none" stroke="${color}" stroke-width="24" stroke-dasharray="${dash} ${length - dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 70 70)"/>`;
    offset += dash;
    return arc;
  });
  return `<svg viewBox="0 0 140 140" class="donut">${circles.join('')}
    <text x="70" y="70" text-anchor="middle" class="big">${acquired.length}</text>
    <text x="70" y="88" text-anchor="middle" class="axis">sur ${skills.length}</text></svg>`;
}

function recordChart(record: ChallengeRecord): string {
  const width = 300;
  const height = 92;
  const scores = record.attempts.map((a) => a.score);
  const max = Math.max(...scores);
  const step = width / scores.length;
  const bars = scores.map((score, i) => {
    const h = (score / max) * (height - 30);
    const best = isRace(record) ? score === Math.min(...scores) : score === max;
    return (
      `<rect x="${i * step + step * 0.2}" y="${height - 14 - h}" width="${step * 0.6}" height="${h}" rx="3" fill="${best ? COLORS.gold : COLORS.blue}"/>` +
      `<text x="${i * step + step / 2}" y="${height - 18 - h}" text-anchor="middle" class="axis">${scoreText(record, score)}</text>` +
      `<text x="${i * step + step / 2}" y="${height - 2}" text-anchor="middle" class="axis light">${dayLabel(record.attempts[i].day)}</text>`
    );
  });
  return `<svg viewBox="0 0 ${width} ${height}" class="record">${bars.join('')}</svg>`;
}

// ---------------------------------------------------------------------------------------------
// HTML.

function plumeImage(pose: string): string {
  const file = join(root, 'assets-private', 'plume', 'previews', `${pose}.png`);
  return existsSync(file)
    ? `<img src="data:image/png;base64,${readFileSync(file).toString('base64')}" alt="">`
    : '';
}

function plume(pose: string, lines: readonly string[]): string {
  return `<div class="plume">${plumeImage(pose)}<div class="bubble">${lines
    .map((line) => `<p>${line}</p>`)
    .join('')}</div></div>`;
}

const LEAF = `<svg viewBox="0 0 24 24" class="leaf"><path d="M4 20c0-9 6-15 16-16-1 10-7 16-16 16z" fill="${COLORS.green}"/><path d="M4 20 15 9" stroke="#2f6e27" stroke-width="1.6"/></svg>`;

function page(title: string, body: string): string {
  return `<section class="page"><div class="slate">
    ${title ? `<h2>${LEAF}${title}</h2>` : ''}${body}
    <footer>Numebois · bilan du ${dayLabel(today)} ${new Date(today * DAY_MS).getUTCFullYear()} · </footer>
  </div></section>`;
}

function notionRow(skill: Skill): string {
  const p = progress.get(skill.id)!;
  const d = diagnoses.get(skill.id)!;
  const stepKind = (level: number) => {
    if (d.kind === 'acquired' || level < p.level) return 'done';
    if (level === d.level) return 'wall';
    return level === p.level ? 'current' : '';
  };
  const steps = Array.from(
    { length: skill.levels },
    (_, level) => `<i class="${stepKind(level)}"></i>`,
  ).join('');
  const answers = p.recent.map((a) => `<i class="${a.right ? 'right' : 'wrong'}"></i>`).join('');
  const sample =
    d.level !== undefined
      ? `<span class="example">Exemple : ${esc(example(skill, d.level))}</span>`
      : '';
  return `<div class="notion">
    <div class="name">${esc(skill.name)}</div>
    <div class="steps">${steps}</div>
    <div class="answers">${answers}</div>
    <div class="tag ${d.kind}">${KIND_LABELS[d.kind]}</div>
    <div class="text">${esc(d.text)} ${sample}</div>
  </div>`;
}

function factGrid({ skill, states }: (typeof factSkills)[number]): string {
  const parsed = skill.facts!.all.map((f) => /^(\d+)([+x])(\d+)$/.exec(keyOf(f)));
  const rows = [...new Set(parsed.map((m) => Number(m?.[1])))].sort((a, b) => a - b);
  const cols = [...new Set(parsed.map((m) => Number(m?.[3])))].sort((a, b) => a - b);
  const gridded = parsed.every(Boolean) && parsed.length >= 0.4 * rows.length * cols.length;
  if (!gridded) {
    return `<div class="chips">${skill.facts!.all.map((f) => `<span class="${states.get(f)}">${factText(f)}</span>`).join('')}</div>`;
  }
  const op = parsed[0]![2] === 'x' ? '×' : '+';
  const cells = rows.flatMap((a) =>
    cols.map((b) => {
      const fact = `${skill.id}:${a}${parsed[0]![2]}${b}`;
      const state = states.get(fact);
      return state ? `<span class="${state}">${a}${op}${b}</span>` : '<span class="none"></span>';
    }),
  );
  return `<div class="grid" style="grid-template-columns: repeat(${cols.length}, 1fr)">${cells.join('')}</div>`;
}

const tiles = [
  [playDays.length, `jours de jeu sur ${span}`],
  [Math.round(totalMinutes), 'minutes de jeu'],
  [trails.length, 'sentiers parcourus'],
  [pct(rateOf(trails) ?? 0), 'de justes du premier coup'],
  [acquired.length, `notions acquises sur ${skills.length}`],
  [sum(factSkills.map((f) => f.having('known').length)), 'faits sus par cœur'],
] as const;

async function photograph(): Promise<string | null> {
  let url = option('url', 'http://127.0.0.1:5173/numebois/');
  let server: ChildProcess | null = null;
  const up = () =>
    fetch(url).then(
      (response) => response.ok,
      () => false,
    );
  if (!(await up())) {
    url = 'http://127.0.0.1:5187/numebois/';
    server = spawn('npx', ['vite', '--port', '5187', '--strictPort', '--host', '127.0.0.1'], {
      cwd: root,
      stdio: 'ignore',
    });
    const until = Date.now() + 60_000;
    while (!(await up()) && Date.now() < until) await new Promise((r) => setTimeout(r, 500));
  }
  const browser = await chromium.launch({
    args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=default'],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1.5,
    });
    await page.goto(`${url}?scene`);
    // The base and store of `src/save/store.ts`: the game then opens on the child's painting.
    await page.evaluate(
      ([keys, save, album]) =>
        new Promise<void>((done, fail) => {
          const request = indexedDB.open('numebois', 1);
          request.onupgradeneeded = () => request.result.createObjectStore('kv');
          request.onerror = () => fail(request.error);
          request.onsuccess = () => {
            const db = request.result;
            const transaction = db.transaction('kv', 'readwrite');
            transaction.objectStore('kv').put(save, keys[0]);
            transaction.objectStore('kv').put(album, keys[1]);
            transaction.oncomplete = () => {
              db.close();
              done();
            };
            transaction.onerror = () => fail(transaction.error);
          };
        }),
      [
        [SAVE_KEY, ALBUM_KEY],
        imported.ok ? imported.save : '',
        imported.ok ? imported.album : '',
      ] as const,
    );
    await page.goto(`${url}?time=12&quality=high`);
    await page.evaluate(() => window.__numebois!.ready);
    await page.addStyleTag({ content: 'body > :not(#scene) { display: none !important; }' });
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    const shot = await page.locator('#scene').screenshot({ type: 'jpeg', quality: 88 });
    return shot.toString('base64');
  } catch (error) {
    console.warn('photo du tableau impossible :', error);
    return null;
  } finally {
    await browser.close();
    server?.kill();
  }
}

const photo = await photograph();

const coverPage = page(
  '',
  `<header class="cover"><div><h1>Le carnet de Plume</h1>
    <p class="subtitle">Bilan de ${esc(name)} · ${dayLabel(today)} ${new Date(today * DAY_MS).getUTCFullYear()}</p></div></header>
  <figure class="painting">${photo ? `<img src="data:image/jpeg;base64,${photo}" alt="">` : '<div class="missing">photo du tableau indisponible</div>'}
    <figcaption>${esc(biome.name)} · palier ${stage} (${esc(biome.stageNames[stage])}) · ${placed} éléments sur ${MAX_ELEMENTS}
    · ${plural(data.painting.animals.length, 'animal', 'animaux')} · ${plural(data.painting.seasons.length, 'saison')}
    · ${data.leaves} feuilles et ${plural(data.seeds, 'graine dorée', 'graines dorées')} en réserve</figcaption></figure>
  ${plume('pose-cheer', cover)}
  <div class="tiles">${tiles.map(([value, label]) => `<div><b>${value}</b><span>${label}</span></div>`).join('')}</div>`,
);

const rhythmPage = page(
  'Le rythme',
  `${plume('three-quarter', rhythmSays)}
  <h3>Minutes de jeu par jour, et réussite des sentiers</h3>${dayChart()}
  <p class="legend"><i style="background:${COLORS.green}"></i>sentiers <i style="background:${COLORS.gold}"></i>rafales
    <i style="background:${COLORS.blue}"></i>défis <i class="dot"></i>réussite des sentiers du jour
    <i class="dash"></i>seuil de ${pct(LOW_RATE)} (en dessous, le jeu ralentit)</p>
  <h3>Chaque sentier : réponses justes du premier coup</h3>${trailChart()}
  <p class="legend"><i class="round" style="background:${COLORS.green}"></i>au moins ${pct(LOW_RATE)}
    <i class="round" style="background:${COLORS.orange}"></i>en dessous</p>`,
);

// The notions in progress first; the first page holds fewer rows, under Plume and the donut.
const rows = [...learning, ...acquired];
const chunks = [rows.slice(0, 12)];
for (let i = 12; i < rows.length; i += 18) chunks.push(rows.slice(i, i + 18));

const notionsPages = chunks.map((chunk, i) =>
  page(
    i === 0 ? 'Les notions' : 'Les notions (suite)',
    (i > 0
      ? ''
      : `${plume('pose-tilt', notionSays)}
  <div class="overview">${donut()}<div>
    <p class="legend"><i style="background:${COLORS.green}"></i>acquises (${acquired.length})
      <i style="background:${COLORS.gold}"></i>en cours (${learning.length})
      <i style="background:#ece5d3"></i>pas encore ouvertes (${waiting.length})</p>
    <p class="small">Prochaines à s’ouvrir : ${esc(list(nextUp.slice(0, 4).map((s) => quote(s.name))) || '—')}.</p>
    <p class="small">Niveaux : <span class="steps inline"><i class="done"></i></span> franchi
      <span class="steps inline"><i class="current"></i></span> actuel
      <span class="steps inline"><i class="wall"></i></span> là où ça bute ·
      dernières réponses : <span class="answers inline"><i class="right"></i></span> juste
      <span class="answers inline"><i class="wrong"></i></span> fausse</p></div></div>`) +
      `<div class="notions">${chunk.map(notionRow).join('')}</div>`,
  ),
);

const factsPage = page(
  'Par cœur et défis',
  `${plume('front', factSays)}
  <div class="facts">${factSkills
    .filter((f) => f.tried.length >= 10)
    .slice(0, 4)
    .map(
      (f) => `<div><h3>${esc(f.skill.name)}</h3>${factGrid(f)}
      <p class="small">Temps visé : ${f.skill.facts!.seconds} s, rapide sur ${AUTOMATED_DAYS} jours différents.</p></div>`,
    )
    .join('')}</div>
  <p class="legend facts-legend">${(Object.keys(FACT_LABELS) as FactState[])
    .map((state) => `<i class="${state}"></i>${FACT_LABELS[state]}`)
    .join(' ')}</p>
  ${
    records.length > 0
      ? `<h3>Défis</h3><div class="records">${records
          .map(
            (r) =>
              `<div><p class="small"><b>${esc(formatLabel(r))}</b> · ${esc(skillName(r.skill))}</p>${recordChart(r)}</div>`,
          )
          .join('')}</div>`
      : ''
  }`,
);

const lessonsPage = page(
  'Les astuces et mes conseils',
  `${plume('pose-blink', lessonSays)}
  <table class="lessons"><tbody>${opened
    .filter((skill) => lessonsOf(skill).length > 0 || blocked.includes(skill))
    .map((skill) => {
      const own = lessonsOf(skill);
      const cells = own.length
        ? own
            .map(
              (l) =>
                `<span class="${seen.has(l.id) ? 'seen' : 'unseen'}">${seen.has(l.id) ? '✓' : '○'} ${esc(l.title)}</span>`,
            )
            .join(' ')
        : '<span class="none">aucune astuce</span>';
      return `<tr><td>${esc(skill.name)}</td><td>${cells}</td></tr>`;
    })
    .join('')}</tbody></table>
  <div class="advice"><h3>Ce que je vous conseille</h3><ul>${advice.map((a) => `<li>${a}</li>`).join('')}</ul></div>
  ${workshop.length ? `<div class="workshop"><h3>Notes pour l’atelier (le jeu lui-même)</h3><ul>${workshop.map((w) => `<li>${esc(w).replace(/`([^`]+)`/g, '<code>$1</code>')}</li>`).join('')}</ul></div>` : ''}`,
);

const css = `
@page { size: A4; margin: 0; }
* { box-sizing: border-box; }
body { margin: 0; font: 10pt/1.4 Roboto, Lato, system-ui, sans-serif; color: ${COLORS.ink};
  counter-reset: page; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.page { counter-increment: page; }
footer::after { content: counter(page); }
.page { width: 210mm; height: 297mm; padding: 8mm; overflow: hidden; break-after: page;
  background: linear-gradient(#bfe2f3, #e7f1dc 55%, #f6e5c3); }
.slate { position: relative; height: 100%; border: 3mm solid #c79a6b; border-radius: 6mm; background: #fffaf0;
  box-shadow: inset 0 0 0 0.6mm #ead6b8, 0 1.5mm 0 #a87b4f; padding: 7mm 8mm 10mm; display: flex; flex-direction: column; gap: 4mm; }
h1 { margin: 0; color: ${COLORS.dark}; font-size: 28pt; letter-spacing: -0.5px; }
h2 { margin: 0; color: ${COLORS.dark}; font-size: 18pt; display: flex; align-items: center; gap: 2.5mm; }
h3 { margin: 1mm 0 0; font-size: 11pt; color: ${COLORS.dark}; }
.leaf { width: 8mm; height: 8mm; }
.subtitle { margin: 1mm 0 0; font-size: 13pt; color: #5a6e5f; }
footer { position: absolute; bottom: 3mm; right: 8mm; font-size: 8pt; color: #9a8f78; }
.plume { display: flex; gap: 4mm; align-items: flex-start; }
.plume img { flex: none; width: 24mm; height: 24mm; border-radius: 50%; object-fit: cover;
  border: 1mm solid #c79a6b; background: #fbe3c8; }
.bubble { position: relative; flex: 1; background: #fff1bd; border-radius: 4mm; padding: 2.5mm 4.5mm; }
.bubble::before { content: ''; position: absolute; left: -3mm; top: 8mm; border-style: solid;
  border-width: 2mm 3mm 2mm 0; border-color: transparent #fff1bd transparent transparent; }
.bubble p { margin: 1mm 0; }
.painting { margin: 0; }
.painting img, .painting .missing { width: 100%; border: 2.5mm solid #c79a6b; border-radius: 3mm; display: block; }
.painting .missing { height: 100mm; display: grid; place-items: center; background: ${COLORS.pale}; }
.painting figcaption { margin-top: 1.5mm; font-size: 8.5pt; color: #5a6e5f; text-align: center; }
.tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm; }
.tiles div { background: ${COLORS.pale}; border-radius: 3mm; padding: 2.5mm; text-align: center; box-shadow: 0 1mm 0 #c9d9c0; }
.tiles b { display: block; font-size: 20pt; color: #3f8a35; }
.tiles span { font-size: 9pt; }
.chart { width: 100%; }
.chart .axis, .record .axis, .donut .axis { font-size: 10px; fill: #5a6e5f; }
.chart .light, .record .light { fill: #9a8f78; }
.donut { width: 28mm; flex: none; }
.donut .big { font-size: 30px; font-weight: 700; fill: ${COLORS.dark}; }
.legend { margin: 0; font-size: 8.5pt; color: #5a6e5f; }
.legend i { display: inline-block; width: 3mm; height: 3mm; border-radius: 0.6mm; margin: 0 1mm 0 3mm; vertical-align: -0.3mm; }
.legend i:first-child { margin-left: 0; }
.legend i.round { border-radius: 50%; }
.legend i.dot { border-radius: 50%; border: 0.6mm solid ${COLORS.dark}; background: #fff; }
.legend i.dash { height: 0; border-top: 0.6mm dashed ${COLORS.orange}; border-radius: 0; width: 5mm; }
.small { margin: 1mm 0; font-size: 8.5pt; color: #5a6e5f; }
.overview { display: flex; gap: 5mm; align-items: center; }
.notions { display: flex; flex-direction: column; gap: 1.2mm; }
.notion { display: grid; grid-template-columns: 52mm 34mm 1fr 28mm; column-gap: 3mm; align-items: center;
  background: #fff; border: 0.5mm solid #e8dfc9; border-radius: 2.5mm; padding: 1.1mm 3mm; }
.notion .name { font-weight: 700; font-size: 9.5pt; }
.notion .text { grid-column: 1 / -1; font-size: 8.5pt; color: #5a6e5f; }
.example { color: ${COLORS.blue}; margin-left: 1mm; }
.steps { display: flex; gap: 0.8mm; }
.steps i { flex: 1; max-width: 6mm; height: 2.6mm; border-radius: 1.3mm; background: #ece5d3; }
.steps i.done { background: ${COLORS.green}; }
.steps i.current { background: #a9d98c; }
.steps i.wall { background: ${COLORS.orange}; }
.answers { display: flex; gap: 0.7mm; }
.answers i { width: 2.6mm; height: 2.6mm; border-radius: 50%; }
.answers i.right { background: ${COLORS.green}; }
.answers i.wrong { background: #efab7c; }
.inline { display: inline-flex; vertical-align: -0.3mm; }
.inline i { width: 4mm; }
.answers.inline i { width: 2.6mm; }
.tag { justify-self: end; white-space: nowrap; font-size: 8pt; font-weight: 700; padding: 0.6mm 2.4mm; border-radius: 3mm; }
.tag.acquired { background: ${COLORS.green}; color: #fff; }
.tag.almost { background: #a9d98c; }
.tag.good { background: #dcefcb; }
.tag.wall { background: #efab7c; }
.tag.hesitant { background: #fdefe4; border: 0.4mm solid #efab7c; }
.tag.starting { background: #eef6fd; border: 0.4mm solid #8fb7d9; }
.facts { display: grid; grid-template-columns: 1fr 1fr; gap: 5mm; }
.grid { display: grid; gap: 0.6mm; }
.grid span, .chips span { font-size: 7pt; text-align: center; border-radius: 1mm; padding: 1.2mm 0; }
.chips { display: flex; flex-wrap: wrap; gap: 0.8mm; }
.chips span { padding: 1mm 1.5mm; }
.known { background: ${COLORS.gold}; font-weight: 700; }
.near { background: #a9d98c; }
.ok { background: #dcefcb; }
.slow { background: #fff1bd; }
.error { background: #efab7c; }
.unseen { background: #f1ede3; color: #b3a98f; }
.facts-legend i { border: 0.3mm solid #d8ceb5; }
.records { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; }
.record { width: 100%; }
.lessons { width: 100%; border-collapse: collapse; font-size: 9pt; }
.lessons td { padding: 1.2mm 2mm; border-bottom: 0.4mm solid #eee3cc; vertical-align: top; }
.lessons td:first-child { width: 58mm; font-weight: 700; }
.lessons .seen { color: ${COLORS.dark}; margin-right: 3mm; }
.lessons .unseen { color: ${COLORS.orange}; font-weight: 700; margin-right: 3mm; }
.lessons .none { color: #b3a98f; }
.advice, .workshop { border-radius: 3mm; padding: 2mm 4mm; }
.advice { background: ${COLORS.pale}; }
.workshop { background: #eef6fd; border: 0.4mm dashed #8fb7d9; font-size: 9pt; }
ul { margin: 1mm 0; padding-left: 5mm; }
li { margin: 1mm 0; }
code { font-size: 8.5pt; background: #fff; padding: 0 1mm; border-radius: 1mm; }
`;

const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${css}</style></head>
<body>${coverPage}${rhythmPage}${notionsPages.join('')}${factsPage}${lessonsPage}</body></html>`;

mkdirSync(dirname(out), { recursive: true });
const browser = await chromium.launch();
const pdf = await browser.newPage();
await pdf.setContent(html, { waitUntil: 'load' });
await pdf.pdf({ path: out, format: 'A4', printBackground: true, preferCSSPageSize: true });
await browser.close();
console.log(out);
