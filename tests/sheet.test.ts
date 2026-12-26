import { describe, expect, it } from 'vitest';
import { spelledToMidi } from '../src/engine/music/notes';
import { asText } from '../src/engine/files/read';
import { keyToAbc, pitchToAbc, readAbc, tunesIn, writeSheet } from '../src/engine/score/abc';
import { HAIR, parseScore, ScoreError, TICKS_PER_QUARTER as Q } from '../src/engine/score/score';
import {
  barFault,
  barNumber,
  emptySheet,
  eventTicks,
  hasPickup,
  inForce,
  keyWith,
  plainMode,
  onlyVoices,
  sameKey,
  shapeTicks,
  signatureOf,
  someBars,
  sounding,
  stepped,
  voiceTicks,
  type ModeName,
  type Shape,
  type Sheet,
  type SheetEvent,
} from '../src/engine/score/sheet';
import { builtInSongs } from '../src/engine/songs/library';
import { madeUpSheet } from './helpers/sheets';

const HALF: Shape = { base: 2, dots: 0 };

/** An event without what makes no difference: a tie into nothing, the empty rests that fill a short voice. */
function told(sheet: Sheet) {
  const voices = sheet.voices.map((_, v) => {
    const events = sheet.bars.flatMap((bar) => bar.voices[v]!);
    return events.map((event, i): SheetEvent => {
      const next = events[i + 1];
      const pitches = event.pitches.map(({ tie, ...p }) =>
        tie && next?.pitches.some((n) => spelledToMidi(n) === spelledToMidi(p))
          ? { ...p, tie: true }
          : p,
      );
      return { ...event, pitches };
    });
  });
  return voices.map((events) => {
    // A whole rest may have been written as two halves.
    const kept = events.flatMap((e) =>
      e.pitches.length === 0 && !e.unseen && e.shape.base === 1 && !e.shape.dots
        ? [
            { ...e, shape: HALF },
            { pitches: [], shape: HALF },
          ]
        : [e],
    );
    while (kept.at(-1)?.unseen) kept.pop();
    return kept;
  });
}

/** Within a triplet every rest is printed: its bracket is drawn from what stands in it. */
function asPrinted({ unseen, ...event }: SheetEvent): SheetEvent {
  return unseen && !event.tuplet ? { ...event, unseen } : event;
}

/** The same without the unprinted rests at the end of each bar, which the writer adds where a voice stops early. */
const withoutFilling = (sheet: Sheet): Sheet => ({
  ...sheet,
  bars: sheet.bars.map((bar) => ({
    ...bar,
    voices: bar.voices.map((events) => {
      const kept = events.map(asPrinted);
      while (kept.at(-1)?.unseen) kept.pop();
      return kept;
    }),
  })),
});

const SEEDS = Array.from({ length: 400 }, (_, i) => i + 1);

