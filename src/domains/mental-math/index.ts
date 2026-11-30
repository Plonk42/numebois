import { defineDomain } from '../../core/registry';
import { BY_TEN } from './lessons/by-ten';
import {
  add,
  complements,
  doublesHalves,
  multiply,
  nineEleven,
  subtract,
  sums,
  timesFourEight,
  timesTen,
} from './skills';

export const mentalMath = defineDomain({
  id: 'mental-math',
  name: 'Le calcul mental',
  skills: [
    sums,
    add,
    subtract,
    complements,
    nineEleven,
    doublesHalves,
    timesTen,
    timesFourEight,
    multiply,
  ],
  lessons: [BY_TEN],
});
