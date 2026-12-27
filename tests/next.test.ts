// What to hear next, on people, songs and lists that do not exist.

import { describe, expect, it } from 'vitest';
import {
  isOneSong,
  numbersIn,
  isTheirs,
  originOf,
  songsBy,
  songsCalled,
  songsIn,
  spellings,
  type CatalogueSong,
} from '../src/engine/next/catalogue';
import { chooseNext, HOW_MANY } from '../src/engine/next/choose';
import { guess, learn, tryOut, withoutLostRecords, type Told } from '../src/engine/next/model';
import {
  goneQuiet,
  guessColumns,
  keyOf,
  listsFrom,
  tableIn,
  type PlayList,
} from '../src/engine/next/plays';
import { candidatesFrom, keyOfTip, LATER, tally, tipFrom } from '../src/engine/next/tips';
import { dice } from '../src/engine/random';
import { song as judged } from './helpers/listener';

const WRITERS = ['Ada Vale', 'Ben Lamp', 'Cora Quay', 'Dov Ridge', 'Eva Moss', 'Finn Hale'];

/** Ninety-six songs on twenty-four records, six writers, and how likely a song of each is to be liked. */
function listener(seed: number, liking: (writer: number) => number): Told[] {
  const roll = dice(seed);
  return Array.from({ length: 96 }, (_, i) => {
    const writer = Math.floor(roll() * WRITERS.length);
    return {
      key: String(i),
      title: `Song ${i}`,
      writers: [WRITERS[writer]!],
      singers: [`Singer ${Math.floor(roll() * 20)} Someone`],
      kinds: [],
      year: 1950 + Math.floor(roll() * 25),
      isLiked: roll() < liking(writer),
      record: String(Math.floor(i / 4)),
    };
  });
}

const entry = (told: Partial<CatalogueSong> & { title: string }): CatalogueSong => ({
  id: `Q${told.title.length}${told.fame ?? 10}`,
  fame: 10,
  writers: [],
  writerIds: [],
  singers: [],
  kinds: [],
  is: ['song'],
  year: null,
  ...told,
});

describe('how likely a song is to be liked', () => {
  it('is told by the writer for somebody who goes by the writer', () => {
    const told = listener(1, (writer) => (writer < 3 ? 0.9 : 0.15));
    const model = learn(told);
    const by = (writer: string) =>
      guess(model, { title: 'New', writers: [writer], singers: [], kinds: [], year: null });
    expect(by('Ada Vale').chance).toBeGreaterThan(0.75);
    expect(by('Finn Hale').chance).toBeLessThan(0.35);
    // Of a stranger nothing is known: the usual share, and more doubt than of any other.
    expect(by('Nobody Atall').chance).toBeCloseTo(model.usual);
    expect(by('Nobody Atall').doubt).toBeGreaterThan(by('Ada Vale').doubt);
    const trial = tryOut(told)!;
    expect(trial.put.liked / trial.put.of).toBeGreaterThan(0.75);
    expect(trial.luck).toBeLessThan(0.01);
  });

  it('is not made out of nothing', () => {
    // Forty people whose verdicts have nothing to do with the songs: a trial that luck
    // does once in twenty times comes up about as often as that.
    const trials = Array.from({ length: 40 }, (_, i) => tryOut(listener(100 + i, () => 0.55))!);
    expect(trials.filter(({ luck }) => luck < 0.05).length).toBeLessThanOrEqual(5);
    expect(tryOut(listener(1, () => 0.95))).toBeNull();
    // A record of which nothing is liked makes every other song look like a find. It is left
    // out. A single song that is not liked is not.
    const told = listener(1, () => 0.6);
    const lost = told.slice(0, 6).map((one) => ({ ...one, record: 'lost', isLiked: false }));
    const alone = { ...told[0]!, record: 'alone', isLiked: false };
    expect(withoutLostRecords([...told, ...lost, alone])).toEqual([...told, alone]);
  });
});

