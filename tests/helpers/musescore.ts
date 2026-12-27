// Writes a sheet as MuseScore 3 saves it, for the tests of the reader.

import { spelledToMidi } from '../../src/engine/music/notes';
import { TICKS_PER_WHOLE, beatTicksFor } from '../../src/engine/score/score';
import {
  barLength,
  eventTicks,
  fifthsOf,
  inForce,
  meterTicks,
  signatureOf,
  voiceTicks,
  type Base,
  type Sheet,
  type SheetClef,
  type SheetEvent,
} from '../../src/engine/score/sheet';
import { escaped } from './musicxml';

const TYPES: Readonly<Record<Base, string>> = {
  0.5: 'breve',
  1: 'whole',
  2: 'half',
  4: 'quarter',
  8: 'eighth',
  16: '16th',
  32: '32nd',
  64: '64th',
};
const SIGNS: Readonly<Record<string, string>> = {
  '!trill!': '<Articulation><subtype>ornamentTrill</subtype></Articulation>',
  '!accent!': '<Articulation><subtype>articAccentAbove</subtype></Articulation>',
  '.': '<Articulation><subtype>articStaccatoBelow</subtype></Articulation>',
  '.!accent!':
    '<Articulation><subtype>articStaccatoAbove</subtype></Articulation><Articulation><subtype>articAccentAbove</subtype></Articulation>',
};
const CLEFS: Readonly<Record<SheetClef, string>> = { treble: 'G', bass: 'F', 'treble-8': 'G8vb' };
/** C is number 14 when MuseScore counts note names in fifths. */
const nameOf = (letter: string, alter: number) => 14 + fifthsOf({ letter: letter as 'C', alter });

/** Ticks as a fraction of a whole note. */
function fraction(ticks: number): string {
  const parts = 1024;
  return `${Math.round((ticks * parts) / TICKS_PER_WHOLE)}/${parts}`;
}

