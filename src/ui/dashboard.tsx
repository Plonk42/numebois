import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { dayLabel } from '../core/day';
import { allAutomated, isFragile } from '../core/facts';
import { isAcquired, isDue, masteryRate } from '../core/mastery';
import { Rng } from '../core/rng';
import type { Play, Session } from '../core/session';
import {
  changeSetting,
  settingOf,
  SKILL_MODES,
  type Settings,
  type SkillMode,
  type SkillSetting,
} from '../core/settings';
import { MAX_ACTIVE } from '../core/trail';
import type { Lesson, Skill, SkillId } from '../core/types';
import { DOMAINS } from '../domains';
import type { NotebookChoice, Recommended } from '../save/parent';
import type { Requests } from '../core/homework';

const MODE_LABELS: Record<SkillMode, string> = {
  auto: 'Auto',
  closed: 'Fermée',
  open: 'Ouverte',
  focus: 'Focus',
};

/** Days of play shown, the most recent first. */
const DAYS_SHOWN = 7;

const KIND_LABELS: Record<Play['kind'], string> = {
  trail: 'Sentier',
  drill: 'Rafale',
  challenge: 'Défi',
};

const percent = (rate: number) => `${Math.round(rate * 100)} %`;
const seconds = (ms: number) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`;

/** The notions of the game grouped by domain, in the order of the registry. */
function byDomain(skills: readonly Skill[]): { name: string; skills: Skill[] }[] {
  const ids = new Set(skills.map((skill) => skill.id));
  return DOMAINS.map((domain) => ({
    name: domain.name,
    skills: domain.skills.filter((skill) => ids.has(skill.id)),
  })).filter((domain) => domain.skills.length > 0);
}

/** The astuces grouped by the domain of their notion, in the order of the registry. */
function lessonsByDomain(lessons: readonly Lesson[]): { name: string; lessons: Lesson[] }[] {
  return DOMAINS.map((domain) => ({
    name: domain.name,
    lessons: lessons.filter((lesson) => domain.skills.some((skill) => skill.id === lesson.skill)),
  })).filter((domain) => domain.lessons.length > 0);
}

/** Where a notion is: à découvrir, en cours, acquis, à revoir, ancré, automatisé. */
function stageLabel(session: Session, skill: Skill, day: number): string {
  const progress = session.progress.get(skill.id);
  if (!progress || progress.stage === 'discovery') return 'À découvrir';
  if (progress.stage === 'learning') return 'En cours';
  if (skill.facts && allAutomated(skill.facts.all, session.facts)) return 'Automatisé';
  if (progress.stage === 'anchored') return 'Ancré';
  return isDue(progress, day) ? 'À revoir' : 'Acquis';
}

/** The plays of the last days with any, the most recent first. */
function playDays(plays: readonly Play[]) {
  const days = new Map<number, { questions: number; right: number; ms: number }>();
  for (const play of plays) {
    const total = days.get(play.day) ?? { questions: 0, right: 0, ms: 0 };
    days.set(play.day, {
      questions: total.questions + play.questions,
      right: total.right + play.right,
      ms: total.ms + play.ms,
    });
  }
  return [...days.entries()]
    .sort(([a], [b]) => b - a)
    .slice(0, DAYS_SHOWN)
    .map(([day, total]) => ({ day, ...total }));
}

/** Questions, time per question and success of each mode over the plays kept (#128). */
function playModes(plays: readonly Play[]) {
  return (Object.keys(KIND_LABELS) as Play['kind'][]).flatMap((kind) => {
    const of = plays.filter((play) => play.kind === kind);
    const questions = of.reduce((sum, play) => sum + play.questions, 0);
    if (questions === 0) return [];
    const right = of.reduce((sum, play) => sum + play.right, 0);
    const ms = of.reduce((sum, play) => sum + play.ms, 0);
    return [{ kind, questions, right, ms }];
  });
}

/** Progress of the child, domain by domain then notion by notion, and the last days of play. */
export function Progress({ session, day }: { session: Session; day: number }) {
  const days = playDays(session.plays);
  const modes = playModes(session.plays);
  const fragile = session.skills.flatMap((skill) =>
    (skill.facts?.all ?? [])
      .filter((fact) => {
        const progress = session.facts.get(fact);
        return progress !== undefined && isFragile(progress);
      })
      .map((fact) => ({ fact, text: skill.facts!.exercise(fact, new Rng(0)).statement })),
  );
  return (
    <div class="tab progress">
      <h3>Dernières séances</h3>
      {days.length === 0 ? (
        <p class="empty">Aucune séance pour l’instant.</p>
      ) : (
        <table class="days">
          <thead>
            <tr>
              <th>Jour</th>
              <th>Temps</th>
              <th>Questions</th>
              <th>Réussite</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.day}>
                <td>{dayLabel(d.day)}</td>
                <td>{Math.max(1, Math.round(d.ms / 60_000))} min</td>
                <td>{d.questions}</td>
                <td>{percent(d.right / d.questions)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {modes.length > 0 && (
        <>
          <h3>Par mode</h3>
          <table class="per-mode">
            <thead>
              <tr>
                <th>Mode</th>
                <th>Questions</th>
                <th>Par question</th>
                <th>Réussite</th>
              </tr>
            </thead>
            <tbody>
              {modes.map((m) => (
                <tr key={m.kind} data-kind={m.kind}>
                  <td>{KIND_LABELS[m.kind]}</td>
                  <td>{m.questions}</td>
                  <td>{seconds(m.ms / m.questions)}</td>
                  <td>{percent(m.right / m.questions)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {byDomain(session.skills).map((domain) => (
        <section key={domain.name}>
          <h3>{domain.name}</h3>
          <table class="skills">
            <tbody>
              {domain.skills.map((skill) => {
                const progress = session.progress.get(skill.id);
                const met = progress !== undefined && progress.recent.length > 0;
                return (
                  <tr key={skill.id} data-skill={skill.id}>
                    <td>{skill.name}</td>
                    <td class="stage">{stageLabel(session, skill, day)}</td>
                    <td>{met ? `Niveau ${progress.level + 1} sur ${skill.levels}` : ''}</td>
                    <td>{met ? percent(masteryRate(progress)) : ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      ))}
      <h3>Faits fragiles</h3>
      {fragile.length === 0 ? (
        <p class="empty">Aucun fait fragile.</p>
      ) : (
        <p class="fragile">{fragile.map((f) => f.text).join(' · ')}</p>
      )}
    </div>
  );
}

interface SettingsProps {
  session: Session;
  onSettings(settings: Map<SkillId, SkillSetting>): void;
}

/** One notion: how the trail treats it, and the levels asked (shown from 1). */
function SkillRow({
  skill,
  setting,
  onChange,
}: {
  skill: Skill;
  setting: SkillSetting;
  onChange(change: Partial<Omit<SkillSetting, 'skill'>>): void;
}) {
  const top = skill.levels - 1;
  return (
    <tr data-skill={skill.id}>
      <td>{skill.name}</td>
      <td>
        <div class="choices modes" role="group" aria-label={`Réglage : ${skill.name}`}>
          {SKILL_MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={setting.mode === mode}
              onClick={() => onChange({ mode })}
            >
              {MODE_LABELS[mode]}
            </button>
          ))}
        </div>
      </td>
      <td>
        {top > 0 && (
          <div class="levels" role="group" aria-label={`Niveaux : ${skill.name}`}>
            <Stepper
              label="Plus bas"
              value={setting.minLevel}
              top={top}
              onStep={(minLevel) => onChange({ minLevel })}
            />
            <span>à</span>
            <Stepper
              label="Plus haut"
              value={setting.maxLevel}
              top={top}
              onStep={(maxLevel) => onChange({ maxLevel })}
            />
          </div>
        )}
      </td>
    </tr>
  );
}

/** A level, shown from 1, with a button on each side. */
function Stepper({
  label,
  value,
  top,
  onStep,
}: {
  label: string;
  value: number;
  top: number;
  onStep(value: number): void;
}) {
  return (
    <>
      <button
        type="button"
        aria-label={`${label} : moins`}
        disabled={value === 0}
        onClick={() => onStep(value - 1)}
      >
        −
      </button>
      <span class="level">{value + 1}</span>
      <button
        type="button"
        aria-label={`${label} : plus`}
        disabled={value === top}
        onClick={() => onStep(value + 1)}
      >
        +
      </button>
    </>
  );
}

/**
 * The parent's settings of the notions (#47): auto, closed, open or focus, notion by notion or
 * for a whole domain at once, and the levels asked.
 */
export function Notions({ session, onSettings }: SettingsProps) {
  const [settings, setSettings] = useState(() => new Map(session.settings));
  const change = (skills: readonly Skill[], delta: Partial<Omit<SkillSetting, 'skill'>>) => {
    const next = skills.reduce((all, skill) => changeSetting(all, skill, delta), settings);
    setSettings(next);
    onSettings(next);
  };
  return (
    <div class="tab notions">
      {byDomain(session.skills).map((domain) => (
        <section key={domain.name}>
          <h3>{domain.name}</h3>
          <table class="skills">
            <thead>
              <tr class="domain-row">
                <td>Tout le domaine</td>
                <td>
                  <div
                    class="choices modes"
                    role="group"
                    aria-label={`Tout le domaine : ${domain.name}`}
                  >
                    {SKILL_MODES.map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={domain.skills.every(
                          (skill) => settingOf(settings, skill).mode === mode,
                        )}
                        onClick={() => change(domain.skills, { mode })}
                      >
                        {MODE_LABELS[mode]}
                      </button>
                    ))}
                  </div>
                </td>
                <td />
              </tr>
            </thead>
            <tbody>
              {domain.skills.map((skill) => (
                <SkillRow
                  key={skill.id}
                  skill={skill}
                  setting={settingOf(settings, skill)}
                  onChange={(delta) => change([skill], delta)}
                />
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}

/** The drill the stump recommends (#47): none, a notion with facts, or one of its groups. */
function RecommendedDrill({
  skills,
  recommended,
  onRecommended,
}: {
  skills: readonly Skill[];
  recommended: Recommended | null;
  onRecommended(recommended: Recommended | null): void;
}) {
  const drillable = skills.filter((skill) => skill.facts);
  const isRecommended = (skill: SkillId, group?: string) =>
    recommended?.skill === skill && recommended.group === group;
  return (
    <>
      <div class="choices">
        <button
          type="button"
          aria-pressed={recommended === null}
          onClick={() => onRecommended(null)}
        >
          Aucune
        </button>
      </div>
      <table class="skills recommended">
        <tbody>
          {drillable.map((skill) => (
            <tr key={skill.id} data-skill={skill.id}>
              <td>{skill.name}</td>
              <td>
                <div class="choices">
                  <button
                    type="button"
                    aria-pressed={isRecommended(skill.id)}
                    onClick={() => onRecommended({ skill: skill.id })}
                  >
                    Tout
                  </button>
                  {(skill.facts!.groups ?? []).map((group) => (
                    <button
                      key={group.id}
                      type="button"
                      aria-pressed={isRecommended(skill.id, group.id)}
                      onClick={() => onRecommended({ skill: skill.id, group: group.id })}
                    >
                      {group.name}
                    </button>
                  ))}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

/** A day for the parent: « mardi 3 décembre ». */
function dayName(day: number): string {
  const weekday = new Date(day * 86_400_000).toLocaleDateString('fr-FR', {
    weekday: 'long',
    timeZone: 'UTC',
  });
  return `${weekday} ${dayLabel(day)}`;
}

/** A week of homework: the focus lasts until next week's eve. */
const HOMEWORK_DAYS = 6;

interface HomeworkProps extends SettingsProps {
  day: number;
  lessons: readonly Lesson[];
  /** Acquired notions with a challenge: the squirrel can offer one. */
  challenges: readonly Skill[];
  requests: Requests;
  onRequests(requests: Requests): void;
  notebookChoices: readonly NotebookChoice[];
  onNotebookChoices(choices: NotebookChoice[]): void;
  recommended: Recommended | null;
  onRecommended(recommended: Recommended | null): void;
}

/** Where a notion is, for the homework: its stage and level, or why it has not opened yet. */
function notionState(session: Session, settings: Settings, skill: Skill, day: number): string {
  const progress = session.progress.get(skill.id);
  if (progress && progress.stage !== 'discovery') {
    const stage = stageLabel(session, skill, day);
    return progress.stage === 'learning'
      ? `${stage}, niveau ${progress.level + 1} sur ${skill.levels}`
      : stage;
  }
  const mode = settingOf(settings, skill).mode;
  if (mode === 'closed') return 'Fermée';
  const ready =
    mode !== 'auto' || skill.prerequisites.every((id) => isAcquired(session.progress.get(id)));
  return ready ? 'À découvrir' : 'Pas encore ouverte';
}

/** A notion in focus: until when, its levels, and its astuces to offer at the next trail. */
function FocusCard({
  skill,
  setting,
  state,
  day,
  lessons,
  asked,
  onChange,
  onAsk,
}: {
  skill: Skill;
  setting: SkillSetting;
  state: string;
  day: number;
  lessons: readonly Lesson[];
  asked: string | null;
  onChange(change: Partial<Omit<SkillSetting, 'skill'>>): void;
  onAsk(lesson: string | null): void;
}) {
  const { until, usual } = setting;
  const top = skill.levels - 1;
  return (
    <div class="homework-card" data-skill={skill.id}>
      <div class="head">
        <strong>{skill.name}</strong>
        <span class="state">{state}</span>
        {top > 0 && (
          <span class="state while">
            Niveaux pour la durée du devoir
            {usual && `, puis ${usual.minLevel + 1} à ${usual.maxLevel + 1}`}
          </span>
        )}
      </div>
      <div class="settings">
        <div class="levels" role="group" aria-label={`Jusqu’au : ${skill.name}`}>
          <button
            type="button"
            aria-label="Un jour de moins"
            disabled={until === undefined || until <= day}
            onClick={() => onChange({ until: until! - 1 })}
          >
            −
          </button>
          <span class="until">
            {until === undefined ? 'Sans fin' : `Jusqu’au ${dayName(until)}`}
          </span>
          <button
            type="button"
            aria-label="Un jour de plus"
            onClick={() => onChange({ until: (until ?? day - 1) + 1 })}
          >
            +
          </button>
        </div>
        {top > 0 && (
          <div class="levels" role="group" aria-label={`Niveaux : ${skill.name}`}>
            <span>Niveaux</span>
            <Stepper
              label="Plus bas"
              value={setting.minLevel}
              top={top}
              onStep={(minLevel) => onChange({ minLevel })}
            />
            <span>à</span>
            <Stepper
              label="Plus haut"
              value={setting.maxLevel}
              top={top}
              onStep={(maxLevel) => onChange({ maxLevel })}
            />
          </div>
        )}
        <button type="button" class="remove" onClick={() => onChange({ mode: 'auto' })}>
          Retirer
        </button>
      </div>
      {lessons.length > 0 && (
        <div class="lessons">
          <span>Astuce au prochain sentier</span>
          <div class="choices" role="group" aria-label={`Astuce : ${skill.name}`}>
            {lessons.map((lesson) => (
              <button
                key={lesson.id}
                type="button"
                aria-pressed={asked === lesson.id}
                onClick={() => onAsk(asked === lesson.id ? null : lesson.id)}
              >
                {lesson.title}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** A long list on its own screen, with the way back to the week. */
function Picker({
  title,
  onBack,
  children,
}: {
  title: string;
  onBack(): void;
  children: ComponentChildren;
}) {
  return (
    <>
      <div class="picker-head">
        <button type="button" class="back" onClick={onBack}>
          ‹ Retour
        </button>
        <h3>{title}</h3>
      </div>
      {children}
    </>
  );
}

/** « Les tables de multiplication : la table de 7 », or null for none. */
function drillName(skills: readonly Skill[], recommended: Recommended | null): string | null {
  const skill = skills.find((s) => s.id === recommended?.skill);
  if (!skill) return null;
  const group = skill.facts?.groups?.find((g) => g.id === recommended?.group);
  return group ? `${skill.name} : ${group.name.toLowerCase()}` : `${skill.name} : tout`;
}

/** What the Carnet shows besides the astuces seen: « 2 toujours, 1 jamais ». */
function notebookSummary(choices: readonly NotebookChoice[]): string {
  const always = choices.filter((c) => c.shown).length;
  const never = choices.length - always;
  if (choices.length === 0) return 'Chaque astuce une fois vue';
  return [always > 0 && `${always} toujours`, never > 0 && `${never} jamais`]
    .filter(Boolean)
    .join(', ');
}

/** What the homework tab shows: the week, or one of its lists. */
type Picking = 'notion' | 'lesson' | 'drill' | 'notebook' | null;

/**
 * The homework of the week (#54), set on the tablet in a few touches: the notions in focus until
 * a day, each with its levels and astuces; at the next trail, an astuce Plume offers and a
 * challenge the squirrel offers (always refusable); then the recommended drill and the Carnet,
 * which last. The long lists open on their own screen. The child sees no more than that.
 */
export function Homework(props: HomeworkProps) {
  const { session, day, lessons, challenges, onSettings } = props;
  const [settings, setSettings] = useState(() => new Map(session.settings));
  const [requests, setRequests] = useState(props.requests);
  const [choices, setChoices] = useState(props.notebookChoices);
  const [picking, setPicking] = useState<Picking>(null);
  const tab = useRef<HTMLDivElement>(null);
  // Each screen starts at its top.
  useLayoutEffect(() => {
    if (tab.current?.parentElement) tab.current.parentElement.scrollTop = 0;
  }, [picking]);
  const change = (
    skill: Skill,
    delta: Partial<Omit<SkillSetting, 'skill'>>,
    forHomework = false,
  ) => {
    const next = changeSetting(settings, skill, delta, forHomework);
    setSettings(next);
    onSettings(next);
  };
  const ask = (asked: Partial<Requests>) => {
    const next = { ...requests, ...asked };
    setRequests(next);
    props.onRequests(next);
  };
  const choose = (lesson: string, shown: boolean | null) => {
    const next = [
      ...choices.filter((c) => c.lesson !== lesson),
      ...(shown === null ? [] : [{ lesson, shown }]),
    ];
    setChoices(next);
    props.onNotebookChoices(next);
  };
  const focus = session.skills.filter((skill) => settingOf(settings, skill).mode === 'focus');
  const asked = lessons.find((lesson) => lesson.id === requests.lesson);
  const back = () => setPicking(null);

  const screens: Record<NonNullable<Picking>, () => ComponentChildren> = {
    notion: () => {
      const domains = byDomain(
        session.skills.filter((skill) => settingOf(settings, skill).mode !== 'focus'),
      );
      return (
        <Picker title="Ajouter une notion, pour une semaine" onBack={back}>
          <div class="choices domains">
            {domains.map((domain, i) => (
              <button
                key={domain.name}
                type="button"
                onClick={() =>
                  tab.current?.querySelectorAll('section')[i]?.scrollIntoView({ block: 'start' })
                }
              >
                {domain.name}
              </button>
            ))}
          </div>
          {domains.map((domain) => (
            <section key={domain.name}>
              <h4>{domain.name}</h4>
              <div class="choices notion-choices">
                {domain.skills.map((skill) => (
                  <button
                    key={skill.id}
                    type="button"
                    data-skill={skill.id}
                    onClick={() => {
                      change(skill, { mode: 'focus', until: day + HOMEWORK_DAYS });
                      back();
                    }}
                  >
                    <span class="name">{skill.name}</span>
                    <span class="state">{notionState(session, settings, skill, day)}</span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </Picker>
      );
    },
    lesson: () => (
      <Picker title="Astuce de Plume au prochain sentier" onBack={back}>
        <div class="pick-lesson" role="group" aria-label="Astuce à proposer">
          {lessonsByDomain(lessons).map((domain) => (
            <section key={domain.name}>
              <h4>{domain.name}</h4>
              <div class="choices">
                {domain.lessons.map((lesson) => (
                  <button
                    key={lesson.id}
                    type="button"
                    aria-pressed={requests.lesson === lesson.id}
                    onClick={() => {
                      ask({ lesson: lesson.id });
                      back();
                    }}
                  >
                    {lesson.title}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      </Picker>
    ),
    drill: () => (
      <Picker title="Rafale recommandée sur la souche" onBack={back}>
        <RecommendedDrill
          skills={session.skills}
          recommended={props.recommended}
          onRecommended={(recommended) => {
            props.onRecommended(recommended);
            back();
          }}
        />
      </Picker>
    ),
    notebook: () => (
      <Picker title="Astuces dans le Carnet" onBack={back}>
        <p class="empty">
          Une fois vue : sa page vient quand Plume l’a montrée. Toujours : dès maintenant.
        </p>
        <table class="skills notebook-choices">
          <tbody>
            {lessons.map((lesson) => {
              const shown = choices.find((c) => c.lesson === lesson.id)?.shown ?? null;
              const options: [boolean | null, string][] = [
                [null, 'Une fois vue'],
                [true, 'Toujours'],
                [false, 'Jamais'],
              ];
              return (
                <tr key={lesson.id} data-lesson={lesson.id}>
                  <td>{lesson.title}</td>
                  <td>
                    <div class="choices" role="group" aria-label={`Carnet : ${lesson.title}`}>
                      {options.map(([value, label]) => (
                        <button
                          key={label}
                          type="button"
                          aria-pressed={shown === value}
                          onClick={() => choose(lesson.id, value)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Picker>
    ),
  };

  return (
    <div class="tab homework" ref={tab}>
      {picking ? (
        screens[picking]()
      ) : (
        <>
          <h3>Cette semaine</h3>
          {focus.length === 0 && (
            <p class="empty">Aucune notion en devoir : le sentier suit sa progression.</p>
          )}
          {focus.map((skill) => (
            <FocusCard
              key={skill.id}
              skill={skill}
              setting={settingOf(settings, skill)}
              state={notionState(session, settings, skill, day)}
              day={day}
              lessons={lessons.filter((lesson) => lesson.skill === skill.id)}
              asked={requests.lesson}
              onChange={(delta) => change(skill, delta, true)}
              onAsk={(lesson) => ask({ lesson })}
            />
          ))}
          {focus.length > MAX_ACTIVE && (
            <p class="empty">
              Plus de {MAX_ACTIVE} notions : elles viennent à tour de rôle, {MAX_ACTIVE} par
              sentier.
            </p>
          )}
          <div class="choices">
            <button type="button" class="add" onClick={() => setPicking('notion')}>
              + Ajouter une notion
            </button>
          </div>

          <h3>Au prochain sentier</h3>
          <div class="line lesson-asked">
            <span class="label">Astuce de Plume, au départ</span>
            <span class="value">{asked?.title ?? 'Aucune'}</span>
            {asked && (
              <button type="button" onClick={() => ask({ lesson: null })}>
                Retirer
              </button>
            )}
            <button type="button" onClick={() => setPicking('lesson')}>
              Choisir une astuce
            </button>
          </div>
          <div class="line challenge-asked">
            <span class="label">Défi de l’écureuil, à la fin</span>
            {challenges.length === 0 ? (
              <span class="value empty">Aucune notion acquise n’a encore de défi.</span>
            ) : (
              <div class="choices" role="group" aria-label="Défi à proposer">
                <button
                  type="button"
                  aria-pressed={requests.challenge === null}
                  onClick={() => ask({ challenge: null })}
                >
                  Aucun
                </button>
                {challenges.map((skill) => (
                  <button
                    key={skill.id}
                    type="button"
                    aria-pressed={requests.challenge === skill.id}
                    onClick={() => ask({ challenge: skill.id })}
                  >
                    {skill.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <h3>Jusqu’à nouvel ordre</h3>
          <div class="line">
            <span class="label">Rafale recommandée</span>
            <span class="value">{drillName(session.skills, props.recommended) ?? 'Aucune'}</span>
            <button type="button" onClick={() => setPicking('drill')}>
              Choisir une rafale
            </button>
          </div>
          <div class="line">
            <span class="label">Astuces dans le Carnet</span>
            <span class="value">{notebookSummary(choices)}</span>
            <button type="button" onClick={() => setPicking('notebook')}>
              Régler le Carnet
            </button>
          </div>
        </>
      )}
    </div>
  );
}
