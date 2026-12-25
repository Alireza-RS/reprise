// What the pages about chords say, where they lead, and how they ask
// Hooktheory. No real answer of that site is in here: these are made up.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asRequest, type Sent } from '../src/app/host';
import { numeral, readNumeral, type Degree } from '../src/engine/music/degrees';
import type { Key, Mode } from '../src/engine/music/scales';
import {
  addressOf,
  LONGEST,
  patternIn,
  plainName,
  readAddress,
} from '../src/features/chords/address';
import { comparable, walkOfSong, type FreePiece } from '../src/features/chords/walks';
import { jobInWords, nameOfKey, patternName, wayHomeInWords } from '../src/features/chords/words';
import { loadSong } from '../src/engine/songs/library';
import { lettersOf, placesOf, whatComesAfter } from '../src/engine/songs/walks';
import { chartOf, readBook } from '../src/engine/charts/book';
import { barsOf, spansOf } from '../src/engine/charts/chart';
import { staysOf, walksOf } from '../src/engine/charts/journey';

const key = (letter: string, alter: -1 | 0 | 1 = 0, mode: Mode = 'major'): Key => ({
  tonic: { letter: letter as 'C', alter },
  mode,
});
const C = key('C');
const Am = key('A', 0, 'minor');
const chord = (text: string, mode: Mode = 'major') => readNumeral(text, mode)!;

describe('what is said about a chord', () => {
  const job = (text: string, inKey = C) => jobInWords(chord(text, inKey.mode), inKey);
  const way = (text: string, inKey = C) => wayHomeInWords(chord(text, inKey.mode), inKey);

  it('names the notes that matter', () => {
    expect(job('I')).toBe('C is home: the chord on which everything in C major comes to rest.');
    expect(job('V')).toBe(
      'It leans on home. It holds B, the note a half step below C, and the ear waits for that half step.',
    );
    expect(job('V', Am)).toContain('It holds G♯, the note a half step below A');
    expect(job('v', Am)).toBe(
      'Away from home, but it does not lean on it: the note a half step below A is not in it.',
    );
    expect(job('vi')).toMatch(/^Close to home\. Two of its three notes are in the home chord/);
    expect(job('II')).toBe(
      'It is borrowed to lean on another chord: its F♯, which is not in C major, lies a half step below G. So it does for G what the fifth chord does for home.',
    );
    expect(job('III')).toContain(
      'its G♯, which is not in C major, lies a half step below A. So it does for Am',
    );
    expect(job('iv')).toBe(
      'It comes from outside the key: A♭ is not in C major. That is what makes it stand out.',
    );
    expect(job('bIII')).toContain('E♭ and B♭ are not in C major');
  });

  it('tells the shortest way home, note by note', () => {
    expect(way('I')).toBe('');
    expect(way('V')).toBe(
      'The shortest way home to C: G can stay, B goes up a half step to C and D goes down a whole step to C or up a whole step to E.',
    );
    expect(way('IV')).toBe(
      'The shortest way home to C: C can stay, F goes down a half step to E and A goes down a whole step to G.',
    );
    expect(way('vi')).toBe(
      'The shortest way home to C: C and E can stay and A goes down a whole step to G.',
    );
    // Nothing stays, and two of the three have a half step to go.
    expect(way('vii°')).toBe(
      'The shortest way home to C: B goes up a half step to C, F goes down a half step to E and D goes down a whole step to C or up a whole step to E.',
    );
    expect(way('V', Am)).toBe(
      'The shortest way home to Am: E can stay, G♯ goes up a half step to A and B goes up a half step to C.',
    );
    // From one side of the octave to the other: B flat to A, and C flat up to C.
    expect(way('bVII', key('B'))).toMatch(/^The shortest way home to B: /);
  });

  it('puts the numbers of a pattern on one line', () => {
    expect(patternName(patternIn('I-V-vi-IV', 'major'), 'major')).toBe('I\u00a0V\u00a0vi\u00a0IV');
    expect(patternName([], 'major')).toBe('');
    expect(nameOfKey(key('B', -1))).toBe('B♭ major');
  });
});

