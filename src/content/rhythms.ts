// Rhythm patterns for the tapping drills. Each is two bars of ABC on a
// single pitch; only the lengths matter. A skill draws one pattern from its
// pool each time, so the answer cannot be learned by rote.

export interface RhythmSet {
  /** Skill id is "rhythm.<id>". */
  id: string;
  title: string;
  /** A word for maps. */
  short: string;
  /** What the learner is told to do. */
  prompt: string;
  meter: '4/4' | '3/4';
  /** Beats a minute the pattern is tapped at: slower where the notes are quicker. */
  bpm: number;
  why: string;
  builds: string[];
  patterns: string[];
}

export const RHYTHM_SETS: RhythmSet[] = [
  {
    id: 'pulse',
    title: 'Keep a steady beat',
    short: 'Beat',
    prompt: 'Tap once on every click.',
    meter: '4/4',
    bpm: 80,
    why: 'beat',
    builds: [],
    patterns: ['B B B B | B B B B |'],
  },
  {
    id: 'one-two',
    title: 'One-beat and two-beat notes',
    short: '1 and 2',
    prompt: 'Tap at the start of each note and count through the long ones.',
    meter: '4/4',
    bpm: 80,
    why: 'note-values',
    builds: ['rhythm.pulse'],
    patterns: [
      'B B B2 | B2 B B |',
      'B2 B B | B B B2 |',
      'B B B B | B2 B2 |',
      'B2 B2 | B B B2 |',
      'B2 B B | B2 B2 |',
    ],
  },
  {
    id: 'three-four',
    title: 'Three-beat and four-beat notes',
    short: '3 and 4',
    prompt: 'Tap at the start of each note. A dotted half lasts three beats, a whole note four.',
    meter: '4/4',
    bpm: 80,
    why: 'note-values',
    builds: ['rhythm.one-two'],
    patterns: ['B3 B | B4 |', 'B4 | B3 B |', 'B3 B | B2 B2 |', 'B2 B2 | B4 |', 'B B B2 | B3 B |'],
  },
  {
    id: 'tie',
    title: 'Ties',
    short: 'Ties',
    prompt: 'Tap only where a new sound starts. A tied note is held, not tapped again.',
    meter: '4/4',
    bpm: 80,
    why: 'tie',
    builds: ['rhythm.one-two'],
    patterns: ['B B B B- | B2 B2 |', 'B2 B2- | B2 B2 |', 'B B B2- | B B B2 |', 'B3 B- | B B B2 |'],
  },
  {
    id: 'rest',
    title: 'Rests',
    short: 'Rests',
    prompt: 'Tap the notes and stay silent through the rests.',
    meter: '4/4',
    bpm: 80,
    why: 'note-values',
    builds: ['rhythm.one-two'],
    patterns: [
      'B z B z | B B B z |',
      'B B z2 | B2 z2 |',
      'z B B B | B2 z2 |',
      'B z B B | z B B2 |',
    ],
  },
  {
    id: 'eighths',
    title: 'Eighth notes',
    short: 'Eighths',
    prompt: 'Two even taps share one beat wherever the notes are joined by a beam.',
    meter: '4/4',
    bpm: 72,
    why: 'note-values',
    builds: ['rhythm.one-two'],
    patterns: [
      'B B/2B/2 B B | B/2B/2 B B2 |',
      'B/2B/2 B/2B/2 B B | B B B2 |',
      'B B B/2B/2 B | B/2B/2 B/2B/2 B2 |',
      'B/2B/2 B B/2B/2 B | B2 B2 |',
    ],
  },
  {
    id: 'dotted',
    title: 'Dotted quarter and eighth',
    short: 'Dotted',
    prompt:
      'The dotted note takes a beat and a half; the short note after it comes just before the next beat.',
    meter: '4/4',
    bpm: 72,
    why: 'note-values',
    builds: ['rhythm.eighths'],
    patterns: [
      'B3/2 B/2 B B | B3/2 B/2 B2 |',
      'B B3/2 B/2 B | B4 |',
      'B3/2 B/2 B3/2 B/2 | B2 B2 |',
    ],
  },
  {
    id: 'waltz',
    title: 'Three in a bar',
    short: '3 a bar',
    prompt: 'Count one, two, three. Tap at the start of each note.',
    meter: '3/4',
    bpm: 96,
    why: 'meter',
    builds: ['rhythm.one-two'],
    patterns: ['B B B | B2 B |', 'B2 B | B3 |', 'B B2 | B B B |', 'B3 | B B B |'],
  },
  {
    id: 'sixteenths',
    title: 'Sixteenth notes',
    short: '16ths',
    prompt: 'Four even taps share one beat where four notes are beamed together.',
    meter: '4/4',
    bpm: 60,
    why: 'flow',
    builds: ['rhythm.eighths'],
    patterns: [
      'B/4B/4B/4B/4 B B/2B/2 B | B B B2 |',
      'B B/4B/4B/4B/4 B B | B/2B/2 B B2 |',
      'B/2B/4B/4 B B/2B/2 B | B/4B/4B/4B/4 B B2 |',
    ],
  },
];

export function rhythmAbc(meter: string, pattern: string): string {
  return `X:1\nM:${meter}\nL:1/4\nK:C\n${pattern}]\n`;
}
