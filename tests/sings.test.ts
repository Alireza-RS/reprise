// Who sings a line that a file has, and how one person goes through it.

import { describe, expect, it } from 'vitest';
import { readMusicXml } from '../src/engine/files/musicxml';
import { withRoles } from '../src/engine/files/singers';
import { parseXml } from '../src/engine/files/xml';
import { isAside, partsAmong, sungAs } from '../src/engine/score/names';
import { CHOIR, PERSON, singerOf } from '../src/engine/score/players';
import { atPaceOf, breathsOf, lineOf, personOf } from '../src/engine/score/singer';
import { namesIn, playersOfSheet, sungIn } from '../src/engine/score/who';

interface Typed {
  name: string;
  /** Four quarter notes for each bar, "G4 A4 B4 G4", and a second voice on the same staff. */
  keys: string;
  second?: string;
  hasWords?: boolean;
  sound?: number;
  staves?: 2;
}
const noteOf = (key: string, voice: number, word?: boolean) =>
  key === '-'
    ? `<note><rest/><duration>1</duration><voice>${voice}</voice><type>quarter</type></note>`
    : `<note><pitch><step>${key[0]}</step><octave>${key[1]}</octave></pitch><duration>1</duration><voice>${voice}</voice><type>quarter</type>${word ? '<lyric><syllabic>single</syllabic><text>la</text></lyric>' : ''}</note>`;
/** A page as a notation program writes it, bar by bar with four quarter notes. */
function pageOf(parts: readonly Typed[], forWhat = '') {
  const bars = (text = '') => text.split(' | ').map((bar) => bar.split(' '));
  const list = parts.map(
    ({ name, sound }, i) =>
      `<score-part id="P${i}"><part-name>${name}</part-name><score-instrument id="I${i}"/>${sound === undefined ? '' : `<midi-instrument id="I${i}"><midi-program>${sound + 1}</midi-program></midi-instrument>`}</score-part>`,
  );
  const inside = parts.map(({ keys, second, hasWords }, i) => {
    const others = bars(second);
    const its = bars(keys).map((bar, b) => {
      const time =
        b > 0
          ? ''
          : '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>';
      const more = second && others[b]?.some((key) => key !== '-');
      return `<measure>${time}${bar.map((key) => noteOf(key, 1, hasWords)).join('')}${more ? `<backup><duration>4</duration></backup>${others[b]!.map((key) => noteOf(key, 2)).join('')}` : ''}</measure>`;
    });
    return `<part id="P${i}">${its.join('')}</part>`;
  });
  return readMusicXml(
    parseXml(
      `<score-partwise><part-list>${list.join('')}</part-list>${inside.join('')}</score-partwise>`,
    ),
    forWhat,
  );
}
const HIGH = 'G4 A4 B4 G4 | C5 B4 A4 G4 | D5 C5 B4 A4 | G4 G4 A4 B4';
const LOW = 'C3 D3 E3 C3 | F3 E3 D3 C3 | G3 F3 E3 D3 | C3 C3 D3 E3';
const PIANO: Typed = { name: 'Piano', keys: HIGH, sound: 0 };

describe('who sings a page', () => {
  it('is one person where there is one line with words, whatever sound it was given', () => {
    const { sheet } = pageOf([{ name: 'Voice', keys: HIGH, hasWords: true, sound: 68 }, PIANO]);
    expect(sheet.voices.map(({ program }) => program)).toEqual([PERSON, 0]);
    expect(sungIn(sheet)).toEqual([true, false]);
    expect(playersOfSheet(sheet)[0]).toBe('soprano');
  });

  it('is a choir where four lines are sung, and two people where a duet is', () => {
    const four = ['Soprano', 'Alto', 'Tenor', 'Bass'].map((name, i) => ({
      ...{ name, keys: i < 2 ? HIGH : LOW, hasWords: true },
    }));
    const programs = (parts: Typed[], forWhat?: string) =>
      pageOf(parts, forWhat).sheet.voices.map(({ program }) => program);
    expect(programs(four)).toEqual([CHOIR, CHOIR, CHOIR, CHOIR]);
    expect(programs([four[0]!, four[3]!, PIANO])).toEqual([PERSON, PERSON, 0]);
    // Somebody has a role in front of the others.
    const front = [{ name: 'Solo', keys: HIGH, hasWords: true }, ...four];
    expect(programs(front)).toEqual([PERSON, CHOIR, CHOIR, CHOIR, CHOIR]);
  });

  it('is nobody where the library names those who play, and none of them sings', () => {
    const organ = ['Soprano', 'Alto', 'Bass'].map((name) => ({ name, keys: LOW }));
    expect(sungIn(pageOf(organ, 'Organ').sheet)).toEqual([false, false, false]);
  });

  it('has the notes for whoever wants it otherwise in a part of its own, that rests at first', () => {
    const second = '- - - - | E5 D5 C5 B4 | - - - - | - - - -';
    const { sheet } = pageOf(
      [{ name: 'Voice', keys: HIGH, second, hasWords: true }, PIANO],
      'Voice and piano',
    );
    const names = namesIn(sheet);
    expect(names.slice(0, 2)).toEqual(['Voice', 'Voice, another version']);
    expect(names.map(isAside)).toEqual([false, true, false]);
    expect(partsAmong(sheet.voices, playersOfSheet(sheet)).heads).toEqual([0, 1, 2]);
    // Two who sing from one staff all through a song are two.
    const duet = pageOf([{ name: 'Voice', keys: HIGH, second: HIGH, hasWords: true }, PIANO]);
    expect(namesIn(duet.sheet).filter(isAside)).toEqual([]);
  });

  it('has a role with the same voice through all numbers of an opera', () => {
    const deep = { name: 'Sarastro', keys: LOW, hasWords: true };
    const short = { name: 'Sar', keys: 'G3 A3 B3 G3', hasWords: true };
    const pages = withRoles([pageOf([deep, PIANO]), pageOf([short, PIANO])]);
    expect(pages.map(({ sheet }) => sheet.voices[0]!.name)).toEqual([
      ...['Sarastro (bass)', 'Sarastro (bass)'],
    ]);
  });
});