describe('a pattern in an address', () => {
  const names = (pattern: readonly Degree[], mode: Mode) =>
    pattern.map((degree) => numeral(degree, mode)).join(' ');

  it('is written in signs any address can hold, and read again', () => {
    for (const asked of [
      { key: key('E', -1), pattern: patternIn('I-V-vi-IV', 'major') },
      { key: key('F', 1, 'minor'), pattern: patternIn('i-V-#viio-bII', 'minor') },
      { key: C, pattern: patternIn('I+-bVII-iv-viio', 'major') },
      { key: C, pattern: [] },
    ]) {
      const address = addressOf(asked);
      expect(address).toMatch(/^chords\/[A-Za-z0-9%/-]+$/);
      const args = address.split('/').slice(1).map(decodeURIComponent);
      expect(readAddress(args)).toEqual(asked);
    }
    expect(plainName({ letter: 'B', alter: -1 })).toBe('Bb');
  });

  it('may be short, wrong or far too long', () => {
    expect(names(readAddress([]).pattern, 'major')).toBe('I IV V I');
    expect(readAddress(['minor']).key).toEqual(Am);
    expect(names(readAddress(['minor']).pattern, 'minor')).toBe('i VII VI V');
    expect(readAddress(['major', 'I-V', 'H']).key).toEqual(C);
    expect(readAddress(['major', 'I-V', 'Cbb']).key).toEqual(C);
    expect(names(readAddress(['major', 'I-nonsense-V']).pattern, 'major')).toBe('I V');
    expect(readAddress(['major', Array(40).fill('I').join('-')]).pattern).toHaveLength(LONGEST);
  });
});

