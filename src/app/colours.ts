// A learner's own colours, put on top of a look.
//
// A look names about thirty colours. Seventeen of them can be changed, each
// under a name that says where it is seen. The others follow from those: the
// words on a button turn light or dark to suit the button, a hairline takes
// the colour of the text. Whatever is chosen is then measured in every place
// where it is seen on another colour, and what would be hard to read is told.
//
// Nothing here touches a page. paint.ts reads the looks' own colours from the
// stylesheet and puts the result on the app.

/** The colours of a look by their names in the stylesheet, without the two dashes: paper, card, ink ... */
export type Palette = Readonly<Record<string, string>>;

/** What the learner has changed: for each look, by its id, the colours that are not its own. Six-figure hex. */
export type OwnColours = Readonly<Record<string, Palette>>;

/** One colour that can be changed. */
export interface Paint {
  id: string;
  name: string;
  /** Where it is seen. */
  text: string;
}

export const PAINTS: readonly { name: string; paints: readonly Paint[] }[] = [
  {
    name: 'Page and text',
    paints: [
      { id: 'paper', name: 'The page', text: 'What everything lies on.' },
      { id: 'card', name: 'Panels', text: 'The boxes that lie on the page.' },
      { id: 'ink', name: 'Text', text: 'Words, and the notes on the staff.' },
      { id: 'muted', name: 'Quieter text', text: 'Explanations and small labels.' },
      { id: 'link', name: 'Links', text: 'Words that lead somewhere.' },
    ],
  },
  {
    name: 'Buttons and marks',
    paints: [
      {
        id: 'primary',
        name: 'Main button',
        text: 'The one to press next. The words on it turn light or dark to suit.',
      },
      { id: 'edge', name: 'Outlines', text: 'Around buttons, fields and panels to choose from.' },
      {
        id: 'accent',
        name: 'Accent',
        text: 'What is chosen or measured, and the last word of a title.',
      },
    ],
  },
  {
    name: 'Signs',
    paints: [
      { id: 'good', name: 'Right', text: 'A right answer.' },
      { id: 'bad', name: 'Wrong', text: 'A wrong one.' },
      { id: 'warn', name: 'Take care', text: 'Something to look at.' },
    ],
  },
  {
    name: 'Cards on the home page',
    paints: [
      { id: 'main', name: 'Today', text: 'The card with the Start button.' },
      { id: 'rust', name: 'Songs', text: 'Finding a song, and everything about songs.' },
      { id: 'slate', name: 'Play', text: 'The guitar, the instruments, rhythm.' },
      { id: 'sage', name: 'Sing', text: 'Everything for your voice.' },
      { id: 'moss', name: 'Listen', text: 'Your ear, and what you like.' },
      { id: 'bronze', name: 'Understand', text: 'The lessons.' },
      { id: 'umber', name: 'Your progress', text: 'The week, what has stuck, the map.' },
    ],
  },
  {
    name: 'Piano keys',
    paints: [
      { id: 'key-white', name: 'White keys', text: 'Their letters turn light or dark to suit.' },
      { id: 'key-black', name: 'Black keys', text: 'Best far from the colour of the white ones.' },
    ],
  },
];

const ALL_PAINTS: readonly Paint[] = PAINTS.flatMap((group) => group.paints);

export const paintNamed = (id: string): Paint => ALL_PAINTS.find((paint) => paint.id === id)!;

/** Every colour a look names, those that cannot be changed by themselves included. */
export const COLOUR_NAMES = [
  ...ALL_PAINTS.map((paint) => paint.id),
  ...['soft', 'line', 'accent-ink', 'primary-ink', 'primary-lit', 'em', 'gilt'],
  ...['main-ink', 'main-gilt'],
  ...['tone-ink', 'key-ink', 'key-black-ink', 'key-edge', 'shine', 'shade'],
] as const;

/** The coloured cards of the home page besides the first. They share one colour of text, until one of them needs its own. */
const TONES = ['rust', 'slate', 'sage', 'moss', 'bronze', 'umber'] as const;
/** Right, wrong and take care. */
const SIGNS = ['good', 'bad', 'warn'] as const;
/** Names a learner's colours can add: the text on one of those cards, where the look's would be hard to read. */
export const ADDED_NAMES = TONES.map((tone) => `${tone}-ink`);

