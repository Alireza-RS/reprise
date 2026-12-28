// How fast a piece goes: which number counts where a file has several, and what is taken where it has none.

import { describe, expect, it } from 'vitest';
import { readMusicXml } from '../src/engine/files/musicxml';
import { parseXml } from '../src/engine/files/xml';
import { parseScore } from '../src/engine/score/score';
import { tempoFor, usualTempo } from '../src/engine/score/usual';
import { readCatalogue } from '../src/engine/songs/pieces';
import { abcOfSetting } from '../src/features/songs/libraries';

const words = (text: string, tempo?: number) =>
  `<direction><direction-type><words>${text}</words></direction-type>${tempo ? `<sound tempo="${tempo}"/>` : ''}</direction>`;
const mark = (unit: string, count: number, tempo?: number) =>
  `<direction><direction-type><metronome><beat-unit>${unit.replace('.', '')}</beat-unit>${unit.endsWith('.') ? '<beat-unit-dot/>' : ''}<per-minute>${count}</per-minute></metronome></direction-type>${tempo ? `<sound tempo="${tempo}"/>` : ''}</direction>`;

/** A page of two bars with something above each of them. A quarter note has one part here, and an eighth none of its own. */
function page(meter: string, above: string, later = '', forWhat = '') {
  const [beats, type] = meter.split('/').map(Number) as [number, number];
  const note = `<note><pitch><step>G</step><octave>4</octave></pitch><duration>${(beats * 8) / type}</duration><type>${type === 8 ? 'quarter' : 'half'}</type></note>`;
  const time = `<attributes><divisions>2</divisions><time><beats>${beats}</beats><beat-type>${type}</beat-type></time></attributes>`;
  return readMusicXml(
    parseXml(
      `<score-partwise><part-list><score-part id="P"><part-name>Voice</part-name></score-part></part-list><part id="P"><measure>${time}${above}${note}</measure><measure>${later}${note}</measure></part></score-partwise>`,
    ),
    forWhat,
  ).sheet;
}
const SONG = 'Voice and piano';

describe('the speed of a page', () => {
  it('is the number that is printed on it, and not one that the file keeps to itself', () => {
    expect(page('6/8', words('Nicht zu geschwind', 50) + mark('quarter.', 72)).tempo).toBe(72);
    expect(page('6/8', mark('quarter.', 72) + words('Nicht zu geschwind', 50)).tempo).toBe(72);
    expect(page('4/4', mark('quarter', 72, 50)).tempo).toBe(72);
    // The other staff goes in six, and this one in two.
    expect(page('2/4', mark('quarter.', 104, 104)).tempo).toBe(104);
    expect(page('4/4', words('Andante', 80)).tempo).toBe(80);
  });

  it('is the usual one for its word, where there is no number', () => {
    const slow = page('4/4', words('Langsam'));
    expect([slow.tempo, slow.mood]).toEqual([tempoFor('langsam', slow.meter), 'Langsam']);
    expect(page('4/4', words('Leidenschaftlich')).tempo).toBeUndefined();
    // What comes later goes on from there.
    const both = page('4/4', words('Langsam'), words('Schnell', 108));
    expect(both.tempo).toBe(slow.tempo);
    expect(both.bars[1]!.paces![0]!.times).toBeCloseTo(108 / slow.tempo!, 3);
  });

  it('is not what a program fills in for the word, in the file of a library', () => {
    const its = (forWhat: string) => page('4/4', words('Allegretto', 116), '', forWhat).tempo;
    expect([its(''), its(SONG)]).toEqual([116, tempoFor('Allegretto', { num: 4, den: 4 })]);
    // (Somebody chose these: another number than the one of the word, and one that stands on the page.)
    expect(page('4/4', words('Allegretto', 104), '', SONG).tempo).toBe(104);
    expect(page('4/4', words('Allegretto = 116', 116), '', SONG).tempo).toBe(116);
  });

  it('goes by the beat of its bars', () => {
    const at = (word: string, meter: string) => {
      const [num, den] = meter.split('/').map(Number) as [number, number];
      return tempoFor(word, { num, den });
    };
    expect(at('Andante con moto', '3/4')).toBeGreaterThan(at('Andante', '3/4')!);
    expect(at('Nicht zu langsam', '4/4')).toBeGreaterThan(at('Etwas langsam', '4/4')!);
    expect(at('Etwas langsam', '4/4')).toBeGreaterThan(at('Sehr langsam', '4/4')!);
    expect(at('Allegro ma non troppo', '4/4')).toBeLessThan(at('Allegro', '4/4')!);
    expect(at('Allegro', '6/8')).toBeCloseTo((2 / 3) * at('Allegro', '4/4')!, 0);
    expect(at('Allegro', '2/2')).toBeCloseTo((2 / 3) * at('Allegro', '4/4')!, 0);
    expect(at('Dolce', '4/4')).toBeUndefined();
  });

  it('is told as a guess where the page says nothing at all', () => {
    const score = parseScore('X:1\nL:1/4\nM:2/2\nK:C\nCDEF|GABc|]\n');
    expect([score.tempoGiven, score.tempoBpm]).toEqual([false, usualTempo({ num: 2, den: 2 })]);
    expect([4, 8].map((den) => usualTempo({ num: 6, den }))).toEqual([96, 72]);
    // A jig would drag at that.
    const jig = parseScore(abcOfSetting('A jig', 'jig', 'Gmajor', 'GAB AGE|GED G3|'));
    expect([jig.tempoGiven, jig.tempoBpm]).toEqual([true, 96]);
    expect(parseScore(abcOfSetting('A reel', 'reel', 'Gmajor', 'G2BG AGEG|')).tempoGiven).toBe(
      false,
    );
  });

  it('is that of singers for the art songs that were held against records', () => {
    const list =
      '@lieder abc\nOne\tSomebody\tSomebody/_/One\tlc5013945.mxl\nTwo\tSomebody\tSomebody/_/Two\tlc1.mxl\n';
    expect(readCatalogue(list).map(({ tempo }) => tempo)).toEqual([26, undefined]);
  });
});
