import { PEOPLE_PART_1 } from './peoplePart1';
import { PEOPLE_PART_2 } from './peoplePart2';
import { PEOPLE_PART_3 } from './peoplePart3';
import { PEOPLE_PART_4 } from './peoplePart4';
import type { PersonItem } from './peopleTypes';

export const PEOPLE: PersonItem[] = [
  ...PEOPLE_PART_1,
  ...PEOPLE_PART_2,
  ...PEOPLE_PART_3,
  ...PEOPLE_PART_4,
];

export * from './peopleTypes';
