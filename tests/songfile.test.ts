import { describe, expect, it } from 'vitest';
import {
  FileTrouble,
  fitMeters,
  gap,
  groupTuplets,
  inOrder,
  likelyTune,
  partnersOf,
  songOf,
  withMarks,
  type FileSong,
} from '../src/engine/files/filesong';
import { asText, readSongFile, titleFromName } from '../src/engine/files/read';
import {
  XmlError,
  child,
  childrenOf,
  decodeText,
  numberAt,
  parseXml,
  textAt,
} from '../src/engine/files/xml';
import { ZipError, isZip, openZip } from '../src/engine/files/zip';
import { readAbc } from '../src/engine/score/abc';
import { HAIR, TICKS_PER_QUARTER as Q } from '../src/engine/score/score';
import { eventTicks, sounding, type Sheet, type SheetEvent } from '../src/engine/score/sheet';
import { PACK_FORMAT } from '../src/engine/songs/library';
import { midiOf } from './helpers/midi';
import { museScoreOf } from './helpers/musescore';
import { musicXmlOf } from './helpers/musicxml';
import { madeUpSheet } from './helpers/sheets';
import { zipOf } from './helpers/zip';

const bytes = (text: string) => new TextEncoder().encode(text);
const TUNE = 'X:1\nT:A little tune\nM:4/4\nL:1/4\nK:G\n"G"G A B c | "D7"d4 |]\n';

describe('a zip file', () => {
  const files = { 'one.txt': 'first', 'folder/two.txt': 'second '.repeat(200) };

  it('gives back every file in it, packed or not', async () => {
    for (const how of ['packed', 'stored', 'extras'] as const) {
      const data = zipOf(files, how);
      expect(isZip(data)).toBe(true);
      const zip = openZip(data);
      expect(zip.names).toEqual(['one.txt', 'folder/two.txt']);
      for (const [name, text] of Object.entries(files))
        expect(decodeText(await zip.take(name))).toBe(text);
    }
  });

  it('is read when a remark follows its end, and when it is part of something larger', async () => {
    const data = zipOf(files);
    const more = new Uint8Array(data.length + 40);
    more.set(data);
    more.set(bytes('a remark that somebody has put behind it'), data.length);
    expect(decodeText(await openZip(more).take('one.txt'))).toBe('first');
    const inside = new Uint8Array(data.length + 10);
    inside.set(data, 10);
    expect(decodeText(await openZip(inside.subarray(10)).take('one.txt'))).toBe('first');
  });

  it('says so when it is damaged, and never takes out more than a page of music can be', async () => {
    const data = zipOf(files);
    expect(() => openZip(data.subarray(0, 60))).toThrow(ZipError);
    await expect(openZip(data).take('three.txt')).rejects.toThrow(ZipError);
    const broken = data.slice();
    broken.fill(255, 45, 60);
    await expect(
      Promise.all(Object.keys(files).map((name) => openZip(broken).take(name))),
    ).rejects.toThrow(ZipError);
    const huge = zipOf({ big: new Uint8Array(65 * 1024 * 1024) });
    await expect(openZip(huge).take('big')).rejects.toThrow('too large');
    // One that lies about how large its contents are is stopped on the way.
    const view = new DataView(huge.buffer);
    const list = huge.length - 22 - 46 - 3;
    expect(view.getUint32(list, true)).toBe(0x02014b50);
    view.setUint32(list + 24, 10, true);
    await expect(openZip(huge).take('big')).rejects.toThrow('too large');
  });
});