describe('a sheet written as text', () => {
  it('says the same when it is read again, whatever is on it', () => {
    for (const seed of SEEDS) {
      const sheet = madeUpSheet(seed);
      const { abc } = writeSheet(sheet);
      const again = readAbc(abc);
      const where = `seed ${seed}\n${abc}`;
      expect(told(withoutFilling(again)), where).toEqual(told(withoutFilling(sheet)));
      expect(again.bars.length, where).toBe(sheet.bars.length);
      const frame = (s: Sheet) =>
        s.bars.map(({ voices: _v, id: _i, clefs, ...rest }) => ({
          ...rest,
          ...(clefs ? { clefs } : {}),
        }));
      // A change to the key or the time that holds already is no change.
      const holds = inForce(sheet);
      const plain = frame(sheet).map((bar, b) => {
        const { key, meter, ...rest } = bar;
        const before = b > 0 ? holds[b - 1]! : { key: sheet.key, meter: sheet.meter };
        return {
          ...rest,
          ...(key && !sameKey(key, before.key) ? { key } : {}),
          ...(meter && (meter.num !== before.meter.num || meter.den !== before.meter.den)
            ? { meter }
            : {}),
        };
      });
      expect(frame(again), where).toEqual(plain);
      expect([again.title, again.composer, again.tempo, again.key, again.meter], where).toEqual([
        sheet.title,
        sheet.composer,
        sheet.tempo,
        sheet.key,
        sheet.meter,
      ]);
      expect(
        again.voices.map((v) => [v.staff, v.clef]),
        where,
      ).toEqual(sheet.voices.map((v) => [v.staff, v.clef]));
    }
  });

  it('is played as it was meant: the same keys, for as long, at the same moments', () => {
    let notes = 0;
    for (const seed of SEEDS) {
      const sheet = madeUpSheet(seed);
      const { abc } = writeSheet(sheet);
      const score = parseScore(abc);
      const played = score.notes
        .map((n) => ({ voice: n.voice, midi: n.midi, start: n.startTick, dur: n.durTicks }))
        .sort((a, b) => a.voice - b.voice || a.start - b.start || a.midi - b.midi);
      const meant = sounding(sheet);
      const where = `seed ${seed}\n${abc}`;
      expect(played.length, where).toBe(meant.length);
      played.forEach((note, i) => {
        const wanted = meant[i]!;
        expect([note.voice, note.midi], where).toEqual([wanted.voice, wanted.midi]);
        expect(Math.abs(note.start - wanted.start), where).toBeLessThan(HAIR);
        expect(Math.abs(note.dur - wanted.dur), where).toBeLessThan(HAIR);
      });
      notes += played.length;
    }
    expect(notes).toBeGreaterThan(5000);
  });

  it('knows where in the text each note stands, so that a note on the page can be pointed at', () => {
    for (const seed of SEEDS.slice(0, 120)) {
      const sheet = madeUpSheet(seed);
      const { abc, places } = writeSheet(sheet);
      const score = parseScore(abc);
      sheet.voices.forEach((_, v) => {
        const spans = score.notes
          .filter((n) => n.voice === v)
          .flatMap((n) => [[n.startChar, n.endChar] as const, ...n.tiedChars]);
        sheet.bars.forEach((bar, b) =>
          bar.voices[v]!.forEach((event, e) => {
            const place = places[v]![b]![e]!;
            expect(place).toBeGreaterThan(0);
            if (event.pitches.length > 0)
              expect(
                spans.some(([from, to]) => place >= from && place < to),
                `seed ${seed}, voice ${v}, bar ${b}, event ${e}\n${abc}`,
              ).toBe(true);
          }),
        );
      });
    }
  });

  it('keeps the length of a rest that is longer than the bars the tune begins with, in a triplet and unprinted too', () => {
    const base = readAbc(
      'X:1\nM:3/4\nL:1/4\nK:C\nV:1\nV:2 clef=bass\n[V:1] c3 | c3 |]\n[V:2] C,3 | z3 |]\n',
    );
    const thirds = { n: 3, of: 2 };
    const low = { letter: 'F', alter: 0, octave: 2 } as const;
    for (const unseen of [{}, { unseen: true }]) {
      const group: SheetEvent[] = [
        { pitches: [], shape: { base: 1, dots: 0 }, tuplet: thirds, opens: true, ...unseen },
        { pitches: [low], shape: { base: 8, dots: 0 }, tuplet: thirds },
      ];
      const [first, second] = base.bars;
      const sheet = {
        ...base,
        bars: [first!, { ...second!, voices: [second!.voices[0]!, group] }],
      };
      const { abc } = writeSheet(sheet);
      const last = sounding(readAbc(abc))
        .filter((note) => note.voice === 1)
        .at(-1)!;
      expect(last.midi, abc).toBe(41);
      expect(last.start / Q, abc).toBeCloseTo(3 + 8 / 3, 2);
      expect(asText(sheet).lost).toBe(0);
    }
  });

  it('keeps every tune that comes with the app as it is', () => {
    for (const song of builtInSongs()) {
      const sheet = readAbc(song.abc);
      const again = parseScore(writeSheet(sheet).abc);
      const facts = (score: typeof again) => ({
        notes: score.notes.map((n) => [n.voice, n.midi, n.startTick, n.durTicks, n.bar, n.lyric]),
        chords: score.chordSymbols.map((c) => [c.symbol, c.startTick]),
        bars: score.bars,
        order: score.playOrder,
        tempo: score.tempoBpm,
        key: score.key,
        title: score.title,
      });
      expect(facts(again), song.id).toEqual(facts(song.score));
    }
  });

  it('is laid out for people: four bars to a line, notes of one beat together, words below', () => {
    const line = (letters: string, base: 4 | 8, word?: string): SheetEvent[] =>
      [...letters].map((letter) => ({
        pitches: [{ letter: letter as 'C', alter: 0, octave: 4 }],
        shape: { base, dots: 0 },
        ...(word ? { word } : {}),
      }));
    const sheet: Sheet = {
      ...emptySheet({ title: 'Five bars', tempo: 90 }),
      bars: [
        { id: 0, voices: [line('CDEF', 4)] },
        { id: 1, voices: [line('CDEFGABC', 8)] },
        { id: 2, voices: [line('CDEF', 4, 'la')] },
        { id: 3, voices: [line('CDEF', 4)] },
        { id: 4, voices: [line('CDEF', 4)] },
      ],
    };
    expect(writeSheet(sheet).abc).toBe(
      [
        'X:1',
        'T:Five bars',
        'M:4/4',
        'L:1/8',
        'Q:1/4=90',
        'K:C',
        'C2 D2 E2 F2 | CD EF GA BC | C2 D2 E2 F2 | C2 D2 E2 F2 |',
        'w: |  | la la la la',
        'C2 D2 E2 F2 |]',
        '',
      ].join('\n'),
    );
  });

  it('puts a sign where one is needed and nowhere else', () => {
    const one = (alters: number[]): SheetEvent[] =>
      alters.map((alter) => ({
        pitches: [{ letter: 'F', alter, octave: 4 }],
        shape: { base: 4, dots: 0 },
      }));
    const inG: Sheet = {
      ...emptySheet({ key: keyWith(1, 'major') }),
      bars: [
        { id: 0, voices: [one([1, 1, 0, 0])] },
        { id: 1, voices: [one([1, 0, 1, 1])] },
      ],
    };
    expect(writeSheet(inG).abc.split('\n').at(-2)).toBe('F2 F2 =F2 F2 | F2 =F2 ^F2 F2 |]');
  });

  it('puts one where another voice on the same staff has changed the note before, and not where it does so later', () => {
    const row = (alters: (number | null)[]): SheetEvent[] =>
      alters.map((alter) => ({
        pitches: alter === null ? [] : [{ letter: 'F', alter, octave: 4 }],
        shape: { base: 4, dots: 0 },
      }));
    const both = (upper: (number | null)[], lower: (number | null)[]) => {
      const page = emptySheet();
      const [voice] = page.voices;
      const { abc } = writeSheet({
        ...page,
        voices: [voice!, voice!],
        bars: [{ id: 0, voices: [row(upper), row(lower)] }],
      });
      return abc.split('\n').filter((line) => line.startsWith('['));
    };
    expect(both([1, null, null, null], [null, 0, 0, null])).toEqual([
      '[V:1] ^F2 z2 z2 z2 |]',
      '[V:2] z2 =F2 F2 z2 |]',
    ]);
    expect(both([null, null, 1, null], [0, null, null, null])).toEqual([
      '[V:1] z2 z2 ^F2 z2 |]',
      '[V:2] F2 z2 z2 z2 |]',
    ]);
  });
});

