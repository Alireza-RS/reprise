// What Wikidata knows of songs: who wrote them, who sings them, what kind of
// song they are, when they came out, and in how many Wikipedias they have a
// page. That last number is a fair measure of how well known a song is.
//
// It is asked in SPARQL, a language in which one describes what is looked for
// with the unknown parts left as `?names`. "P86" is Wikidata's number for
// "composer", "P676" for "lyricist", "P175" for "performer".
//
// Two questions are enough. Who wrote the songs somebody has judged? And what
// else did these people write? Each fact comes back as a line of its own: the
// song, what the line tells of it, and a name.

import { wordsOf } from '../songs/pieces';
import { isSameArtist, isSameTitle } from '../taste/years';
import type { Known } from './model';

/**
 * Wikidata moves its answers to a new machine. The first address is the new
 * one, open since November 2026; the second is switched off in the middle of
 * 2027. Both understand the same questions, as long as these keep to the plain
 * language and name every prefix they use.
 */
export const WIKIDATA = [
  'https://query-next.wikidata.org/sparql',
  'https://query.wikidata.org/sparql',
] as const;
/** What goes along with the address. (As a form, a question may be of any length.) */
export const asked = (question: string) => ({
  headers: { Accept: 'application/sparql-results+json' },
  form: { query: question.replace(/\s+/g, ' ') },
});

/** So many songs, or people, are asked about at a time. */
export const SONGS_AT_ONCE = 25;
export const WRITERS_AT_ONCE = 10;
/** Of each handful of writers, so many of the best-known songs. */
const SONGS_EACH = 250;

export interface CatalogueSong extends Known {
  /** Its number at Wikidata. */
  id: string;
  /** In how many Wikipedias it has a page. */
  fame: number;
  /** Such as "song", "single" or "opera". */
  is: string[];
  /** The numbers of those who wrote it. */
  writerIds: string[];
}

const PREFIXES = [
  ['wd', 'http://www.wikidata.org/entity/'],
  ['wdt', 'http://www.wikidata.org/prop/direct/'],
  ['wikibase', 'http://wikiba.se/ontology#'],
  ['rdfs', 'http://www.w3.org/2000/01/rdf-schema#'],
  ['skos', 'http://www.w3.org/2004/02/skos/core#'],
]
  .map(([name, address]) => `PREFIX ${name}: <${address}>`)
  .join(' ');

/** Names that are the same in every language are kept once, under "mul". */
const ENGLISH = 'FILTER(LANG(?name) = "en" || LANG(?name) = "mul")';
const WRITTEN_BY = 'wdt:P86|wdt:P676';
const nameOf = (what: string) => `?song ${what} ?x . ?x rdfs:label ?name . ${ENGLISH}`;
const FACTS: readonly (readonly [what: string, fact: string])[] = [
  ['title', `?song rdfs:label ?name . ${ENGLISH}`],
  ['writer', nameOf(WRITTEN_BY)],
  ['singer', nameOf('wdt:P175')],
  ['kind', nameOf('wdt:P136')],
  ['is', nameOf('wdt:P31')],
  ['is', nameOf('wdt:P7937')],
  ['date', '?song wdt:P577 ?name .'],
];

/**
 * A question for everything that is known of the songs that `which` describes.
 * They are described anew beside each fact: a machine that began with the fact
 * would have to go through everything that anybody ever sang.
 */
const allOf = (which: string): string =>
  `${PREFIXES} SELECT ?song ?links ?what ?x ?name WHERE { ${FACTS.map(
    ([what, fact]) => `{ ${which} ${fact} BIND("${what}" AS ?what) }`,
  ).join(' UNION ')} }`;

/** Words that a title is written with in small letters, unless it begins or ends with them. */
const SMALL = new Set('a an and as at but by for from in into of on or the to with'.split(' '));

