// The free libraries that Reprise knows by heart: what they have, where it
// is, and how a piece is found by a few words. The list is made by
// scripts/libraries.mjs. The music is fetched from its library when it is wanted.

import { AS_SUNG } from '../../content/sung';
import type { SongTerms } from './library';
import { readWalk, type Walk } from './walks';

/** A piece of music that can be had for nothing. */
export interface Piece {
  /** The number it has in its library, where it has one. */
  id?: string;
  title: string;
  /** Who wrote it. */
  by: string;
  /** What else tells it apart: the collection it is from, or what it is written for. */
  detail: string;
  /** Who plays in it, in its library's own words. Empty where the library does not say. */
  forWhat: string;
  /** Who wrote the words, where the library names them. */
  words?: string;
  terms: SongTerms;
  /**
   * Where its file is: for each site that keeps it, the addresses to try there. The other sites
   * are only for when the first one does not answer.
   */
  sites: string[][];
  /** For a file that does not say where its first full bar begins: the quarter notes before it. */
  pickup?: number;
  /** Beats a minute at which it is sung on records, where its page names no number. */
  tempo?: number;
  /** How close it is to what a learner at a keyboard can use: 0 for an orchestra, 3 for a keyboard alone. */
  worth: number;
  /** What its chords do, where the list tells it. */
  walk?: Walk;
}

export const LIBRARIES = {
  leadsheets: { name: 'OpenEWLD', holds: 'lead sheets: a tune, its chords and its words' },
  lieder: { name: 'OpenScore Lieder', holds: 'songs for voice and piano' },
  mutopia: { name: 'Mutopia', holds: 'classical music, folk tunes and hymns' },
} as const;

const CC0 = 'free for any use (CC0)';

/** What the short sign of a licence in the list stands for. */
function licenceOf(sign: string): string {
  if (sign === '0') return CC0;
  const [, kind, version] = /^(by|sa)(\d.*)$/.exec(sign) ?? [];
  if (kind === 'by') return `free, with its source named (CC BY ${version})`;
  if (kind === 'sa')
    return `free, with its source named and passed on under the same terms (CC BY-SA ${version})`;
  return 'free for any use (in the public domain)';
}

/** What a piece is written for decides which of two with the same name comes first. */
function worthOf(instrument: string): number {
  const isForKeys = /piano|harpsi|organ|clav|keyboard/i.test(instrument);
  const others = instrument
    .split(/,|&|\band\b/)
    .filter((one) => !/piano|harpsi|organ|clav/i.test(one));
  if (instrument === '' || (isForKeys && others.length === 0))
    return /duet|\b[2-9]\b/i.test(instrument) ? 1 : 3;
  if (/voice|choir|soprano/i.test(instrument)) return 2;
  return /^(classical )?(guitar|lute)$/i.test(instrument) || isForKeys ? 1 : 0;
}

/** Who plays in a piece, as a learner would look for it. */
export type Kind = 'keys' | 'voice' | 'guitar' | 'strings' | 'winds' | 'orchestra';

export const KINDS: readonly { kind: Kind; called: string }[] = [
  { kind: 'keys', called: 'Piano alone' },
  { kind: 'voice', called: 'With singing' },
  { kind: 'guitar', called: 'Guitar or harp' },
  { kind: 'strings', called: 'Strings' },
  { kind: 'winds', called: 'Winds and brass' },
  { kind: 'orchestra', called: 'Orchestra' },
];

/** The words by which libraries name who plays. A horn that is called tenor is no singer. */
const PLAYERS: readonly [Kind, RegExp][] = [
  ['orchestra', /orchestr|ensemble|\bband\b|symphon/i],
  [
    'voice',
    /voice|choir|chorus|satb|vocal|singer|soprano(?! (sax|recorder|cornet))|mezzo|contralto|soprani|tune and chords|baritone(?! (sax|horn))/i,
  ],
  [
    'strings',
    /violin|viola(?! da)|cello|violoncell|double ?bass|contrabass|string|fiddle|gamba|\bviol\b/i,
  ],
  [
    'winds',
    /flute|oboe|clarinet|bassoon|horn|trumpet|trombone|tuba|recorder|sax|piccolo|cornet|fife|whistle|pipe(?! organ)|brass|wind|flageolet|euphonium|shakuhachi/i,
  ],
  [
    'guitar',
    /guitar|\blute|mandolin|banjo|ukulele|vihuela|theorbo|harp(?!si)|koto|shamisen|zither|cittern/i,
  ],
];
const KEYBOARDS =
  /piano|clavier|harpsi|organ|keyboard|cembalo|klavier|celesta|virginal|clavichord|clavecin|spinet|harmonium/i;

