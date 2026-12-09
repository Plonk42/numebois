/**
 * The child's report, presented by Plume (skill `save-report`). The script only shows the data;
 * the analysis is written for each report, in Plume's words, in a Markdown file beside the PDF.
 *
 *   npm run report -- <save.json> --summary       the data, as text, to write the analysis
 *   npm run report -- <save.json> [--analysis <file.md>] [--out <file.pdf>] [--url <game>]
 *
 * Both files go under `assets-private/reports/` (ignored: they hold the first name). The photo of
 * the painting is taken in the game; without a server at `--url`, the script starts Vite.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { dayLabel } from '../src/core/day';
import { leavesPerElement } from '../src/core/economy';
import { AUTOMATED_DAYS, isKnown, type FactProgress } from '../src/core/facts';
import {
  ACQUIRE_RATE,
  bestLevel,
  isAcquired,
  masteryRate,
  type SkillProgress,
} from '../src/core/mastery';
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
  console.error('npm run report -- <sauvegarde.json> [--summary] [--analysis <fichier.md>]');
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
const reports = join(root, 'assets-private', 'reports');
const out = resolve(option('out', join(reports, `bilan-${isoDate(today)}.pdf`)));
const analysisFile = resolve(option('analysis', join(reports, `bilan-${isoDate(today)}.md`)));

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
// The data, with no judgement: the analysis is written apart.

const plays = data.plays;
const trails = plays.filter((p) => p.kind === 'trail');
const first = plays.length > 0 ? Math.min(...plays.map((p) => p.day)) : data.journal.started;
const span = today - first + 1;
const playDays = [...new Set(plays.map((p) => p.day))].sort((a, b) => a - b);
const totalMinutes = minutesOf(plays);
const history = data.history;

const progress = new Map<string, SkillProgress>(data.progress.map((p) => [p.skill, p]));
const acquired = skills.filter((s) => isAcquired(progress.get(s.id)));
const learning = skills.filter((s) => progress.get(s.id)?.stage === 'learning');
const waiting = skills.filter((s) => (progress.get(s.id)?.stage ?? 'discovery') === 'discovery');
const nextUp = waiting.filter((s) => s.prerequisites.every((id) => isAcquired(progress.get(id))));
const vocabulary = BIOMES[data.painting.biome].vocabulary;

/** A question of the notion at that level, as the child sees it, with its answer. */
function example(skill: Skill, level: number): string {
  const exercise = skill.generate(new Rng(level * 7 + 3), level, { vocabulary });
  const unit = 'unit' in exercise && typeof exercise.unit === 'string' ? ` ${exercise.unit}` : '';
  const statement = exercise.statement.replace(/\s+/g, ' ').trim();
  const short = statement.length > 70 ? `${statement.slice(0, 68)}…` : statement;
  return `${short} → ${exercise.answer}${unit}`;
}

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
    return { skill, states, having, tried };
  });

// ---------------------------------------------------------------------------------------------
// Astuces, painting, challenges.

const lessons: Lesson[] = DOMAINS.flatMap((d) => d.lessons ?? []);
const seen = new Set(data.notebook);
const opened = [...learning, ...acquired];
const lessonsOf = (skill: Skill) => lessons.filter((l) => l.skill === skill.id);

const biome = BIOMES[data.painting.biome];
const placed = data.painting.elements.length;
const stage = data.painting.stage;
let toFinish = 0;
for (let n = placed; n < MAX_ELEMENTS; n++) toFinish += leavesPerElement(stageFor(n));
const leavesMissing = Math.max(0, toFinish - data.leaves);
const rightPerTrail = trails.length ? sum(trails.map((t) => t.right)) / trails.length : 0;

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
// The data as text, to write the analysis: everything the report shows, and more.