/** The ways in which a catalogue may have spelled a title. It takes them letter by letter. */
export function spellings(title: string): string[] {
  const plain = title.trim().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
  const bare = plain
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const cased = (text: string) => {
    const words = text.split(' ').map((word) => {
      const low = word === word.toUpperCase() ? word.toLowerCase() : word;
      return low.charAt(0).toUpperCase() + low.slice(1);
    });
    const inside = words.map((word, i) =>
      i > 0 && i < words.length - 1 && SMALL.has(word.toLowerCase()) ? word.toLowerCase() : word,
    );
    return [inside.join(' '), words.join(' ')];
  };
  return [...new Set([plain, bare, ...cased(plain), ...cased(bare)])].filter(Boolean);
}

const quoted = (text: string) => `"${text.replace(/[\\"]/g, '\\$&')}"`;

/** Asks for the numbers of all songs with one of these titles. */
export function songsCalled(titles: readonly string[]): string {
  const names = [...new Set(titles.flatMap(spellings))]
    .flatMap((name) => [`${quoted(name)}@en`, `${quoted(name)}@mul`])
    .join(' ');
  const called = (how: string) => `{ VALUES ?asked { ${names} } ?song ${how} ?asked }`;
  return `${PREFIXES} SELECT DISTINCT ?song ?links WHERE {
    { ${called('rdfs:label')} UNION ${called('skos:altLabel')} }
    ?song ${WRITTEN_BY} ?any ; wikibase:sitelinks ?links } ORDER BY DESC(?links) LIMIT 400`;
}

/** Asks for all that is known of songs whose numbers one has. */
export const songsNumbered = (ids: readonly string[]): string =>
  allOf(
    `VALUES ?song { ${ids.map((id) => `wd:${id}`).join(' ')} } ?song wikibase:sitelinks ?links .`,
  );

/**
 * Asks for the best-known songs that these people wrote. `least` is the number of Wikipedias a song
 * has to be in. Films are in there with whoever wrote their music, and as they are better known than
 * any song they would take all the places: so whatever has a director ("P57") is left out.
 */
export const songsBy = (writerIds: readonly string[], least: number): string =>
  allOf(
    `{ SELECT DISTINCT ?song ?links WHERE { VALUES ?by { ${writerIds.map((id) => `wd:${id}`).join(' ')} }
      ?song ${WRITTEN_BY} ?by ; wikibase:sitelinks ?links . FILTER(?links >= ${least})
      OPTIONAL { ?song wdt:P57 ?director } FILTER(!BOUND(?director)) }
      ORDER BY DESC(?links) ?song LIMIT ${SONGS_EACH} }`,
  );

type Line = (name: string) => string;
const numberIn = (address: string) => /Q\d+$/.exec(address)?.[0] ?? '';

/** The lines of an answer. Null when it is no such answer. */
function linesOf(text: string): Line[] | null {
  try {
    // (A stray line break inside a name would make the whole answer unreadable.)
    const lines = JSON.parse(text.replace(/[\u0000-\u001f]/g, ' '))?.results?.bindings;
    if (!Array.isArray(lines)) return null;
    return (lines as Record<string, { value?: unknown } | undefined>[]).map((line) => (name) => {
      const value = line[name]?.value;
      return typeof value === 'string' ? value.trim() : '';
    });
  } catch {
    return null;
  }
}

/** The numbers of the songs in an answer. */
export const numbersIn = (text: string): string[] | null =>
  linesOf(text)?.flatMap((said) => numberIn(said('song')) || []) ?? null;

