/**
 * Upgrades of the saves and the Album written by older versions of the game
 * (doc/GITHUB_WORKFLOW.md, « Compatibilité des sauvegardes »).
 */

/** The oldest version that still opens: the one the child started playing with (2026-11-30). */
export const OLDEST_SAVE_SCHEMA_VERSION = 6;

type Json = Record<string, unknown>;
/** `steps[n]` turns version n into n + 1; pure, never drops nor reinterprets a value. */
type Steps = Readonly<Record<number, (value: Json) => Json>>;

/** Steps of the save, without its Album. */
const SAVE_STEPS: Steps = {};
/** Steps of the Album's list of paintings; a version without one leaves it as it is. */
const ALBUM_STEPS: Steps = {};

function upgrade(value: Json, from: number, to: number, steps: Steps): Json {
  let upgraded = value;
  for (let version = from; version < to; version++) {
    upgraded = steps[version]?.(upgraded) ?? upgraded;
  }
  return upgraded;
}

/** The save of version `from`, as if written by version `to`. */
export function upgradeSave(value: Json, from: number, to: number): Json {
  return { ...upgrade(value, from, to, SAVE_STEPS), version: to };
}

/** The Album's paintings of version `from`, as if written by version `to`. */
export function upgradeAlbum(entries: unknown, from: number, to: number): unknown {
  return upgrade({ entries }, from, to, ALBUM_STEPS).entries;
}

/** The version a save or an Album was written with, when it reads as JSON. */
export function versionOf(json: string): number | null {
  try {
    const { version } = JSON.parse(json) as { version?: unknown };
    return Number.isInteger(version) ? (version as number) : null;
  } catch {
    return null;
  }
}