/**
 * The kinds a piece belongs to: every family that plays in it. A keyboard counts
 * only where it plays alone: beside a violin it is the violin that is looked for.
 */
export function kindsOf({ forWhat }: Pick<Piece, 'forWhat'>): Kind[] {
  const kinds = PLAYERS.filter(([, words]) => words.test(forWhat)).map(([kind]) => kind);
  return kinds.length === 0 && KEYBOARDS.test(forWhat) ? ['keys'] : kinds;
}

/** An address made of folder names that may hold any sign. */
const path = (text: string) => text.split('/').map(encodeURIComponent).join('/');

const GITHUB = 'https://raw.githubusercontent.com';
/** The library's own site, and two others that keep the same files. */
const MUTOPIA = [
  'https://www.mutopiaproject.org/ftp',
  'https://www.ibiblio.org/mutopia/ftp',
  'https://sca.uwaterloo.ca/Mutopia/ftp',
];

/**
 * Bach wrote his fifth suite for a cello whose highest string is a tone lower. The library has it
 * twice under one name: as it is written for that string, which plays wrong notes, and as it sounds.
 */
const TWICE: ReadonlySet<string> = new Set(['2219']);
/** Where the library names the wrong players: Giuliani's serenade is for a flute and a guitar, not for a violin. */
const PLAYED_BY: ReadonlyMap<string, string> = new Map([['255', 'Flute, Guitar']]);
/** Whether a piece of the list is offered. (The list itself is counted with all its lines.) */
export const isOffered = ({ id, terms }: Piece): boolean =>
  terms.library !== LIBRARIES.mutopia.name || !id || !TWICE.has(id);

/**
 * Reads the list. Every library begins with a line that names it and the state it was in. (The
 * first line of all says when the list was made and the last how much it has: freshlist.ts reads
 * those, and here they are lines of no library.)
 */
export function readCatalogue(text: string): Piece[] {
  const out: Piece[] = [];
  const numbers = new Set<string>();
  let library = '';
  let commit = '';
  for (const line of text.split('\n')) {
    if (line.startsWith('@')) {
      [library, commit] = line.slice(1).split(' ') as [string, string];
      continue;
    }
    if (!line) continue;
    const [title = '', by = '', place = '', ...more] = line.split('\t');
    if (library === 'leadsheets') {
      const name = place.split('/').at(-1)!;
      const [walk = ''] = more;
      out.push({
        title,
        by,
        detail: 'Tune and chords',
        forWhat: 'Tune and chords',
        terms: {
          library: LIBRARIES.leadsheets.name,
          licence: 'free: whoever wrote it died more than seventy years ago',
          url: `https://github.com/00sapo/OpenEWLD/tree/${commit}/dataset/${path(place)}`,
        },
        sites: [[`${GITHUB}/00sapo/OpenEWLD/${commit}/dataset/${path(`${place}/${name}.mxl`)}`]],
        worth: 3,
        ...(walk ? { walk: readWalk(walk) } : {}),
      });
    } else if (library === 'lieder') {
      const [file = '', from = '', number = '', words = ''] = more;
      const id = /\d+/.exec(file)?.[0];
      out.push({
        title,
        by,
        detail: [from && (number ? `no. ${number} of ${from}` : from), 'Voice and piano']
          .filter(Boolean)
          .join('. '),
        forWhat: 'Voice and piano',
        ...(words ? { words } : {}),
        ...(id && AS_SUNG[id] ? { tempo: AS_SUNG[id] } : {}),
        terms: {
          library: LIBRARIES.lieder.name,
          licence: CC0,
          url: `https://musescore.com/openscore-lieder-corpus/scores/${id}`,
        },
        sites: [[`${GITHUB}/OpenScore/Lieder/${commit}/scores/${path(`${place}/${file}`)}`]],
        worth: 2,
      });
    } else if (library === 'mutopia') {
      const [id = '', licence = '', opus = '', named = '', typist = '', pickup = ''] = more;
      const instrument = PLAYED_BY.get(id) ?? named;
      const name = place.split('/').at(-1)!;
      // Now and then two pieces have one number, and one has none. scripts/pieces.py does the same.
      const own = numbers.has(id) ? `${id}b` : id || '0';
      numbers.add(own);
      out.push({
        id: own,
        title,
        by,
        detail: [opus, instrument].filter(Boolean).join('. '),
        forWhat: instrument,
        terms: {
          library: LIBRARIES.mutopia.name,
          licence: licenceOf(licence),
          url: id
            ? `https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=${id}`
            : `${MUTOPIA[0]}/${path(place)}/`,
          ...(typist ? { credit: typist } : {}),
        },
        // One piece is one file. Several movements lie together in a zip, though the sources do not
        // always tell which it will be.
        sites: MUTOPIA.map((site) =>
          (pickup === 'zip' ? ['-mids.zip', '.mid'] : ['.mid', '-mids.zip']).map(
            (end) => `${site}/${path(place)}/${encodeURIComponent(name)}${end}`,
          ),
        ),
        ...(/^[\d.]+$/.test(pickup) ? { pickup: Number(pickup) } : {}),
        worth: worthOf(instrument),
      });
    }
  }
  return out;
}

