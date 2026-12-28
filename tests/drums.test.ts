// The drums of a song: which recording a stroke takes, how they travel in a
// song's text, how the three kinds of file give them up, and where they fall
// when the song is played. Every file here is made up.

import { describe, expect, it } from 'vitest';
import {
  ACCENT,
  drumsFromText,
  drumsToText,
  drumsUsed,
  FIRM,
  GHOST,
  isOnStep,
  keptDrums,
  rowOf,
  STEP,
  stepsIn,
  withStep,
  type DrumHit,
} from '../src/engine/drums/kit';
import { readMidi } from '../src/engine/files/midi';
import { readMuseScore } from '../src/engine/files/musescore';
import { readMusicXml } from '../src/engine/files/musicxml';
import { parseXml } from '../src/engine/files/xml';
import { readPlaced, writeSheet } from '../src/engine/score/abc';
import { parseScore, TICKS_PER_WHOLE } from '../src/engine/score/score';
import { barLength, type Sheet } from '../src/engine/score/sheet';
import { pageOf, usualPick } from '../src/engine/songs/offer';
import { midiFile, track, type Happening } from './helpers/midi';
import { madeUpSheet } from './helpers/sheets';

const QUARTER = TICKS_PER_WHOLE / 4;
const hit = (at: number, key: number, loud = FIRM): DrumHit => ({ at, key, loud });

describe('the drum kit', () => {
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
    // They stay with the song when it is added.
    expect(pageOf(song, usualPick(song)).bars[1]!.drums).toEqual(bar);
  });

  it('keep the bars in which only they play', () => {
    // The drums begin a bar before the tune and go on for a bar after it.
    const beat = 480;
    const tune = [on(4 * beat, 60), off(8 * beat, 60)];
    const kit = [0, 1, 2].flatMap((bar) => struck(bar * 4 * beat, 36, 100));
    const song = readMidi(midiFile([track(tune), track(kit)]));
    expect(song.sheet.bars.map(({ drums }) => drums?.length ?? 0)).toEqual([1, 1, 1]);
    expect(pageOf(song, usualPick(song)).bars).toHaveLength(3);
  });

  it('are kept from MusicXML: by the drum that a note names, or by where it stands', () => {
    const drum = (id: string, key: number) =>
      `<score-instrument id="${id}"><instrument-name>x</instrument-name></score-instrument><midi-instrument id="${id}"><midi-channel>10</midi-channel><midi-unpitched>${key + 1}</midi-unpitched></midi-instrument>`;
    const stroke = (id: string, more = '') =>
      `<note><unpitched><display-step>F</display-step><display-octave>4</display-octave></unpitched><duration>12</duration><instrument id="${id}"/>${more}</note>`;
    const placed = (step: string, octave: number, more = '') =>
      `<note><unpitched><display-step>${step}</display-step><display-octave>${octave}</display-octave></unpitched><duration>12</duration>${more}</note>`;
    const accent = '<notations><articulations><accent/></articulations></notations>';
    const roll =
      '<type>quarter</type><notations><ornaments><tremolo type="single">1</tremolo></ornaments></notations>';
    const head =
      '<attributes><divisions>12</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>';
    const tune = `<note><pitch><step>C</step><octave>4</octave></pitch><duration>48</duration></note>`;
    const xml = `<score-partwise><part-list>
      <score-part id="P1"><part-name>Piano</part-name></score-part>
      <score-part id="P2"><part-name>Drumset</part-name>${drum('K', 36)}${drum('S', 38)}</score-part>
      </part-list>
      <part id="P1"><measure number="1">${head}${tune}</measure><measure number="2">${tune}</measure></part>
      <part id="P2"><measure number="1">${head}${stroke('K')}${stroke('S', accent)}${stroke('K')}${stroke('S', roll)}</measure>
      <measure number="2">${placed('F', 4)}${placed('C', 5, '<notehead parentheses="yes">normal</notehead>')}${placed('G', 5)}${placed('G', 5, '<notehead>circle-x</notehead>')}</measure></part>
      </score-partwise>`;
    const song = readMusicXml(parseXml(xml));
    expect(song.parts.map(({ name }) => name)).toEqual(['Piano']);
    expect(song.remarks.join(' ')).not.toMatch(/drum/i);
    expect(song.sheet.bars.map(({ drums }) => drums)).toEqual([
      [
        hit(0, 36),
        hit(QUARTER, 38, ACCENT),
        hit(2 * QUARTER, 36),
        hit(3 * QUARTER, 38),
        hit(3.5 * QUARTER, 38),
      ],
      [hit(0, 36), hit(QUARTER, 38, GHOST), hit(2 * QUARTER, 42), hit(3 * QUARTER, 46)],
    ]);
  });

  it('are kept from a MuseScore file: on a staff of drums a note is the number of its drum', () => {
    const chord = (inside: string, more = '') =>
      `<Chord><durationType>quarter</durationType>${more}${inside}</Chord>`;
    const note = (pitch: number) => `<Note><pitch>${pitch}</pitch><tpc>14</tpc></Note>`;
    const time = '<TimeSig><sigN>4</sigN><sigD>4</sigD></TimeSig>';
    const accent = '<Articulation><subtype>articAccentAbove</subtype></Articulation>';
    const roll = '<Tremolo><subtype>r8</subtype></Tremolo>';
    const xml = `<museScore version="4.40"><Score>
      <Part><Staff id="1"><StaffType group="pitched"><name>stdNormal</name></StaffType></Staff><trackName>Piano</trackName><Instrument><longName>Piano</longName></Instrument></Part>
      <Part><Staff id="2"><StaffType group="percussion"><name>perc5Line</name></StaffType></Staff><trackName>Drumset</trackName><Instrument><longName>Drumset</longName><useDrumset>1</useDrumset></Instrument></Part>
      <Staff id="1"><Measure><voice>${time}<Chord><durationType>whole</durationType>${note(60)}</Chord></voice></Measure></Staff>
      <Staff id="2"><Measure><voice>${time}${chord(note(36) + note(42))}${chord(note(38), accent)}<Rest><durationType>quarter</durationType></Rest>${chord(note(49), roll)}</voice></Measure></Staff>
      </Score></museScore>`;
    const song = readMuseScore(parseXml(xml));
    expect(song.parts.map(({ name }) => name)).toEqual(['Piano']);
    expect(song.sheet.voices).toHaveLength(1);
    expect(song.remarks.join(' ')).not.toMatch(/drum/i);
    expect(song.sheet.bars.map(({ drums }) => drums)).toEqual([
      [
        hit(0, 36),
        hit(0, 42),
        hit(QUARTER, 38, ACCENT),
        hit(3 * QUARTER, 49),
        hit(3.5 * QUARTER, 49),
      ],
    ]);
  });
});
