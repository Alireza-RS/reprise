import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { askFor, configureHost, NoAnswer } from '../src/app/host';
import { FileTrouble } from '../src/engine/files/filesong';
import { readAbc } from '../src/engine/score/abc';
import { sounding } from '../src/engine/score/sheet';
import type { Piece } from '../src/engine/songs/pieces';
import {
  abcOfSetting,
  fetchFolkTune,
  fetchPiece,
  findFolkTunes,
  findPieces,
  findPrinted,
  museScoreSearch,
  onAButton,
  whyNoPiece,
} from '../src/features/songs/libraries';
import { midiOf } from './helpers/midi';
import { zipOf } from './helpers/zip';

// Asking other sites. No test asks a real one: what a site says is made up
// here, in the form its pages describe, and every tune in it with it.

const bytes = (text: string) => new TextEncoder().encode(text);
const buffer = (data: Uint8Array) => data.slice().buffer;
const midi = (notes: string) => midiOf(readAbc(`X:1\nM:4/4\nL:1/4\nK:C\n${notes}\n`));

/** What each address answers: its bytes, a number for a status without them, or no answer at all. */
let web: Record<string, Uint8Array | number | 'silence'>;
let asked: string[];
const site = (name: string, ends = ['.mid', '-mids.zip']) =>
  ends.map((end) => `https://${name}.example/a/b${end}`);
let count = 0;
/** A piece that no other test has asked for: what has been fetched is kept. */
function pieceAt(...sites: string[][]): Piece {
  count += 1;
  return {
    title: 'A Made-up Piece',
    by: 'N. N.',
    detail: '',
    forWhat: '',
    terms: { library: 'The Library', licence: 'free' },
    sites: sites.map((urls) => urls.map((url) => `${url}?${count}`)),
    worth: 0,
  };
}
const short = () => asked.map((url) => url.replace(/^https:\/\/|\.example|\?\d+$/g, ''));

