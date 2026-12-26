import { describe, expect, it } from 'vitest';
import { FileTrouble, partnersOf, songOf, type FileSong } from '../src/engine/files/filesong';
import { readMuseScore } from '../src/engine/files/musescore';
import { readMusicXml } from '../src/engine/files/musicxml';
import { parseXml } from '../src/engine/files/xml';
import { writeSheet } from '../src/engine/score/abc';
import {
  barLength,
  eventTicks,
  hasPickup,
  inForce,
  signatureOf,
  sounding,
  type Sheet,
  type SheetEvent,
} from '../src/engine/score/sheet';
import { tameTuplets } from '../src/engine/files/tuplets';
import { LETTERS } from '../src/engine/music/notes';
import { museScoreOf } from './helpers/musescore';
import { musicXmlOf } from './helpers/musicxml';
import { madeUpSheet } from './helpers/sheets';

/** Everything about a sheet that a file has to keep, in a form in which two can be compared. */
function facts(sheet: Sheet, tells: { mode?: boolean } = {}) {
  const holds = inForce(sheet);
  const says = (what: (event: Sheet['bars'][number]['voices'][number][number]) => unknown) =>
    sheet.bars.flatMap((bar, b) =>
      bar.voices.flatMap((events, v) => {
        let at = 0;
        return events.flatMap((event) => {
          const said = what(event);
          const here = `${b}/${v} ${Math.round(at / 315)}`;
          at += eventTicks(event);
          return said === undefined ? [] : [`${here} ${JSON.stringify(said)}`];
        });
      }),
    );
  const near = (ticks: number) => Math.round(ticks / 315);
  const keys = holds.map((h) => `${signatureOf(h.key)}${tells.mode === false ? '' : h.key.mode}`);
  return {
    names: [sheet.title, sheet.composer],
    voices: sheet.voices.map((v) => v.staff),
    bars: sheet.bars.length,
    pickup: hasPickup(sheet),
    notes: sounding(sheet).map((n) => `${n.voice} ${n.midi} ${near(n.start)} ${near(n.dur)}`),
    keys,
    meters: holds.map((h) => `${h.meter.num}/${h.meter.den}`),
    clefs: holds.map((h) => h.clefs.join()),
    repeats: sheet.bars.map(
      (bar, b) =>
        [bar.opens && 'opens', bar.closes && 'closes', bar.ending].filter(Boolean).join() +
        // A page has a double line before a new key, whether or not the file says so.
        (b + 1 < keys.length && (bar.double || (keys[b + 1] !== keys[b] && !bar.closes))
          ? ' double'
          : ''),
    ),
    words: says((e) => (e.word ? [e.word, !!e.joined] : undefined)),
    chords: says((e) => e.chord),
    signs: says((e) => e.signs),
    grace: says((e) => e.grace?.map((p) => [p.letter, p.alter, p.octave])),
    names2: says((e) =>
      e.pitches.length ? e.pitches.map((p) => `${p.letter}${p.alter}`) : undefined,
    ),
    tempo: sheet.tempo ? Math.round(sheet.tempo) : undefined,
  };
}

const whole = (song: FileSong) => songOf(song, song.tune, partnersOf(song));
/** Made-up sheets in which every voice has something to say, for a file is read without empty ones. */
const sheets = Array.from({ length: 400 }, (_, seed) => madeUpSheet(seed + 1)).filter((sheet) =>
  sheet.voices.every((_, v) =>
    sheet.bars.some((bar) => bar.voices[v]!.some((e) => e.pitches.length)),
  ),
);
/** The same sheet, having gone through what every file goes through. */
const same = (sheet: Sheet) =>
  songOf(
    { sheet, parts: [], marks: [], tune: 0, remarks: [] },
    0,
    sheet.voices.map((_, v) => v).slice(1),
  );

describe('files of notation programs', () => {
  it('are read as they were written: MusicXML', () => {
    let count = 0;
    for (const sheet of sheets) {
      const song = readMusicXml(parseXml(musicXmlOf(sheet)));
      expect({ ...facts(whole({ ...song, tune: 0 })) }, sheet.title).toEqual(facts(same(sheet)));
      count += 1;
    }
    expect(count).toBeGreaterThan(380);
  });

  it('are read as they were written: MuseScore', () => {
    for (const sheet of sheets) {
      const song = readMuseScore(parseXml(museScoreOf(sheet)));
      expect(facts(whole({ ...song, tune: 0 }), { mode: false }), sheet.title).toEqual(
        facts(same(sheet), { mode: false }),
      );
    }
  });
});

