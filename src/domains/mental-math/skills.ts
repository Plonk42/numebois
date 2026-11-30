import { defineSkill } from '../../core/registry';
import { validateNumber } from '../../core/validate';
import { WRITE_DIGITS } from '../numbers/generators';
import { PRODUCTS } from '../times-tables/generators';
import { complementFacts, doubleHalfFacts, sumFacts } from './facts';
import {
  MULTIPLY,
  MULTIPLY_LEVELS,
  generateMultiply,
  multiplyHint,
  multiplyLures,
  type MultiplyExercise,
} from './multiply';
import {
  USUAL_PRODUCTS,
  USUAL_PRODUCTS_LEVELS,
  generateUsualProduct,
  usualProductFacts,
  usualProductHint,
  usualProductLures,
  type UsualProductExercise,
} from './usual-products';
import {
  MISSING_TERM,
  MISSING_TERM_LEVELS,
  generateMissingTerm,
  missingTermFacts,
  missingTermHint,
  missingTermLures,
  type MissingTermExercise,
} from './missing-term';
import {
  ADD,
  ADD_LEVELS,
  COMPLEMENTS,
  COMPLEMENTS_LEVELS,
  DOUBLES_HALVES,
  DOUBLES_HALVES_LEVELS,
  NINE_ELEVEN,
  NINE_ELEVEN_LEVELS,
  SUBTRACT,
  SUBTRACT_LEVELS,
  SUMS,
  SUMS_LEVELS,
  TIMES_TEN,
  TIMES_TEN_LEVELS,
  TIMES_FOUR_EIGHT,
  TIMES_FOUR_EIGHT_LEVELS,
  generateAdd,
  generateComplement,
  generateDoubleHalf,
  generateDoubling,
  generateNineEleven,
  generateSubtract,
  generateSum,
  generateTimesTen,
  type ComplementExercise,
  type DoubleHalfExercise,
  type DoublingExercise,
  type OperationExercise,
  type TimesTenExercise,
} from './generators';
import {
  addSubtractHint,
  complementHint,
  doubleHalfHint,
  doublingHint,
  nineElevenHint,
  sumHint,
  timesTenHint,
} from './hints';
import {
  addSubtractLures,
  complementLures,
  doubleHalfLures,
  doublingLures,
  nineElevenLures,
  sumLures,
  timesTenLures,
} from './lures';

export const sums = defineSkill<OperationExercise>({
  id: SUMS,
  name: 'Les additions simples',
  prerequisites: [],
  levels: SUMS_LEVELS,
  generate: generateSum,
  validate: validateNumber,
  hint: sumHint,
  lures: sumLures,
  challenge: true,
  facts: sumFacts,
});

export const add = defineSkill<OperationExercise>({
  id: ADD,
  name: 'Additionner de tête',
  prerequisites: [SUMS],
  levels: ADD_LEVELS,
  generate: generateAdd,
  validate: validateNumber,
  hint: addSubtractHint,
  lures: addSubtractLures,
  challenge: true,
});

export const subtract = defineSkill<OperationExercise>({
  id: SUBTRACT,
  name: 'Soustraire de tête',
  prerequisites: [],
  levels: SUBTRACT_LEVELS,
  generate: generateSubtract,
  validate: validateNumber,
  hint: addSubtractHint,
  lures: addSubtractLures,
  challenge: true,
});

export const complements = defineSkill<ComplementExercise>({
  id: COMPLEMENTS,
  name: 'Compléments à 10 et à 100',
  prerequisites: [],
  levels: COMPLEMENTS_LEVELS,
  generate: generateComplement,
  validate: validateNumber,
  hint: complementHint,
  lures: complementLures,
  challenge: true,
  facts: complementFacts,
});

export const nineEleven = defineSkill<OperationExercise>({
  id: NINE_ELEVEN,
  name: 'Ajouter ou enlever 9, 11, 19, 28…',
  prerequisites: [ADD, SUBTRACT],
  levels: NINE_ELEVEN_LEVELS,
  generate: generateNineEleven,
  validate: validateNumber,
  hint: nineElevenHint,
  lures: nineElevenLures,
  challenge: true,
});

export const doublesHalves = defineSkill<DoubleHalfExercise>({
  id: DOUBLES_HALVES,
  name: 'Doubles et moitiés',
  prerequisites: [],
  levels: DOUBLES_HALVES_LEVELS,
  generate: generateDoubleHalf,
  validate: validateNumber,
  hint: doubleHalfHint,
  lures: doubleHalfLures,
  challenge: true,
  facts: doubleHalfFacts,
});

export const timesTen = defineSkill<TimesTenExercise>({
  id: TIMES_TEN,
  name: 'Multiplier par 10 et par 100',
  prerequisites: [WRITE_DIGITS],
  levels: TIMES_TEN_LEVELS,
  generate: generateTimesTen,
  validate: validateNumber,
  hint: timesTenHint,
  lures: timesTenLures,
  challenge: true,
});

export const timesFourEight = defineSkill<DoublingExercise>({
  id: TIMES_FOUR_EIGHT,
  name: 'Multiplier par 4 et par 8 en doublant',
  prerequisites: [DOUBLES_HALVES, PRODUCTS],
  levels: TIMES_FOUR_EIGHT_LEVELS,
  questionSeconds: [12, 15, 15, 20, 20],
  generate: generateDoubling,
  validate: validateNumber,
  hint: doublingHint,
  lures: doublingLures,
  challenge: true,
});

export const multiply = defineSkill<MultiplyExercise>({
  id: MULTIPLY,
  name: 'Multiplier de tête : 9 × 40, 23 × 7',
  prerequisites: [PRODUCTS, TIMES_TEN, ADD],
  levels: MULTIPLY_LEVELS,
  questionSeconds: [12, 12, 15, 20, 20],
  generate: generateMultiply,
  validate: validateNumber,
  hint: multiplyHint,
  lures: multiplyLures,
  challenge: true,
});

export const usualProducts = defineSkill<UsualProductExercise>({
  id: USUAL_PRODUCTS,
  name: 'Multiples de 25, décompositions de 60',
  prerequisites: [PRODUCTS],
  levels: USUAL_PRODUCTS_LEVELS,
  generate: generateUsualProduct,
  validate: validateNumber,
  hint: usualProductHint,
  lures: usualProductLures,
  challenge: true,
  facts: usualProductFacts,
});

export const missingTerm = defineSkill<MissingTermExercise>({
  id: MISSING_TERM,
  name: 'Les additions à trou',
  prerequisites: [SUMS],
  levels: MISSING_TERM_LEVELS,
  generate: generateMissingTerm,
  validate: validateNumber,
  hint: missingTermHint,
  lures: missingTermLures,
  challenge: true,
  facts: missingTermFacts,
});