// ---- finding -----------------------------------------------------------------------

/** Letters that are not made of a plain one and a mark over it. */
const OTHER: Readonly<Record<string, string>> = {
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  ø: 'o',
  ł: 'l',
  đ: 'd',
  ı: 'i',
};
/** The other way of writing a letter with two dots. */
const DOTTED: Readonly<Record<string, string>> = { ä: 'ae', ö: 'oe', ü: 'ue' };

/** A text as plain words: "L’ombre des Arbres" becomes "lombre", "des", "arbres". */
export function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f'’‘`´]/g, '')
    .replace(/[ßæœøłđı]/g, (letter) => OTHER[letter]!)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** The words of a title or a name, with "fuer" beside "fur" where the text has "für". */
function formsOf(text: string): string[] {
  const other = text
    .toLowerCase()
    .normalize('NFC')
    .replace(/[äöü]/g, (letter) => DOTTED[letter]!);
  return [...new Set([...wordsOf(text), ...wordsOf(other)])];
}

/** Whether two words are the same but for one letter that is missing, extra, wrong or changed with its neighbour. */
export function isNear(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let from = 0;
  while (from < a.length && a[from] === b[from]) from += 1;
  let [endA, endB] = [a.length, b.length];
  while (endA > from && endB > from && a[endA - 1] === b[endB - 1]) {
    endA -= 1;
    endB -= 1;
  }
  const [left, right] = [a.slice(from, endA), b.slice(from, endB)];
  if (left.length <= 1 && right.length <= 1) return true;
  return left.length === 2 && right.length === 2 && left[0] === right[1] && left[1] === right[0];
}

/** Words that say little by themselves. They are looked for only when there are no others. */
const SMALL = new Set(
  'a an and by das de der des di die du el en for from in la le les of on the to und von'.split(
    ' ',
  ),
);

/** Kinds of pieces are named in the language of whoever printed them. */
const SAME: readonly string[][] = [
  'minuet menuet menuett minuetto',
  'prelude praeludium preludio preludium vorspiel',
  'waltz valse walzer',
  'march marche marsch marcia',
  'study etude studie estudio',
  'lullaby wiegenlied berceuse',
  'serenade standchen serenata',
  'fugue fuga fuge',
  'sonata sonate',
  'dance danse tanz danza',
  'song lied',
].map((line) => line.split(' '));
const KIN = new Map(SAME.flatMap((group) => group.map((word) => [word, group] as const)));

/** Pieces that people know by another name than the one they are filed under. */
const KNOWN_AS: readonly (readonly [string, string])[] = [
  ['turkish march', 'rondo alla turca'],
  ['twinkle twinkle little star', 'ah vous dirai je maman'],
  ['o come all ye faithful', 'adeste fideles'],
  ['lo how a rose eer blooming', 'es ist ein ros entsprungen'],
  ['londonderry air', 'danny boy'],
  ['four seasons', 'vivaldi op 8'],
];

/** How well one of the words looked for fits one that is there: 0 when not at all. */
function fits(wanted: string, there: string): number {
  if (wanted === there) return 4;
  if (there.startsWith(wanted)) return wanted.length > 2 ? 3 : 1;
  if (KIN.get(wanted)?.includes(there)) return 3;
  if (wanted.length > 3 && there.includes(wanted)) return NEARLY + 0.5;
  if (wanted.length > 4 && isNear(wanted, there)) return NEARLY;
  return 0;
}
/** The word that is there may be another one: "string" for "spring". */
const NEARLY = 0.5;
const best = (wanted: string, there: readonly string[], least: number) => {
  const most = there.reduce((top, word) => Math.max(top, fits(wanted, word)), 0);
  return most >= least ? most : 0;
};

/** Something that can be found, with its words taken apart. */
export interface Searched<T> {
  item: T;
  title: readonly string[];
  /** The title and each of its parts, as lines of plain words: "suite bergamasque clair de lune", "clair de lune". */
  lines: readonly string[];
  by: readonly string[];
  /** Whatever else is known of it. */
  others: readonly string[];
  /** What it is worth beside another that fits as well. */
  worth: number;
}