/** What a song sounds like: voice, key, and where it begins and how long it lasts in quarter notes. */
const heard = (song: FileSong, sheet = whole(song)) =>
  sounding(sheet).map((n) => `${n.voice}:${n.midi} ${n.start / Q}+${n.dur / Q}`);
const Q = 20160;

/** A page of MusicXML with one bar of notes to a string, one part to a list. Quarter notes count 12. */
function page(parts: string[][], about = '<key><fifths>0</fifths></key>'): FileSong {
  const list = parts.map(
    (_, i) => `<score-part id="P${i}"><part-name>Part ${i}</part-name></score-part>`,
  );
  const inside = parts.map(
    (bars, i) =>
      `<part id="P${i}">${bars
        .map((bar, b) => {
          const head = `<attributes><divisions>12</divisions>${about}<time><beats>4</beats><beat-type>4</beat-type></time></attributes>`;
          return `<measure number="${b + 1}">${b === 0 && !bar.startsWith('<attributes>') ? head : ''}${bar}</measure>`;
        })
        .join('')}</part>`,
  );
  return readMusicXml(
    parseXml(
      `<score-partwise><part-list>${list.join('')}</part-list>${inside.join('')}</score-partwise>`,
    ),
  );
}
const note = (pitch: string, duration: number, more = '', first = '') =>
  `<note>${first}<pitch><step>${pitch[0]}</step>${/#/.test(pitch) ? '<alter>1</alter>' : ''}<octave>${pitch.at(-1)}</octave></pitch>${duration ? `<duration>${duration}</duration>` : ''}${more}</note>`;

