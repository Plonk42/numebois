import { defineLesson } from '../../../core/registry';
import { DURATIONS, durationExercise, timelineOf } from '../durations';

const at = (hours: number, minutes: number) => 60 * hours + minutes;
/** The timeline of the example, each jump with its duration over it. */
const MEASURED = { ...timelineOf(at(14, 10), at(15, 30), 'duration'), lengths: true } as const;

/** A duration on the timeline: a jump of an hour, then the minutes (#60, #166). */
export const BY_JUMPS = defineLesson({
  id: `${DURATIONS}/par-bonds`,
  skill: DURATIONS,
  title: 'Les bonds sur la frise',
  steps: [
    {
      kind: 'explain',
      text: 'Combien de temps de 14h10 à 15h30 ?\nJe fais un bond d’une heure, puis je compte les minutes.',
      figure: timelineOf(at(14, 10), at(15, 30), 'duration'),
    },
    {
      kind: 'explain',
      text: 'De 14h10 à 15h10, le bond dure 1\u00a0heure.\nDe 15h10 à 15h30, il reste 20\u00a0minutes.',
      figure: MEASURED,
    },
    {
      kind: 'explain',
      text: 'En tout, 1\u00a0heure et 20\u00a0minutes.\nOn l’écrit 1\u00a0h 20\u00a0min.',
      figure: MEASURED,
    },
    {
      kind: 'guidedExample',
      text: 'Fais un bond d’une heure : 10h40.\nPuis compte les minutes jusqu’à 11h05.',
      exercise: durationExercise(at(9, 40), at(11, 5), 3),
    },
    { kind: 'check', count: 2, level: 3 },
  ],
});
