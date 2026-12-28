import { describe, expect, it } from 'vitest';
import { asText, readSongFile } from '../src/engine/files/read';
import { loadSong, type Song, type SongRecord } from '../src/engine/songs/library';
import { toKeep, usualPick } from '../src/engine/songs/offer';
import { inOthers } from '../src/engine/songs/whole';
import { knownOf, songAsPlayed } from '../src/features/songs/player';

// A song is kept as the part that is learned, and everybody else who plays in it
// beside that. When it plays, all of them are heard, each where the file has them.

/** A singer who waits a bar for the piano. All of it is repeated, the bar of waiting too. */
const TEXT = [
  'X:1',
  'T:Night bus',
  '%%score 1 2',
  'M:4/4',
  'L:1/4',
  'Q:1/4=60',
  'K:C',
  'V:1',
  'V:2 clef=bass',
  '[V:1] |: z4 | c d e f | g4 :| z4 |]',
  '[V:2] |: C,4 | E,4 | G,4 :| C,,4 |]',
  '',
].join('\n');

async function added(): Promise<Song> {
  const contents = await readSongFile(new TextEncoder().encode(TEXT));
  if (contents.kind !== 'songs') throw new Error('not a song');
  const [file] = contents.songs;
  // Each of the two is somebody of their own.
  const song = { ...file!, parts: [0, 1].map((voice) => ({ name: '', voices: [voice] })) };
  const { page, others } = toKeep(song, usualPick(song));
  const record: SongRecord = {
    id: 'night-bus',
    title: 'Night bus',
    abc: asText(page).abc,
    source: '',
    origin: 'mine',
    others: { abc: asText(others!.page).abc, before: others!.before, after: others!.after },
  };
  return loadSong(record);
}

/** What a part does: which key, on which beat, each beat a second long. */
const doneBy = ({ spots }: { spots: readonly { at: number; high: number }[] }) =>
  spots.map(({ at, high }) => `${high}@${Math.round(at)}`);

describe('a song that has more than one player', () => {
  it('is learned as one part and played by all, also where only the others play', async () => {
    const song = await added();
    // On its page, and in its sessions, is one part, from where that begins.
    expect(song.score.voices).toHaveLength(1);
    expect(song.score.bars).toHaveLength(2);
    const { parts, bars } = songAsPlayed(knownOf(song));
    expect(parts).toHaveLength(2);
    const tune = ['72@4', '74@5', '76@6', '77@7', '79@8'];
    const again = ['72@16', '74@17', '76@18', '77@19', '79@20'];
    expect(doneBy(parts[0]!)).toEqual([...tune, ...again]);
    // (The end slows down: its last note comes a second later than it is written.)
    const bass = ['48@0', '52@4', '55@8', '48@12', '52@16', '55@20', '36@25'];
    expect(doneBy(parts[1]!)).toEqual(bass);
    // Its bars are counted as on its page. What goes before the first and behind the last has numbers of its own.
    expect(bars.map(({ number }) => number)).toEqual([0, 1, 2, 0, 1, 2, 3]);
    // What stands on its page can light up there, and the notes of the others in the text that is kept of them.
    const [mine, theirs] = parts.map(({ spots }) => spots.map(({ mark }) => mark as number));
    expect(mine!.every((mark) => mark >= 0)).toBe(true);
    const { abc } = song.others!;
    const marked = theirs!.map((mark) => abc.slice(inOthers(mark)).trimStart()[0]);
    expect(marked.join('')).toBe('CEGCEGC');
  });

  it('is played by one alone once it has been given other bars', async () => {
    const song = await added();
    const changed = loadSong({ ...song, abc: song.abc.replace('g8', 'g8 | a8') });
    const known = knownOf(changed);
    expect(known.isAlone).toBe(true);
    expect(songAsPlayed(known).parts).toHaveLength(1);
  });
});