describe('MusicXML from the wild', () => {
  it('puts a clarinet where it sounds, with its key and its chords', () => {
    const song = page([
      [
        `<attributes><divisions>12</divisions><key><fifths>2</fifths><mode>major</mode></key><time><beats>4</beats><beat-type>4</beat-type></time><transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose></attributes>
           <harmony><root><root-step>A</root-step></root><kind>dominant</kind></harmony>${note('D4', 24)}${note('F#4', 24)}`,
      ],
    ]);
    expect(heard(song)).toEqual(['0:60 0+2', '0:64 2+2']);
    expect(song.sheet.key).toEqual({ tonic: { letter: 'C', alter: 0 }, mode: 'major' });
    expect(song.marks).toEqual([{ bar: 0, at: 0, chord: 'G7' }]);
    expect(song.sheet.bars[0]!.voices[0]![1]!.pitches[0]).toMatchObject({ letter: 'E', alter: 0 });
  });

  it('writes a guitar an octave higher than it sounds', () => {
    const song = page([
      [
        `<attributes><divisions>12</divisions><clef><sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change></clef></attributes>${note('E3', 48)}`,
      ],
    ]);
    expect(song.sheet.voices[0]!.clef).toBe('treble-8');
    expect(song.sheet.bars[0]!.voices[0]![0]!.pitches[0]).toMatchObject({ letter: 'E', octave: 4 });
    expect(heard(song)).toEqual(['0:52 0+4']);
  });

  it('leaves drums out that it cannot tell apart, and says so', () => {
    const drum =
      '<note><unpitched><display-step>C</display-step></unpitched><duration>48</duration></note>';
    const song = page([[note('C4', 48)], [drum]]);
    expect(song.parts).toEqual([{ name: 'Part 0', voices: [0] }]);
    expect(song.remarks).toEqual([
      'The drums are left out: the file does not say which drum each of their notes is.',
    ]);
    expect(song.sheet.bars[0]!.drums).toBeUndefined();
  });

  it('says when the page sends the reader back', () => {
    const song = page([
      [
        note('C4', 48),
        `${note('D4', 48)}<direction><direction-type><words>D.C.</words></direction-type><sound dacapo="yes"/></direction>`,
      ],
    ]);
    expect(song.remarks.join()).toContain('plays straight on');
    expect(whole(song).bars[1]!.voices[0]![0]!.signs).toBe('!D.C.!');
  });

  it('trusts the length where a dot is missing, and the shape where a third is rounded', () => {
    const third =
      '<type>eighth</type><time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>';
    const dotless = page([[note('C4', 18, '<type>quarter</type>') + note('D4', 30)]]);
    expect(heard(dotless)).toEqual(['0:60 0+1.5', '0:62 1.5+2.5']);
    // Thirds of ten: 3, 3 and 4.
    const song = readMusicXml(
      parseXml(
        `<score-partwise><part id="P"><measure><attributes><divisions>10</divisions><time><beats>2</beats><beat-type>4</beat-type></time></attributes>${note('C4', 3, third)}${note('D4', 3, third)}${note('E4', 4, third)}${note('F4', 10, '<type>quarter</type>')}</measure></part></score-partwise>`,
      ),
    );
    expect(sounding(song.sheet).map((n) => Math.round(n.start))).toEqual([
      0,
      Q / 3,
      (2 * Q) / 3,
      Q,
    ]);
  });

  it('goes back and forth in a bar as far as it is told, and no further', () => {
    const go = (where: 'backup' | 'forward', by: number) =>
      `<${where}><duration>${by}</duration></${where}>`;
    const half = (pitch: string, voice: number, more = '') =>
      note(pitch, 24, `<voice>${voice}</voice>${more}`);
    const song = page([
      [half('C5', 1) + half('D5', 1) + go('backup', 24) + half('G4', 2)],
      // The second half of a held note before the first.
      [
        go('forward', 24) +
          half('C3', 1, '<tie type="stop"/>') +
          go('backup', 48) +
          half('C3', 1, '<tie type="start"/>'),
      ],
    ]);
    expect(heard(song, song.sheet)).toEqual(['0:72 0+2', '0:74 2+2', '1:67 2+2', '2:48 0+4']);
  });

  it('leaves out what another instrument plays, printed small for orientation', () => {
    const song = page([
      [note('C4', 24, '', '<cue/>') + note('E5', 24, '', '<chord/>') + note('G4', 24)],
    ]);
    expect(heard(song)).toEqual(['0:76 0+2', '0:67 2+2']);
  });

  it('holds the two staves of one instrument together, and no others', () => {
    const [up, down] = [1, 2].map((staff) => `<voice>${staff}</voice><staff>${staff}</staff>`);
    const back = '<backup><duration>48</duration></backup>';
    const song = page([
      [note('C5', 48)],
      [note('E4', 48)],
      [note('G4', 48, up) + back + note('C3', 48, down)],
    ]);
    // Two that are called the same are two all the same.
    const twins = { ...song, parts: song.parts.map((part) => ({ ...part, name: 'Violin' })) };
    const line = (one: FileSong) =>
      writeSheet(songOf(one, 0, [1, 2, 3]))
        .abc.split('\n')
        .find((text) => text.startsWith('%%score'));
    expect(line(song)).toBe('%%score 1 | 2 | {3 | 4}');
    expect(line(twins)).toBe('%%score 1 | 2 | {3 | 4}');
    // The left hand by itself needs no brace.
    expect(writeSheet(songOf(song, 0, [3])).abc).toContain('%%score 1 | 2\n');
  });

  it('takes little notes at the end of a bar to the note they lead to', () => {
    const song = page([[note('C4', 48) + note('D4', 0, '', '<grace/>'), note('E4', 48)]]);
    const [first, second] = song.sheet.bars.map((bar) => bar.voices[0]!);
    expect(first!.map((e) => e.grace)).toEqual([undefined]);
    expect(second![0]!.grace).toEqual([{ letter: 'D', alter: 0, octave: 4 }]);
  });

  it('lets a part count for itself: twelve eighths beside four quarters', () => {
    const own =
      '<attributes><divisions>12</divisions><time><beats>12</beats><beat-type>8</beat-type></time></attributes>';
    const eighths = Array.from({ length: 12 }, () => note('C3', 6, '<type>eighth</type>')).join('');
    const song = page([[note('C5', 48)], [own + eighths]]);
    const low = sounding(song.sheet).filter((n) => n.voice === 1);
    expect(low.map((n) => Math.round((n.start / Q) * 3))).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
    ]);
    expect(song.sheet.bars).toHaveLength(1);
    // It also goes back and forth by its own count, and measures itself by the
    // time signature of that very bar.
    const time = (beats: number, type: number) =>
      `<attributes><time><beats>${beats}</beats><beat-type>${type}</beat-type></time></attributes>`;
    const dotted = (pitch: string, voice: number) =>
      note(pitch, 18, `<voice>${voice}</voice><type>quarter</type><dot/>`);
    const later = page([
      [note('C5', 48), time(3, 4) + note('D5', 36)],
      [
        note('C3', 48),
        `${time(9, 8)}${dotted('E3', 1).repeat(3)}<backup><duration>36</duration></backup>${dotted('G3', 2)}`,
      ],
    ]);
    expect(heard(later, later.sheet).slice(2)).toEqual([
      '1:48 0+4',
      '1:52 4+1',
      '1:52 5+1',
      '1:52 6+1',
      '2:55 5+1',
    ]);
  });

  it('reads a file that goes bar by bar through all parts', () => {
    const song = readMusicXml(
      parseXml(
        `<score-timewise><part-list><score-part id="A"><part-name>High</part-name></score-part><score-part id="B"><part-name>Low</part-name></score-part></part-list>
        <measure number="1"><part id="A"><attributes><divisions>1</divisions></attributes>${note('C5', 4)}</part><part id="B"><attributes><divisions>1</divisions></attributes>${note('C3', 4)}</part></measure>
        <measure number="2"><part id="A">${note('D5', 4)}</part><part id="B">${note('G3', 4)}</part></measure></score-timewise>`,
      ),
    );
    expect(song.parts.map((p) => p.name)).toEqual(['High', 'Low']);
    expect(sounding(song.sheet).map((n) => `${n.voice}:${n.midi}`)).toEqual([
      '0:72',
      '0:74',
      '1:48',
      '1:55',
    ]);
  });

  it('names chords the way musicians do', () => {
    const chord = (kind: string, more = '') =>
      `<harmony><root><root-step>B</root-step><root-alter>-1</root-alter></root><kind>${kind}</kind>${more}</harmony>${note('C4', 12)}`;
    const degree = (value: number, alter: number, type: string) =>
      `<degree><degree-value>${value}</degree-value><degree-alter>${alter}</degree-alter><degree-type>${type}</degree-type></degree>`;
    const song = page([
      [
        chord('major-seventh') +
          chord('half-diminished') +
          chord('dominant', degree(9, -1, 'add')) +
          chord('major', '<bass><bass-step>D</bass-step></bass>'),
        chord('none') + chord('suspended-fourth', degree(7, 0, 'add')),
      ],
    ]);
    expect(song.marks.map((m) => m.chord)).toEqual([
      'Bbmaj7',
      'Bbm7b5',
      'Bb7b9',
      'Bb/D',
      'Bb7sus4',
    ]);
  });
});