describe('asking Hooktheory', () => {
  const asked: { url: URL; sent: Sent | undefined; at: number }[] = [];
  let answer: (url: URL, sent?: Sent) => { status: number; body: unknown };
  const isOnline = vi.fn(() => true);

  /** Lets the waits between two questions go by at once. */
  const soon = async <T>(what: Promise<T>): Promise<T> => {
    let isOver = false;
    const done = what.finally(() => (isOver = true));
    done.catch(() => undefined);
    for (let i = 0; !isOver && i < 300; i++) await vi.advanceTimersByTimeAsync(100);
    return done;
  };

  beforeEach(() => {
    asked.length = 0;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] });
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('navigator', {
      get onLine() {
        return isOnline();
      },
    });
    isOnline.mockReturnValue(true);
    vi.resetModules();
    answer = (url) =>
      url.pathname === '/v1/users/auth'
        ? { status: 200, body: { id: 7, username: 'made-up', activkey: 'a pass' } }
        : { status: 200, body: [] };
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  /** A fresh one each time: how long ago the last question was is kept in the module. */
  const load = async () => {
    const host = await import('../src/app/host');
    host.configureHost({
      fetch: async (address: string, sent?: Sent) => {
        const url = new URL(address);
        asked.push({ url, sent, at: performance.now() });
        const { status, body } = answer(url, sent);
        const data = new TextEncoder().encode(
          typeof body === 'string' ? body : JSON.stringify(body),
        );
        return { status, data: data.buffer as ArrayBuffer };
      },
    });
    return import('../src/features/chords/hooktheory');
  };

  it('the name and the password go to it once, and only a pass is kept', async () => {
    const them = await load();
    await soon(them.signIn('made-up', 'not a real one'));
    expect(asked).toHaveLength(1);
    expect(asked[0]!.url.href).toBe('https://api.hooktheory.com/v1/users/auth');
    expect(asked[0]!.sent).toEqual({ json: { username: 'made-up', password: 'not a real one' } });
    expect(asRequest(asked[0]!.sent!)).toEqual({
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"username":"made-up","password":"not a real one"}',
    });
    expect(them.pass.value).toEqual({ name: 'made-up', token: 'a pass' });
    expect(JSON.stringify(them.pass.value)).not.toContain('not a real one');

    await soon(them.songsWith(['1', '5', '6'], 2));
    await soon(them.nextAfter(['4', 'b7', '5/6']));
    const [, songs, next] = asked;
    expect(songs!.url.pathname).toBe('/v1/trends/songs');
    expect(Object.fromEntries(songs!.url.searchParams)).toEqual({ cp: '1,5,6', page: '2' });
    expect(next!.url.pathname).toBe('/v1/trends/nodes');
    expect(Object.fromEntries(next!.url.searchParams)).toEqual({ cp: '4,b7,5/6' });
    for (const one of [songs!, next!])
      expect(asRequest(one.sent!)).toEqual({
        method: 'GET',
        headers: { Authorization: 'Bearer a pass' },
      });
    them.signOut();
    expect(them.pass.value).toBeNull();
  });

  it('never asks more than it allows, however fast one taps', async () => {
    const them = await load();
    await soon(them.signIn('made-up', 'x'));
    await soon(Promise.all(Array.from({ length: 12 }, (_, i) => them.songsWith(['1'], i + 1))));
    expect(asked).toHaveLength(13);
    const times = asked.map((one) => one.at);
    times.slice(1).forEach((at, i) => expect(at - times[i]!).toBeGreaterThanOrEqual(1000));
    // Ten in ten seconds is what an account may do.
    for (const at of times)
      expect(times.filter((t) => t >= at && t < at + 10_000).length).toBeLessThanOrEqual(10);
    expect(asked.slice(1).map((one) => one.url.searchParams.get('page'))).toEqual(
      Array.from({ length: 12 }, (_, i) => String(i + 1)),
    );
  });

  it('says what went wrong, and a pass that has run out is thrown away', async () => {
    const them = await load();
    const why = async (what: Promise<unknown>) => {
      const error = await soon(what).then(
        () => null,
        (e: unknown) => e,
      );
      expect(error).toBeInstanceOf(them.Trouble);
      return (error as InstanceType<typeof them.Trouble>).why;
    };
    // Without a pass nothing is asked at all.
    expect(await why(them.songsWith(['1'], 1))).toBe('expired');
    expect(asked).toHaveLength(0);

    answer = () => ({ status: 401, body: { message: 'no' } });
    expect(await why(them.signIn('made-up', 'wrong'))).toBe('unknown');
    expect(them.pass.value).toBeNull();
    for (const body of [{}, null, { activkey: '' }, { activkey: 7 }]) {
      answer = () => ({ status: 200, body });
      expect(await why(them.signIn('made-up', 'x'))).toBe('unknown');
    }
    answer = () => ({ status: 200, body: '<html>Be right back</html>' });
    expect(await why(them.signIn('made-up', 'x'))).toBe('refused');
    expect(them.pass.value).toBeNull();

    answer = () => ({ status: 200, body: { activkey: 'a pass' } });
    await soon(them.signIn('made-up', 'x'));
    // Too many questions, or a fault over there, are no reason to sign out.
    for (const [status, says] of [
      [429, 'busy'],
      [500, 'refused'],
      [404, 'refused'],
    ] as const) {
      answer = () => ({ status, body: {} });
      expect(await why(them.nextAfter(['1']))).toBe(says);
      expect(them.pass.value).not.toBeNull();
    }
    answer = () => {
      throw new TypeError('Failed to fetch');
    };
    expect(await why(them.nextAfter(['1']))).toBe('refused');
    isOnline.mockReturnValue(false);
    expect(await why(them.nextAfter(['1']))).toBe('offline');
    expect(them.pass.value).not.toBeNull();
    isOnline.mockReturnValue(true);
    answer = () => ({ status: 401, body: {} });
    expect(await why(them.nextAfter(['1']))).toBe('expired');
    expect(them.pass.value).toBeNull();
  });

  it('asks only for patterns it has numbers for, and links to its page about them', async () => {
    const them = await load();
    expect(them.asTheirs(patternIn('I-V-vi-bVII', 'major'))).toEqual(['1', '5', '6', 'b7']);
    expect(them.asTheirs(patternIn('I-I+', 'major'))).toBeNull();
    expect(them.pageFor(['1', '5', '6', '4'])).toBe(
      'https://www.hooktheory.com/trends#node=1.5.6.4&key=C',
    );
  });
});