/** An answer put together into songs. */
export function songsIn(text: string): CatalogueSong[] | null {
  const songs = new Map<string, CatalogueSong>();
  const lines = linesOf(text);
  if (!lines) return null;
  for (const said of lines) {
    const [id, what, name] = [numberIn(said('song')), said('what'), said('name')];
    if (!id || !name) continue;
    const song = songs.get(id) ?? {
      id,
      title: '',
      fame: Number(said('links')) || 0,
      writers: [],
      writerIds: [],
      singers: [],
      kinds: [],
      is: [],
      year: null,
    };
    songs.set(id, song);
    const add = (list: readonly string[]) => (list.includes(name) ? [...list] : [...list, name]);
    if (what === 'title') song.title ||= name;
    else if (what === 'writer') {
      song.writers = add(song.writers);
      const person = numberIn(said('x'));
      if (person && !song.writerIds.includes(person)) song.writerIds.push(person);
    } else if (what === 'singer') song.singers = add(song.singers);
    else if (what === 'kind') song.kinds = add(song.kinds);
    else if (what === 'is') song.is = add(song.is);
    else if (what === 'date') {
      const year = Number(/^\d{4}/.exec(name)?.[0]);
      if (year > 0) song.year = Math.min(year, song.year ?? year);
    }
  }
  return [...songs.values()].filter((song) => song.title);
}

const SONGS = /\b(song|single|hymn|carol|ballad|anthem|spiritual|lullaby|chanson|standard|aria)\b/i;
const MORE_THAN_A_SONG =
  /\b(album|film|opera|operetta|musical(?! work)|symphony|concerto|ballet|suite|oratorio|cantata|soundtrack|series|play|ep)\b/i;

/** Whether it is one song, and no opera, album or film by the same people. */
export const isOneSong = ({ is, singers }: CatalogueSong): boolean =>
  !is.some((one) => MORE_THAN_A_SONG.test(one)) &&
  // (Much is entered only as "musical work". With a singer it is a song.)
  (is.some((one) => SONGS.test(one)) || (is.length > 0 && singers.length > 0));

/**
 * Whether a song may be called one by these people. Of a song by ten writers one may be long dead,
 * and named only because the others borrowed an old tune.
 */
export const isTheirs = ({ writerIds }: CatalogueSong, people: ReadonlySet<string>): boolean =>
  4 * writerIds.filter((id) => people.has(id)).length >= writerIds.length;

/** What the catalogue knows of a song that somebody has judged. */
export interface Origin {
  key: string;
  writers: string[];
  writerIds: string[];
  kinds: string[];
  year: number | null;
  /** Whether the catalogue has the song at all. */
  isFound: boolean;
}

export interface Judged {
  key: string;
  title: string;
  artist: string;
  /** As the sleeve prints them, often by their last names only. */
  writers: readonly string[];
}

const lastOf = (name: string) => wordsOf(name).at(-1) ?? '';

/**
 * Finds a judged song among the answers. Songs of one title are many, so one of
 * the writers on the sleeve has to agree, or the singer where no writer is
 * named. (Song and single often have an entry each: then both count. One that is far less known than
 * the other is a version with new words, and brings in whoever wrote those.)
 */
export function originOf(song: Judged, answers: readonly CatalogueSong[]): Origin {
  const alike = answers.filter(
    (one) =>
      spellings(song.title).some((name) => isSameTitle(name, one.title)) &&
      (song.writers.length > 0
        ? song.writers.some((on) => one.writers.some((name) => lastOf(name) === lastOf(on)))
        : one.singers.some((name) => isSameArtist(name, song.artist))),
  );
  const best = Math.max(...alike.map(({ fame }) => fame));
  const fitting = alike.filter(({ fame }) => 4 * fame >= best);
  const all = <T>(of: (one: CatalogueSong) => readonly T[]) => [...new Set(fitting.flatMap(of))];
  const writers = all((one) => one.writers);
  const years = fitting.flatMap((one) => one.year ?? []);
  return {
    key: song.key,
    writers: [
      ...writers,
      // Whoever is on the sleeve and not in the catalogue is known by the name there.
      ...song.writers.filter((on) => !writers.some((name) => lastOf(name) === lastOf(on))),
    ],
    writerIds: all((one) => one.writerIds),
    kinds: all((one) => one.kinds),
    year: years.length > 0 ? Math.min(...years) : null,
    isFound: fitting.length > 0,
  };
}