describe('XML', () => {
  it('is read with its attributes, letters by number, comments and raw text', () => {
    const root = parseXml(`<?xml version="1.0"?>
      <!DOCTYPE song [ <!ENTITY x "a>b"> ]>
      <song name="Fr&#232;re &amp; &quot;Jacques&quot;" kind='it&apos;s > that'><!-- <not> this -->
        <line n="1">Dor<b>mez</b>-vous</line><empty/><line><![CDATA[<raw> & plain]]></line>
      </song>`);
    expect(root.name).toBe('song');
    expect(root.attrs).toEqual({ name: 'Frère & "Jacques"', kind: "it's > that" });
    expect(childrenOf(root, 'line').map((l) => l.text)).toEqual(['Dor-vous', '<raw> & plain']);
    expect(child(child(root, 'line'), 'b')).toMatchObject({ text: 'mez', at: 3 });
    expect(textAt(root, 'line', 'b')).toBe('mez');
    expect(textAt(root, 'nothing', 'here')).toBe('');
    expect(numberAt(parseXml('<a><b> 4.5 </b><c>x</c></a>'), 'b')).toBe(4.5);
    expect(numberAt(parseXml('<a><b> 4.5 </b><c>x</c></a>'), 'c')).toBeUndefined();
  });

  it('says where a damaged file breaks off', () => {
    for (const bad of [
      '',
      'words',
      '<a><b></a>',
      '<a><b></a></b>',
      '<a>',
      '<a',
      '<a x="1',
      '</a>',
      '<a><!-- x',
      '< a>',
    ])
      expect(() => parseXml(bad), bad).toThrow(XmlError);
  });

  it('is read in whatever letters it was saved', () => {
    const text = '<?xml version="1.0" encoding="ENC"?><a>Für Elise, ноты</a>';
    const utf16 = (little: boolean, mark: boolean) => {
      const all = `${mark ? '\ufeff' : ''}${text.replace('ENC', 'UTF-16')}`;
      const out = new DataView(new ArrayBuffer(all.length * 2));
      [...all].forEach((c, i) => out.setUint16(i * 2, c.charCodeAt(0), little));
      return new Uint8Array(out.buffer);
    };
    for (const data of [
      bytes(text.replace('ENC', 'UTF-8')),
      bytes(`\ufeff${text}`),
      utf16(true, true),
      utf16(false, true),
      utf16(true, false),
      utf16(false, false),
    ])
      expect(parseXml(decodeText(data)).text).toBe('Für Elise, ноты');
    const old = Uint8Array.from('<?xml version="1.0" encoding="ISO-8859-1"?><a>Für</a>', (c) =>
      c.charCodeAt(0),
    );
    expect(parseXml(decodeText(old)).text).toBe('Für');
    // A mark at the beginning is no letter, and an empty line there says nothing.
    expect(decodeText(bytes('\ufeffX:1'))).toBe('X:1');
    expect(decodeText(bytes('\n<a>Für</a>'))).toBe('\n<a>Für</a>');
    // Says it is one thing and is another.
    const lies = Uint8Array.from('<?xml version="1.0" encoding="UTF-8"?><a>Für</a>', (c) =>
      c.charCodeAt(0),
    );
    expect(parseXml(decodeText(lies)).text).toBe('Für');
  });
});

// ---- from a file to a song ---------------------------------------------------------

const sheetOf = (abc: string): Sheet => readAbc(`X:1\nM:4/4\nL:1/4\n${abc}`);
const fileOf = (sheet: Sheet, more: Partial<FileSong> = {}): FileSong => ({
  sheet,
  parts: sheet.voices.map((v, i) => ({ name: v.name, voices: [i] })),
  marks: [],
  tune: 0,
  remarks: [],
  ...more,
});
const shapes = (events: readonly SheetEvent[]) =>
  events.map(
    (e) =>
      `${e.pitches.length ? e.pitches.map((p) => p.letter + (p.tie ? '~' : '')).join('') : e.unseen ? 'x' : 'z'}${eventTicks(e) / Q}${e.chord ? `"${e.chord}"` : ''}${e.signs ?? ''}`,
  );