describe('the five songs', () => {
  const model = learn(listener(1, (writer) => (writer < 4 ? 0.9 : 0.1)));
  const songs = WRITERS.flatMap((writer, w) =>
    [30, 20, 10].map((fame, i) => ({
      ...{ id: `${w}${i}`, title: `${writer} number ${i}`, writers: [writer], fame },
      ...{ singers: [], kinds: [], year: null },
    })),
  );

  it('are the best guesses, one of each writer, and one question', () => {
    const five = chooseNext(model, songs, { seed: 3 });
    expect(five).toHaveLength(HOW_MANY);
    const best = five.filter((one) => !one.isQuestion);
    expect(best.map(({ song }) => song.writers[0]).sort()).toEqual(WRITERS.slice(0, 4));
    // Of each writer the best-known song.
    expect(best.every(({ song }) => song.fame === 30)).toBe(true);
    expect(five.filter((one) => one.isQuestion)).toHaveLength(1);
    // The question stands now here, now there.
    const places = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) =>
      chooseNext(model, songs, { seed }).findIndex((one) => one.isQuestion),
    );
    expect(new Set(places).size).toBeGreaterThan(2);
  });

  it('are none that somebody has judged, has on a list, or was given before', () => {
    const now = 1e12;
    const all = ['Blue Lamp', 'Night Bus', 'Slow Hands', 'Harbour', 'Tin Roof'].map((title, i) =>
      entry({ title, fame: 20 - i, singers: ['Ann'] }),
    );
    const tip = tipFrom(
      { song: all[1]!, isQuestion: false, chance: 0.6, doubt: 0.1, ties: [] },
      model,
      { round: 1, place: 0 },
    );
    const free = (tips: (typeof tip)[]) =>
      candidatesFrom([...all, entry({ title: 'The Slow Hands', fame: 3 })], {
        titles: ['Blue lamp (from the film Harbour)'],
        tips,
        now,
        isLessKnown: false,
      }).candidates.map(({ title }) => title);
    expect(free([tip])).toEqual(['Slow Hands', 'Harbour', 'Tin Roof']);
    // What was set aside comes back after a while.
    expect(free([{ ...tip, laterAt: now - 1000 }])).not.toContain('Night Bus');
    expect(free([{ ...tip, laterAt: now - LATER - 1 }])).toContain('Night Bus');
    expect(tally([tip], [judged({ key: keyOfTip(all[1]!), isLiked: true })]).best).toEqual({
      ...{ liked: 1, of: 1 },
    });
  });
});

describe('what the catalogue answers', () => {
  const line = (id: number, links: number, what: string, name: string, x = '') => ({
    song: { type: 'uri', value: `http://www.wikidata.org/entity/Q${id}` },
    links: { value: String(links) },
    what: { value: what },
    name: { value: name },
    ...(x ? { x: { value: `http://www.wikidata.org/entity/${x}` } } : {}),
  });
  const answer = JSON.stringify({
    results: {
      bindings: [
        line(1, 12, 'title', 'Blue Lamp'),
        line(1, 12, 'writer', 'Ada Vale', 'Q70'),
        line(1, 12, 'is', 'song'),
        line(1, 12, 'date', '1964-03-01T00:00:00Z'),
        line(1, 12, 'date', '1961-01-01T00:00:00Z'),
        line(2, 30, 'title', 'Blue Lamp'),
        line(2, 30, 'writer', 'Dov Ridge', 'Q71'),
        line(2, 30, 'is', 'musical'),
        line(3, 4, 'writer', 'Nobody', 'Q72'),
      ],
    },
  });

  it('is put together song by song', () => {
    expect(numbersIn(answer)).toContain('Q3');
    const songs = songsIn(answer)!;
    expect(songs).toHaveLength(2);
    expect(songs[0]).toMatchObject({ id: 'Q1', fame: 12, writerIds: ['Q70'], year: 1961 });
    expect(songs.map(isOneSong)).toEqual([true, false]);
    for (const broken of ['', '<html>', '{}', '{"results":{"bindings":7}}'])
      expect(songsIn(broken)).toBeNull();
  });

  it('names the writers whose last names the sleeve prints', () => {
    const about = { key: '1A1', title: 'BLUE LAMP', artist: 'The Harbour Strings' };
    const found = originOf({ ...about, writers: ['Vale', 'Quay'] }, songsIn(answer)!);
    expect(found).toMatchObject({ writers: ['Ada Vale', 'Quay'], year: 1961, isFound: true });
    // Another song of that name is another song.
    expect(originOf({ ...about, writers: ['Moss'] }, songsIn(answer)!)).toMatchObject({
      ...{ writers: ['Moss'], writerIds: [], isFound: false },
    });
  });

  it('brings no strangers in', () => {
    // Somebody put new words to the tune, and somebody else a line of it into a song of their own.
    const by = (fame: number, ...writers: string[]) =>
      entry({ title: 'Blue Lamp', fame, writers, writerIds: writers.map((name) => name) });
    const about = { key: '1A1', title: 'Blue Lamp', artist: '', writers: ['Vale'] };
    const all = [by(20, 'Ada Vale', 'Ben Quay'), by(6, 'Ada Vale'), by(2, 'Ada Vale', 'Cy Moss')];
    expect(originOf(about, all).writers).toEqual(['Ada Vale', 'Ben Quay']);
    const them = new Set(['Ada Vale']);
    expect(isTheirs(all[0]!, them)).toBe(true);
    expect(isTheirs(by(30, 'Ada Vale', 'B', 'C', 'D', 'E'), them)).toBe(false);
  });

  it('is asked for in the ways a title may be spelled', () => {
    expect(spellings('The lamp and the "sea" (Harbour)')).toContain('The Lamp and the "sea"');
    expect(songsCalled(['The "sea"'])).toContain('"The \\"sea\\""@en');
    expect(songsBy(['Q70', 'Q71'], 2)).toContain('VALUES ?by { wd:Q70 wd:Q71 }');
  });
});

