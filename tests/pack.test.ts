import { readdirSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { readSongFile } from '../src/engine/files/read';
import { inflate } from '../src/engine/files/zip';
import { sounding, type Sheet } from '../src/engine/score/sheet';
import { fromSlice, SLICES, sliceOf } from '../src/engine/songs/pack';
import { readCatalogue, type Piece } from '../src/engine/songs/pieces';

// The free pieces that come with the app: that each lies where it is looked for,
// may be passed on, and can be read.

const FOLDER = 'borrowed/mutopia';
const ids = readFileSync(`${FOLDER}/list.txt`, 'utf8').trim().split(/\s+/);
const slice = (name: string) => new Uint8Array(readFileSync(`${FOLDER}/${name}`));

let pieces: Map<string, Piece>;
beforeAll(() => {
  const all = readCatalogue(readFileSync('src/content/catalogue.txt', 'utf8'));
  pieces = new Map(all.flatMap((piece) => (piece.id ? [[piece.id, piece]] : [])));
});

async function pagesOf(id: string): Promise<Sheet[]> {
  const data = await fromSlice(slice(sliceOf(id)), id);
  const pickup = pieces.get(id)!.pickup;
  const got = await readSongFile(data!, '', pickup === undefined ? {} : { pickup });
  if (got.kind !== 'songs') throw new Error(`${id} is a ${got.kind}`);
  return got.songs.map(({ sheet }) => sheet);
}

describe('the pieces that come with the app', () => {
  it('lie in forty files, each in the one its number tells, and nothing else does', async () => {
    const files = readdirSync(FOLDER).filter((name) => name.endsWith('.bin'));
    expect(files).toHaveLength(SLICES);
    const found: string[] = [];
    for (const name of files) {
      const all = await inflate(slice(name), 'deflate-raw', name);
      const length = new DataView(all.buffer, all.byteOffset).getUint32(0, true);
      const list = JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + length))) as object;
      for (const id of Object.keys(list)) expect(sliceOf(id), id).toBe(name);
      found.push(...Object.keys(list));
    }
    expect(found.sort()).toEqual([...ids].sort());
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThan(1200);
  });

  it('may all be passed on, and those whose licence asks for it are named', () => {
    const notice = readFileSync(`${FOLDER}/NOTICE`, 'utf8');
    for (const id of ids) {
      const { licence } = pieces.get(id)!.terms;
      expect(licence, id).toMatch(/CC0|public domain|\(CC BY 4\.0\)/i);
      expect(new RegExp(`^${id}  `, 'm').test(notice), id).toBe(/BY 4\.0/.test(licence));
    }
  });

  it('are nothing where a piece is not among them', async () => {
    expect(await fromSlice(slice('00.bin'), '999999')).toBeNull();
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

  it('have a speed of their own where their source names none', async () => {
    const [turkish] = await pagesOf('108');
    expect(turkish!.tempo).toBe(126);
    // One movement after the other, each with its own.
    expect((await pagesOf('1528')).map(({ tempo }) => tempo)).toEqual([72, 104, 60, 126]);
    // And the speed that the page sets after its first rest, not the one the file begins with.
    expect((await pagesOf('1583'))[0]!.tempo).toBe(110);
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
