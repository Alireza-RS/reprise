// Makes borrowed/billboard/charts.txt: the chords of chart hits that McGill
// University had written down by ear, in the words of this app.
//
//   node --import ./scripts/as-ts.mjs scripts/charts.ts <folder of the set>
//
// The folder holds billboard-2.0-index.csv and billboard-2.0-salami_chords, as
// in github.com/boomerr1/The-McGill-Billboard-Project. What comes out is read
// by src/engine/charts/book.ts, which also says how it is written.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chordIntervals } from '../src/engine/charts/chart';
import { LETTER_SEMITONES, LETTERS, type Letter } from '../src/engine/music/notes';

const [folder = ''] = process.argv.slice(2);
if (!folder) throw new Error('Name the folder of the set.');

// ---- the names of chords -----------------------------------------------------------
// The set writes "A:min7/b3": the root, the kind, and which step above the root the bass plays.

/** Its kinds of chord: the name over a lead sheet, and the steps that sound beside the root. */
const KINDS: Readonly<Record<string, readonly [string, string]>> = {
  maj: ['', '3 5'],
  min: ['m', 'b3 5'],
  dim: ['dim', 'b3 b5'],
  aug: ['aug', '3 #5'],
  maj7: ['maj7', '3 5 7'],
  min7: ['m7', 'b3 5 b7'],
  7: ['7', '3 5 b7'],
  dim7: ['dim7', 'b3 b5 bb7'],
  hdim7: ['m7b5', 'b3 b5 b7'],
  minmaj7: ['m(maj7)', 'b3 5 7'],
  maj6: ['6', '3 5 6'],
  min6: ['m6', 'b3 5 6'],
  9: ['9', '3 5 b7 9'],
  maj9: ['maj9', '3 5 7 9'],
  min9: ['m9', 'b3 5 b7 9'],
  sus2: ['sus2', '2 5'],
  sus4: ['sus4', '4 5'],
  11: ['11', '3 5 b7 9 11'],
  min11: ['m11', 'b3 5 b7 9 11'],
  maj11: ['maj11', '3 5 7 9 11'],
  13: ['13', '3 5 b7 9 13'],
  min13: ['m13', 'b3 5 b7 9 13'],
  maj13: ['maj13', '3 5 7 9 13'],
  5: ['5', '5'],
  // The root alone.
  1: ['1', ''],
};
/** Names that a chord may get where it has more notes, or others, than its kind says. The plainest come first. */
const NAMES =
  ' m 7 m7 maj7 sus4 sus2 5 6 m6 9 m9 maj9 add9 m(add9) dim dim7 m7b5 aug 7sus4 9sus4 13sus4 7b9 7#9 11 m11 13 7#5 7b5 m(maj7) 6/9 m6/9 maj7#11 7#11 9#11 13#11 maj9#11 maj13#11 7b9b13 9b13 7(add11) 7(add13) m7(add11) maj7(add13) (add11) m(add11) m(add9,add11) (add#11) (add#9) (add9,add#11) (addb9) m7b9 m7b13 m9b13 7b13 m(b6) m7#5 maj7#5 maj7#9 aug(add9) maj7sus4 7sus2 6sus4 6sus2 sus4(add9) 7(no3) maj7(no3) (no3,add9) (no5) m(no5) 7(no5) m7(no5) sus4(no5) m11(no5)'.split(
    ' ',
  );