describe('the songs that are compared', () => {
  const songOf = (id: string, head: string, chords: string, url?: string) =>
    loadSong({
      id,
      title: id,
      abc: `X:1\nT:${id}\nM:4/4\nL:1/4\n${head}\n${chords
        .split(' ')
        .map((name) => `"${name}"C4`)
        .join(' | ')} |]\n`,
      ...(url && { terms: { url, library: 'OpenEWLD', by: '', licence: '' } }),
    } as unknown as Parameters<typeof loadSong>[0]);
  const free = (title: string, mode: Mode, numerals: string) =>
    ({
      title,
      terms: { url: `https://example.org/${title}` },
      walk: { mode, letters: lettersOf(numerals.split(' ').map((n) => chord(n, mode))) },
    }) as unknown as FreePiece;

  it('have two chords at least, and are counted from where they are at home', () => {
    expect(walkOfSong(songOf('one', 'K:C', 'C C C'))).toBeNull();
    const two = walkOfSong(songOf('two', 'K:C', 'C G'))!;
    expect(two.walk).toEqual({ mode: 'major', letters: lettersOf([chord('I'), chord('V')]) });
    expect(two.steps.map(({ symbol, bar }) => [symbol, bar])).toEqual([
      ['C', 1],
      ['G', 2],
    ]);
    // No sharps or flats at the beginning, and yet it begins and ends on A minor.
    const minor = walkOfSong(songOf('minor', 'K:C', 'Am Dm E Am'))!;
    expect(minor.key).toEqual(Am);
    expect(minor.walk.letters).toBe(lettersOf(['i', 'iv', 'V', 'i'].map((n) => chord(n, 'minor'))));
  });

  it('are in the same mode, and one that was added counts once', () => {
    const library = [
      songOf('mine', 'K:G', 'G D G'),
      songOf('added', 'K:C', 'C F C', 'https://example.org/added'),
      songOf('dark', 'K:Am', 'Am E Am'),
      songOf('plain', 'K:C', 'C C'),
    ];
    const pieces = [
      free('added', 'major', 'I IV I'),
      free('other', 'major', 'I V I'),
      free('old', 'minor', 'i V i'),
    ];
    const names = (mode: Mode) => {
      const { own, free: rest } = comparable(library, [], pieces, mode);
      return [own.map(({ song }) => song.id), rest.map(({ title }) => title)];
    };
    expect(names('major')).toEqual([['mine', 'added'], ['other']]);
    expect(names('minor')).toEqual([['dark'], ['old']]);
  });

  it('takes a hit in each of its keys, and no pattern goes on from one key into the next', () => {
    const [entry] = readBook(
      '@7\t1970\tMade Up\tNobody\tC\t4/4\n800\tA verse\tC|F|G|C\n=\tD\n800\t\tD|G|A|D\n=\tA:min\n400\t\tAm|E\n',
    );
    const walks = walksOf(staysOf(spansOf(barsOf(chartOf(entry!)))));
    const hit = { entry: entry!, walks, asks: { id: 'hit-7', chords: [] } };
    const of = (mode: Mode) => comparable([], [hit], [], mode).hits.map(({ walk }) => walk.letters);
    const round = lettersOf(['I', 'IV', 'V', 'I'].map((n) => chord(n)));
    expect(of('major')).toEqual([`${round} ${round}`]);
    expect(of('minor')).toEqual([lettersOf(['i', 'V'].map((n) => chord(n, 'minor')))]);
    // It goes I IV V I twice, and never from I to I.
    const [walk] = comparable([], [hit], [], 'major').hits;
    expect(placesOf(walk!.walk.letters, round)).toHaveLength(2);
    const after = whatComesAfter([walk!.walk], lettersOf([chord('V'), chord('I')]));
    expect(after).toEqual({ songs: 1, ends: 1, next: [] });
  });
});