describe('a mode', () => {
  it('is nearest to the major or the minor key that has the same third', () => {
    const near = (
      ['major', 'lydian', 'mixolydian', 'minor', 'dorian', 'phrygian', 'locrian'] as const
    ).map(plainMode);
    expect(near.join()).toBe('major,major,major,minor,minor,minor,minor');
  });
});

describe('staves', () => {
  it('are held together by the braces they came with, however often they are written', () => {
    for (const plan of [
      '1 | {2 | 3}',
      '{1 | 2}',
      '1 | 2',
      '(1 2) | {(3 4) | 5}',
      '{1 | 2} | {3 | 4}',
    ]) {
      const voices = [...plan.matchAll(/\d/g)].map(([v]) => v);
      const text = [
        'X:1',
        'M:4/4',
        'L:1/4',
        `%%score ${plan}`,
        'K:C',
        ...voices.map((v) => `V:${v} name="${v} of them"`),
        ...voices.map((v) => `[V:${v}] C4 | D4 |`),
        '',
      ].join('\n');
      const once = readAbc(text);
      const { abc } = writeSheet(once);
      expect(abc.split('\n')).toContain(`%%score ${plan}`);
      expect(writeSheet(readAbc(abc)).abc).toBe(abc);
      // Their names are read, and not printed: they are kept in a line that no reader draws.
      expect(once.voices[0]!.name).toBe('1 of them');
      expect(abc).not.toMatch(/^V:.*of them/m);
      expect(readAbc(abc).voices).toEqual(once.voices);
    }
  });
});

