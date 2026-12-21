/**
 * The looks the learner can choose from. The colours, typefaces and shapes
 * themselves live in styles/base.css, one block per id; this list only names them.
 */
export interface Look {
  id: string;
  name: string;
  blurb: string;
  scheme: 'dark' | 'light';
  /** Looks of one family share typefaces and shapes and differ in colour. */
  family: 'folio' | 'plain';
}

export const LOOKS: readonly Look[] = [
  {
    id: 'folio',
    name: 'Folio',
    blurb: 'Cream paper, dark ink and gold, set like a printed page.',
    scheme: 'light',
    family: 'folio',
  },
  {
    id: 'nocturne',
    name: 'Nocturne',
    blurb: 'The same page by lamplight: dark, with gold.',
    scheme: 'dark',
    family: 'folio',
  },
  {
    id: 'charcoal',
    name: 'Charcoal',
    blurb: 'Dark grey with a violet accent.',
    scheme: 'dark',
    family: 'plain',
  },
  {
    id: 'ember',
    name: 'Ember',
    blurb: 'Dark and warm, with amber.',
    scheme: 'dark',
    family: 'plain',
  },
  {
    id: 'midnight',
    name: 'Midnight',
    blurb: 'Deep blue with orange.',
    scheme: 'dark',
    family: 'plain',
  },
  {
    id: 'paper',
    name: 'Paper',
    blurb: 'Cream paper with rust, in rounded shapes.',
    scheme: 'light',
    family: 'plain',
  },
  {
    id: 'daylight',
    name: 'Daylight',
    blurb: 'Light grey with violet.',
    scheme: 'light',
    family: 'plain',
  },
];

/** The look the app starts with. index.html names the same one, so the first paint is already in it. */
export const DEFAULT_LOOK = 'folio';

/**
 * Where the choice is repeated so the page can put it on before anything is
 * drawn (index.html reads this key). The practice record holds the choice
 * itself; this copy only spares a flash of the wrong colours while it loads.
 */
export const LOOK_KEY = 'reprise.look';

/** The look with this id, or the default when the id is not one this version knows. */
export function lookOf(id: unknown): Look {
  return LOOKS.find((look) => look.id === id) ?? LOOKS.find((look) => look.id === DEFAULT_LOOK)!;
}