describe('the name of a line', () => {
  it('says who sings it, and whether that is one', () => {
    expect(sungAs('Tenors')).toMatchObject({ isMany: true, isOne: false });
    expect(sungAs('Papageno')).toMatchObject({ isMany: false, isOne: true });
    expect(sungAs('Alto')).toMatchObject({ voices: ['alto'], isMany: false, isOne: false });
    expect([sungAs('Tenor trombone'), sungAs('Violin I')]).toEqual([null, null]);
  });

  it('is believed as far as whoever is called so has the notes', () => {
    const around = (low: number, middle: number, high: number) => ({ low, middle, high });
    expect(singerOf({ name: 'Tenor' }, around(50, 58, 67))).toBe('tenor');
    expect(singerOf({ name: 'Altus (tenor)' }, around(50, 58, 67))).toBe('tenor');
    expect(singerOf({ name: 'Soprano' }, around(40, 48, 57))).toBe('basso');
    expect(singerOf({ name: '' }, around(62, 71, 81))).toBe('soprano');
  });
});

describe('one person who sings', () => {
  const asked = (at: number, dur: number, key: number, isNew = true, voice = 0) => ({
    ...{ at, dur, key, loud: 0, isNew, voice },
  });

  it('sings one note at a time: the highest of a chord, and of two voices the first', () => {
    const notes = [asked(0, 1, 67), asked(0, 1, 64), asked(1, 1, 69), asked(1, 1, 60, true, 1)];
    const sung = breathsOf([...notes, asked(2, 1, 62, true, 1)]);
    expect(sung.map(Boolean)).toEqual([true, false, true, false, true]);
  });

  it('breathes at rests, and in a long line at the end of a long note', () => {
    // (Three lines of eight notes, of which the last one is twice as long.)
    const held = Array.from({ length: 24 }, (_, i) =>
      asked(i / 2 + Math.floor(i / 8) / 2, i % 8 === 7 ? 1 : 0.5, 67),
    );
    const breaths = new Set(breathsOf(held).map((one) => one!.breath));
    expect(breaths.size).toBeGreaterThan(1);
    // For the breath a little is taken from the end of a note, and the next one comes in time.
    const parts = breathsOf(held);
    const last = parts.findIndex((one, i) => parts[i + 1]?.breath !== one!.breath);
    expect(parts[last]!.to - parts[last]!.from).toBeLessThan(held[last]!.dur);
    const apart = breathsOf([asked(0, 1, 67), asked(1.5, 1, 67)]);
    expect(apart[0]!.breath).not.toBe(apart[1]!.breath);
  });

  it('glides from note to note, stays near each of them, and sways only after a while', () => {
    const notes = [0, 1, 2].map((at) => ({
      ...{ at, lasts: 1, key: 60 + 4 * at, loud: 0, isNew: true },
    }));
    const { keys } = lineOf({ notes, seed: 1 }, { wide: 0.9, quick: 5.5 });
    const between = (from: number, to: number) => [...keys.slice(1000 * from, 1000 * to)];
    const wide = (some: number[]) => Math.max(...some) - Math.min(...some);
    for (const [i, key] of [60, 64, 68].entries()) {
      const middle = between(i + 0.3, i + 0.9);
      expect(Math.abs(middle.reduce((a, b) => a + b, 0) / middle.length - key)).toBeLessThan(0.25);
    }
    expect(wide(between(0.2, 0.32))).toBeLessThan(wide(between(0.55, 0.9)));
    // No jump anywhere: from one thousandth of a second to the next it moves by very little.
    const steps = [...keys.slice(1)].map((key, i) => Math.abs(key - keys[i]!));
    expect(Math.max(...steps)).toBeLessThan(0.3);
  });

  it('goes with the pace, and is somebody else when two sing', () => {
    const breath = { notes: [{ at: 1, lasts: 2, key: 60, loud: 0, isNew: true }], seed: 3 };
    expect(atPaceOf(breath, 2).notes[0]).toMatchObject({ at: 0.5, lasts: 1, key: 60 });
    const people = [0, 1, 2, 3].map((which) => personOf('soprano', which));
    expect(new Set(people.map(({ file, bright }) => `${file} ${bright}`)).size).toBe(4);
    expect(people[0]).toMatchObject({ file: '', bright: 1 });
  });
});
