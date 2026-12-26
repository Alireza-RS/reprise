// The drums of a song: which recording a stroke takes, how they travel in a
// song's text, how the three kinds of file give them up, and where they fall
// when the song is played. Every file here is made up.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ACCENT,
  DRUM_KEYS,
  DRUM_SOUNDS,
  drumName,
  drumsFromText,
  drumsIn,
  drumsToText,
  drumsUsed,
  FIRM,
  GHOST,
  isOnStep,
  keptDrums,
  rowOf,
  STEP,
  stepsIn,
  strokeFor,
  withDrums,
  withStep,
  type DrumHit,
} from '../src/engine/drums/kit';
import { readMidi } from '../src/engine/files/midi';
import { readMuseScore } from '../src/engine/files/musescore';
import { readMusicXml } from '../src/engine/files/musicxml';
import { parseXml } from '../src/engine/files/xml';
import { readPlaced, writeSheet } from '../src/engine/score/abc';
import { parseScore, performDrums, TICKS_PER_WHOLE } from '../src/engine/score/score';
import { barLength, type Sheet } from '../src/engine/score/sheet';
import { pageOf, usualPick } from '../src/engine/songs/offer';
import { passageDrums } from '../src/engine/time/timeline';
import { midiFile, track, type Happening } from './helpers/midi';
import { madeUpSheet } from './helpers/sheets';

const QUARTER = TICKS_PER_WHOLE / 4;
const hit = (at: number, key: number, loud = FIRM): DrumHit => ({ at, key, loud });

describe('the drum kit', () => {
  it('has a recording for every sound that a drum can be given', () => {
    const kept = JSON.parse(readFileSync('borrowed/instruments/drums.json', 'utf8')) as {
      level: number;
      seconds: number;
      sounds: Record<string, number[]>;
    };
    expect(Object.keys(kept.sounds).sort()).toEqual([...DRUM_SOUNDS].sort());
    for (const [at, long, share] of Object.values(kept.sounds)) {
      expect(at).toBeGreaterThan(0.1);
      expect(at! + long!).toBeLessThanOrEqual(kept.seconds);
      expect(share).toBeGreaterThan(0);
      expect(share).toBeLessThanOrEqual(1);
    }
    // A firm stroke on the loudest drum stays well under what a sound card takes.
    expect(kept.level * 0.9).toBeLessThan(0.45);
    // And every drum of the list that keyboards and files share is struck with one of them.
    for (const key of DRUM_KEYS) {
      expect(DRUM_SOUNDS).toContain(strokeFor(key, FIRM)!.sound);
      expect(drumName(key)).not.toMatch(/^Drum \d/);
    }
  });

  it('takes the recording of a soft stroke for a soft stroke, and no stroke is louder than it is hard', () => {
    expect(strokeFor(38, GHOST)!.sound).toBe('snare-ghost');
    expect(strokeFor(38, FIRM)!.sound).toBe('snare');
    expect(strokeFor(38, ACCENT)!.sound).toBe('snare');
    expect(strokeFor(40, FIRM)!.sound).toBe('rimshot');
    expect(strokeFor(36, 30)!.sound).toBe('kick-soft');
    expect(strokeFor(36, FIRM)!.strength).toBe(1);
    expect(strokeFor(36, 50)!.strength).toBeLessThan(0.4);
    expect(strokeFor(36, 127)!.strength).toBeLessThan(1.5);
    // Of two firm strokes on the closed hi-hat the second is another recording: no hand strikes twice alike.
    expect([0, 1, 2].map((turn) => strokeFor(42, FIRM, turn)!.sound)).toEqual([
      'hat',
      'hat-again',
      'hat',
    ]);
    // A drum that the kit has not is not struck, and one that it has by another name is.
    expect(strokeFor(27, FIRM)).toBeNull();
    expect(strokeFor(35, FIRM)!.sound).toBe(strokeFor(36, FIRM)!.sound);
  });

  it('lays a bar out in sixteen steps', () => {
    expect(STEP).toBe(TICKS_PER_WHOLE / 16);
    expect(stepsIn(TICKS_PER_WHOLE)).toBe(16);
    expect(stepsIn((TICKS_PER_WHOLE * 3) / 4)).toBe(12);
    expect(stepsIn((TICKS_PER_WHOLE * 6) / 8)).toBe(12);
    const bar = [hit(0, 36), hit(2 * STEP, 42, 60), hit(4 * STEP, 38), hit(4 * STEP + 700, 42)];
    expect(
      rowOf(bar, 36, 16)
        .map((one) => (one ? 1 : 0))
        .join(''),
    ).toBe('1000000000000000');
    expect(rowOf(bar, 38, 16)[4]).toEqual(hit(4 * STEP, 38));
    expect(isOnStep(4 * STEP)).toBe(true);
    expect(isOnStep(4 * STEP + 700)).toBe(false);
    // A step that is empty gets a stroke, one that has this stroke loses it, and another strength changes it.
    const more = withStep(bar, 36, 8, 16, FIRM);
    expect(more.filter(({ key }) => key === 36).map(({ at }) => at)).toEqual([0, 8 * STEP]);
    expect(withStep(more, 36, 8, 16, FIRM)).toEqual(bar);
    expect(withStep(bar, 42, 2, 16, ACCENT).find(({ at }) => at === 2 * STEP)!.loud).toBe(ACCENT);
    expect(drumsUsed([bar, undefined, [hit(0, 49)]])).toEqual(
      expect.arrayContaining([36, 38, 42, 49]),
    );
  });

  it('keeps what the kit can play and what lies in its bar, and counts the rest', () => {
    const { bars, left } = keptDrums(
      [[hit(0, 36), hit(100, 27), hit(TICKS_PER_WHOLE + 5, 38)], [], [hit(0, 38, 300)]],
      [TICKS_PER_WHOLE, TICKS_PER_WHOLE, TICKS_PER_WHOLE],
    );
    expect(left).toBe(1);
    expect(bars[0]).toEqual([hit(0, 36)]);
    expect(bars[1]).toBeUndefined();
    expect(bars[2]).toEqual([hit(0, 38, 127)]);
  });
});