// ---- reading, mixing and measuring colours ------------------------------------------

type Channels = readonly [number, number, number, number];

/** Red, green and blue from 0 to 255 and how solid it is from 0 to 1, or null for what is not a plain colour. */
function channelsOf(colour: string): Channels | null {
  const text = colour.trim().toLowerCase();
  if (text === 'transparent') return [0, 0, 0, 0];
  // With a fourth pair of figures for how solid it is, which is how a build shortens rgba().
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(text)?.[1];
  if (hex) {
    const long = (hex.length < 6 ? [...hex].map((c) => c + c).join('') : hex).padEnd(8, 'f');
    const [r, g, b, solid] = [0, 2, 4, 6].map((i) => parseInt(long.slice(i, i + 2), 16));
    return [r!, g!, b!, solid! / 255];
  }
  const parts = /^rgba?\(([^)]*)\)$/
    .exec(text)?.[1]
    ?.split(/[\s,/]+/)
    .filter(Boolean);
  if (!parts || parts.length < 3) return null;
  const alpha = parts[3];
  const out = [
    ...parts.slice(0, 3).map(Number),
    alpha === undefined ? 1 : alpha.endsWith('%') ? parseFloat(alpha) / 100 : Number(alpha),
  ];
  return out.every(Number.isFinite) ? (out as unknown as Channels) : null;
}

const hexOf = (rgb: readonly number[]): string =>
  `#${rgb
    .slice(0, 3)
    .map((value) =>
      Math.round(Math.min(255, Math.max(0, value)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

/** A colour in the one form that is stored, "#1a1208", or null when the text is not a solid colour. */
export function toHex(colour: string): string | null {
  const text = colour.trim();
  const c = channelsOf(/^[0-9a-f]{3}([0-9a-f]{3})?$/i.test(text) ? `#${text}` : text);
  return c && c[3] === 1 ? hexOf(c) : null;
}

/** What is seen of a colour lying on another: itself, unless something shows through it. */
export function lyingOn(colour: string, ground: string): string {
  const [top, below] = [channelsOf(colour), channelsOf(ground)];
  if (!top || !below) return ground;
  return hexOf([0, 1, 2].map((i) => top[i]! * top[3] + below[i]! * (1 - top[3])));
}

/** What the browser makes of color-mix(in srgb, a share, b), for two solid colours. */
export function mixed(a: string, share: number, b: string): string {
  const [ca, cb] = [channelsOf(a)!, channelsOf(b)!];
  return hexOf([0, 1, 2].map((i) => ca[i]! * share + cb[i]! * (1 - share)));
}

