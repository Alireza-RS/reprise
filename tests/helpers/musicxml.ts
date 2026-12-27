// Writes a sheet as the MusicXML that notation programs export, for the tests
// of the reader. One part with all staves, voice after voice.

import { spelledToMidi, type SpelledNote } from '../../src/engine/music/notes';
import { TICKS_PER_QUARTER, beatTicksFor } from '../../src/engine/score/score';
import {
  eventTicks,
  hasPickup,
  inForce,
  signatureOf,
  type Base,
  type Sheet,
  type SheetClef,
  type SheetEvent,
  type SheetKey,
} from '../../src/engine/score/sheet';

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
const KINDS: Readonly<Record<string, string>> = {
  '': 'major',
  m: 'minor',
  '7': 'dominant',
  m7: 'minor-seventh',
};
const SIGNS: Readonly<Record<string, string>> = {
  '!trill!': '<ornaments><trill-mark/></ornaments>',
  '!fermata!': '<fermata/>',
  '!accent!': '<articulations><accent/></articulations>',
  '.': '<articulations><staccato/></articulations>',
  '!3!': '<technical><fingering>3</fingering></technical>',
  '.!accent!': '<articulations><staccato/><accent/></articulations>',
};

export const escaped = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function musicXmlOf(sheet: Sheet): string {
  const holds = inForce(sheet);
  const staves = Math.max(...sheet.voices.map((v) => v.staff)) + 1;
  const key = (k: SheetKey) =>
    `<key><fifths>${signatureOf(k)}</fifths><mode>${k.mode}</mode></key>`;
  const clef = (name: SheetClef, staff: number) =>
    `<clef number="${staff + 1}"><sign>${name === 'bass' ? 'F' : 'G'}</sign><line>${name === 'bass' ? 4 : 2}</line>${name === 'treble-8' ? '<clef-octave-change>-1</clef-octave-change>' : ''}</clef>`;
  /** What a pitch is called where it sounds: the guitar's clef writes it an octave higher. */
  const pitch = (p: SpelledNote, c: SheetClef) =>
    `<step>${p.letter}</step>${p.alter ? `<alter>${p.alter}</alter>` : ''}<octave>${p.octave - (c === 'treble-8' ? 1 : 0)}</octave>`;
  const held = sheet.voices.map(() => new Set<number>());

  const measures = sheet.bars.map((bar, b) => {
    const { clefs } = holds[b]!;
    const about: string[] = [];
    if (b === 0) about.push(`<divisions>${TICKS_PER_QUARTER}</divisions>`);
    if (b === 0 || bar.key) about.push(key(bar.key ?? sheet.key));
    if (b === 0 || bar.meter) {
      const { num, den } = bar.meter ?? sheet.meter;
      about.push(`<time><beats>${num}</beats><beat-type>${den}</beat-type></time>`);
    }
    if (b === 0) about.push(`<staves>${staves}</staves>`);
    for (let staff = 0; staff < staves; staff += 1) {
      const v = sheet.voices.findIndex((voice) => voice.staff === staff);
      if (b === 0 || bar.clefs?.[v]) about.push(clef(clefs[v]!, staff));
    }
    const speed = (times: number) =>
      `<sound tempo="${((sheet.tempo ?? 96) * times * beatTicksFor(sheet.meter)) / TICKS_PER_QUARTER}"/>`;
    const tempo = b === 0 && sheet.tempo ? speed(1) : '';

    const voices = bar.voices.map((events, v) => {
      const staff = `<staff>${sheet.voices[v]!.staff + 1}</staff>`;
      const voice = `<voice>${v + 1}</voice>`;
      let at = 0;
      const notes = events.map((event, e) => {
        const next = events[e + 1];
        const isLast = event.tuplet && (!next?.tuplet || next.opens);
        const pace = v === 0 && bar.paces?.find((one) => one.at === at);
        at += eventTicks(event);
        return `${pace ? speed(pace.times) : ''}${note(event, clefs[v]!, held[v]!, `${voice}`, staff, !!isLast)}`;
      });
      const ticks = events.reduce((sum, event) => sum + eventTicks(event), 0);
      return `${notes.join('')}${ticks ? `<backup><duration>${ticks}</duration></backup>` : ''}`;
    });

    const left = [
      bar.ending ? `<ending number="${bar.ending}" type="start"/>` : '',
      bar.opens ? '<repeat direction="forward"/>' : '',
    ].join('');
    let from = b;
    while (from > 0 && !sheet.bars[from]!.ending && !ends(from - 1)) from -= 1;
    const bracket = sheet.bars[from]!.ending;
    const right = [
      bar.double ? '<bar-style>light-light</bar-style>' : '',
      bracket && ends(b) ? `<ending number="${bracket}" type="stop"/>` : '',
      bar.closes ? '<repeat direction="backward"/>' : '',
    ].join('');
    return `<measure number="${b}"${b === 0 && hasPickup(sheet) ? ' implicit="yes"' : ''}>
${left ? `<barline location="left">${left}</barline>` : ''}
${about.length ? `<attributes>${about.join('')}</attributes>` : ''}${tempo}
${voices.join('\n')}
${right ? `<barline location="right">${right}</barline>` : ''}</measure>`;
  });

  function ends(b: number): boolean {
    const bar = sheet.bars[b]!;
    return !!bar.closes || !!bar.double || b === sheet.bars.length - 1;
  }

  function note(
    event: SheetEvent,
    c: SheetClef,
    open: Set<number>,
    voice: string,
    staff: string,
    isLast: boolean,
  ): string {
    const { shape, tuplet } = event;
    const length = `<type>${TYPES[shape.base]}</type>${'<dot/>'.repeat(shape.dots)}${
      tuplet
        ? `<time-modification><actual-notes>${tuplet.n}</actual-notes><normal-notes>${tuplet.of}</normal-notes></time-modification>`
        : ''
    }`;
    const duration = `<duration>${eventTicks(event)}</duration>`;
    const group = `${event.opens ? '<tuplet type="start"/>' : ''}${isLast ? '<tuplet type="stop"/>' : ''}`;
    const chord = event.chord ? harmony(event.chord) : '';
    if (event.pitches.length === 0) {
      open.clear();
      return `${chord}<note${event.unseen ? ' print-object="no"' : ''}><rest/>${duration}${voice}${length}${staff}${group ? `<notations>${group}</notations>` : ''}</note>`;
    }
    const grace = (event.grace ?? [])
      .map(
        (p) =>
          `<note><grace/><pitch>${pitch(p, c)}</pitch>${voice}<type>eighth</type>${staff}</note>`,
      )
      .join('');
    const was = new Set(open);
    open.clear();
    const heads = event.pitches.map((p, i) => {
      const midi = spelledToMidi(p);
      const ties = `${was.has(midi) ? '<tied type="stop"/>' : ''}${p.tie ? '<tied type="start"/>' : ''}`;
      if (p.tie) open.add(midi);
      const notations = `${ties}${i === 0 ? `${group}${SIGNS[event.signs ?? ''] ?? ''}` : ''}`;
      const word =
        i === 0 && event.word
          ? `<lyric number="1"><syllabic>${event.joined ? 'begin' : 'single'}</syllabic><text>${escaped(event.word)}</text></lyric>`
          : '';
      return `<note>${i > 0 ? '<chord/>' : ''}<pitch>${pitch(p, c)}</pitch>${duration}${voice}${length}${staff}${notations ? `<notations>${notations}</notations>` : ''}${word}</note>`;
    });
    return `${grace}${chord}${heads.join('')}`;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="3.1">
<work><work-title>${escaped(sheet.title)}</work-title></work>
${sheet.composer ? `<identification><creator type="composer">${escaped(sheet.composer)}</creator></identification>` : ''}
<part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
<part id="P1">
${measures.join('\n')}
</part></score-partwise>
`;
}

/** "D/F#" as a root, a kind and a bass note. */
function harmony(chord: string): string {
  const [, root, sharp, kind, , bass, bassSharp] =
    /^([A-G])([#b]?)([^/]*)(\/([A-G])([#b]?))?$/.exec(chord)!;
  const alter = (sign: string | undefined, tag: string) =>
    sign ? `<${tag}>${sign === '#' ? 1 : -1}</${tag}>` : '';
  return `<harmony><root><root-step>${root}</root-step>${alter(sharp, 'root-alter')}</root><kind text="${kind}">${KINDS[kind!]}</kind>${bass ? `<bass><bass-step>${bass}</bass-step>${alter(bassSharp, 'bass-alter')}</bass>` : ''}</harmony>`;
}
