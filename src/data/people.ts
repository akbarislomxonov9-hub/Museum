import { PEOPLE_PART_1 } from './peoplePart1';
import { PEOPLE_PART_2 } from './peoplePart2';
import type { PersonItem } from './peopleTypes';

export const PEOPLE: PersonItem[] = [...PEOPLE_PART_1, ...PEOPLE_PART_2];

export * from './peopleTypes';
