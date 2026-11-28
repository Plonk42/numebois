import { defineLesson } from '../../../core/registry';
import { READ_CLOCK, readClock } from '../generators';

/** The hour hand gives the hour, the minute hand counts 5 minutes per number (#60). */
export const CLOCK_HANDS = defineLesson({
  id: `${READ_CLOCK}/les-aiguilles`,
  skill: READ_CLOCK,
  title: 'Les deux aiguilles',
  steps: [
    {
      kind: 'explain',
      text: 'La petite aiguille, orange, montre l’heure : elle est sur le 3.\nLa grande, bleue, est sur le 12 : il est 3h00.',
      figure: { kind: 'clock', hours: 3, minutes: 0 },
    },
    {
      kind: 'explain',
      text: 'La grande aiguille compte les minutes.\nElle avance de 5 minutes à chaque chiffre.\nSur le 6 : 6 × 5 = 30, il est 3h30.',
      figure: { kind: 'clock', hours: 3, minutes: 30 },
    },
    {
      kind: 'explain',
      text: 'La grande aiguille est sur le 9 : 9 × 5 = 45 minutes.\nLa petite est entre le 3 et le 4 : il est 3h45.',
      figure: { kind: 'clock', hours: 3, minutes: 45 },
    },
    {
      kind: 'explain',
      text: 'La petite aiguille a passé le 7.\nLa grande est sur le 4 : 4 × 5 = 20.\nIl est 7h20.',
      demo: readClock({ hours: 7, minutes: 20 }, 3),
    },
    {
      kind: 'guidedExample',
      text: 'Lis d’abord l’heure sur la petite aiguille,\npuis les minutes sur la grande.',
      exercise: readClock({ hours: 2, minutes: 15 }, 2),
    },
    { kind: 'check', count: 2, level: 2 },
  ],
});
