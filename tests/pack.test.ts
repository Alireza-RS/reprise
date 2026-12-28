import { readdirSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { asText, readSongFile } from '../src/engine/files/read';
import { inflate } from '../src/engine/files/zip';
import { orderOf } from '../src/engine/score/repeats';
import { barLength, sounding, type Sheet } from '../src/engine/score/sheet';
import { TICKS_PER_QUARTER as QUARTER } from '../src/engine/score/ticks';
import { playersOfSheet } from '../src/engine/score/who';
import { loadSong } from '../src/engine/songs/library';
import { toKeep, usualPick, wholeOf } from '../src/engine/songs/offer';
import { fromSlice, SLICES, sliceOf } from '../src/engine/songs/pack';
import { readCatalogue, type Piece } from '../src/engine/songs/pieces';
import { hintsOf, namesOfParts } from '../src/features/songs/libraries';
import { asPlayed, knownOf, songAsPlayed } from '../src/features/songs/player';

// The free pieces that come with the app: that each lies where it is looked for,
// may be passed on, and can be read. Those whose makers ask that a changed version
// is shared on the same terms lie in a folder of their own.

const FREE = 'borrowed/mutopia';
const ALIKE = 'borrowed/mutopia-share-alike';
const idsIn = (folder: string) => readFileSync(`${folder}/list.txt`, 'utf8').trim().split(/\s+/);
const slice = (folder: string, name: string) => new Uint8Array(readFileSync(`${folder}/${name}`));
const FOLDERS = [
  { folder: FREE, ids: idsIn(FREE), least: 1200, allowed: /CC0|public domain|\(CC BY 4\.0\)/i },
  { folder: ALIKE, ids: idsIn(ALIKE), least: 700, allowed: /\(CC BY-SA (4\.0|3\.0|2\.5)\)/ },
];
const folderOf = (id: string) => FOLDERS.find(({ ids }) => ids.includes(id))!.folder;

let pieces: Map<string, Piece>;
beforeAll(() => {
  const all = readCatalogue(readFileSync('src/content/catalogue.txt', 'utf8'));
  pieces = new Map(all.flatMap((piece) => (piece.id ? [[piece.id, piece]] : [])));
});

async function songsOf(id: string) {
  const data = await fromSlice(slice(folderOf(id), sliceOf(id)), id);
  const got = await readSongFile(data!, '', hintsOf(pieces.get(id)!));
  if (got.kind !== 'songs') throw new Error(`${id} is a ${got.kind}`);
  return got.songs;
}
const pagesOf = async (id: string): Promise<Sheet[]> =>
  (await songsOf(id)).map(({ sheet }) => sheet);

describe.each(FOLDERS)('the pieces in $folder', ({ folder, ids, least, allowed }) => {
  it('lie in forty files, each in the one its number tells, and nothing else does', async () => {
    const files = readdirSync(folder).filter((name) => name.endsWith('.bin'));
    expect(files).toHaveLength(SLICES);
    const found: string[] = [];
    for (const name of files) {
      const all = await inflate(slice(folder, name), 'deflate-raw', name);
      const length = new DataView(all.buffer, all.byteOffset).getUint32(0, true);
      const list = JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + length))) as object;
      for (const id of Object.keys(list)) expect(sliceOf(id), id).toBe(name);
      found.push(...Object.keys(list));
    }
    expect(found.sort()).toEqual([...ids].sort());
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThan(least);
  });

  it('may all be passed on, and those whose licence asks for it are named', () => {
    const notice = readFileSync(`${folder}/NOTICE`, 'utf8');
    for (const id of ids) {
      const { licence } = pieces.get(id)!.terms;
      expect(licence, id).toMatch(allowed);
      expect(new RegExp(`^${id}  `, 'm').test(notice), id).toBe(/\(CC BY/.test(licence));
      // Each of the shared ones with the version it is shared under.
      const version = /BY-SA ([\d.]+)/.exec(licence)?.[1];
      if (version) expect(notice).toMatch(new RegExp(`^${id}  .*\\(${version}\\)$`, 'm'));
    }
  });

  it('can be read by the app, every one that is tried', async () => {
    // (All of them were read once when they were made. This is one in twelve.)
    for (const id of ids.filter((_, i) => i % 12 === 5)) {
      const pages = await pagesOf(id);
      expect(pages.length, id).toBeGreaterThan(0);
      for (const page of pages) expect(sounding(page).length, id).toBeGreaterThan(5);
    }
  });
});