function summary(): void {
  const log = console.log;
  const day = (d: number) => `${isoDate(d)} ${weekday(d).slice(0, 3)}`;
  const scores = (ps: readonly Play[]) => ps.map((p) => `${p.right}/${p.questions}`).join(' ');
  log(`# Sauvegarde du ${isoDate(today)} (version ${data.version})`);
  log(
    `Réglages ${JSON.stringify(data.settings)} · automatisation ×${data.automation} · ` +
      `défis longs ${data.longChallenges} · sentier ${data.trailLength}`,
  );
  log(
    `Demandes ${JSON.stringify(data.requests)} · rafale recommandée ${JSON.stringify(data.recommended)} · ` +
      `Carnet ${JSON.stringify(data.notebookChoices)}`,
  );
  log(
    `Moteur : LOW_RATE ${LOW_RATE}, MAX_LEARNING ${MAX_LEARNING}, ACQUIRE_RATE ${ACQUIRE_RATE}, ` +
      `AUTOMATED_DAYS ${AUTOMATED_DAYS}`,
  );

  log(`\n## Parties, ${playDays.length} jours sur ${span}, ${Math.round(totalMinutes)} min`);
  for (const d of playDays) {
    const of = (kind: Play['kind']) => plays.filter((p) => p.day === d && p.kind === kind);
    log(
      `${day(d)} ${Math.round(minutesOf(plays.filter((p) => p.day === d)))} min · ` +
        `sentiers ${scores(of('trail'))} · rafales ${scores(of('drill'))} · défis ${scores(of('challenge'))}`,
    );
  }
  const recent = history.filter(Boolean).length / Math.max(1, history.length);
  log(
    `${history.length} dernières réponses du sentier : ${history.map((r) => (r ? 'V' : 'x')).join('')} (${pct(recent)})`,
  );

  log(`\n## Tableau`);
  log(
    `${biome.name}, palier ${stage} (${biome.stageNames[stage]}), ${placed}/${MAX_ELEMENTS} éléments, ` +
      `animaux ${data.painting.animals.join(' ')}, saisons ${data.painting.seasons.join(' ')}, ` +
      `nuit ${data.painting.night}, rares ${data.painting.rares.join(' ')}`,
  );
  log(
    `Réserve ${data.leaves} feuilles, ${data.seeds} graines ; il manque ${leavesMissing} feuilles pour finir ` +
      `(${rightPerTrail.toFixed(1)} justes par sentier, hors rafales et records)`,
  );

  log(`\n## Notions ouvertes (niveau et réponse, V juste, x faux, par jour)`);
  for (const skill of opened) {
    const p = progress.get(skill.id)!;
    const byDay = [...new Set(p.recent.map((a) => a.day))].map(
      (d) =>
        `[${isoDate(d).slice(5)}] ` +
        p.recent
          .filter((a) => a.day === d)
          .map((a) => `${a.level + 1}${a.right ? 'V' : 'x'}`)
          .join(' '),
    );
    log(
      `${skill.id} « ${skill.name} » ${p.stage}, niveau ${p.level + 1}/${skill.levels} ` +
        `(record ${bestLevel(p) + 1}), réussite ${pct(masteryRate(p))}` +
        (p.due !== null ? `, révision le ${isoDate(p.due)}` : '') +
        ` : ${byDay.join(' ')}`,
    );
  }
  log(`Pas encore ouvertes : ${waiting.length} ; prêtes : ${nextUp.map((s) => s.id).join(', ')}`);
  log(
    `Fin d'année vers le ${isoDate(schoolEnd)} : ${weeksLeft.toFixed(1)} semaines, ` +
      `${remaining} notions non acquises`,
  );

  log(`\n## Exemples par niveau des notions en cours`);
  for (const skill of learning) {
    log(skill.id);
    for (let level = 0; level < skill.levels; level++)
      log(`  ${level + 1}. ${example(skill, level)}`);
  }

  log(`\n## Faits (juste/essais, médiane, jours rapides, niveau du fait, état)`);
  for (const { skill, states, tried } of factSkills) {
    const level = (progress.get(skill.id)?.level ?? 0) + 1;
    log(
      `${skill.id} : temps visé ${skill.facts!.seconds} s, vus ${tried.length}/${skill.facts!.all.length}, ` +
        `notion au niveau ${level}`,
    );
    for (const fact of tried) {
      const f = factProgress.get(fact)!;
      log(
        `  ${keyOf(fact)} ${f.right}/${f.tries} ${(median(f.times) / 1000).toFixed(1)} s ` +
          `${f.fastDays.length}j niveau ${skill.facts!.exercise(fact, new Rng(1)).level + 1} ${states.get(fact)}`,
      );
    }
  }

  log(`\n## Défis`);
  for (const r of records) {
    log(
      `${r.skill} ${formatLabel(r)} : ` +
        r.attempts
          .map((a) => `${isoDate(a.day)} ${scoreText(r, a.score)} (${pct(a.rate)})`)
          .join(', '),
    );
  }

  log(`\n## Astuces vues : ${seen.size} sur ${lessons.length}`);
  for (const skill of opened) {
    const own = lessonsOf(skill).map((l) => `${seen.has(l.id) ? '✓' : '○'} ${l.id}`);
    log(`${skill.id} : ${own.join(', ') || 'aucune astuce'}`);
  }
}

if (process.argv.includes('--summary')) {
  summary();
  process.exit(0);
}

// ---------------------------------------------------------------------------------------------
// The analysis, written for each report: Plume's words, by section, and a note per notion.

const SECTIONS = ['Accueil', 'Rythme', 'Notions', 'Par cœur', 'Astuces', 'Conseils', 'Atelier'];
const STATES = {
  acquise: 'acquired',
  'presque acquise': 'almost',
  'avance bien': 'good',
  bute: 'wall',
  hésite: 'hesitant',
  commence: 'starting',
} as const;
type Kind = (typeof STATES)[keyof typeof STATES];
interface NotionNote {
  kind?: Kind;
  label: string;
  /** The level where the notion resists, from 0: an example question of it is shown. */
  level?: number;
  text: string;
}