describe('text from elsewhere', () => {
  it('may hold a whole book of tunes', () => {
    const book = '%%book\n\nX:1\nT:One\nK:C\nCDEF|\n\nX:7\nT:Two\nK:G\nGABc|\n';
    expect(tunesIn(book).map((t) => readAbc(t).title)).toEqual(['One', 'Two']);
    expect(tunesIn('T:Bare\nK:C\nC4|')).toHaveLength(1);
  });

  it('may come with the line ends of any computer', () => {
    const unix = 'X:1\nT:Ends\nL:1/4\nK:C\nCDEF|GABc|\n';
    for (const text of [unix, unix.replace(/\n/g, '\r\n'), unix.replace(/\n/g, '\r')])
      expect(readAbc(text).bars).toHaveLength(2);
  });

  it('that holds no notes is refused', () => {
    expect(() => readAbc('X:1\nT:Nothing\nK:C\n')).toThrow(ScoreError);
    expect(() => readAbc('')).toThrow(ScoreError);
    expect(() => readAbc('X:1\nK:C\nz4|z4|\n')).toThrow(ScoreError);
  });

  it('keeps the sign of a note that is held over a bar line, and of no other', () => {
    const abc = 'X:1\nM:4/4\nL:1/4\nK:C\nCDE^F-|F F E D|\n';
    const alters = readAbc(abc).bars[1]!.voices[0]!.map((e) => e.pitches[0]!.alter);
    expect(alters).toEqual([1, 0, 0, 0]);
    const score = parseScore(abc);
    expect(score.melody.map((n) => n.midi)).toEqual([60, 62, 64, 66, 65, 64, 62]);
    expect(score.melody[3]!.durTicks).toBe(2 * Q);
  });

  it('has rests of several bars counted out', () => {
    const sheet = readAbc('X:1\nM:3/4\nL:1/4\nK:C\nCDE|Z3|FGA|\n');
    expect(sheet.bars).toHaveLength(5);
    expect(sheet.bars[2]!.voices[0]).toEqual([{ pitches: [], shape: { base: 2, dots: 1 } }]);
  });
});

describe('keys', () => {
  it('have the signature their name and mode give them', () => {
    const table: [string, number][] = [
      ['C', 0],
      ['G', 1],
      ['F', -1],
      ['Am', 0],
      ['Ddor', 0],
      ['Dmix', 1],
      ['F#m', 3],
      ['Bbm', -5],
      ['C#', 7],
      ['Abm', -7],
      ['Ephr', 0],
      ['Bloc', 0],
      ['Flyd', 0],
    ];
    const modes: ModeName[] = [
      'major',
      'minor',
      'dorian',
      'mixolydian',
      'lydian',
      'phrygian',
      'locrian',
    ];
    for (const [text, signature] of table) {
      const match = modes.map((m) => keyWith(signature, m)).find((k) => keyToAbc(k) === text);
      expect(match, text).toBeDefined();
      expect(signatureOf(match!), text).toBe(signature);
    }
  });

  it('move a note along the lines and spaces with the signs of the key', () => {
    const D = keyWith(2, 'major');
    expect(pitchToAbc(stepped({ letter: 'E', alter: 0, octave: 4 }, 1, D))).toBe('^F');
    expect(pitchToAbc(stepped({ letter: 'B', alter: -1, octave: 4 }, 1, D))).toBe('^c');
    expect(pitchToAbc(stepped({ letter: 'C', alter: 0, octave: 4 }, -1, D))).toBe('B,');
  });
});

describe('a rest that is too much for the drawing library', () => {
  const rest = (base: Shape['base'], dots: Shape['dots'] = 0, isInTriplet = false): SheetEvent => ({
    pitches: [],
    shape: { base, dots },
    ...(isInTriplet ? { tuplet: { n: 3, of: 2 }, opens: true } : {}),
  });
  const low: SheetEvent = {
    pitches: [{ letter: 'C', alter: 0, octave: 4 }],
    shape: { base: 4, dots: 0 },
  };

  it('is written as several, that last as long together', () => {
    for (const [num, event, text] of [
      [4, rest(1), 'z8'],
      [3, rest(1), 'z4 z4'],
      [3, rest(1, 1), 'z12'],
      [3, rest(2), 'z4'],
      [4, rest(0.5), 'z16'],
      [4, rest(1, 0, true), '(3:2:1z8'],
      [3, rest(1, 0, true), '(3:2:2z4 z4'],
      [4, rest(0.5, 0, true), '(3:2:2z8 z8'],
      [4, rest(0.5, 1, true), '(3:2:3z8 z8 z8'],
      [4, rest(0.5, 2, true), '(3:2:4z8 z8 z8 z4'],
      [3, rest(0.5, 2, true), '(3:2:7z4 z4 z4 z4 z4 z4 z4'],
    ] as const) {
      const { abc } = writeSheet(
        {
          ...emptySheet(),
          meter: { num, den: 4 },
          bars: [
            { id: 1, voices: [[event]] },
            { id: 2, voices: [[low]] },
          ],
        },
        { bare: true },
      );
      expect(abc.trim().split('\n').at(-1)).toBe(`${text} | C2 |]`);
      expect(voiceTicks(readAbc(abc).bars[0]!.voices[0]!), text).toBeCloseTo(eventTicks(event), 3);
    }
  });
});