export const searched = <T extends { title: string; by: string }>(
  item: T,
  others: string,
  worth: number,
): Searched<T> => ({
  item,
  title: formsOf(item.title),
  lines: [item.title, ...item.title.split(/[:()“”"[\]/]|\s[-–—]\s/)].map((part) =>
    wordsOf(part).join(' '),
  ),
  by: formsOf(item.by),
  others: formsOf(others),
  worth,
});

export const searchedPiece = (piece: Piece): Searched<Piece> =>
  searched(piece, `${piece.detail} ${piece.words ?? ''}`, piece.worth);

export interface Found<T> {
  items: T[];
  /** False when nothing had all of the words, and these have all but one. */
  isWhole: boolean;
}

/**
 * What the name of a recording may mean, as lines of plain words. "The Somebodies - Some Song (Remastered)"
 * is Some Song, by the Somebodies: all of it, the same without what stands in brackets, and each of its parts.
 */
function titlesIn(name: string): string[] {
  const plain = name.replace(/\([^()]*\)|\[[^[\]]*\]/g, ' ');
  return [name, plain, ...plain.split(/\s[-–—|]\s|_-_/)]
    .map((part) => wordsOf(part).join(' '))
    .filter((line) => line.length > 2);
}

/** Those that are called exactly so. Where the name says who it is by, his or hers come first. */
export function called<T>(all: readonly Searched<T>[], name: string): T[] {
  const lines = new Set(titlesIn(name));
  const words = new Set(wordsOf(name));
  const shared = (one: Searched<T>) => one.by.filter((word) => words.has(word)).length;
  return all
    .filter((one) => one.lines.some((line) => lines.has(line)))
    .sort((a, b) => shared(b) - shared(a) || b.worth - a.worth)
    .map(({ item }) => item);
}

/** How much is asked of what is found. */
interface Rule {
  /** As many of the words may be missing. */
  missing: 0 | 1;
  /** Whether a word may be one letter off. */
  isLoose: boolean;
}

/** Everything that has the words, as far as the rule asks for them, the best first. */
function having<T>(all: readonly Searched<T>[], typed: readonly string[], rule: Rule): T[] {
  const telling = typed.filter((word) => !SMALL.has(word));
  const wanted = telling.length ? telling : typed;
  if (wanted.length <= rule.missing) return [];
  const least = rule.isLoose ? NEARLY : NEARLY + 0.1;
  const asked = typed.join(' ');
  const rated: { item: T; score: number }[] = [];
  for (const one of all) {
    // "C. Debussy" is Claude Debussy, once the family name is there as well.
    const isNamed = wanted.some((word) =>
      one.by.some((name) => name.length > 2 && fits(word, name) >= 3),
    );
    let missed = 0;
    let score = 2 * one.worth;
    for (const word of wanted) {
      const fit = Math.max(
        3 * best(word, one.title, least),
        2 * best(word, one.by, least),
        best(word, one.others, least),
      );
      const isInitial =
        isNamed && one.by.some((name) => name.length === 1 && word.startsWith(name));
      if (fit === 0 && !isInitial) missed += 1;
      score += fit;
    }
    if (missed !== rule.missing) continue;
    if (one.lines.includes(asked)) score += 12;
    else if (one.lines[0]!.startsWith(asked)) score += 4;
    else if (one.lines[0]!.includes(asked)) score += 2;
    // Of two that fit as well, the one that says less besides.
    rated.push({ item: one.item, score: score - Math.min(3, one.title.length / 6) });
  }
  return rated.sort((a, b) => b.score - a.score).map(({ item }) => item);
}

/**
 * What fits the words best, first. Every word has to fit somewhere. When
 * nothing has them all, a letter may be wrong, and after that one word may be
 * missing.
 */
export function find<T>(all: readonly Searched<T>[], words: string): Found<T> {
  const typed = wordsOf(words);
  const asked = typed.join(' ');
  const items = having(all, typed, { missing: 0, isLoose: false });
  for (const [name, filed] of KNOWN_AS)
    if (asked.length > 3 && (asked.includes(name) || name.startsWith(asked)))
      items.push(
        ...having(all, wordsOf(filed), { missing: 0, isLoose: false }).filter(
          (item) => !items.includes(item),
        ),
      );
  if (items.length === 0) items.push(...having(all, typed, { missing: 0, isLoose: true }));
  if (items.length) return { items, isWhole: true };
  return { items: having(all, typed, { missing: 1, isLoose: true }), isWhole: false };
}