describe('drums in the text of a song', () => {
  const groove = [hit(0, 36), hit(0, 42, 80), hit(QUARTER, 38, ACCENT), hit(QUARTER, 42, 80)];
  const fill = [hit(0, 45), hit(STEP, 45, 70), hit(2 * STEP, 43), hit(3 * STEP + 333, 41, GHOST)];

  it('are written once for every kind of bar, and read back as they were', () => {
    const bars = [groove, groove, undefined, groove, fill, []];
    const text = drumsToText(bars)!;
    expect(JSON.parse(text).kinds).toHaveLength(2);
    expect(drumsFromText(text)).toEqual([groove, groove, undefined, groove, fill, undefined]);
    expect(drumsToText([undefined, []])).toBeNull();
    // What is no list of strokes is no drums, and breaks nothing.
    for (const broken of [
      '',
      '{',
      '{"kinds":3,"bars":[0]}',
      '{"kinds":[[0,"x",1]],"bars":[0]}',
      '[]',
    ])
      expect(drumsFromText(broken)).toBeNull();
    expect(drumsFromText('{"kinds":[[0,36]],"bars":[0,7]}')).toEqual([undefined, undefined]);
  });

  it('stand in a line of their own that the notation passes over', () => {
    const abc = 'X:1\nT:Made up\nM:4/4\nL:1/4\nK:C\nC D E F | G A B c |]\n';
    const beaten = withDrums(abc, [groove, fill]);
    expect(beaten).toMatch(/^% reprise-drums \{.*\}$/m);
    expect(drumsIn(beaten)).toEqual([groove, fill]);
    expect(drumsIn(abc)).toEqual([]);
    // Written again, the line is replaced, and without strokes it is gone.
    expect(withDrums(beaten, [fill]).match(/reprise-drums/g)).toHaveLength(1);
    expect(drumsIn(withDrums(beaten, [fill]))).toEqual([fill]);
    expect(withDrums(beaten, [])).toBe(abc);
    // The notes are the same with the line and without it.
    const [plain, drummed] = [parseScore(abc), parseScore(beaten)];
    expect(drummed.notes.map(({ midi, startTick }) => [midi, startTick])).toEqual(
      plain.notes.map(({ midi, startTick }) => [midi, startTick]),
    );
    expect(plain.drums).toBeUndefined();
    expect(drummed.drums).toEqual([groove, fill]);
  });

  it('stay with their bars when a page is written and read', () => {
    let checked = 0;
    for (let seed = 1; seed <= 120; seed += 1) {
      const made = madeUpSheet(seed, { onBeat: true });
      const sheet: Sheet = {
        ...made,
        bars: made.bars.map((bar, b) => {
          const length = barLength(bar);
          const beaten = [hit(0, 36), hit(Math.floor(length / 2), 38, 90)].filter(
            ({ at }) => at < length,
          );
          // Every fourth page has a repeat with two endings in it.
          const signs =
            seed % 4 !== 0 || made.bars.length < 5
              ? {}
              : b === 1
                ? { opens: true }
                : b === 2
                  ? { ending: '1', closes: true }
                  : b === 3
                    ? { ending: '2' }
                    : {};
          return {
            ...bar,
            ...signs,
            ...(b % 3 === 2 || beaten.length === 0 ? {} : { drums: beaten }),
          };
        }),
      };
      const { abc } = writeSheet(sheet);
      const wanted = sheet.bars.map(({ drums }) => drums);
      expect(readPlaced(abc).sheet.bars.map(({ drums }) => drums)).toEqual(wanted);
      // The song that is played has as many bars as the page, each as long, and the same drums in each.
      const score = parseScore(abc);
      expect(score.bars.map(({ lengthTicks }) => lengthTicks)).toEqual(sheet.bars.map(barLength));
      if (wanted.some(Boolean)) expect(score.drums).toEqual(wanted);
      checked += 1;
    }
    expect(checked).toBe(120);
  });

  it('are beaten again when their bars are played again, and each ending has its own', () => {
    const lines = [
      'X:1',
      'T:Made up',
      'M:4/4',
      'L:1/4',
      'K:C',
      '|: C D E F |1 G A B c :|2 c B A G |]',
    ];
    const abc = withDrums(`${lines.join('\n')}\n`, [
      [hit(0, 36)],
      [hit(QUARTER, 38)],
      [hit(0, 49)],
    ]);
    const score = parseScore(abc);
    expect(score.playOrder).toEqual([0, 1, 0, 2]);
    expect(
      performDrums(score).map(({ startTick, hit: { key } }) => [startTick / QUARTER, key]),
    ).toEqual([
      [0, 36],
      [5, 38],
      [8, 36],
      [12, 49],
    ]);
    // In timed practice a passage is its written bars, once.
    expect(passageDrums(score, 2, 3, 120).map(({ ms, hit: { key } }) => [ms, key])).toEqual([
      [500, 38],
      [2000, 49],
    ]);
  });
});