export function museScoreOf(sheet: Sheet): string {
  const holds = inForce(sheet);
  const staves = Math.max(...sheet.voices.map((v) => v.staff)) + 1;
  const voicesOf = (staff: number) =>
    sheet.voices.flatMap((voice, v) => (voice.staff === staff ? [v] : []));
  const held = sheet.voices.map(() => new Set<number>());
  const speed = (times: number) =>
    `<Tempo><tempo>${(((sheet.tempo ?? 96) * times * beatTicksFor(sheet.meter)) / (TICKS_PER_WHOLE / 4) / 60).toFixed(6)}</tempo></Tempo>`;

  const staff = (s: number) => {
    const measures = sheet.bars.map((bar, b) => {
      const { clefs, meter } = holds[b]!;
      const length = barLength(bar);
      const isShort = Math.abs(length - meterTicks(meter)) > 1;
      const own = voicesOf(s);
      const lines = own.map((v, k) => {
        const first: string[] = [];
        if (k === 0) {
          if (b > 0 && bar.clefs?.[v]) {
            const name = CLEFS[clefs[v]!];
            first.push(
              `<Clef><concertClefType>${name}</concertClefType><transposingClefType>${name}</transposingClefType></Clef>`,
            );
          }
          if (b === 0 || bar.key)
            first.push(
              `<KeySig><accidental>${signatureOf(bar.key ?? sheet.key)}</accidental></KeySig>`,
            );
          if (b === 0 || bar.meter) {
            const { num, den } = bar.meter ?? sheet.meter;
            first.push(`<TimeSig><sigN>${num}</sigN><sigD>${den}</sigD></TimeSig>`);
          }
          if (s === 0 && bar.ending) {
            let bars = 1;
            while (b + bars < sheet.bars.length && !ends(b + bars - 1)) bars += 1;
            first.push(
              `<Spanner type="Volta"><Volta><endings>${bar.ending}</endings></Volta><next><location><measures>${bars}</measures></location></next></Spanner>`,
            );
          }
          if (s === 0 && b === 0 && sheet.tempo) first.push(speed(1));
        }
        const events = bar.voices[v]!;
        let at = 0;
        const inside = events.map((event, e) => {
          const next = events[e + 1];
          const isLast = event.tuplet && (!next?.tuplet || next.opens);
          const pace = v === 0 && bar.paces?.find((given) => given.at === at);
          at += eventTicks(event);
          return `${pace ? speed(pace.times) : ''}${one(event, clefs[v]!, held[v]!, !!isLast)}`;
        });
        // A voice that says nothing at the end of a bar jumps to it.
        const missing = length - voiceTicks(events);
        const skip =
          missing > 1 && events.length > 0
            ? `<location><fractions>${fraction(missing)}</fractions></location>`
            : '';
        const double =
          s === 0 && k === 0 && bar.double ? '<BarLine><subtype>double</subtype></BarLine>' : '';
        return `<voice>${first.join('')}${inside.join('')}${skip}${double}</voice>`;
      });
      return `<Measure${isShort ? ` len="${fraction(length)}"` : ''}>${
        s === 0 && bar.opens ? '<startRepeat/>' : ''
      }${s === 0 && bar.closes ? '<endRepeat>2</endRepeat>' : ''}${lines.join('')}</Measure>`;
    });
    return `<Staff id="${s + 1}">${measures.join('\n')}</Staff>`;
  };

  function ends(b: number): boolean {
    const bar = sheet.bars[b]!;
    return !!bar.closes || !!bar.double || b === sheet.bars.length - 1;
  }

  function one(event: SheetEvent, clef: SheetClef, open: Set<number>, isLast: boolean): string {
    const { shape, tuplet, pitches } = event;
    const begins = tuplet && event.opens;
    const group = begins
      ? `<Tuplet><normalNotes>${tuplet.of}</normalNotes><actualNotes>${tuplet.n}</actualNotes><baseNote>eighth</baseNote></Tuplet>`
      : '';
    const length = `${shape.dots ? `<dots>${shape.dots}</dots>` : ''}<durationType>${TYPES[shape.base]}</durationType>`;
    const over = isLast ? '<endTuplet/>' : '';
    const above = `${event.chord ? harmony(event.chord) : ''}${event.signs === '!fermata!' ? '<Fermata><subtype>fermataAbove</subtype></Fermata>' : ''}`;
    if (pitches.length === 0) {
      open.clear();
      return `${group}${above}<Rest>${event.unseen ? '<visible>0</visible>' : ''}${length}</Rest>${over}`;
    }
    const down = clef === 'treble-8' ? 12 : 0;
    const head = (p: { letter: string; alter: number }, midi: number, inside = '') =>
      `<Note>${inside}<pitch>${midi - down}</pitch><tpc>${nameOf(p.letter, p.alter)}</tpc></Note>`;
    const grace = (event.grace ?? [])
      .map(
        (p) =>
          `<Chord><acciaccatura/><durationType>eighth</durationType>${head(p, spelledToMidi(p))}</Chord>`,
      )
      .join('');
    const was = new Set(open);
    open.clear();
    const heads = pitches.map((p, i) => {
      const midi = spelledToMidi(p);
      const ties = `${
        p.tie
          ? '<Spanner type="Tie"><Tie/><next><location><fractions>1/4</fractions></location></next></Spanner>'
          : ''
      }${was.has(midi) ? '<Spanner type="Tie"><prev><location><fractions>-1/4</fractions></location></prev></Spanner>' : ''}`;
      const finger =
        i === 0 && event.signs === '!3!' ? '<Fingering><text>3</text></Fingering>' : '';
      if (p.tie) open.add(midi);
      return head(p, midi, ties + finger);
    });
    const word = event.word
      ? `<Lyrics>${event.joined ? '<syllabic>begin</syllabic>' : ''}<text>${escaped(event.word)}</text></Lyrics>`
      : '';
    return `${group}${above}${grace}<Chord>${length}${word}${SIGNS[event.signs ?? ''] ?? ''}${heads.join('')}</Chord>${over}`;
  }

  const staffHeads = Array.from({ length: staves }, (_, s) => {
    const clef = sheet.voices.find((v) => v.staff === s)!.clef;
    return `<Staff id="${s + 1}"><StaffType group="pitched"><name>stdNormal</name></StaffType><defaultClef>${CLEFS[clef]}</defaultClef></Staff>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<museScore version="3.01"><programVersion>3.2.3</programVersion><Score><Division>480</Division>
<metaTag name="composer">${escaped(sheet.composer)}</metaTag><metaTag name="workTitle">${escaped(sheet.title)}</metaTag>
<Part>${staffHeads.join('')}<trackName>Piano</trackName><Instrument><longName>Piano</longName></Instrument></Part>
${Array.from({ length: staves }, (_, s) => staff(s)).join('\n')}
</Score></museScore>
`;
}

function harmony(chord: string): string {
  const [, root, sharp, kind, , bass, bassSharp] =
    /^([A-G])([#b]?)([^/]*)(\/([A-G])([#b]?))?$/.exec(chord)!;
  const alter = (sign: string | undefined) => (sign === '#' ? 1 : sign === 'b' ? -1 : 0);
  return `<Harmony><root>${nameOf(root!, alter(sharp))}</root>${kind ? `<name>${kind}</name>` : ''}${bass ? `<base>${nameOf(bass, alter(bassSharp))}</base>` : ''}</Harmony>`;
}