/** How much light a screen gives for each of its 256 steps. */
const LIGHT = Array.from({ length: 256 }, (_, step) => {
  const c = step / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const toLight = (step: number) => LIGHT[step]!;
const fromLight = (value: number) =>
  255 * (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055);

/** How light a solid colour is, as WCAG 2 defines it: 0 for black, 1 for white. */
export function luminance(colour: string): number {
  const [r, g, b] = channelsOf(colour)!;
  return 0.2126 * toLight(r) + 0.7152 * toLight(g) + 0.0722 * toLight(b);
}

/** Contrast between two solid colours, from 1 (the same) to 21 (black on white). */
export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

/**
 * A colour as lightness and two hue directions (OKLab, by Björn Ottosson). In
 * these terms equal steps look equally large, and changing only the first
 * leaves the hue as it is.
 */
type Lab = readonly [number, number, number];

function toLab(colour: string): Lab {
  const [r, g, b] = channelsOf(colour)!.map(toLight) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function lightOf([light, a, b]: Lab): number[] {
  const l = (light + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (light - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (light - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** The colour with this lightness and hue. Where a screen has none so strong, the strongest it has. */
function fromLab([light, a, b]: Lab): string {
  const L = Math.min(1, Math.max(0, light));
  for (let strength = 1; ; strength -= 0.05) {
    const rgb = lightOf([L, a * Math.max(0, strength), b * Math.max(0, strength)]);
    if (strength <= 0 || rgb.every((c) => c > -0.0005 && c < 1.0005))
      return hexOf(rgb.map((c) => fromLight(Math.min(1, Math.max(0, c)))));
  }
}

/** Moves a colour the way another one has been moved. */
function movedLike(colour: string, from: string, to: string): string {
  const [c, a, b] = [toLab(colour), toLab(from), toLab(to)];
  return fromLab([c[0] + b[0] - a[0], c[1] + b[1] - a[1], c[2] + b[2] - a[2]]);
}

// ---- what a look comes to with the learner's colours on it ------------------------------

/**
 * Names that go along with another colour when that one is changed. In the
 * plain looks the stylesheet says so itself: the main button is filled with
 * the accent. In Folio and Nocturne it says no such thing, but the gold of a
 * title and of a line belong with the accent there.
 */
export const FOLLOWS: Readonly<Record<'folio' | 'plain', Palette>> = {
  folio: { em: 'accent', gilt: 'accent' },
  plain: { primary: 'accent', gilt: 'accent' },
};

/** How much of the text's colour a hairline and an outline hold, where they have to follow it. */
const LINE_SHARE = 0.13;
const EDGE_SHARE = 0.42;
/** Text of ordinary size is easy to read from here on (WCAG AA); large text and shapes from the second. */
const READABLE = 4.5;
const VISIBLE = 3;
/** An outline may be fainter: the word inside it says that there is a button. This much every look has. */
const OUTLINED = 1.5;
/** The share of its own colour in the quieter text of a coloured card, and in the groove of its bars: as board.css has them. */
export const CARD_SOFT = 0.74;
export const CARD_GROOVE = 0.28;

const seeThrough = (colour: string, share: number) => {
  const [r, g, b] = channelsOf(colour)!;
  return `rgba(${r}, ${g}, ${b}, ${share})`;
};

/** The first of some colours that can be read on a ground, or the best of them. */
function readableOn(ground: string, colours: readonly string[], least = READABLE): string {
  const first = colours.find((colour) => contrast(colour, ground) >= least);
  return first ?? [...colours].sort((a, b) => contrast(b, ground) - contrast(a, ground))[0]!;
}

/**
 * A main button under the pointer: a little nearer to the colour of its words,
 * or, where they could then not be read, a little further from it.
 */
export function litUp(button: string, words: string): string {
  const nearer = mixed(words, 0.14, button);
  if (contrast(words, nearer) >= READABLE) return nearer;
  return mixed(luminance(words) > 0.18 ? '#000000' : '#ffffff', 0.14, button);
}

/** Every colour of a look as it is seen with the learner's own on top: those, the ones that follow from them, and the rest as they were. */
export function dressed(look: Palette, family: 'folio' | 'plain', own: Palette): Palette {
  const all: Record<string, string> = { ...look };
  // (A colour that is the look's own after all is not a change.)
  for (const [name, colour] of Object.entries(own))
    if (toHex(look[name] ?? '') !== colour) all[name] = colour;
  const changed = (...names: string[]) => names.some((name) => all[name] !== look[name]);

  for (const [name, leader] of Object.entries(FOLLOWS[family]))
    if (!changed(name) && changed(leader)) all[name] = all[leader]!;
  if (changed('card')) all.soft = movedLike(look.soft!, look.card!, all.card!);
  if (changed('paper', 'card', 'ink')) {
    all.line = seeThrough(all.ink!, LINE_SHARE);
    if (!('edge' in own)) all.edge = seeThrough(all.ink!, EDGE_SHARE);
  }
  if (changed('key-white', 'key-black'))
    all['key-edge'] = mixed(all['key-black']!, 0.5, all['key-white']!);

  // What is written on a colour is the look's own for as long as that can be read there.
  const written = (ground: string, name: string, into = name) => {
    if (changed(ground) && contrast(all[name]!, all[ground]!) < READABLE)
      all[into] = readableOn(all[ground]!, [look.ink!, look.paper!, '#ffffff', '#000000']);
  };
  written('accent', 'accent-ink');
  written('primary', 'primary-ink');
  if (changed('primary')) all['primary-lit'] = litUp(all.primary!, all['primary-ink']!);
  written('main', 'main-ink');
  for (const tone of TONES) written(tone, 'tone-ink', `${tone}-ink`);
  written('key-white', 'key-ink');
  written('key-black', 'key-black-ink');
  if (changed('main')) {
    const groove = mixed(all['main-ink']!, CARD_GROOVE, all.main!);
    all['main-gilt'] = readableOn(
      groove,
      [look['main-gilt']!, all.accent!, all['main-ink']!],
      VISIBLE,
    );
  }
  return all;
}

// ---- what is hard to read ---------------------------------------------------------------

/** Two colours that are seen one on the other. */
interface Pair {
  /** The colour that would be changed to mend it. */
  paint: string;
  front: string;
  ground: string;
  /** What the looks that come with the app keep to. */
  least: number;
  /** What is wrong when the two are too much alike. */
  says: string;
}

const GROUNDS = [
  ['paper', 'on the page'],
  ['card', 'on a panel'],
  ['soft', 'on a field'],
] as const;

/** Every place where one colour of a look has to be told from another. */
export function pairsOf(all: Palette): Pair[] {
  const c = (name: string) => all[name]!;
  const out: Pair[] = [];
  const add = (paint: string, says: string, front: string, ground: string, least: number) =>
    out.push({ paint, says, front: lyingOn(front, ground), ground, least });
  for (const [ground, where] of GROUNDS) {
    add('ink', `Hard to read ${where}.`, c('ink'), c(ground), 7);
    add('muted', `Hard to read ${where}.`, c('muted'), c(ground), READABLE);
    add('link', `Hard to read ${where}.`, c('link'), c(ground), READABLE);
    if (ground === 'soft') continue;
    add('primary', `Hard to see ${where}.`, c('primary'), c(ground), VISIBLE);
    add('edge', `Hard to see ${where}.`, c('edge'), c(ground), OUTLINED);
    add('accent', `Hard to see ${where}.`, c('accent'), c(ground), VISIBLE);
    // The last word of a title is large type. (In the plain looks it is the text colour itself.)
    if (c('em').toLowerCase() !== 'currentcolor')
      add('accent', `Hard to read in a title ${where}.`, c('em'), c(ground), VISIBLE);
    for (const sign of SIGNS) add(sign, `Hard to read ${where}.`, c(sign), c(ground), READABLE);
  }
  const words = 'The words on it are hard to read.';
  add('accent', words, c('accent-ink'), c('accent'), READABLE);
  add('accent', words, c('accent-ink'), c('gilt'), READABLE);
  add('primary', words, c('primary-ink'), c('primary'), READABLE);
  // An answer that was right or wrong, and the box that says so, have a tint of the sign behind
  // their text. Where the text is as strong as in the app's own looks, the sign is too strong for it.
  const strong = contrast(c('ink'), c('card')) >= 7;
  for (const sign of SIGNS) {
    const tint = mixed(c(sign), 0.22, c('card'));
    if (strong) add(sign, 'Text on a tint of it is hard to read.', c('ink'), tint, READABLE);
    else
      add('ink', 'Hard to read in the box of a right or a wrong answer.', c('ink'), tint, READABLE);
  }
  const inkOf = (tone: string) => all[`${tone}-ink`] ?? c('tone-ink');
  for (const [card, ink, fill] of [
    ['main', c('main-ink'), c('main-gilt')] as const,
    ...TONES.map((tone) => [tone, inkOf(tone), inkOf(tone)] as const),
  ]) {
    const small = mixed(ink, CARD_SOFT, c(card));
    add(card, words, ink, c(card), 7);
    add(card, 'The small words on it are hard to read.', small, c(card), READABLE);
    add(card, 'The bars on it are hard to see.', fill, c(card), VISIBLE);
    add(card, 'The bars on it are hard to see.', fill, mixed(ink, CARD_GROOVE, c(card)), VISIBLE);
  }
  const letter = 'The letter on it is hard to read.';
  add('key-white', letter, c('key-ink'), c('key-white'), READABLE);
  add('key-black', letter, c('key-black-ink'), c('key-black'), READABLE);
  add('key-black', 'Hard to tell from the white keys.', c('key-black'), c('key-white'), 7);
  for (const sign of ['good', 'bad']) {
    const marked = mixed(c(sign), 0.55, c('key-white'));
    add(sign, 'The letter on a key marked with it is hard to read.', c('key-ink'), marked, 4.5);
    // The dot or the cross on a black key is drawn in the colour of the page.
    add(sign, 'The sign on a black key marked with it is hard to see.', c('paper'), c(sign), 3);
  }
  return out;
}

export interface Fault {
  paint: string;
  says: string;
  /** The contrast there is, and the least there should be. */
  is: number;
  least: number;
}

/** Colours of the learner's own may be as faint as the general rule for text and shapes allows. */
const leastFor = (pair: Pick<Pair, 'least'>) => Math.min(pair.least, READABLE);

/** For each colour that is hard to read or to see somewhere: the first such place, the page before anything that lies on it. */
export function faultsIn(all: Palette): Fault[] {
  const found = new Map<string, Fault>();
  for (const { paint, says, front, ground, ...pair } of pairsOf(all)) {
    if (found.has(paint)) continue;
    const least = leastFor(pair);
    const is = contrast(front, ground);
    if (is < least) found.set(paint, { paint, says, is, least });
  }
  return ALL_PAINTS.flatMap((paint) => found.get(paint.id) ?? []);
}

/** The nearest shade of one colour, lighter or darker, with which nothing about it is hard to read. Null when there is none. */
export function mended(
  look: Palette,
  family: 'folio' | 'plain',
  own: Palette,
  paint: string,
): string | null {
  const now = dressed(look, family, own);
  const lab = toLab(lyingOn(now[paint]!, now.paper!));
  const fine = (colour: string) =>
    !faultsIn(dressed(look, family, { ...own, [paint]: colour })).some(
      (fault) => fault.paint === paint,
    );
  for (let step = 0; step <= 1; step += 0.01)
    for (const light of [lab[0] - step, lab[0] + step]) {
      if (light < -0.005 || light > 1.005) continue;
      const colour = fromLab([light, lab[1], lab[2]]);
      if (fine(colour)) return colour;
    }
  return null;
}

/** Whether the page and the panels are so far apart in lightness that no colour of text can be read on both. */
export const areFarApart = ({ paper, card }: Palette): boolean =>
  !['#000000', '#ffffff'].some(
    (text) => contrast(text, paper!) >= READABLE && contrast(text, card!) >= READABLE,
  );

/**
 * Mends every colour that is hard to read. The page and the panels stay as the
 * learner chose them. When only one of the two was chosen, and no text could be
 * read on both, the other goes along with it.
 */
export function allMended(look: Palette, family: 'folio' | 'plain', own: Palette): Palette {
  let out = own;
  if (areFarApart(dressed(look, family, own))) {
    if (!own.card) out = { ...out, card: movedLike(look.card!, look.paper!, own.paper!) };
    else if (!own.paper) out = { ...out, paper: movedLike(look.paper!, look.card!, own.card) };
  }
  // One colour can ask for a change in another that was fine before, so it is gone over again.
  for (let round = 0; round < 4; round += 1)
    for (const { paint } of faultsIn(dressed(look, family, out))) {
      const colour = mended(look, family, out, paint);
      if (colour) out = { ...out, [paint]: colour };
    }
  return out;
}

// ---- what is stored ---------------------------------------------------------------------

/**
 * The learner's colours as they may be stored: names in one order, so that the
 * same choice always reads the same, and only what is a colour. Names this
 * version does not know are kept: a newer one may have put them there.
 */
export function asOwnColours(value: unknown): OwnColours {
  const out: Record<string, Palette> = {};
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return out;
  for (const look of Object.keys(value).sort()) {
    const colours: unknown = (value as Record<string, unknown>)[look];
    if (typeof colours !== 'object' || colours === null) continue;
    const good = Object.entries(colours)
      .filter(([, colour]) => typeof colour === 'string' && /^#[0-9a-f]{6}$/i.test(colour))
      .map(([name, colour]) => [name, (colour as string).toLowerCase()] as const)
      .sort(([a], [b]) => (a < b ? -1 : 1));
    if (good.length > 0) out[look] = Object.fromEntries(good);
  }
  return out;
}

/** The same colours with one of them changed, or given back to the look when there is no new one. */
export function withColour(
  all: OwnColours,
  look: string,
  paint: string,
  colour: string | null,
): OwnColours {
  const { [paint]: _before, ...rest } = all[look] ?? {};
  return asOwnColours({ ...all, [look]: colour === null ? rest : { ...rest, [paint]: colour } });
}