describe('the voices of a file', () => {
  it('fill up the places where nothing is said', () => {
    const c = {
      pitches: [{ letter: 'C', alter: 0, octave: 4 }],
      shape: { base: 4, dots: 0 },
    } as const;
    expect(
      shapes(
        inOrder([
          { at: 2 * Q, event: c },
          { at: Q / 2, event: c },
        ]),
      ),
    ).toEqual(['x0.5', 'C1', 'x0.5', 'C1']);
    // Two things at once in one voice: the first one stays.
    expect(
      shapes(
        inOrder([
          { at: 0, event: c },
          { at: Q / 2, event: c },
        ]),
      ),
    ).toEqual(['C1']);
    // A gap that only a triplet can fill is one.
    const third = gap((2 * Q) / 3);
    expect(third).toHaveLength(1);
    expect(third[0]!.tuplet).toEqual({ n: 3, of: 2 });
    // So is one that runs of five, seven or nine leave.
    for (const [n, of] of [
      [5, 4],
      [7, 4],
      [9, 8],
    ] as const)
      for (let i = 1; i < n; i += 1) {
        const time = ((Q / 4) * of * i) / n;
        const sum = gap(time).reduce((all, event) => all + eventTicks(event), 0);
        expect(Math.abs(sum - time), `${i} of ${n}`).toBeLessThanOrEqual(HAIR);
      }
  });

  it('have their triplets in groups', () => {
    const t = (base: 4 | 8): SheetEvent => ({
      pitches: [],
      shape: { base, dots: 0 },
      tuplet: { n: 3, of: 2 },
    });
    const plain: SheetEvent = { pitches: [], shape: { base: 4, dots: 0 } };
    const opens = (events: SheetEvent[]) =>
      groupTuplets(events)
        .map((e) => (e.opens ? 1 : 0))
        .join('');
    expect(opens([t(8), t(8), t(8), t(8), t(8), t(8)])).toBe('100100');
    expect(opens([t(4), t(8), plain, t(8), t(4)])).toBe('10010');
  });

  it('are told apart: the tune is sung, high, one note at a time', () => {
    const song = readAbc(
      'X:1\nM:4/4\nL:1/4\n%%score 1 | 2 | 3\nK:C\nV:1 clef=treble\nV:2 clef=treble\nV:3 clef=bass\n[V:1] [CEG][CEG][CEG][CEG] | [CEG]4 |\n[V:2] G A B c | c4 |\nw: one two three four five\n[V:3] C, D, E, F, | C,4 |\n',
    );
    const parts = song.voices.map((_, i) => ({ name: '', voices: [i] }));
    expect(likelyTune(song, parts)).toBe(1);
    const named = [
      { name: 'Strings', voices: [0] },
      { name: '', voices: [1] },
      { name: 'Lead vocal', voices: [2] },
    ];
    const quiet = {
      ...song,
      bars: song.bars.map((b) => ({ ...b, voices: [b.voices[2]!, b.voices[2]!, b.voices[2]!] })),
    };
    expect(likelyTune(quiet, named)).toBe(2);
  });
});

describe('chord letters', () => {
  it('stand above the note they fall on, and cut a longer one under which they change', () => {
    const sheet = sheetOf('K:C\nc4 | c2 z2 | (3:2:3c2d2e2 |');
    const at = (bar: number, quarter: number, chord: string) => ({ bar, at: quarter * Q, chord });
    const [first, second, third] = withMarks(sheet, [
      at(0, 0, 'C'),
      at(0, 2, 'F'),
      at(1, 3, 'G'),
      at(2, 0, 'C'),
      at(2, 2.2, 'Am'),
    ]).bars.map((b) => shapes(b.voices[0]!));
    expect(first).toEqual(['C~2"C"', 'C2"F"']);
    expect(second).toEqual(['C2', 'z1', 'z1"G"']);
    // In a triplet nothing can be cut: the letter goes to the nearer end.
    expect(third!.map((s) => s.replace(/[\d.]+/, ''))).toEqual(['C"C"', 'D', 'E"Am"']);
  });

  it('come with whichever voice is the tune, and signs behind the last note stay with it', () => {
    const sheet = readAbc(
      'X:1\nM:4/4\nL:1/4\n%%score 1 | 2\nK:C\nV:1 clef=treble\nV:2 clef=bass\n[V:1] c4 | d4 |\n[V:2] C,2 G,2 | G,4 |\n',
    );
    const song = fileOf(sheet, {
      marks: [
        { bar: 0, at: 2 * Q, chord: 'F' },
        { bar: 1, at: 4 * Q, signs: '!fine!' },
      ],
    });
    expect(songOf(song, 1).bars.map((b) => shapes(b.voices[0]!))).toEqual([
      ['C2', 'G2"F"'],
      ['G4!fine!'],
    ]);
    expect(songOf(song, 0, [1]).bars.map((b) => shapes(b.voices[0]!))).toEqual([
      ['C~2', 'C2"F"'],
      ['D4!fine!'],
    ]);
  });
});