if (!existsSync(analysisFile)) {
  console.error(
    `L'analyse manque : ${analysisFile} (skill save-report, et --summary pour les données).`,
  );
  process.exit(1);
}
const sections = new Map<string, string[]>();
const notes = new Map<string, NotionNote>();
{
  let current: string[] | null = null;
  for (const line of readFileSync(analysisFile, 'utf8').split('\n')) {
    const heading = /^## (.+)$/.exec(line.trim());
    if (heading) {
      if (!SECTIONS.includes(heading[1].trim())) {
        throw new Error(`section inconnue : ${heading[1]} (attendues : ${SECTIONS.join(', ')})`);
      }
      current = [];
      sections.set(heading[1].trim(), current);
      continue;
    }
    // `- <notion> | <état> | <niveau où ça résiste> | <texte>`, état et niveau facultatifs.
    const note = /^- ([a-z-]+\.[a-z0-9-]+) \|([^|]*)\|([^|]*)\|(.+)$/.exec(line.trim());
    if (note) {
      const [, id, state, level, text] = note;
      const label = state.trim().toLowerCase();
      if (!skills.some((s) => s.id === id)) throw new Error(`notion inconnue : ${id}`);
      if (label && !(label in STATES)) throw new Error(`état inconnu pour ${id} : ${label}`);
      notes.set(id, {
        kind: label ? STATES[label as keyof typeof STATES] : undefined,
        label: label.charAt(0).toUpperCase() + label.slice(1),
        level: level.trim() ? Number(level) - 1 : undefined,
        text: text.trim(),
      });
      continue;
    }
    current?.push(line);
  }
}

/** One line of the analysis: `{prénom}`, **bold** and `code`. */
function inline(text: string): string {
  return esc(text.replaceAll('{prénom}', name))
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}

/** A section: paragraphs, and `- ` lists. */
function section(title: string): string {
  const html: string[] = [];
  let paragraph: string[] = [];
  let items: string[] = [];
  const flush = () => {
    if (paragraph.length > 0) html.push(`<p>${inline(paragraph.join(' '))}</p>`);
    if (items.length > 0)
      html.push(`<ul>${items.map((i) => `<li>${inline(i)}</li>`).join('')}</ul>`);
    paragraph = [];
    items = [];
  };
  for (const raw of sections.get(title) ?? []) {
    const line = raw.trim();
    if (!line) flush();
    else if (line.startsWith('- ')) {
      if (paragraph.length > 0) flush();
      items.push(line.slice(2));
    } else if (items.length > 0 && raw.startsWith('  ')) items[items.length - 1] += ` ${line}`;
    else {
      if (items.length > 0) flush();
      paragraph.push(line);
    }
  }
  flush();
  return html.join('');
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

/** Plume and her bubble, with a section of the analysis; nothing when the section is empty. */
function plume(pose: string, title: string): string {
  const words = section(title);
  return words
    ? `<div class="plume">${plumeImage(pose)}<div class="bubble">${words}</div></div>`
    : '';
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
  const note = notes.get(skill.id);
  const stepKind = (level: number) => {
    if (isAcquired(p) || level < p.level) return 'done';
    if (level === note?.level) return 'wall';
    return level === p.level ? 'current' : '';
  };
  const steps = Array.from(
    { length: skill.levels },
    (_, level) => `<i class="${stepKind(level)}"></i>`,
  ).join('');
  const answers = p.recent.map((a) => `<i class="${a.right ? 'right' : 'wrong'}"></i>`).join('');
  const sample =
    note?.level !== undefined
      ? `<span class="example">Exemple du niveau ${note.level + 1} : ${esc(example(skill, note.level))}</span>`
      : '';
  return `<div class="notion">
    <div class="name">${esc(skill.name)}</div>
    <div class="steps">${steps}</div>
    <div class="answers">${answers}</div>
    <div class="tag ${note?.kind ?? ''}">${note?.kind ? esc(note.label) : ''}</div>
    ${note ? `<div class="text">${inline(note.text)} ${sample}</div>` : ''}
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
  ${plume('pose-cheer', 'Accueil')}
  <div class="tiles">${tiles.map(([value, label]) => `<div><b>${value}</b><span>${label}</span></div>`).join('')}</div>`,
);

const rhythmPage = page(
  'Le rythme',
  `${plume('three-quarter', 'Rythme')}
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
      : `${plume('pose-tilt', 'Notions')}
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
  `${plume('front', 'Par cœur')}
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
  `${plume('pose-blink', 'Astuces')}
  <table class="lessons"><tbody>${opened
    .filter((skill) => lessonsOf(skill).length > 0 || learning.includes(skill))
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
  ${sections.has('Conseils') ? `<div class="advice"><h3>Ce que je vous conseille</h3>${section('Conseils')}</div>` : ''}
  ${sections.has('Atelier') ? `<div class="workshop"><h3>Notes pour l’atelier (le jeu lui-même)</h3>${section('Atelier')}</div>` : ''}`,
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