const STEPS = [0, 2, 4, 5, 7, 9, 11];
function semitones(step: string): number {
  const [, signs = '', number] = /^([b#]*)(\d+)$/.exec(step)!;
  const by = [...signs].reduce((sum, sign) => sum + (sign === 'b' ? -1 : 1), 0);
  return (STEPS[(Number(number) - 1) % 7]! + by + 12) % 12;
}
const asKey = (tones: Iterable<number>) => [...new Set(tones)].sort((a, b) => a - b).join(' ');
const named = new Map<string, string>();
for (const name of NAMES) {
  const key = asKey(chordIntervals(`C${name}`)!.map((tone) => tone % 12));
  if (!named.has(key)) named.set(key, name);
}

const simplified = new Map<string, number>();

/** "min7" becomes "m7". What no name fits loses what was put on top of it, last things first. */
function kindName(kind: string): string {
  const [, short = '', more = ''] = /^([a-z]*\d*)(?:\((.*)\))?$/.exec(kind)!;
  const known = KINDS[short];
  if (!known) throw new Error(`"${kind}" is no kind of chord known here.`);
  const [name, steps] = known;
  const extras = more.split(',').filter(Boolean);
  if (extras.length === 0) return name;
  for (let kept = extras.length; kept > 0; kept -= 1) {
    const tones = new Set([0, ...steps.split(' ').filter(Boolean).map(semitones)]);
    for (const extra of extras.slice(0, kept))
      if (extra.startsWith('*')) tones.delete(semitones(extra.slice(1)));
      else tones.add(semitones(extra));
    const fits = named.get(asKey(tones));
    if (fits === undefined) continue;
    if (kept < extras.length) simplified.set(kind, (simplified.get(kind) ?? 0) + 1);
    return fits;
  }
  simplified.set(kind, (simplified.get(kind) ?? 0) + 1);
  return name;
}

/** The note that is a step above another, by its proper name: the "b3" above A is C and not B#. */
function noteAbove(root: string, step: string): string {
  const letter = root[0] as Letter;
  const number = Number(/\d+$/.exec(step)![0]) - 1;
  const top = LETTERS[(LETTERS.indexOf(letter) + number) % 7]!;
  const alter = (root.match(/#/g)?.length ?? 0) - (root.match(/b/g)?.length ?? 0);
  const wanted = LETTER_SEMITONES[letter] + alter + semitones(step);
  const by = ((wanted - LETTER_SEMITONES[top] + 18) % 12) - 6;
  if (Math.abs(by) < 2) return `${top}${by < 0 ? 'b' : by > 0 ? '#' : ''}`;
  // A note with two signs is called by its plain name.
  const pc = ((wanted % 12) + 12) % 12;
  return ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'][pc]!;
}

function chordName(word: string): string {
  const [, root = '', kind = '', step] = /^([A-G][b#]?):([^/]*)(?:\/(.*))?$/.exec(word)!;
  return `${root}${kindName(kind)}${step ? `/${noteAbove(root, step)}` : ''}`;
}

// ---- the parts of a song -----------------------------------------------------------

const PARTS: readonly [RegExp, string][] = [
  [/pre-?\s?chorus/, 'pre-chorus'],
  [/pre-verse/, 'pre-verse'],
  [/chorus/, 'chorus'],
  [/refrain/, 'refrain'],
  [/verse/, 'verse'],
  [/bridge/, 'bridge'],
  [/solo/, 'solo'],
  [/interlude/, 'interlude'],
  [/instrumental/, 'instrumental'],
  [/intro/, 'intro'],
  [/outro|coda|ending/, 'outro'],
  [/theme/, 'theme'],
  [/trans|modulation|key change/, 'transition'],
];

/** What stands before the first bar: "B, verse, ". Null where the part before it goes on. */
function partOf(words: string): { letter: string; name: string } | null {
  const [first = '', ...rest] = words
    .split(',')
    .map((word) => word.trim())
    .filter(Boolean);
  const letter = /^[A-Z]'*$/.exec(first)?.[0] ?? '';
  const said = (letter ? rest : [first, ...rest]).join(' ');
  const name = PARTS.find(([pattern]) => pattern.test(said))?.[1] ?? '';
  // "fadeout" by itself says what happens to the sound, not where in the song it is.
  return letter || name ? { letter, name: name || 'part' } : null;
}

// ---- the songs ---------------------------------------------------------------------

/** A row of the index. Its fields may stand in quotation marks. */
const fields = (row: string): string[] =>
  [...row.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(([, quoted, plain]) =>
    (quoted?.replaceAll('""', '"') ?? plain ?? '').trim(),
  );
const index = new Map(
  readFileSync(join(folder, 'billboard-2.0-index.csv'), 'utf8')
    .split(/\r?\n/)
    .slice(1)
    .map(fields)
    .map(([id, date, , , title, artist]) => [Number(id), { date, title, artist }] as const),
);

/** In hundredths of a second. */
const hundredths = (text: string) => Math.round(Number(text) * 100);

/** One name for each instrument, where the set has several. */
const SAME: Readonly<Record<string, string>> = {
  synth: 'synthesizer',
  synthesiser: 'synthesizer',
  vocal: 'voice',
  'bass guitar': 'bass',
  'drum kit': 'drums',
  trumpets: 'trumpet',
  horn: 'horns',
  violins: 'violin',
  'hammond organ': 'organ',
};

/** One song as it is written down here, or an error that says what is not understood. */
function written(id: number, text: string): string {
  const lines: { at: number | null; text: string }[] = [];
  let [metre, tonic, end] = ['', '', 0];
  let head: Record<'metre' | 'tonic', string> | null = null;
  let leads: string[] = [];
  let led = '';
  for (const line of text.split(/\r?\n/)) {
    const said = /^# (metre|tonic): (.*)$/.exec(line);
    if (said) {
      const [, what, value = ''] = said;
      const isFirst = what === 'metre' ? !metre : !tonic;
      if (what === 'metre') metre = value.trim();
      else tonic = value.trim();
      // The first of each belongs to the song. They come in either order.
      if (isFirst) head = { metre, tonic };
      else lines.push({ at: null, text: `${what === 'metre' ? '#' : '='}\t${value.trim()}` });
      continue;
    }
    const row = /^([\d.e+-]+)\t(.*)$/.exec(line);
    if (!row) continue;
    const [, at = '', body = ''] = row;
    if (!body.includes('|')) {
      if (body === 'end') end = hundredths(at);
      // Silence, applause, talking: no bars are counted.
      else lines.push({ at: hundredths(at), text: '*' });
      continue;
    }
    const cells = body.split('|');
    const part = partOf(cells[0]!);
    const tail = cells.at(-1)!;
    const times = Number(/x(\d+)/.exec(tail)?.[1] ?? 1);
    const bars = cells.slice(1, -1).map((cell) =>
      cell
        .trim()
        .split(/\s+/)
        .map((word) => {
          if (word === '.' || word.startsWith('(')) return word;
          if (word === 'N' || word === '*') return '-';
          if (word === '&pause') return '~';
          return chordName(word);
        })
        .join(' '),
    );
    // Who leads: "(voice" from here on, "voice)" up to here, "(voice)" only here.
    const now = [...leads];
    const names = tail
      .replace(/x\d+|->/g, '')
      .split(',')
      .map((word) => word.trim())
      .filter(Boolean);
    for (const word of names) {
      const own = word.replace(/[()]/g, '').trim().toLowerCase();
      if (!own) continue;
      const name = SAME[own] ?? own;
      if (word.startsWith('(')) {
        now.push(name);
        if (!word.endsWith(')')) leads.push(name);
      } else if (word.endsWith(')')) leads = leads.filter((one) => one !== name);
    }
    const who = [...new Set(now)].join(', ');
    lines.push({
      at: hundredths(at),
      text: [
        part ? `${part.letter} ${part.name}`.trim() : '',
        Array.from({ length: times }, () => bars.join('|')).join('|'),
        ...(who === led ? [] : [who || '-']),
      ].join('\t'),
    });
    led = who;
  }
  const { date = '', title = '', artist = '' } = index.get(id)!;
  const by = artist.replace(/,(?=\S)/g, ', ');
  // How long a line lasts is told by where the next one begins.
  const rows = lines.map(({ at, text: said }, i) => {
    if (at === null) return said;
    const next = lines.slice(i + 1).find((line) => line.at !== null)?.at ?? end;
    return `${next - at}\t${said}`;
  });
  const song = [`@${id}`, date.slice(0, 4), title, by, head!.tonic, head!.metre].join('\t');
  return [song, ...rows].join('\n');
}

const at = join(folder, 'billboard-2.0-salami_chords');
const songs = new Map<string, string>();
for (const name of readdirSync(at).sort()) {
  const id = Number(name);
  const { title, artist } = index.get(id)!;
  // Some were hits twice and stand there twice, note for note.
  const same = `${title}\n${artist}`.toLowerCase();
  if (songs.has(same)) continue;
  try {
    songs.set(same, written(id, readFileSync(join(at, name, 'salami_chords.txt'), 'utf8')));
  } catch (error) {
    throw new Error(`Song ${name}: ${(error as Error).message}`);
  }
}
writeFileSync(
  fileURLToPath(new URL('../borrowed/billboard/charts.txt', import.meta.url)),
  `${[...songs.values()].join('\n')}\n`,
);
console.log(
  `${songs.size} songs. Made plainer: ${[...simplified].map(([k, n]) => `${k} (${n})`).join(', ')}`,
);
