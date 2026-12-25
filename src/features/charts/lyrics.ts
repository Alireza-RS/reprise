// The words of a song, from LRCLIB: a library that people fill in who like to
// sing along. It is asked when somebody wants the words, and what it answers is
// shown and not kept.

import { askFor, NoAnswer } from '../../app/host';
import { decodeText } from '../../engine/files/xml';
import { readTimed, type TimedLine } from '../../engine/lyrics/timed';

export interface FoundWords {
  id: string;
  title: string;
  by: string;
  album: string;
  /** How long the record is that they were written for, in seconds. */
  seconds: number;
  /** Line by line, where they have times. */
  lines: TimedLine[];
  /** All of them as they are read. */
  text: string;
}

const LIBRARY = 'https://lrclib.net/api/search';

const asText = (value: unknown) => (typeof value === 'string' ? value : '');

/** What the library says to one question. What is not as it should be is left out: the site may change. */
async function ask(question: Record<string, string>): Promise<FoundWords[]> {
  const text = decodeText(await askFor(`${LIBRARY}?${new URLSearchParams(question).toString()}`));
  let answer: unknown;
  try {
    answer = JSON.parse(text);
  } catch {
    throw new NoAnswer('refused');
  }
  if (!Array.isArray(answer)) throw new NoAnswer('refused');
  return answer.flatMap((one: unknown): FoundWords[] => {
    if (!one || typeof one !== 'object') return [];
    const it = one as Record<string, unknown>;
    const lines = readTimed(asText(it.syncedLyrics));
    const plain = asText(it.plainLyrics) || lines.map(({ words }) => words).join('\n');
    if (!plain.trim()) return [];
    return [
      {
        id: String(it.id),
        title: asText(it.trackName),
        by: asText(it.artistName),
        album: asText(it.albumName),
        seconds: Number(it.duration) || 0,
        lines,
        text: plain.trim(),
      },
    ];
  });
}

const bare = (text: string) =>
  text
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
/** The first of several names: "Marvin Gaye" of "Marvin Gaye, Kim Weston". */
const firstOf = (by: string) => bare(by.split(/,| & | and | with | feat/i)[0]!);

/** How far apart two records may be in length and still be the same, in seconds. */
const SAME = 4;

/** What fits best comes first: words with times, for a record that is as long. */
export function byFit(all: readonly FoundWords[], seconds: number | undefined): FoundWords[] {
  const worth = (one: FoundWords) => {
    const off = seconds && one.seconds ? Math.abs(one.seconds - seconds) : SAME;
    return (one.lines.length > 0 ? 100 : 0) - Math.min(60, off);
  };
  return [...all].sort((a, b) => worth(b) - worth(a));
}

/** Looks for the words of a song: first by both names as they are, then by less of them. */
export async function findWords(
  title: string,
  by: string,
  seconds?: number,
): Promise<FoundWords[]> {
  const questions: Record<string, string>[] = [
    { track_name: title, artist_name: by },
    { track_name: bare(title), artist_name: firstOf(by) },
    { q: `${bare(title)} ${firstOf(by)}` },
  ];
  const asked = new Set<string>();
  for (const question of questions) {
    const name = JSON.stringify(question);
    if (asked.has(name)) continue;
    asked.add(name);
    const found = await ask(question);
    if (found.length > 0) return byFit(found, seconds);
  }
  return [];
}