/** A MuseScore file: one instrument with the staves given, each a list of bars. */
function museScore(
  staves: string[][],
  { version = '3.01', part = '', heads = [] as string[] } = {},
): FileSong {
  const list = staves.map((_, i) => `<Staff id="${i + 1}">${heads[i] ?? ''}</Staff>`).join('');
  const bars = staves.map(
    (measures, i) =>
      `<Staff id="${i + 1}">${measures.map((m) => (m.startsWith('<Measure') ? m : `<Measure>${m}</Measure>`)).join('')}</Staff>`,
  );
  return readMuseScore(
    parseXml(
      `<museScore version="${version}"><Score><Part>${list}<Instrument>${part}</Instrument></Part>${bars.join('')}</Score></museScore>`,
    ),
  );
}
const head = (midi: number, name = 14, more = '') =>
  `<Note>${more}<pitch>${midi}</pitch><tpc>${name}</tpc></Note>`;
const chord = (type: string, notes: string, more = '') =>
  `<Chord>${more}<durationType>${type}</durationType>${notes}</Chord>`;
const common = '<TimeSig><sigN>4</sigN><sigD>4</sigD></TimeSig>';

describe('MuseScore from the wild', () => {
  it('reads files of version 2, which mix the voices of a bar', () => {
    const song = museScore(
      [
        [
          `${common}<Chord><durationType>half</durationType><Slur type="start" id="9"/>${head(72)}</Chord>
           <Tuplet id="1"><normalNotes>2</normalNotes><actualNotes>3</actualNotes></Tuplet>
           ${chord('quarter', head(74, 16), '<Tuplet>1</Tuplet>').repeat(3)}
           <tick>0</tick>${chord('whole', `<Note><Tie id="4"></Tie><pitch>60</pitch><tpc>14</tpc></Note>`, '<track>1</track>')}`,
          `<Rest><durationType>measure</durationType><duration z="4" n="4"/></Rest>
           <tick>1920</tick>${chord('half', `<Note><endSpanner id="4"/><pitch>60</pitch><tpc>14</tpc></Note>`, '<track>1</track>')}`,
        ],
      ],
      { version: '2.06' },
    );
    const third = 2 + 2 / 3;
    expect(heard(song).map((n) => n.replace(/(\.\d{3})\d+/g, '$1'))).toEqual([
      '0:72 0+2',
      '0:74 2+0.666',
      `0:74 ${String(third).slice(0, 5)}+0.666`,
      '0:74 3.333+0.666',
      '1:60 0+6',
    ]);
  });

  it('reads the key and the chords of version 4', () => {
    const song = museScore(
      [
        [
          `<voice><KeySig><concertKey>-3</concertKey><mode>minor</mode></KeySig>${common}<Harmony><harmonyInfo><name>m7</name><root>14</root></harmonyInfo></Harmony>${chord('whole', head(60))}</voice>`,
        ],
      ],
      { version: '4.20' },
    );
    expect(song.sheet.key).toEqual({ tonic: { letter: 'C', alter: 0 }, mode: 'minor' });
    expect(song.marks).toEqual([{ bar: 0, at: 0, chord: 'Cm7' }]);
  });

  it('plays what stands under a line with 8va an octave higher', () => {
    const song = museScore([
      [
        `<voice>${common}${chord('half', head(60))}<Spanner type="Ottava"><Ottava><subtype>8va</subtype></Ottava><next><location><measures>1</measures></location></next></Spanner>${chord('half', head(62, 16))}</voice>`,
        `<voice>${chord('half', head(64, 18))}${chord('half', head(65, 13))}</voice>`,
      ],
    ]);
    expect(heard(song)).toEqual(['0:60 0+2', '0:74 2+2', '0:76 4+2', '0:65 6+2']);
  });

  it('puts little notes after a note in their right order', () => {
    const little = (midi: number, name: number) =>
      `<Chord><grace16after/><durationType>16th</durationType>${head(midi, name)}</Chord>`;
    const song = museScore([
      [
        `<voice>${common}${little(62, 16)}${little(64, 18)}${chord('half', head(60))}${chord('half', head(65, 13))}</voice>`,
      ],
    ]);
    const [first, second] = song.sheet.bars[0]!.voices[0]!;
    expect(first!.grace).toBeUndefined();
    expect(second!.grace!.map((p) => p.letter)).toEqual(['E', 'D']);
  });

  it('leaves out a head that is not printed, unless another voice has it at that moment', () => {
    const hidden = '<visible>0</visible>';
    const song = museScore([
      [
        `<voice>${common}${chord('half', head(60, 14, hidden))}${chord('half', head(62, 16, hidden))}</voice>
         <voice>${chord('half', head(60))}${chord('half', head(65, 13))}</voice>`,
      ],
    ]);
    const all = sounding(song.sheet).map((n) => `${n.midi} ${n.start / Q}`);
    expect(all).toEqual(['60 0', '60 0', '65 2']);
    // Where nothing of it is left there is nothing to see either, nor of a small rest.
    const small = '<Rest><small>1</small><durationType>half</durationType></Rest>';
    const cue = museScore([
      [
        `<voice>${common}${chord('half', head(72))}${chord('half', head(74, 16))}</voice>
         <voice>${small}${chord('half', head(60, 14, hidden))}</voice>
         <voice>${small}${chord('half', head(65, 13))}</voice>`,
      ],
    ]);
    const [, ...others] = whole(cue).bars[0]!.voices;
    expect(others.flat().filter((e) => !e.pitches.length && !e.unseen)).toEqual([]);
    expect(heard(cue)).toEqual(['0:72 0+2', '0:74 2+2', '1:65 2+2']);
  });

  it('takes the words of the first verse, whichever stands first in the file', () => {
    const verse = (no: number, text: string) =>
      `<Lyrics>${no ? `<no>${no}</no>` : ''}<text>${text}</text></Lyrics>`;
    const song = museScore([
      [
        `<voice>${common}${chord('half', head(60), verse(1, 'then') + verse(0, 'first'))}${chord('half', head(62, 16), verse(0, 'and') + verse(1, 'on'))}</voice>`,
      ],
    ]);
    expect(song.sheet.bars[0]!.voices[0]!.map((e) => e.word)).toEqual(['first', 'and']);
  });

  it('lets a staff count for itself, and reads two notes that alternate as they last together', () => {
    const own =
      '<TimeSig><stretchN>3</stretchN><stretchD>2</stretchD><sigN>12</sigN><sigD>8</sigD></TimeSig>';
    const song = museScore([
      [`<voice>${common}${chord('whole', head(72))}</voice>`],
      [`<voice>${own}${chord('eighth', head(48)).repeat(12)}</voice>`],
    ]);
    const low = sounding(song.sheet).filter((n) => n.voice === 1);
    expect(low.map((n) => Math.round((3 * n.start) / Q))).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
    ]);
    // It may be the first staff that does so: then the others are measured by it.
    const first = museScore([
      [`<voice>${own}${chord('eighth', head(72)).repeat(12)}</voice>`],
      [
        `<voice>${common}${chord('half', head(48))}<location><fractions>1/4</fractions></location>${chord('quarter', head(50, 16))}</voice>`,
      ],
    ]);
    expect(barLength(first.sheet.bars[0]!)).toBe(6 * Q);
    expect(heard(first).filter((n) => !n.startsWith('0:'))).toEqual(['1:48 0+3', '1:50 4.5+1.5']);
    const both = museScore([
      [
        `<voice>${common}${chord('whole', head(60), '<duration>1/2</duration>')}${chord('whole', head(64, 18), '<duration>1/2</duration>')}</voice>`,
      ],
    ]);
    expect(heard(both)).toEqual(['0:60 0+2', '0:64 2+2']);
  });

  it('passes over a staff that repeats another one as numbers on strings', () => {
    const song = museScore(
      [
        [`<voice>${common}${chord('whole', head(60))}</voice>`],
        [`<voice>${chord('whole', head(60))}</voice>`],
      ],
      { heads: ['', '<linkedTo>1</linkedTo><StaffType group="tablature"/>'] },
    );
    expect(song.sheet.voices).toHaveLength(1);
  });

  it('refuses what a MuseScore from before 2015 has saved', () => {
    expect(() => museScore([['']], { version: '1.14' })).toThrow(FileTrouble);
  });
});

