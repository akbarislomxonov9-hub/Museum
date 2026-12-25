export type PersonCategory =
  | 'Fan va kashfiyot'
  | 'Texnologiya va biznes'
  | 'Markaziy Osiyo'
  | 'Davlat arboblari'
  | 'Falsafa va tarix'
  | 'Adabiyot'
  | "San'at va me'morchilik"
  | 'Musiqa'
  | 'Kino va teatr'
  | 'Sport';

export type LifeStatus = 'historical' | 'living';

export interface PersonItem {
  id: number;
  name: string;
  wikiTitle: string;
  years: string;
  status: LifeStatus;
  category: PersonCategory;
  country: string;
  knownFor: string;
  howFamous: string;
  achievements: string;
  fact: string;
  accent: string;
}

export const CATEGORIES: PersonCategory[] = [
  'Markaziy Osiyo',
  'Fan va kashfiyot',
  'Texnologiya va biznes',
  'Davlat arboblari',
  'Falsafa va tarix',
  'Adabiyot',
  "San'at va me'morchilik",
  'Musiqa',
  'Kino va teatr',
  'Sport',
];

export const SMALL_SCREEN_QUERY =
  '(max-width: 819px), (orientation: portrait) and (max-width: 1100px), (orientation: landscape) and (max-height: 500px)';

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