describe('the pieces that come with the app', () => {
  it('lie in one folder each', () => {
    const [free, alike] = FOLDERS.map(({ ids }) => new Set(ids));
    expect([...free!].filter((id) => alike!.has(id))).toEqual([]);
  });

  it('are nothing where a piece is not among them', async () => {
    expect(await fromSlice(slice(FREE, '00.bin'), '999999')).toBeNull();
    await expect(fromSlice(new Uint8Array([1, 2, 3]), '40')).rejects.toThrow();
  });

  it('are two where two have one number', async () => {
    const [moon, forGuitar] = [await pagesOf('2074'), await pagesOf('2074b')];
    expect([pieces.get('2074')!.title, pieces.get('2074b')!.by]).toEqual([
      'Sonata No. 14 “Moonlight” (1st Movement: Adagio sostenuto)',
      'F. Tarrega',
    ]);
    expect(sounding(moon[0]!).length).not.toBe(sounding(forGuitar[0]!).length);
  });

  it('sing each verse once where the source has them written out, and go back where it only says so', async () => {
    const lasts = ({ bars }: Sheet, order: readonly number[]) =>
      order.reduce((sum, b) => sum + barLength(bars[b]!), 0) / QUARTER;
    // Schubert's little rose on the heath: three verses of sixteen bars.
    const [rose] = await pagesOf('1555');
    expect(lasts(rose!, orderOf(rose!))).toBe(3 * 32);
    const [spring] = await pagesOf('301');
    expect(orderOf(spring!).length).toBeGreaterThanOrEqual(spring!.bars.length);
  });

  it('change their speed where the page has only a word for it', async () => {
    // The storm in Vivaldi's Summer breaks out four times in the slow movement.
    const [, slow] = await pagesOf('336');
    const quick = slow!.bars.flatMap(({ paces = [] }) => paces).filter(({ times }) => times > 2);
    expect(quick).toHaveLength(4);
  });

  it('are the whole of Clair de lune: 72 bars of nine eighths, from the top of the keys to the bottom', async () => {
    const [page, ...others] = await pagesOf('1778');
    expect(others).toEqual([]);
    expect([page!.bars.length, page!.meter.num, page!.meter.den]).toEqual([72, 9, 8]);
    const heights = sounding(page!).map(({ midi }) => midi);
    expect(heights.length).toBeGreaterThan(1300);
    expect([Math.min(...heights), Math.max(...heights)]).toEqual([27, 97]);
    // Five flats, and it begins with F and A flat, an octave apart from their like.
    expect(page!.key).toEqual({ tonic: { letter: 'D', alter: -1 }, mode: 'major' });
    // As many beats a minute as pianists take: the source names no speed.
    expect(page!.tempo).toBe(44);
  });

  it('are played by whom the library names, go back where the page says so, and sound where they should', async () => {
    // The file of this one leaves both guitars to a piano.
    const [duo] = await pagesOf('931');
    expect(new Set(playersOfSheet(duo!))).toEqual(new Set(['guitar']));
    expect(new Set(duo!.voices.map(({ name }) => name))).toEqual(new Set(['Guitar 1', 'Guitar 2']));
    expect([duo!.tempo, duo!.meter.num, duo!.meter.den]).toEqual([48, 3, 8]);
    // (A beginning before the first bar, and 125 bars with every repeat played. A repeat ends within
    // two of them, so these stand there in two parts.)
    expect(duo!.bars).toHaveLength(128);
    // Typed as they are printed, these notes would lie an octave too high for a guitar.
    const [study] = await pagesOf('1641');
    expect(new Set(playersOfSheet(study!))).toEqual(new Set(['guitar']));
    expect(Math.min(...sounding(study!).map(({ midi }) => midi))).toBeLessThan(48);
    // An orchestra has nobody left over for the piano to play, not even the kettledrums.
    const [symphony] = await pagesOf('941');
    expect(symphony!.voices.length).toBeGreaterThan(20);
    expect(playersOfSheet(symphony!)).not.toContain(null);
  });

  it('hold all that their typists wrote, with everybody in step', async () => {
    // LilyPond makes a silent beat of a word that it no longer knows, and nobody complains when a
    // whole bar is missing. So this looks at a few pieces that it had happened to.
    const lines = (page: Sheet) =>
      page.voices.map(({ name }, v) => {
        const mine = sounding(page).filter(({ voice }) => voice === v);
        const heights = mine.map(({ midi }) => midi);
        return {
          name,
          first: mine[0]!.start / QUARTER,
          last: mine.at(-1)!.start / QUARTER,
          span: [Math.min(...heights), Math.max(...heights)],
        };
      });
    // Three movements, each as long as Mozart's.
    expect((await pagesOf('499')).map(({ bars }) => bars.length)).toEqual([251, 149, 361]);
    // The oboes were a bar ahead of everybody else from the middle on.
    const overture = lines((await pagesOf('248'))[1]!);
    const last = Math.max(...overture.map((line) => line.last));
    expect(overture.filter(({ name }) => /ob/i.test(name)).map((line) => line.last)).toContain(
      last,
    );
    // A right hand that had slipped by some octaves.
    const [, right] = lines((await pagesOf('22'))[0]!);
    expect(right!.span).toEqual([54, 81]);
    // A second movement that begins with an upbeat, in the middle of a page.
    const sonatina = (await pagesOf('207'))[0]!;
    expect(sonatina.bars.slice(23, 26).map((bar) => barLength(bar) / QUARTER)).toEqual([4, 1, 2]);
    // A harp begins with little notes. The first bar begins after them, and nobody is late for it.
    const [concerto] = await pagesOf('1026');
    expect(new Set(lines(concerto!).map(({ first }) => first % 1))).toEqual(new Set([0]));
    // Little notes push what follows a hair further on. The bar lines, which stand right, stay.
    const [capricho] = await pagesOf('1951');
    expect(new Set(capricho!.bars.map((bar) => (barLength(bar) / QUARTER) % 1))).toEqual(
      new Set([0]),
    );
  });

  it('have a speed of their own where their source names none', async () => {
    const [turkish] = await pagesOf('108');
    expect(turkish!.tempo).toBe(126);
    // One movement after the other, each with its own.
    expect((await pagesOf('1528')).map(({ tempo }) => tempo)).toEqual([72, 104, 60, 126]);
    // And the speed that the page sets after its first rest, not the one the file begins with.
    expect((await pagesOf('1583'))[0]!.tempo).toBe(110);
  });
});