describe('what a bar has to hold', () => {
  const notes = (...bases: (1 | 2 | 4 | 8)[]): SheetEvent[] =>
    bases.map((base) => ({
      pitches: [{ letter: 'C', alter: 0, octave: 4 }],
      shape: { base, dots: 0 },
    }));
  const sheet = (...bars: SheetEvent[][]): Sheet => ({
    ...emptySheet(),
    bars: bars.map((events, id) => ({ id, voices: [events] })),
  });

  it('is told when it is too much or too little, and by how much', () => {
    const s = sheet(notes(1), notes(4, 4, 4), notes(1, 4), notes(1));
    expect(s.bars.map((_, b) => barFault(s, b))).toEqual([
      null,
      { kind: 'short', by: Q },
      { kind: 'long', by: Q },
      null,
    ]);
  });

  it('is not asked of the few notes before the first bar, nor of the last bar', () => {
    const s = sheet(notes(4), notes(1), notes(1), notes(2, 4));
    expect(hasPickup(s)).toBe(true);
    expect(s.bars.map((_, b) => barNumber(s, b))).toEqual([0, 1, 2, 3]);
    expect(s.bars.map((_, b) => barFault(s, b))).toEqual([null, null, null, null]);
    // On a page that is only begun, the one bar there is counts as the first.
    const begun = sheet(notes(4));
    expect(hasPickup(begun)).toBe(false);
    expect(barNumber(begun, 0)).toBe(1);
  });

  it('is shared by two bars that meet at a repeat sign', () => {
    const s = sheet(notes(4), notes(1), notes(2, 4), notes(4), notes(1), notes(1));
    const repeated = { ...s, bars: s.bars.map((b, i) => (i === 2 ? { ...b, closes: true } : b)) };
    expect(barFault(s, 2)).toEqual({ kind: 'short', by: Q });
    expect(barFault(repeated, 2)).toBeNull();
    expect(barFault(repeated, 3)).toBeNull();
  });
});

describe('parts of a sheet', () => {
  it('some bars of it bring along the key, the time and the clefs that hold there', () => {
    for (const seed of SEEDS.slice(0, 150)) {
      const sheet = madeUpSheet(seed, { bars: 9 });
      const holds = inForce(sheet);
      const part = someBars(sheet, 4, 7);
      expect(part.bars).toHaveLength(4);
      expect(inForce(part)).toEqual(holds.slice(4, 8));
      expect(part.bars.map((b) => b.voices)).toEqual(sheet.bars.slice(4, 8).map((b) => b.voices));
    }
  });

  it('some of its voices: the tune first, and voices of one staff side by side', () => {
    const sheet = madeUpSheet(5, { voices: 4, bars: 3 });
    const staves = [0, 0, 1, 1];
    const arranged: Sheet = {
      ...sheet,
      voices: staves.map((staff, v) => ({ staff, clef: 'treble', name: String(v) })),
    };
    const chosen = onlyVoices(arranged, [2, 0, 3]);
    expect(chosen.voices.map((v) => [v.name, v.staff])).toEqual([
      ['2', 0],
      ['3', 0],
      ['0', 1],
    ]);
    expect(chosen.bars[0]!.voices[1]).toEqual(arranged.bars[0]!.voices[3]);
  });
});

describe('shapes', () => {
  it('last as long as they do in print, dots and triplets included', () => {
    expect(shapeTicks({ base: 4, dots: 0 })).toBe(Q);
    expect(shapeTicks({ base: 0.5, dots: 0 })).toBe(8 * Q);
    expect(shapeTicks({ base: 2, dots: 1 })).toBe(3 * Q);
    expect(shapeTicks({ base: 8, dots: 2 })).toBe((7 * Q) / 8);
    expect(eventTicks({ shape: { base: 8, dots: 0 }, tuplet: { n: 3, of: 2 } })).toBe(Q / 3);
  });
});