describe('a voice that gets its staff for itself', () => {
  it('has all its rests printed', () => {
    const sheet = readAbc(
      'X:1\nM:4/4\nL:1/4\n%%score (1 2)\nK:C\nV:1 clef=treble\nV:2 clef=treble\n[V:1] cdef | cdef | cdef | c4 |\n[V:2] x x C x | x4 | (3x/2x/2C/2 x x2 | C x x x |\n',
    );
    const song = fileOf(sheet, { parts: [{ name: '', voices: [0, 1] }] });
    const alone = songOf(song, 1);
    const [a, b, c, d] = alone.bars.map((bar) => shapes(bar.voices[0]!));
    expect(a).toEqual(['z2', 'C1', 'z1']);
    expect(b).toEqual(['z4']);
    expect(c!.at(-1)).toBe('z2');
    expect(c!.some((s) => s.startsWith('x'))).toBe(false);
    expect(d).toEqual(['C1', 'z1', 'z2']);
    // Together with the other one on its staff it stays as it is.
    expect(songOf(song, 0, partnersOf(song, 0)).bars[1]!.voices[1]).toEqual(
      sheet.bars[1]!.voices[1],
    );
  });

  it('counts the rests before the first full bar from its bar line', () => {
    const sheet = readAbc(
      'X:1\nM:4/4\nL:1/4\n%%score (1 2)\nK:C\nV:1 clef=treble\nV:2 clef=treble\n[V:1] c d e | c4 | c4 |\n[V:2] x x x | C4 | C4 |\n',
    );
    const alone = songOf(fileOf(sheet), 1);
    expect(shapes(alone.bars[0]!.voices[0]!)).toEqual(['z3']);
  });
});

describe('a time signature that its bars do not keep to', () => {
  const says = (abc: string) => {
    const { sheet, remarks } = fitMeters(sheetOf(abc));
    return {
      meters: [sheet.meter, ...sheet.bars.map((b) => b.meter)].flatMap((m) =>
        m ? [`${m.num}/${m.den}`] : [],
      ),
      remarks,
    };
  };

  it('is put right, and the learner is told', () => {
    const { meters, remarks } = says('K:C\nG | c d e | f2 e | d c B | c d e | c2 |');
    expect(meters).toEqual(['3/4']);
    expect(remarks).toEqual([
      'The file says 4/4, but its bars are 3/4, so that is what the page says.',
    ]);
    expect(
      says('M:2/2\nL:1/8\nK:C\ncdefgab | cdefgab | cdefgab | cdefgab | cdefgab |').meters,
    ).toEqual(['7/8']);
    expect(says('K:C\nc2 | c2 | c2 | c2 | c2 |').meters).toEqual(['2/4']);
    expect(
      says('M:3/8\nL:1/8\nK:C\ncde fga | cde fga | cde fga | cde fga | cde fga |').meters,
    ).toEqual(['6/8']);
    // Four eighths are two quarters, and so is one half.
    expect(says('M:3/8\nL:1/8\nK:C\ncdef | cdef | cdef | cdef | cdef |').meters).toEqual(['2/4']);
    expect(says('M:2/2\nK:C\nc2 | c2 | c2 | c2 | c2 |').meters).toEqual(['2/4']);
  });

  it('is left alone where it fits, where bars differ, and where there are too few to tell', () => {
    for (const abc of [
      'K:C\nG | c d e f | g4 | c d e f | c3 |',
      'K:C\nc d e f | c d e | c d e f | c d e | c2 | c4 |',
      'K:C\nc d e | c d e | c d e |',
    ])
      expect(says(abc).remarks, abc).toEqual([]);
  });

  it('is judged between one change and the next', () => {
    const { meters } = says('K:C\nc4 | c4 | c4 | c4 | [M:3/4] c2 | c2 | c2 | c2 | c2 | c2 |');
    expect(meters).toEqual(['4/4', '2/4']);
  });
});