beforeEach(() => {
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('navigator', { onLine: true });
  web = {};
  asked = [];
  configureHost({
    fetch: async (url) => {
      asked.push(url);
      const answer = web[url.replace(/\?\d+$/, '')] ?? 404;
      if (answer === 'silence') throw new TypeError('Failed to fetch');
      return typeof answer === 'number'
        ? { status: answer, data: buffer(bytes('no')) }
        : { status: 200, data: buffer(answer) };
    },
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('asking another site', () => {
  const why = async (url: string) => {
    try {
      await askFor(url);
      return 'answered';
    } catch (error) {
      return (error as NoAnswer).why;
    }
  };

  it('gives what the site sends, or the reason why there is nothing', async () => {
    Object.assign(web, { 'https://a.example/x': bytes('yes'), 'https://a.example/gone': 410 });
    Object.assign(web, { 'https://a.example/ill': 500, 'https://a.example/mute': 'silence' });
    expect(new TextDecoder().decode(await askFor('https://a.example/x'))).toBe('yes');
    expect(await why('https://a.example/nothing')).toBe('missing');
    expect(await why('https://a.example/gone')).toBe('missing');
    expect(await why('https://a.example/ill')).toBe('refused');
    expect(await why('https://a.example/mute')).toBe('refused');
    vi.stubGlobal('navigator', { onLine: false });
    expect(await why('https://a.example/mute')).toBe('offline');
  });

  it('does not wait for ever', async () => {
    vi.useFakeTimers();
    configureHost({ fetch: () => new Promise(() => {}) });
    let answer = '';
    void why('https://a.example/slow').then((said) => (answer = said));
    await vi.advanceTimersByTimeAsync(19_000);
    expect(answer).toBe('');
    await vi.advanceTimersByTimeAsync(2000);
    expect(answer).toBe('refused');
  });
});

describe('a piece of a free library', () => {
  it('comes with the name and the composer that the list has for it, and is fetched once', async () => {
    const [mid] = site('own');
    web[mid!] = midi('C D E F | G4 |]');
    const piece = pieceAt(site('own'));
    const [first, again] = await Promise.all([fetchPiece(piece), fetchPiece(piece)]);
    expect(first).toBe(again);
    expect(first).toHaveLength(1);
    expect(first[0]!.sheet).toMatchObject({ title: 'A Made-up Piece', composer: 'N. N.' });
    expect(short()).toEqual(['own/a/b.mid']);
  });

  it('may lie there as a zip of its movements, each of them once', async () => {
    const [, zip] = site('own');
    web[zip!] = zipOf({
      'x/b-10.mid': midi('G4 | F4 |]'),
      'x/b-2.mid': midi('C D E F | G4 |]'),
      'x/b-2-letter.mid': midi('C D E F | G4 |]'),
    });
    const songs = await fetchPiece(pieceAt(site('own')));
    expect(short()).toEqual(['own/a/b.mid', 'own/a/b-mids.zip']);
    expect(songs.map((song) => song.sheet.title)).toEqual([
      'A Made-up Piece (1 of 2)',
      'A Made-up Piece (2 of 2)',
    ]);
    // The second comes before the tenth.
    expect(songs.map((song) => sounding(song.sheet).length)).toEqual([5, 2]);
  });

  it('is asked of a site that keeps a copy when its own does not answer', async () => {
    web[site('own')[0]!] = 'silence';
    web[site('copy')[0]!] = 500;
    web[site('third')[1]!] = zipOf({ 'b.mid': midi('C4 |]') });
    const songs = await fetchPiece(pieceAt(site('own'), site('copy'), site('third')));
    expect(songs).toHaveLength(1);
    expect(short()).toEqual(['own/a/b.mid', 'copy/a/b.mid', 'third/a/b.mid', 'third/a/b-mids.zip']);
  });

  it('is asked of the next site when one keeps silent for eight seconds, and of the last for longer', async () => {
    vi.useFakeTimers();
    configureHost({
      fetch: (url) => {
        asked.push(url);
        return new Promise(() => {});
      },
    });
    let end = '';
    void fetchPiece(pieceAt(site('own'), site('copy'))).catch(
      (error: unknown) => (end = (error as NoAnswer).why),
    );
    await vi.advanceTimersByTimeAsync(7900);
    expect(short()).toEqual(['own/a/b.mid']);
    await vi.advanceTimersByTimeAsync(200);
    expect(short()).toEqual(['own/a/b.mid', 'copy/a/b.mid']);
    await vi.advanceTimersByTimeAsync(19_000);
    expect(end).toBe('');
    await vi.advanceTimersByTimeAsync(1100);
    expect(end).toBe('refused');
  });

  it('is not looked for elsewhere when the library itself says that it is gone', async () => {
    web[site('copy')[0]!] = midi('C4 |]');
    await expect(fetchPiece(pieceAt(site('own'), site('copy')))).rejects.toMatchObject({
      why: 'missing',
    });
    expect(short()).toEqual(['own/a/b.mid', 'own/a/b-mids.zip']);
  });

  it('that a copy does not have is not said to be gone: its own site did not answer', async () => {
    web[site('own')[0]!] = 'silence';
    web[site('third')[0]!] = 'silence';
    await expect(
      fetchPiece(pieceAt(site('own'), site('copy'), site('third'))),
    ).rejects.toMatchObject({ why: 'refused' });
    expect(short().at(-1)).toBe('third/a/b.mid');
  });

  it('is asked for again after it could not be had', async () => {
    web[site('own')[0]!] = 'silence';
    const piece = pieceAt(site('own'));
    await expect(fetchPiece(piece)).rejects.toMatchObject({ why: 'refused' });
    web[site('own')[0]!] = midi('C4 |]');
    expect(await fetchPiece(piece)).toHaveLength(1);
  });

  it('is refused when the site sends a page about something else in its place', async () => {
    web[site('own')[0]!] = bytes('<!doctype html><title>Sign in</title>');
    await expect(fetchPiece(pieceAt(site('own')))).rejects.toThrow(FileTrouble);
  });

  it('that cannot be had is spoken of in plain words', () => {
    expect(whyNoPiece(new NoAnswer('offline'), 'Mutopia')).toMatch(/no connection to the internet/);
    expect(whyNoPiece(new NoAnswer('missing'), 'Mutopia')).toMatch(/^Mutopia says that this file/);
    expect(whyNoPiece(new NoAnswer('refused'), 'Mutopia')).toMatch(/^Mutopia did not give/);
    expect(whyNoPiece(new FileTrouble('It is torn.'), 'Mutopia')).toBe('It is torn.');
    expect(whyNoPiece(new Error('x'), 'Mutopia')).toMatch(/went wrong in Reprise/);
  });
});

describe('the list, as it lies in the app', () => {
  it('is unpacked when it is first asked, with no site asked for anything', async () => {
    const { items, isWhole } = await findPieces('clair de lune debussy');
    expect(isWhole).toBe(true);
    expect(items[0]!.title).toMatch(/Clair de Lune/);
    expect(asked).toEqual([]);
  });
});

describe('The Session', () => {
  const SEARCH = 'https://thesession.org/tunes/search?q=made%20up&format=json&perpage=12';
  const json = (value: unknown) => bytes(JSON.stringify(value));

  it('is asked for tunes by name', async () => {
    web[SEARCH] = json({
      tunes: [
        { id: 7, name: 'The Made Up', type: 'reel', url: 'https://elsewhere.example/7' },
        { id: '8', name: 'Made Up Again', type: 'jig' },
        // What is not in the form it is said to have is passed over.
        { id: '../../x', name: 'Not a number', type: 'jig' },
        { id: 9 },
        null,
      ],
    });
    expect(await findFolkTunes('made up')).toEqual([
      { id: '7', name: 'The Made Up', type: 'reel', url: 'https://thesession.org/tunes/7' },
      { id: '8', name: 'Made Up Again', type: 'jig', url: 'https://thesession.org/tunes/8' },
    ]);
    web[SEARCH] = json({ nothing: 'here' });
    expect(await findFolkTunes('made up')).toEqual([]);
    web[SEARCH] = bytes('<html>');
    await expect(findFolkTunes('made up')).rejects.toMatchObject({ why: 'refused' });
  });

  it('has a tune in several ways of playing it, each with its own key', async () => {
    const tune = {
      id: '7',
      name: 'The Made Up',
      type: 'jig',
      url: 'https://thesession.org/tunes/7',
    };
    web['https://thesession.org/tunes/7?format=json'] = json({
      settings: [
        { key: 'Gmajor', abc: '|:GAB AGF|G3 G3:|!\r\n|:BAB def|g3 g3:|' },
        { key: 'Edorian', abc: 'EFG A2 B|e3 e3|' },
        { key: 'Dmajor', abc: '%%% nothing that is a note' },
      ],
    });
    const songs = await fetchFolkTune(tune);
    expect(songs.map(({ sheet }) => [sheet.title, sheet.meter, sheet.key.mode])).toEqual([
      ['The Made Up', { num: 6, den: 8 }, 'major'],
      ['The Made Up', { num: 6, den: 8 }, 'dorian'],
    ]);
    expect(songs[0]!.sheet.bars).toHaveLength(4);
    web['https://thesession.org/tunes/7?format=json'] = json({ settings: [] });
    await expect(fetchFolkTune(tune)).rejects.toThrow(/Nobody has put down the notes/);
  });

  it('writes a new line as a stroke, which is a sign when there is one on each side of a word', () => {
    expect(abcOfSetting(' A  Tune ', 'waltz', 'Aminor', 'A2 !trill!B2!c2 d2|')).toBe(
      'X:1\nT:A Tune\nM:3/4\nL:1/8\nK:Amin\nA2 !trill!B2\nc2 d2|\n',
    );
    expect(abcOfSetting('T', 'something new', 'Bbmajor', 'B')).toMatch(
      /\nM:4\/4\nL:1\/8\nK:Bbmaj\nB\n$/,
    );
  });
});

describe('pages to read from', () => {
  it('are looked for at IMSLP, where a name may have any sign in it', async () => {
    configureHost({
      fetch: async (address) => {
        asked.push(address);
        return {
          status: 200,
          data: buffer(
            bytes(
              JSON.stringify({
                query: { search: [{ title: 'Lieder, Op.7 (Beispiel, Otto)' }, { title: '' }, {}] },
              }),
            ),
          ),
        };
      },
    });
    expect(await findPrinted('otto & co')).toEqual([
      {
        title: 'Lieder, Op.7 (Beispiel, Otto)',
        url: 'https://imslp.org/wiki/Lieder%2C_Op.7_(Beispiel%2C_Otto)',
      },
    ]);
    expect(asked[0]).toMatch(/^https:\/\/imslp\.org\/api\.php\?/);
    expect(asked[0]).toContain('otto%20%26%20co');
  });

  it('and newer songs at MuseScore.com, by its own search', () => {
    expect(museScoreSearch('a & b')).toBe('https://musescore.com/sheetmusic?text=a%20%26%20b');
  });

  it('a button carries a name whole, or its beginning up to the end of a word', () => {
    expect(onAButton('  all caps ')).toBe('all caps');
    // Forty letters are still a name.
    const forty = 'a made up song with a name of forty lets';
    expect(forty).toHaveLength(40);
    expect(onAButton(forty)).toBe(forty);
    expect(onAButton(`${forty}x`)).toBe('a made up song with a name of forty…');
    expect(onAButton('one two three four five six', 12)).toBe('one two…');
    // A single long word has no end to stop at, and a word that ends early leaves too little.
    expect(onAButton('Donaudampfschifffahrtsgesellschaft', 10)).toBe('Donaudampf…');
    expect(onAButton('a Donaudampfschifffahrtsgesellschaft', 10)).toBe('a Donaudam…');
    // A sign of two halves is one letter: it is kept whole or left out, never cut in two.
    const signs = '🎹'.repeat(12);
    expect(Array.from(onAButton(signs, 10))).toEqual([...Array.from('🎹'.repeat(10)), '…']);
    // What is looked for stays all of it.
    expect(museScoreSearch(`${forty}x`)).toContain(encodeURIComponent(`${forty}x`));
  });
});
