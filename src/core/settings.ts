import type { Skill, SkillId } from './types';

/**
 * How the trail treats a notion, set by the parent (#47): it decides (auto), never offers it
 * (closed), offers it at once without its prerequisites (open), or gives it at least half of
 * the trail (focus).
 */
export type SkillMode = 'auto' | 'closed' | 'open' | 'focus';
export const SKILL_MODES: readonly SkillMode[] = ['auto', 'closed', 'open', 'focus'];

/** The parent's setting of a notion: its mode and the levels asked, to match the class. */
export interface SkillSetting {
  skill: SkillId;
  mode: SkillMode;
  /** Lowest and highest internal levels asked, within `0` and `levels - 1`. */
  minLevel: number;
  maxLevel: number;
  /** Homework of the week (#54): the focus ends after this day (local day number). */
  until?: number;
  /** Levels set on the homework card (#242): the range given back when the focus ends. */
  usual?: LevelRange;
}

export interface LevelRange {
  minLevel: number;
  maxLevel: number;
}

export type Settings = ReadonlyMap<SkillId, SkillSetting>;

export function defaultSetting(skill: Skill): SkillSetting {
  return { skill: skill.id, mode: 'auto', minLevel: 0, maxLevel: skill.levels - 1 };
}

export function settingOf(settings: Settings, skill: Skill): SkillSetting {
  return settings.get(skill.id) ?? defaultSetting(skill);
}

export function modeOf(settings: Settings, skill: Skill): SkillMode {
  return settings.get(skill.id)?.mode ?? 'auto';
}

/** A level kept within the range the parent chose for the notion. */
export function clampLevel(level: number, setting: SkillSetting): number {
  return Math.min(Math.max(level, setting.minLevel), setting.maxLevel);
}

/**
 * The settings with one notion changed; the range stays ordered and within the notion's levels.
 * Levels changed `forHomework` last as long as the focus; leaving it gives the usual ones back.
 */
export function changeSetting(
  settings: Settings,
  skill: Skill,
  change: Partial<Omit<SkillSetting, 'skill' | 'usual'>>,
  forHomework = false,
): Map<SkillId, SkillSetting> {
  const stored = settingOf(settings, skill);
  const leaving = (change.mode ?? stored.mode) !== 'focus';
  const before = leaving && stored.usual ? { ...stored, ...stored.usual } : stored;
  const moved = change.minLevel !== undefined || change.maxLevel !== undefined;
  const top = skill.levels - 1;
  const minLevel = Math.min(Math.max(change.minLevel ?? before.minLevel, 0), top);
  const maxLevel = Math.min(Math.max(change.maxLevel ?? before.maxLevel, 0), top);
  const next: SkillSetting = {
    skill: skill.id,
    mode: change.mode ?? before.mode,
    // The bound that moved pushes the other one.
    minLevel: change.maxLevel !== undefined ? Math.min(minLevel, maxLevel) : minLevel,
    maxLevel: change.maxLevel !== undefined ? maxLevel : Math.max(minLevel, maxLevel),
  };
  // Only a focus ends; a new mode without a day is for good.
  let until = change.mode ? undefined : before.until;
  if ('until' in change) until = change.until;
  if (next.mode === 'focus' && until !== undefined) next.until = until;
  // Levels changed for good forget the usual ones.
  const usual = !moved ? stored.usual : forHomework ? (stored.usual ?? rangeOf(stored)) : undefined;
  if (next.mode === 'focus' && usual && !sameRange(usual, next)) next.usual = usual;
  const result = new Map(settings);
  result.delete(skill.id);
  const isDefault = next.mode === 'auto' && next.minLevel === 0 && next.maxLevel === top;
  if (!isDefault) result.set(skill.id, next);
  return result;
}

const rangeOf = ({ minLevel, maxLevel }: LevelRange): LevelRange => ({ minLevel, maxLevel });

const sameRange = (a: LevelRange, b: LevelRange) =>
  a.minLevel === b.minLevel && a.maxLevel === b.maxLevel;

const backToAuto = (setting: SkillSetting): SkillSetting => ({
  skill: setting.skill,
  mode: 'auto',
  ...rangeOf(setting.usual ?? setting),
});

/**
 * The homework is over: a focus whose last day has passed goes back to auto, with the levels it
 * had before the homework.
 */
export function endFocus(settings: Settings, day: number): Map<SkillId, SkillSetting> {
  const result = new Map(settings);
  for (const setting of settings.values()) {
    if (setting.mode === 'focus' && setting.until !== undefined && setting.until < day) {
      result.set(setting.skill, backToAuto(setting));
    }
  }
  return result;
}