// The shape in which players share a song of today: a piano, horns that are written
// in another key than they sound, a bass with its strings below, and a drum kit.
describe('a small band in one file', () => {
  const SOUNDS = ['0:72 0+4', '1:48 0+4', '2:60 0+4', '3:58 0+4', '4:28 0+4'];

  it('is heard where it sounds: MuseScore 4', () => {
    const whole = (midi: number, concert: number, written = concert) =>
      `<Measure><voice><KeySig><concertKey>0</concertKey></KeySig>${common}${chord('whole', `<Note><pitch>${midi}</pitch><tpc>${concert}</tpc><tpc2>${written}</tpc2></Note>`)}</voice></Measure>`;
    const pitched = '<StaffType group="pitched"><name>stdNormal</name></StaffType>';
    const parts = [
      {
        name: 'Piano',
        staves: [pitched, `${pitched}<defaultClef>F</defaultClef>`],
        bars: [whole(72, 14), whole(48, 14)],
      },
      {
        name: 'Alto Saxophone',
        about:
          '<transposeDiatonic>-5</transposeDiatonic><transposeChromatic>-9</transposeChromatic>',
        staves: [pitched],
        bars: [whole(60, 14, 17)],
      },
      {
        name: 'Tenor Saxophone',
        about:
          '<transposeDiatonic>-8</transposeDiatonic><transposeChromatic>-14</transposeChromatic>',
        staves: [pitched],
        bars: [whole(58, 12, 14)],
      },
      {
        name: 'Bass Guitar',
        about:
          '<transposeDiatonic>-7</transposeDiatonic><transposeChromatic>-12</transposeChromatic>',
        staves: [
          `${pitched}<defaultClef>F</defaultClef>`,
          '<linkedTo>6</linkedTo><StaffType group="tablature"><name>tab4StrCommon</name></StaffType>',
        ],
        bars: [whole(28, 18), whole(28, 18)],
      },
      {
        name: 'Drumset',
        about: '<useDrumset>1</useDrumset><clef>PERC</clef>',
        staves: ['<StaffType group="percussion"><name>perc5Line</name></StaffType>'],
        bars: [whole(36, 14)],
      },
    ];
    let staff = 0;
    const heads = parts.map(
      ({ name, about = '', staves }) =>
        `<Part>${staves.map((head) => `<Staff id="${++staff}">${head}</Staff>`).join('')}<trackName>${name}</trackName><Instrument><longName>${name}</longName>${about}</Instrument></Part>`,
    );
    const music = parts
      .flatMap((part) => part.bars)
      .map((bar, i) => `<Staff id="${i + 1}">${bar}</Staff>`);
    const song = readMuseScore(
      parseXml(
        `<museScore version="4.40"><Score>${heads.join('')}${music.join('')}</Score></museScore>`,
      ),
    );
    expect(song.parts).toEqual([
      { name: 'Piano', voices: [0, 1] },
      { name: 'Alto Saxophone', voices: [2] },
      { name: 'Tenor Saxophone', voices: [3] },
      { name: 'Bass Guitar', voices: [4] },
    ]);
    expect(heard(song, song.sheet)).toEqual(SOUNDS);
    // The drums are no part of the page, and they are kept: on its staff a note's height is the drum's number.
    expect(song.remarks).toEqual([]);
    expect(song.sheet.bars.map(({ drums }) => drums)).toEqual([[{ at: 0, key: 36, loud: 100 }]]);
  });

  it('is heard where it sounds: MusicXML', () => {
    const about = (inside: string) =>
      `<attributes><divisions>12</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>${inside}</attributes>`;
    const shifted = (steps: number, semitones: number, octaves: number) =>
      `<transpose><diatonic>${steps}</diatonic><chromatic>${semitones}</chromatic><octave-change>${octaves}</octave-change></transpose>`;
    const strings =
      '<notations><technical><string>4</string><fret>0</fret></technical></notations>';
    const song = page([
      [
        `${about('<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>')}${note('C5', 48, '<staff>1</staff>')}<backup><duration>48</duration></backup>${note('C3', 48, '<staff>2</staff>')}`,
      ],
      [`${about(shifted(-5, -9, 0))}${note('A4', 48)}`],
      [`${about(shifted(-1, -2, -1))}${note('C5', 48)}`],
      [
        `${about(`<staves>2</staves><clef number="1"><sign>F</sign><line>4</line></clef><clef number="2"><sign>TAB</sign><line>5</line></clef>${shifted(0, 0, -1)}`)}${note('E2', 48, '<staff>1</staff>')}<backup><duration>48</duration></backup>${note('E2', 48, `<staff>2</staff>${strings}`)}`,
      ],
      [
        `${about('<clef><sign>percussion</sign></clef>')}<note><unpitched><display-step>F</display-step><display-octave>4</display-octave></unpitched><duration>48</duration></note>`,
      ],
    ]);
    expect(song.parts.map((part) => part.voices)).toEqual([[0, 1], [2], [3], [4]]);
    expect(heard(song, song.sheet)).toEqual(SOUNDS);
    // Where the file does not say which drum a note is, the place on the staff says it: the lowest space is the kick.
    expect(song.remarks).toEqual([]);
    expect(song.sheet.bars.map(({ drums }) => drums)).toEqual([[{ at: 0, key: 36, loud: 100 }]]);
  });
});

