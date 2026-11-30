import { defineDomain } from '../../core/registry';
import { BY_TEN } from './lessons/by-ten';
import {
  add,
  complements,
  doublesHalves,
  missingTerm,
  multiply,
  nineEleven,
  subtract,
  sums,
  timesFourEight,
  timesTen,
  usualProducts,
} from './skills';

export const mentalMath = defineDomain({
  id: 'mental-math',
  name: 'Le calcul mental',
  skills: [
    sums,
    add,
    subtract,
    complements,
    missingTerm,
    nineEleven,
    doublesHalves,
    timesTen,
    timesFourEight,
    multiply,
    usualProducts,
  ],
  lessons: [BY_TEN],
});
