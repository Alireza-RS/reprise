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

/** The looks the app starts with, for a light and for a dark surrounding. index.html names the same two. */
export const LOOK_FOR = { light: 'folio', dark: 'nocturne' } as const;

/**
 * Where the choice is repeated so the page can put it on before anything is
 * drawn (index.html reads this key): one id, or two when the app follows the
 * device, the light one first. The practice record holds the choice itself;
 * this copy only spares a flash of the wrong colours while it loads.
 */
export const LOOK_KEY = 'reprise.look';

/** The look with this id, or the starting one when the id is not one this version knows. */
export function lookOf(id: unknown): Look {
  return LOOKS.find((look) => look.id === id) ?? LOOKS.find((look) => look.id === LOOK_FOR.light)!;
}

/** A look with this id that suits a light or a dark surrounding, or the starting one for it. */
function lookFor(scheme: Look['scheme'], id: unknown): Look {
  return LOOKS.find((look) => look.id === id && look.scheme === scheme) ?? lookOf(LOOK_FOR[scheme]);
}

export interface LookChoice {
  lookMode: 'follow' | 'light' | 'dark';
  lookLight: string;
  lookDark: string;
}

/** The look to wear, by the learner's choice and by whether the surrounding is dark. */
export function lookToWear(choice: LookChoice, dark: boolean): Look {
  const scheme = choice.lookMode === 'follow' ? (dark ? 'dark' : 'light') : choice.lookMode;
  return lookFor(scheme, scheme === 'dark' ? choice.lookDark : choice.lookLight);
}

/** The choice as it is repeated under LOOK_KEY, and read by index.html. */
export function lookNote(choice: LookChoice): string {
  const [light, dark] = [lookToWear(choice, false).id, lookToWear(choice, true).id];
  return light === dark ? light : `${light} ${dark}`;
}

/** What such a note comes to. A note this version cannot read counts as none. */
export function lookFromNote(note: string | null, dark: boolean): Look {
  const [light = LOOK_FOR.light, other] = (note ?? `${LOOK_FOR.light} ${LOOK_FOR.dark}`).split(' ');
  return other === undefined
    ? lookOf(light)
    : dark
      ? lookFor('dark', other)
      : lookFor('light', light);
}