// ---- the door ------------------------------------------------------------------------

describe('any file', () => {
  const sheet = madeUpSheet(3, { voices: 1, bars: 4 });
  const notes = (s: Sheet) => sounding(s).map((n) => n.midi);
  const read = async (data: Uint8Array, name = '') => {
    const contents = await readSongFile(data, name);
    if (contents.kind !== 'songs') throw new Error('a pack');
    return contents.songs;
  };
  const trouble = async (data: Uint8Array) => {
    const error = await readSongFile(data).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(FileTrouble);
    return (error as FileTrouble).message;
  };

  it('is told by its contents, whatever its name says', async () => {
    const xml = musicXmlOf(sheet);
    const container =
      '<container><rootfiles><rootfile full-path="music/score.xml"/></rootfiles></container>';
    const cases: Record<string, Uint8Array> = {
      'a midi file': midiOf(sheet),
      musicxml: bytes(xml),
      'musicxml, packed': zipOf({ 'META-INF/container.xml': container, 'music/score.xml': xml }),
      'musicxml, packed with a damaged list': zipOf({
        'META-INF/container.xml': container.replace('music/score.xml"', "O'sole.xml'"),
        'music/score.xml': xml,
      }),
      musescore: bytes(museScoreOf(sheet)),
      'musescore, packed': zipOf({
        'Excerpts/part.mscx': museScoreOf(madeUpSheet(5)),
        'score.mscx': museScoreOf(sheet),
        'Thumbnails/thumbnail.png': 'x',
      }),
      // MuseScore 4 lists everything that lies in its file, and its style sheet comes first.
      'musescore 4, packed': zipOf({
        'score_style.mss':
          '<?xml version="1.0"?><museScore version="4.40"><Style><pageWidth>8.27</pageWidth></Style></museScore>',
        'score.mscx': museScoreOf(sheet),
        'Thumbnails/thumbnail.png': 'x',
        'audiosettings.json': '{}',
        'viewsettings.json': '{}',
        'META-INF/container.xml': `<container><rootfiles>${[
          'score_style.mss',
          'score.mscx',
          'Thumbnails/thumbnail.png',
          'audiosettings.json',
          'viewsettings.json',
        ]
          .map((name) => `<rootfile full-path="${name}"/>`)
          .join('')}</rootfiles></container>`,
      }),
      'a zip somebody made': zipOf({
        '__MACOSX/a.mid': 'x',
        'readme.txt': 'hi',
        'songs/a.mid': midiOf(sheet),
      }),
    };
    for (const [kind, data] of Object.entries(cases)) {
      const [song] = await read(data, 'wrong-name.pdf');
      expect(new Set(notes(song!.sheet)), kind).toEqual(new Set(notes(sheet)));
      expect(song!.sheet.title, kind).toBe('Made up 3');
    }
  });

  it('may hold a whole book of tunes, or none that can be read', async () => {
    const book = `${TUNE}\n${TUNE.replace('A little tune', 'Another').replace('X:1', 'X:2')}\nX:3\nT:Empty\nK:C\n`;
    const list = await read(bytes(book));
    expect(list.map((s) => s.sheet.title)).toEqual(['A little tune', 'Another']);
    expect(list[0]!.marks.map((m) => [m.bar, m.chord])).toEqual([
      [0, 'G'],
      [1, 'D7'],
    ]);
    expect(await trouble(bytes('X:1\nT:Empty\nK:C\n'))).toContain('no notes');
  });

  it('has its parts by the names they have in it, or by their numbers', async () => {
    const parts = async (...voices: string[]) => {
      const head = 'X:1\nT:Two\nM:4/4\nL:1/4\n%%score 1 | 2\nK:C\n';
      const notes = '[V:1] C4 |\n[V:2] C,4 |\n';
      const [song] = await read(bytes(`${head}${voices.join('\n')}\n${notes}`));
      return song!.parts;
    };
    expect(await parts('V:1 name="Flute"', 'V:2 name="Cello" clef=bass')).toEqual([
      { name: 'Flute', voices: [0] },
      { name: 'Cello', voices: [1] },
    ]);
    expect((await parts('V:1', 'V:2 clef=bass')).map((p) => p.name)).toEqual(['Part 1', 'Part 2']);
    // What a brace holds together is one player's, and so are two lines on a
    // staff, unless both have names.
    const choir = await read(
      bytes(
        `X:1\nT:Choir\nM:4/4\nL:1/4\n%%score (1 2) (3 4) {5 6}\nK:C\nV:1 name="High"\nV:2 name="Low"\nV:3 clef=bass name="Men"\nV:4 clef=bass\nV:5\nV:6 clef=bass name="Organ"\n${['c', 'G', 'C', 'C,', 'c', 'C,,'].map((n, i) => `[V:${i + 1}] ${n}4 |`).join('\n')}\n`,
      ),
    );
    expect(choir[0]!.parts).toEqual([
      { name: 'High', voices: [0] },
      { name: 'Low', voices: [1] },
      { name: 'Men', voices: [2, 3] },
      { name: 'Organ', voices: [4, 5] },
    ]);
    // One that is alone needs no name.
    expect((await read(bytes(TUNE)))[0]!.parts).toEqual([{ name: '', voices: [0] }]);
  });

  it('may be a pack made for this app', async () => {
    const pack = {
      format: PACK_FORMAT,
      version: 1,
      songs: [{ id: 'a', title: 'A', abc: TUNE, source: 'x' }],
      vinyl: [],
    };
    const contents = await readSongFile(bytes(JSON.stringify(pack)));
    expect(contents.kind === 'pack' && contents.pack.songs.map((s) => s.title)).toEqual(['A']);
    expect(await trouble(bytes('{"format": "something else"}'))).toContain('song pack');
    expect(await trouble(bytes('{"format": '))).toContain('damaged');
  });

  it('is refused in plain words when it holds no notes, with what to do instead', async () => {
    const says: [string | number[], RegExp][] = [
      ['%PDF-1.7 ...', /picture of a page/],
      [[0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10], /picture of a page/],
      [[0xff, 0xd8, 0xff, 0xe0], /picture of a page/],
      [[0x49, 0x44, 0x33, 4, 0, 0], /recording/],
      [[0xff, 0xfb, 0x90, 0], /recording/],
      ['RIFF1234WAVEfmt ', /recording/],
      ['OggS...', /recording/],
      ['\0\0\0\x20ftypM4A ', /recording/],
      ['\x18FICHIER GUITAR PRO v5.00', /Guitar Pro.*MusicXML/],
      ['BCFZ....', /Guitar Pro/],
      ['\x0fSIBELIUS', /Sibelius.*MusicXML/],
      ['ENIGMA BINARY FILE', /Finale.*MusicXML/],
      ['\\version "2.18.2"\n\\relative c { c d e }', /LilyPond/],
      ['<!DOCTYPE html><html><body>Sheet music</body></html>', /web page/],
      ['<svg xmlns="x"></svg>', /holds something else/],
      ['<score-partwise><part>', /cut off|never closed/],
      ['Dear diary', /no notes in this file/],
      ['', /empty/],
    ];
    for (const [data, words] of says)
      expect(
        await trouble(typeof data === 'string' ? bytes(data) : Uint8Array.from(data)),
        String(data),
      ).toMatch(words);
    expect(await trouble(zipOf({ 'notes.txt': 'nothing' }))).toMatch(/no song in this zip/);
    expect(await trouble(zipOf({ 'Content/score.gpif': '<GPIF/>' }))).toMatch(/Guitar Pro/);
    expect(await trouble(zipOf({ 'score.dat': 'x', 'NotationMetadata.xml': '<a/>' }))).toMatch(
      /Finale/,
    );
    expect(await trouble(midiOf(sheet).slice(0, 20))).toMatch(/no notes|cannot be read/);
  });

  it('may be a zip of several pieces: each is a song, in the order of their numbers', async () => {
    const piece = (body: string) => midiOf(readAbc(`X:1\nM:4/4\nL:1/4\nK:C\n${body}\n`));
    const data = zipOf({
      'suite/dance-10.mid': piece('C4 |]'),
      'suite/dance-9.mid': piece('D4 |]'),
      'suite/01_opening.abc': TUNE,
      'suite/notes.txt': 'typed in by somebody',
      'suite/broken.mid': 'MThd and nothing else',
      '__MACOSX/suite/._dance-9.mid': 'not a file at all',
    });
    const contents = await readSongFile(data, 'suite.zip');
    if (contents.kind !== 'songs') throw new Error('not songs');
    expect(contents.songs.map((song) => song.sheet.title)).toEqual([
      'A little tune',
      'Dance 9',
      'Dance 10',
    ]);
    // When none of them can be read, the first one says why.
    await expect(
      readSongFile(zipOf({ 'a.mid': 'MThd', 'b.mid': 'MThd' }), 'x.zip'),
    ).rejects.toThrow(FileTrouble);
    await expect(readSongFile(zipOf({ 'read me.txt': 'x' }), 'x.zip')).rejects.toThrow(
      /no song in this zip/,
    );
  });

  it('holds a great many pieces only up to a point', async () => {
    const many = Object.fromEntries(
      Array.from({ length: 70 }, (_, i) => [`${i}.abc`, TUNE.replace('little', `${i}`)]),
    );
    const contents = await readSongFile(zipOf(many), 'many.zip');
    expect(contents.kind === 'songs' && contents.songs.length).toBe(60);
  });

  it('offers the same notes once where a zip holds them twice, as for two sizes of paper', async () => {
    const piece = (body: string) => midiOf(readAbc(`X:1\nM:4/4\nL:1/4\nK:C\n${body}\n`));
    const titles = async (files: Record<string, Uint8Array | string>) => {
      const contents = await readSongFile(zipOf(files), 'pieces.zip');
      if (contents.kind !== 'songs') throw new Error('not songs');
      return contents.songs.map((song) => song.sheet.title);
    };
    expect(
      await titles({
        'waltz-a4.mid': piece('C D E F | G4 |]'),
        'waltz-let.mid': piece('C D E F | G4 |]'),
        'march.mid': piece('G4 | C4 |]'),
      }),
    ).toEqual(['March', 'Waltz a4']);
    // Two that their own files call by different names are two songs, whatever their notes.
    expect(
      await titles({ '1.abc': TUNE, '2.abc': TUNE.replace('little', 'second'), '3.abc': TUNE }),
    ).toEqual(['A little tune', 'A second tune']);
  });

  it('gives a song its file name where it has no title', async () => {
    const [song] = await read(
      bytes(TUNE.replace('T:A little tune\n', '')),
      'C:\\Music\\clair_de-lune (1).abc',
    );
    expect(song!.sheet.title).toBe('Clair de-lune (1)');
    expect(titleFromName('clair-de-lune.mid')).toBe('Clair de lune');
    expect(titleFromName('/a/b/01 Track.v2.musicxml')).toBe('01 Track.v2');
    expect(titleFromName('Für%20Elise.MID')).toBe('Für Elise');
  });

  it('is kept as text that gives every note back, or says how many it lost', () => {
    for (let seed = 1; seed <= 60; seed += 1) expect(asText(madeUpSheet(seed)).lost).toBe(0);
    // A note of a voice that is written with a curve into nothing it can reach.
    const broken: Sheet = {
      ...sheet,
      bars: [
        {
          id: 0,
          voices: [
            [
              {
                pitches: [{ letter: 'C', alter: 0, octave: 4 }],
                shape: { base: 4, dots: 0 },
                tuplet: { n: 11, of: 8 },
                opens: true,
              },
            ],
          ],
        },
      ],
    };
    expect(asText(broken).lost).toBeGreaterThan(0);
  });
});