describe('lists of what is played most', () => {
  const read = (text: string) => {
    const table = tableIn(text)!;
    const [list] = listsFrom(table, guessColumns(table), { span: 'ever', now: 0 });
    return list!.songs.map(({ title, artist }) => `${title} / ${artist}`);
  };

  it('come typed, copied off a page, or as a table', () => {
    const three = ['Slow Hands / Ann Lamp', 'Night Bus / Ann Lamp', 'Harbour / Dov'];
    for (const text of [
      'Slow Hands - Ann Lamp\nNight Bus - Ann Lamp\nHarbour – Dov',
      '1. Slow Hands by Ann Lamp\n2. Night Bus by Ann Lamp\n3. Harbour by Dov',
      // The singer first: singers come again, titles do not.
      'Ann Lamp - Slow Hands\nAnn Lamp - Night Bus - Remastered 2011\nDov - Harbour',
      '1\nSlow Hands\nAnn Lamp\nThe Album\n3:45\n2\nNight Bus\nE\nAnn Lamp\n4:01\n3\nHarbour\nDov\n2:59',
      'Track,Artist,Plays\r\n"Slow Hands",Ann Lamp,9\r\nNight Bus,"Ann Lamp",7\r\nHarbour,Dov,7',
      'Artist;Title\nAnn Lamp;Slow Hands\nAnn Lamp;Night Bus\nDov;Harbour',
      JSON.stringify({
        items: three.map((one) => {
          const [name, by] = one.split(' / ');
          return { track: { name, artists: [{ name: by }] }, ms: 3 };
        }),
      }),
    ])
      expect(read(text), text).toEqual(three);
    expect(read('Slow Hands\nDown by the River')).toEqual([
      'Slow Hands / ',
      'Down by the River / ',
    ]);
    expect(read('Down by the River by Dov\nHarbour by Ann')[0]).toBe('Down by the River / Dov');
    expect(read('1\n1999\nDov\n3:45\n2\nHarbour\nAnn\n4:01')[0]).toBe('1999 / Dov');
    expect(tableIn(' \n ')).toBeNull();
    expect(tableIn('{"a": 1')).toBeNull();
  });

  it('are the same songs under other spellings', () => {
    const one = keyOf({ title: 'Slow Hands (Live)', artist: 'Ann Lamp feat. Dov' });
    expect(keyOf({ title: 'slow hands - 2011 Remaster', artist: 'Ann Lamp, Dov' })).toBe(one);
    expect(keyOf({ title: 'Slow Hands', artist: 'Dov' })).not.toBe(one);
  });

  it('are made of a history in which every line is one time', () => {
    const table = tableIn(
      `ts,master_metadata_track_name,artist_name\n${[
        ...Array<string>(5).fill('2024-05-01T10:00:00Z,Slow Hands,Ann Lamp'),
        ...Array<string>(3).fill('2026-11-30 21:15:00,Night Bus,Ann Lamp'),
      ].join('\n')}`,
    )!;
    const lists = listsFrom(table, guessColumns(table), { span: 'ever', now: 5 });
    expect(lists.map(({ span, songs }) => [span, songs.map(({ title }) => title)])).toEqual([
      ['ever', ['Slow Hands', 'Night Bus']],
      ['2026-11', ['Night Bus']],
    ]);
    expect(goneQuiet(lists)!.map(({ title, place }) => [title, place])).toEqual([
      ['Slow Hands', 1],
    ]);
  });

  it('show which songs have gone quiet', () => {
    const list = (span: string, ...titles: string[]): PlayList => ({
      span,
      songs: titles.map((title) => ({ title, artist: 'Ann' })),
      keptAt: 0,
    });
    const ever = list('ever', 'A one', 'B two', 'C three', 'D four');
    const old = list('2024', 'D four', 'E five');
    const year = list('2026', 'B two');
    const month = list('2026-12', 'A one');
    const quiet = goneQuiet([ever, old, year, month])!;
    // D stood first in 2024, whatever its place among all.
    expect(quiet.map(({ title, place, span }) => [title, place, span])).toEqual([
      ['D four', 1, '2024'],
      ['E five', 2, '2024'],
      ['C three', 3, 'ever'],
    ]);
    // One list alone says nothing, nor do two of the same time.
    expect(goneQuiet([ever])).toBeNull();
    expect(goneQuiet([month])).toBeNull();
    expect(goneQuiet([])).toBeNull();
    // A year that was over before the latest month says what was, not what is.
    expect(goneQuiet([old, month])!.map(({ title }) => title)).toEqual(['D four', 'E five']);
  });
});
