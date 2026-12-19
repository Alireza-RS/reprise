/**
 * The looks the learner can choose from. The colours themselves live in
 * styles/base.css, one block per id; this list only names them.
 */
export interface Look {
  id: string;
  name: string;
  blurb: string;
  scheme: 'dark' | 'light';
}

export const LOOKS: readonly Look[] = [
  { id: 'charcoal', name: 'Charcoal', blurb: 'Dark grey with a violet accent.', scheme: 'dark' },
  { id: 'ember', name: 'Ember', blurb: 'Dark and warm, with amber.', scheme: 'dark' },
  { id: 'midnight', name: 'Midnight', blurb: 'Deep blue with orange.', scheme: 'dark' },
  { id: 'paper', name: 'Paper', blurb: 'Cream paper with rust.', scheme: 'light' },
  { id: 'daylight', name: 'Daylight', blurb: 'Light grey with violet.', scheme: 'light' },
];

/** The look the app starts with, and the one base.css applies when none is named. */
export const DEFAULT_LOOK = 'charcoal';

/** The look with this id, or the default when the id is not one this version knows. */
export function lookOf(id: unknown): Look {
  return LOOKS.find((look) => look.id === id) ?? LOOKS.find((look) => look.id === DEFAULT_LOOK)!;
}
