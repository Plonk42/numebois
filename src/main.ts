import { curriculum } from './core/registry';
import { today } from './core/day';
import { DOMAINS, ORDER } from './domains';
import { TRY_LESSON } from './domains/column-arithmetic/lessons/essai';
import { SceneApp, type SceneCounters } from './scene/app';
import { mountSoundButton } from './scene/audio/sound-button';
import type { Reward, SoundState } from './scene/audio/soundscape';
import {
  newPainting,
  parseDescription,
  stageFor,
  type SceneDescription,
} from './scene/description';
import { mountDebugPanel } from './scene/debug';
import { parseAlbum, type ParsedAlbum } from './save/album';
import { versionOf } from './save/migrations';
import { parseSave, practiceSave, SAVE_SCHEMA_VERSION } from './save/save';
import {
  ALBUM_KEY,
  keepOriginal,
  persistStorage,
  readAlbum,
  readSave,
  SAVE_KEY,
  writeAlbum,
  writeSave,
} from './save/store';
import { mountSandboxPanel, sandboxForm } from './ui/debug';
import { mountGame, type GameDebug, type GameProbe } from './ui/game';

declare global {
  interface Window {
    /** Hooks for the end-to-end tests and the console. */
    __numebois?: {
      ready: Promise<void>;
      counters(): SceneCounters;
      describe(): SceneDescription;
      trees(): { family: string; detail: string; triangles: number }[];
      grow(): void;
      sound(): {
        state: SoundState;
        context: AudioContextState | 'none';
        loaded: number;
        played: readonly Reward[];
      };
      game(): GameProbe | null;
      view(): ReturnType<SceneApp['view']>;
      camera(): ReturnType<SceneApp['camera']>;
      framing(): ReturnType<SceneApp['framing']>;
      animals(): ReturnType<SceneApp['animalsOnScreen']>;
      beavers(): ReturnType<SceneApp['animalsOnScreen']>;
      eagles(): ReturnType<SceneApp['eaglesOnScreen']>;
      queen(): ReturnType<SceneApp['queenOnScreen']>;
      slot(slot: number): ReturnType<SceneApp['slotOnScreen']>;
      slotKind(slot: number): ReturnType<SceneApp['slotKind']>;
      touches(): SceneApp['touches'];
    };
  }
}

const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const params = new URLSearchParams(window.location.search);
const app = new SceneApp(canvas, params, import.meta.env.BASE_URL);
const randomSeed = () => Math.floor(Math.random() * 1_000_000);

/** Upgraded in memory: the original of an older version stays beside, before the game writes. */
function keepIfOlder(key: string, json: string | undefined, read: boolean): void {
  if (json === undefined || !read) return;
  const version = versionOf(json);
  if (version !== null && version < SAVE_SCHEMA_VERSION) void keepOriginal(key, json, version);
}