describe('the drums of a file', () => {
  const on = (at: number, midi: number, channel = 0, force = 64): Happening => ({
    at,
    bytes: [0x90 | channel, midi, force],
    rank: 2,
  });
  const off = (at: number, midi: number, channel = 0): Happening => ({
    at,
    bytes: [0x80 | channel, midi, 0],
    rank: 1,
  });
  const struck = (at: number, key: number, force: number) => [
    on(at, key, 9, force),
    off(at + 60, key, 9),
  ];

  it('are kept from a MIDI file: which drum, where in its bar, how hard', () => {
    // Two bars of four quarters: a tune of whole notes, a kick on one and three, a snare on two and four, and a noise that no kit has.
    const beat = 480;
    const tune = [on(0, 60), off(4 * beat, 60), on(4 * beat, 62), off(8 * beat, 62)];
    const kit = [0, 1].flatMap((bar) => [
      ...struck(bar * 4 * beat, 36, 110),
      ...struck((bar * 4 + 1) * beat, 38, 90),
      ...struck((bar * 4 + 2) * beat, 36, 100),
      ...struck((bar * 4 + 3) * beat, 38, 127),
    ]);
    const song = readMidi(midiFile([track(tune), track([...kit, ...struck(beat / 2, 27, 80)])]));
    expect(song.parts).toHaveLength(1);
    const bar = [
      hit(0, 36, 110),
      hit(QUARTER, 38, 90),
      hit(2 * QUARTER, 36),
      hit(3 * QUARTER, 38, 127),
    ];
    expect(song.sheet.bars.map(({ drums }) => drums)).toEqual([bar, bar]);
    expect(song.remarks).toContain(
      '1 stroke is of noises that the drum kit has not, and left out.',
    );
    // They come along when the song is added, unless somebody says no.
    expect(pageOf(song, usualPick(song)).bars[1]!.drums).toEqual(bar);
    expect(pageOf(song, { ...usualPick(song), drums: false }).bars.some(({ drums }) => drums)).toBe(
      false,
    );
  });

  it('keep the bars in which only they play', () => {
    // The drums begin a bar before the tune and go on for a bar after it.
    const beat = 480;
    const tune = [on(4 * beat, 60), off(8 * beat, 60)];
    const kit = [0, 1, 2].flatMap((bar) => struck(bar * 4 * beat, 36, 100));
    const song = readMidi(midiFile([track(tune), track(kit)]));
    expect(song.sheet.bars.map(({ drums }) => drums?.length ?? 0)).toEqual([1, 1, 1]);
    expect(pageOf(song, usualPick(song)).bars).toHaveLength(3);
    // Without its drums, the page begins where the tune does.
    expect(pageOf(song, { ...usualPick(song), drums: false }).bars).toHaveLength(1);
  });

  it('are kept from MusicXML: by the drum that a note names, or by where it stands', () => {
    const drum = (id: string, key: number) =>
      `<score-instrument id="${id}"><instrument-name>x</instrument-name></score-instrument><midi-instrument id="${id}"><midi-channel>10</midi-channel><midi-unpitched>${key + 1}</midi-unpitched></midi-instrument>`;
    const stroke = (id: string, more = '') =>
      `<note><unpitched><display-step>F</display-step><display-octave>4</display-octave></unpitched><duration>12</duration><instrument id="${id}"/>${more}</note>`;
    const placed = (step: string, octave: number, more = '') =>
      `<note><unpitched><display-step>${step}</display-step><display-octave>${octave}</display-octave></unpitched><duration>12</duration>${more}</note>`;
    const accent = '<notations><articulations><accent/></articulations></notations>';
    const head =
      '<attributes><divisions>12</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>';
    const tune = `<note><pitch><step>C</step><octave>4</octave></pitch><duration>48</duration></note>`;
    const xml = `<score-partwise><part-list>
      <score-part id="P1"><part-name>Piano</part-name></score-part>
      <score-part id="P2"><part-name>Drumset</part-name>${drum('K', 36)}${drum('S', 38)}</score-part>
      </part-list>
      <part id="P1"><measure number="1">${head}${tune}</measure><measure number="2">${tune}</measure></part>
      <part id="P2"><measure number="1">${head}${stroke('K')}${stroke('S', accent)}${stroke('K')}${stroke('S')}</measure>
      <measure number="2">${placed('F', 4)}${placed('C', 5, '<notehead parentheses="yes">normal</notehead>')}${placed('G', 5)}${placed('G', 5, '<notehead>circle-x</notehead>')}</measure></part>
      </score-partwise>`;
    const song = readMusicXml(parseXml(xml));
    expect(song.parts.map(({ name }) => name)).toEqual(['Piano']);
    expect(song.remarks.join(' ')).not.toMatch(/drum/i);
    expect(song.sheet.bars.map(({ drums }) => drums)).toEqual([
      [hit(0, 36), hit(QUARTER, 38, ACCENT), hit(2 * QUARTER, 36), hit(3 * QUARTER, 38)],
      [hit(0, 36), hit(QUARTER, 38, GHOST), hit(2 * QUARTER, 42), hit(3 * QUARTER, 46)],
    ]);
  });

  it('are kept from a MuseScore file: on a staff of drums a note is the number of its drum', () => {
    const chord = (inside: string, more = '') =>
      `<Chord><durationType>quarter</durationType>${more}${inside}</Chord>`;
    const note = (pitch: number) => `<Note><pitch>${pitch}</pitch><tpc>14</tpc></Note>`;
    const time = '<TimeSig><sigN>4</sigN><sigD>4</sigD></TimeSig>';
    const accent = '<Articulation><subtype>articAccentAbove</subtype></Articulation>';
    const xml = `<museScore version="4.40"><Score>
      <Part><Staff id="1"><StaffType group="pitched"><name>stdNormal</name></StaffType></Staff><trackName>Piano</trackName><Instrument><longName>Piano</longName></Instrument></Part>
      <Part><Staff id="2"><StaffType group="percussion"><name>perc5Line</name></StaffType></Staff><trackName>Drumset</trackName><Instrument><longName>Drumset</longName><useDrumset>1</useDrumset></Instrument></Part>
      <Staff id="1"><Measure><voice>${time}<Chord><durationType>whole</durationType>${note(60)}</Chord></voice></Measure></Staff>
      <Staff id="2"><Measure><voice>${time}${chord(note(36) + note(42))}${chord(note(38), accent)}<Rest><durationType>quarter</durationType></Rest>${chord(note(49))}</voice></Measure></Staff>
      </Score></museScore>`;
    const song = readMuseScore(parseXml(xml));
    expect(song.parts.map(({ name }) => name)).toEqual(['Piano']);
    expect(song.sheet.voices).toHaveLength(1);
    expect(song.remarks.join(' ')).not.toMatch(/drum/i);
    expect(song.sheet.bars.map(({ drums }) => drums)).toEqual([
      [hit(0, 36), hit(0, 42), hit(QUARTER, 38, ACCENT), hit(3 * QUARTER, 49)],
    ]);
  });
});
