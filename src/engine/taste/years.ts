// The year in which a song first came out, as MusicBrainz knows it: a catalogue
// of recordings that volunteers keep. It is asked for a title and a singer, and
// answers with recordings, some of them of other songs or by other people. Among
// those that fit, the earliest year counts.

import { isNear, wordsOf } from '../songs/pieces';

/** What is kept of an answer. A year of null says that nothing in it fitted. */
export interface SongYear {
  key: string;
  year: number | null;
  askedAt: number;
}

const SITE = 'https://musicbrainz.org/ws/2/recording';

/** "Blue Lamp (from the film Harbour)" is about "Blue Lamp". */
const outsideBrackets = (text: string) =>
  text.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').trim() || text.trim();
const quoted = (text: string) => `"${text.replace(/["\\]/g, ' ').replace(/\s+/g, ' ').trim()}"`;
/** Inside quotes no word is taken for a command. */
const anyOf = (text: string) => `(${text.split(/\s+/).filter(Boolean).map(quoted).join(' ')})`;

/** Two addresses to ask. The first wants the words as they stand, the second any of them: somebody may have written the title in another way. */
export function yearQuestions(title: string, artist: string): string[] {
  const [name, by] = [outsideBrackets(title), outsideBrackets(artist)];
  return [
    { query: `recording:${quoted(name)} AND artist:${quoted(by)}`, limit: 50 },
    { query: `recording:${anyOf(name)} AND artist:${anyOf(by)}`, limit: 25 },
  ].map(({ query, limit }) => `${SITE}?query=${encodeURIComponent(query)}&limit=${limit}&fmt=json`);
}

/** Words that come and go between one sleeve and the next. */
const LOOSE = new Set('a an and the of his her with orchestra chorus choir medley'.split(' '));
const telling = (text: string): string[] => {
  const words = wordsOf(text.replace(/&/g, ' and '));
  const kept = words.filter((word) => !LOOSE.has(word));
  return kept.length > 0 ? kept : words;
};
const isIn = (word: string, words: readonly string[]) =>
  words.some((other) => other === word || (word.length > 3 && isNear(word, other)));

/** The words by which a title is known. */
export const titleWords = (title: string): readonly string[] => telling(outsideBrackets(title));

/** The same song: no telling word of either title is missing from the other. */
export const areSameWords = (one: readonly string[], two: readonly string[]): boolean =>
  one.every((word) => isIn(word, two)) && two.every((word) => isIn(word, one));

export const isSameTitle = (a: string, b: string): boolean =>
  areSameWords(titleWords(a), titleWords(b));

/** The same singer: the shorter name lies in the longer one. Sleeves and catalogues name bands and partners differently. */
export function isSameArtist(a: string, b: string): boolean {
  const [short, long] = [telling(a), telling(b)].sort((x, y) => x.length - y.length) as [
    string[],
    string[],
  ];
  return short.length > 0 && short.every((word) => isIn(word, long));
}

const listIn = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.filter((one) => one !== null && typeof one === 'object') : [];
const textIn = (value: unknown) => (typeof value === 'string' ? value : '');

/** The earliest year among the recordings of this song by this singer. Null when none of them fits. */
export function yearIn(answer: unknown, title: string, artist: string): number | null {
  const recordings = listIn((answer as { recordings?: unknown } | null)?.recordings);
  const years = recordings.flatMap((one) => {
    const by = listIn(one['artist-credit'])
      .map((credit) => `${textIn(credit.name)}${textIn(credit.joinphrase) || ' '}`)
      .join('');
    const year = Number(/^\d{4}/.exec(textIn(one['first-release-date']))?.[0]);
    // Before 1890 no record was on sale. A mistyped date is no date.
    const fits = year >= 1890 && isSameTitle(title, textIn(one.title)) && isSameArtist(artist, by);
    return fits ? [year] : [];
  });
  return years.length > 0 ? Math.min(...years) : null;
}
