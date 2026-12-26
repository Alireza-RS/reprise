// The key a song is sung in: moved as a whole, up or down, until it lies where
// the learner's voice is at home, or where they want it. It is kept with the
// song, for all its parts have to fit together again.

import { useMemo, useState } from 'preact/hooks';
import { useDocs } from '../../app/hooks';
import { putDoc } from '../../app/state';
import type { ScoreNote } from '../../engine/score/score';
import type { Song } from '../../engine/songs/library';
import { fitTune, movedBy, type Fitted } from '../../engine/voice/fit';
import type { VoiceRange } from '../../engine/voice/range';
import { whereWords } from './passage';

/** Where a song is sung, as the learner has it: semitones from where it is written. */
const KEY_DOC = 'sing-key';
interface KeyChoice {
  shift: number;
}

/** The key that was chosen for a song: null where none was, and undefined as long as that is not known. */
export function useChosenKey(songId: string): number | null | undefined {
  const keys = useDocs<KeyChoice>(KEY_DOC);
  return keys ? (keys.find((k) => k.id === songId)?.data.shift ?? null) : undefined;
}

export interface SungKey {
  shift: number;
  /** How it lies in the voice, where that is known. */
  place: Fitted | null;
  /** Where it fits the voice best. */
  best: number;
  moveTo: (shift: number) => void;
}

/** `notes`: what is sung of the song. As long as nobody knows the range of the voice, it stays where it is written. */
export function useSungKey(
  { id, score }: Song,
  notes: readonly ScoreNote[],
  range: VoiceRange | null,
  chosen: number | null,
): SungKey {
  const whole = useMemo(
    () => notes.map((n) => ({ midi: Math.round(n.midi), length: n.durTicks })),
    [notes],
  );
  const best = useMemo(
    () => (range ? fitTune(whole, score.signature, range).shift : 0),
    [whole, range],
  );
  const [shift, setShift] = useState(chosen ?? best);
  return {
    shift,
    best,
    place: range && movedBy(whole, range, shift),
    moveTo: (next) => {
      setShift(next);
      void putDoc<KeyChoice>(KEY_DOC, id, { shift: next });
    },
  };
}

/** Semitones from the written key, the nearest way: a deep voice reads the same notes and sings them an octave lower. */
export const writtenShift = (shift: number): number => ((((shift + 6) % 12) + 12) % 12) - 6;

/** Lower, higher, and in words where that is. `more` stands in the same row. */
export function KeyRow(props: { song: Song; at: SungKey; more?: preact.ComponentChildren }) {
  const { shift, best, place, moveTo } = props.at;
  return (
    <>
      <div class="row" role="group" aria-label="The key it is sung in">
        <button
          type="button"
          class="chip"
          onClick={() => moveTo(shift - 1)}
          data-testid="key-lower"
        >
          Lower
        </button>
        <button
          type="button"
          class="chip"
          onClick={() => moveTo(shift + 1)}
          data-testid="key-higher"
        >
          Higher
        </button>
        {shift !== best && (
          <button type="button" class="chip" onClick={() => moveTo(best)} data-testid="key-fitting">
            Where it fits best
          </button>
        )}
        {props.more}
      </div>
      {place && (
        <p class="small muted" data-testid="key-words" aria-live="polite">
          {whereWords(props.song.score, place)}
        </p>
      )}
    </>
  );
}
