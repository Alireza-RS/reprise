// Somebody who does not exist, with a shelf of records that do not exist
// either, and a taste that is known exactly. So a test can ask whether the app
// finds out what is true, and keeps quiet where there is nothing to find.

import { dice } from '../../src/engine/random';
import type { Sound } from '../../src/engine/listen/sound';
import type { JudgedSong } from '../../src/engine/taste/songs';

/** Numbers that scatter around 0 the way most things do. */
export function bell(roll: () => number): number {
  return Math.sqrt(-2 * Math.log(1 - roll())) * Math.cos(2 * Math.PI * roll());
}

export interface Shelf {
  records: number;
  songsEach: number;
  /** How much of what is measured belongs to the record and how much to the song, from 0 to 1. */
  ofTheRecord: number;
  /** Above 0 the song is liked. It is told how unusual the tempo, the busyness and the brightness are, and what record it is on. */
  likes(about: { tempo: number; starts: number; brightness: number; record: number }): number;
}

export function sound(told: Partial<Sound> & { bpm?: number; plain?: number } = {}): Sound {
  const { bpm = 110, plain = 0.4, ...rest } = told;
  return {
    seconds: 15,
    tempo: { bpm, plain },
    starts: 4,
    between: null,
    brightness: 900,
    range: 8,
    key: { pc: 0, mode: 'major', ahead: 0.2, cents: 0 },
    ...rest,
  };
}

export function song(told: Partial<JudgedSong> & { key: string }): JudgedSong {
  return {
    title: `Song ${told.key}`,
    artist: '',
    writers: [],
    record: '1',
    recordTitle: 'First record',
    isLiked: true,
    dagger: null,
    year: null,
    heard: {},
    ear: { tempo: null, mode: null, instruments: [], voiceAtSeconds: null },
    ...told,
  };
}

/** A shelf full of judged songs. The whole of a song is measured a little more exactly than its beginning. */
export function shelf(
  seed: number,
  { records, songsEach, ofTheRecord, likes }: Shelf,
): JudgedSong[] {
  const roll = dice(seed);
  const [common, own] = [Math.sqrt(ofTheRecord), Math.sqrt(1 - ofTheRecord)];
  const out: JudgedSong[] = [];
  for (let record = 0; record < records; record += 1) {
    const base = [bell(roll), bell(roll), bell(roll)] as const;
    for (let i = 0; i < songsEach; i += 1) {
      const [tempo, starts, brightness] = base.map((x) => x * common + bell(roll) * own) as [
        number,
        number,
        number,
      ];
      const measured = (blur: number) =>
        sound({
          bpm: 105 * 2 ** (0.3 * (tempo + blur * bell(roll))),
          starts: 4 * 2 ** (0.5 * (starts + blur * bell(roll))),
          brightness: 900 * 2 ** (0.4 * (brightness + blur * bell(roll))),
          plain: 0.2 + roll() * 0.5,
          range: 6 + roll() * 8,
          key: { pc: 0, mode: roll() < 0.6 ? 'major' : 'minor', ahead: 0.2, cents: 0 },
        });
      out.push(
        song({
          key: `${record + 1}A${i + 1}`,
          record: String(record + 1),
          recordTitle: `Record ${record + 1}`,
          isLiked: likes({ tempo, starts, brightness, record }) > 0,
          heard: { mic: { by: 'mic', opening: measured(0.3), whole: measured(0.2) } },
        }),
      );
    }
  }
  return out;
}