it('play the same once they are among the songs as when they were found', async () => {
  // In six quarters, with three voices on one guitar, at more than one speed, sung, and with a drum.
  for (const id of ['475', '2086', '299', '1053', '1'])
    for (const song of await songsOf(id)) {
      const { page, others } = toKeep(song, usualPick(song));
      const kept = loadSong({
        ...{ id, title: page.title, source: '', origin: 'mine', abc: asText(page).abc },
        ...(others ? { others: { ...others, abc: asText(others.page).abc } } : {}),
      });
      const [found, added] = [asPlayed(wholeOf(song)), songAsPlayed(knownOf(kept))];
      const keys = ({ events }: typeof found | typeof added) =>
        events.map(({ midi }) => midi).sort();
      expect(keys(added)).toEqual(keys(found));
      expect([...added.players].sort()).toEqual([...found.players].sort());
      // (A speed is written down in whole beats.)
      const long = ({ events }: typeof found | typeof added) => {
        const starts = events.map(({ at }) => at);
        return Math.max(...starts) - Math.min(...starts);
      };
      expect(Math.abs(long(added) / long(found) - 1)).toBeLessThan(0.02);
    }
});

it('names the parts of a piece where its files do, and leaves it at numbers where they do not', async () => {
  const pictures = namesOfParts((await pagesOf('475')).map(({ title }) => title));
  expect(pictures).toHaveLength(16);
  expect(pictures![1]).toBe('Gnomus');
  expect(pictures!.at(-1)).toBe('The Great Gate of Kiev');
  expect(namesOfParts(['Suite V: Allemande', 'Suite V: Gigue'])).toEqual(['Allemande', 'Gigue']);
  expect(namesOfParts(['Sonata No. 14', '02', '03'])).toBeNull();
  expect(namesOfParts(['Symphony', 'Symphony'])).toBeNull();
});