// `?scene` (captures) and `?debug` show the landscape alone, as the address describes it.
// `?sandbox` plays without the save, on the painting of the address, with the reserve given.
let game: GameProbe | null = null;
const sandbox = params.has('sandbox');
const sceneOnly = !sandbox && (params.has('scene') || params.has('debug'));
// The landscape alone can always be explored.
if (sceneOnly) app.explore(() => undefined);
const ready = sceneOnly
  ? app.start()
  : Promise.all([readSave(), readAlbum()])
      .catch((error: unknown) => {
        console.warn('sauvegarde illisible', error);
        return [undefined, undefined];
      })
      .then(([json, albumJson]) => {
        // Every notion, in the order of the curriculum: the trail chooses among them.
        const all = curriculum(DOMAINS, ORDER);
        // `?practice=<notion>&level=<n>`: that notion alone from that level, on a new painting,
        // without reading or writing the save (tests, trying a new notion).
        const practice = all.find((skill) => skill.id === params.get('practice'));
        const skills = practice ? [practice] : all;
        const unsaved = practice !== undefined || sandbox;
        const saved = json === undefined || unsaved ? null : parseSave(json, skills);
        const album: ParsedAlbum =
          albumJson === undefined || unsaved ? { ok: true, entries: [] } : parseAlbum(albumJson);
        keepIfOlder(SAVE_KEY, json, saved?.ok === true);
        keepIfOlder(ALBUM_KEY, albumJson, album.ok);
        // The painting in progress, or a new one (`?seed=`, `?season=` and `?biome=` choose it).
        const asked = parseDescription(params);
        if (sandbox) {
          // The elements of `?fill=`, at their stage, nothing bought yet.
          app.description = {
            ...asked,
            stage: stageFor(asked.elements.length),
            animals: [],
            rares: [],
          };
        } else {
          app.description = saved?.ok
            ? saved.data.painting
            : newPainting(
                params.has('seed') ? asked.seed : randomSeed(),
                asked.season,
                asked.biome,
              );
        }
        const started = app.start();
        persistStorage();
        const count = (name: string) => Math.max(0, Math.floor(Number(params.get(name)) || 0));
        const debug: GameDebug = {
          start: () => undefined,
          answer: () => undefined,
          give: () => undefined,
          progress: () => ({
            progress: [],
            facts: [],
            history: [],
            records: [],
            settings: [],
            automation: 1,
            longChallenges: false,
            plays: [],
          }),
          step: () => ({ skill: '', level: 0 }),
        };
        game = mountGame(
          document.querySelector<HTMLElement>('#ui')!,
          skills,
          // `?seed=` also draws the same questions (tests); otherwise new ones each time.
          params.has('seed') ? asked.seed : Date.now() >>> 0,
          {
            description: () => app.description,
            candidates: () => app.candidates(),
            slotKind: (slot) => app.slotKind(slot),
            slotOnScreen: (slot) => app.slotOnScreen(slot),
            plant: (slot, day) => app.plant(slot, day),
            adopt: (animal) => app.adopt(animal),
            changeSeason: (season) => app.changeSeason(season),
            addRare: (rare) => app.addRare(rare),
            portrait: (animal) => app.portrait(animal),
            trailArt: (stones) => app.trailArt(stones),
            factTree: (key, wood, width, height, ground) =>
              app.factTree(key, wood, width, height, ground),
            factTufts: () => app.factTufts(),
            ready: started,
            finale: () => app.finale(),
            picture: () => app.picture(),
            photo: () => app.photo(),
            show: (description) => app.show(description),
            start: (description) => app.setDescription(description),
            cover: (on) => app.cover(on),
            reward: (kind) => app.sound.reward(kind),
            explore: (onAway) => app.explore(onAway),
            recenter: () => app.recenter(),
            quality: () => ({ chosen: app.qualityChoice, current: app.quality }),
            setQuality: (quality) => app.setQuality(quality),
            freeze: () => app.freezeLandscape,
            setFreeze: (on) => app.setFreezeLandscape(on),
            setChildName: (name) => (app.childName = name),
          },
          unsaved
            ? practiceSave(
                practice ?? null,
                Number(params.get('level')),
                app.description,
                today(),
                { leaves: count('leaves'), seeds: count('seeds') },
              )
            : saved,
          album,
          unsaved
            ? () => undefined
            : (data) => void writeSave(data).catch((error: unknown) => console.warn(error)),
          unsaved
            ? () => undefined
            : (data) => void writeAlbum(data).catch((error: unknown) => console.warn(error)),
          // A notion alone starts on its first question; the game on the landscape.
          !practice,
          debug,
          // `?name=` gives the first name without asking it (tests, captures; empty: none).
          { ask: !unsaved && !params.has('name'), given: params.get('name') },
          // `?lesson=<id>` plays that astuce at once (tests, writing one: the trial one too).
          {
            all: DOMAINS.flatMap((domain) => domain.lessons ?? []),
            trials: [TRY_LESSON],
            start: params.get('lesson'),
          },
        );
        if (sandbox)
          mountSandboxPanel(
            debug,
            () => game,
            skills,
            () => app.description,
          );
        // During a question, the soundscape stays low and plays no calls, the camera holds still.
        const outside = new Set([
          'naming',
          'welcome',
          'walking',
          'seed',
          'drill-menu',
          'break',
          'challenge-menu',
          'challenge-end',
          'squirrel',
          'shop',
          'choosing',
          'planting',
          'adopting',
          'turning',
          'finale',
          'framing',
          'next',
          'album',
          'visiting',
          'notebook',
        ]);
        const asking = () => !outside.has(game?.phase ?? '');
        app.sound.quiet = asking;
        app.stage.still = asking;
        return started;
      });

window.__numebois = {
  ready,
  counters: () => app.counters(),
  describe: () => app.shown,
  trees: () => app.painting?.treeInfos() ?? [],
  grow: () => app.grow(),
  sound: () => ({
    state: app.sound.state,
    context: app.sound.contextState,
    loaded: app.sound.loaded,
    played: [...app.sound.played],
  }),
  game: () => game && { ...game },
  view: () => app.view(),
  camera: () => app.camera(),
  framing: () => app.framing(),
  animals: () => app.animalsOnScreen(),
  beavers: () => app.animalsOnScreen(true),
  eagles: () => app.eaglesOnScreen(),
  queen: () => app.queenOnScreen(),
  slot: (slot) => app.slotOnScreen(slot),
  slotKind: (slot) => app.slotKind(slot),
  touches: () => [...app.touches],
};
mountSoundButton(app.sound);

// Android sometimes leaves the status bar of the installed app shown (launch, keyboard, back
// from another app): the next touch asks for the whole screen again. Not on a phone: Chrome
// ignores the meta viewport in element fullscreen, which undoes the scaling of index.html.
if (
  matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches &&
  screen.width >= 1280 &&
  screen.height >= 720
) {
  window.addEventListener(
    'pointerup',
    () => {
      if (document.fullscreenEnabled && !document.fullscreenElement)
        document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => undefined);
    },
    { capture: true, passive: true },
  );
}

window.addEventListener('keydown', (event) => {
  if (event.target instanceof HTMLInputElement) return;
  if (event.key === 'g' || event.key === 'G') app.grow();
});

if (sceneOnly && params.has('debug')) {
  mountDebugPanel(app).append(sandboxForm(DOMAINS, () => app.description));
}
