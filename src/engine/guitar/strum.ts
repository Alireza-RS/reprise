// Strumming: the hand swings once in every eighth of a bar, down on the beat
// and up between two beats, whether it touches the strings or not. A pattern
// says which of the eight swings touch them: "D-DU-UDU" is down, (miss), down,
// up, (miss), up, down, up.

export interface Swing {
  /** Down on the beat, up between two beats. */
  way: 'down' | 'up';
  /** Whether the strings are touched, or the hand swings past them. */
  sounds: boolean;
  /** What is counted there: "1", "&", "2" and so on. */
  count: string;
}

/** The swings of one bar. */
export function swingsOf(slots: string): Swing[] {
  return [...slots].map((slot, i) => ({
    way: i % 2 === 0 ? 'down' : 'up',
    sounds: slot !== '-',
    count: i % 2 === 0 ? String(i / 2 + 1) : '&',
  }));
}

/** How a strum that lasts so many eighths is written in a rhythm (see content/rhythms). */
const WRITTEN = ['', 'B/2', 'B', 'B3/2', 'B2'];

/** The same as a rhythm of so many bars, for keeping time by: every strum lasts until the next. */
export function strumRhythm(slots: string, bars: number): string {
  const at = [...slots].flatMap((slot, i) => (slot === '-' ? [] : [i]));
  if (at[0] !== 0) throw new Error('A strumming pattern begins on the first beat');
  const bar = at
    .map((slot, i) => {
      const written = WRITTEN[(at[i + 1] ?? slots.length) - slot];
      if (!written) throw new Error(`No strum of ${slots} may last longer than two beats`);
      return written;
    })
    .join(' ');
  return `${Array.from({ length: bars }, () => bar).join(' | ')} |`;
}