describe('runs with an unusual number of notes', () => {
  const run = (n: number, of: number, base: 16 | 32) =>
    Array.from({ length: n }, (_, i): SheetEvent => ({
      pitches: [{ letter: LETTERS[i % 7]!, alter: 0, octave: 4 }],
      shape: { base, dots: 0 },
      tuplet: { n, of },
      ...(i === 0 ? { opens: true } : {}),
    }));

  it('are written as smaller ones that last as long together', () => {
    for (const [n, of, base] of [
      [11, 8, 32],
      [13, 8, 32],
      [10, 8, 32],
      [12, 8, 32],
      [17, 16, 32],
    ] as const) {
      const before = run(n, of, base);
      const { events } = tameTuplets(before);
      expect(events.every((e) => (e.tuplet?.n ?? 1) <= 9)).toBe(true);
      expect(events.map((e) => e.pitches[0]?.letter)).toEqual(
        before.map((e) => e.pitches[0]!.letter),
      );
      const sum = (some: readonly SheetEvent[]) => some.reduce((s, e) => s + eventTicks(e), 0);
      expect(Math.abs(sum(events) - sum(before)), `${n} in the time of ${of}`).toBeLessThan(40);
    }
  });

  it('are shared out as evenly as they can be', () => {
    /** Each smaller run, as "how many in the time of how many of which shape". */
    const runs = (n: number, of: number, base: 16 | 32) => {
      const out: string[] = [];
      for (const { opens, tuplet, shape } of tameTuplets(run(n, of, base)).events) {
        const now = `${tuplet ? `${tuplet.n}:${tuplet.of}` : 'plain'} ${shape.base}`;
        if (opens || out.at(-1) !== now) out.push(now);
      }
      return out;
    };
    expect(runs(10, 8, 32)).toEqual(['5:4 32', '5:4 32']);
    expect(runs(11, 8, 32)).toEqual(['6:4 32', '5:4 32']);
    expect(runs(13, 8, 16)).toEqual(['7:4 16', '6:4 16']);
    expect(runs(17, 16, 32)).toEqual(['9:8 32', 'plain 32']);
    expect(runs(35, 16, 16)).toEqual(['9:8 32', '9:8 32', 'plain 32', '9:8 32']);
  });

  it('that fit no smaller ones begin as near to their places as can be printed', () => {
    const plain = run(11, 7, 32);
    // The same with two that last twice as long, and one struck twice in a row.
    const [c, d, e, f, g, a, b, ...rest] = run(11, 8, 16);
    const mixed = [
      { ...c!, shape: { base: 8, dots: 0 } as const, word: 'la', chord: 'C' },
      d!,
      e!,
      { ...f!, shape: { base: 8, dots: 0 } as const },
      { ...g!, pitches: f!.pitches },
      a!,
      b!,
      ...rest.slice(0, 2),
    ];
    for (const before of [plain, mixed]) {
      const { events, changed } = tameTuplets(before);
      expect(changed).toBe(true);
      expect(events.some((one) => one.tuplet)).toBe(false);
      const starts = (some: readonly SheetEvent[]) => {
        let at = 0;
        const out: number[] = [];
        some.forEach((one, i) => {
          if (!some[i - 1]?.pitches[0]?.tie) out.push(at);
          at += eventTicks(one);
        });
        return [...out, at];
      };
      const [was, now] = [starts(before), starts(events)];
      expect(now).toHaveLength(was.length);
      now.forEach((at, i) => expect(Math.abs(at - was[i]!)).toBeLessThanOrEqual((4 * Q) / 128 + 9));
      expect(now.at(-1)).toBeCloseTo(was.at(-1)!, -1);
    }
    const { events } = tameTuplets(mixed);
    // A word is sung once, though its note takes two shapes.
    expect(events.length).toBeGreaterThan(mixed.length);
    expect(events.filter((one) => one.word).length).toBe(1);
    expect(events.filter((one) => one.chord).length).toBe(1);
  });

  it('are plain shapes where a number says nothing new', () => {
    const { events, changed } = tameTuplets(run(8, 4, 16));
    expect(changed).toBe(false);
    expect(events.every((e) => !e.tuplet && e.shape.base === 32)).toBe(true);
  });

  it('are left alone where they can be drawn', () => {
    const plain = run(7, 4, 16);
    expect(tameTuplets(plain)).toEqual({ events: plain, changed: false });
  });
});
