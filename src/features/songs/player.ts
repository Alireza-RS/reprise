// Plays a page of music as it is written, for whoever wants to hear whether it
// is right.

import { useEffect, useRef, useState } from 'preact/hooks';
import { playSequence, type Sequence } from '../../audio/engine';
import type { Place } from '../../engine/score/edit';
import { heard } from '../../engine/score/pen';
import { beatTicksFor, TICKS_PER_QUARTER } from '../../engine/score/score';
import type { Sheet } from '../../engine/score/sheet';

/** Beats a minute for a page that does not say. */
const USUAL_TEMPO = 96;

/** Seconds that a quarter note takes. */
export function secondsPerQuarter(sheet: Sheet): number {
  const beat = beatTicksFor(sheet.meter) / TICKS_PER_QUARTER;
  return 60 / (sheet.tempo ?? USUAL_TEMPO) / beat;
}

/** Plays a page from a bar on. Says which note is sounding as it goes. */
export function playPage(
  sheet: Sheet,
  fromBar: number,
  onPlace: (at: Place | null) => void,
): Sequence {
  const pace = secondsPerQuarter(sheet);
  const all = heard(sheet, fromBar).flatMap((one) => one.midi.map((midi) => ({ ...one, midi })));
  return playSequence(
    all.map(({ at, dur, midi }) => ({
      at: at * pace,
      dur: Math.max(0.12, dur * pace * 0.92),
      midi,
    })),
    {
      // The tune is what is followed on the page.
      onNote: (i) => {
        if (all[i]!.place.voice === 0) onPlace(all[i]!.place);
      },
      onEnd: () => onPlace(null),
    },
  );
}

export interface Player {
  /** The name of what is playing, or null. */
  playing: string | null;
  play: (name: string, sheet: Sheet) => void;
  stop: () => void;
}

/** One thing plays at a time. Whatever is started stops what was playing, and so does leaving the page. */
export function usePlayer(): Player {
  const [playing, setPlaying] = useState<string | null>(null);
  const sequence = useRef<Sequence | null>(null);
  const stop = () => {
    sequence.current?.stop();
    sequence.current = null;
    setPlaying(null);
  };
  useEffect(() => () => sequence.current?.stop(), []);
  return {
    playing,
    stop,
    play: (name, sheet) => {
      stop();
      setPlaying(name);
      sequence.current = playPage(sheet, 0, (at) => {
        if (!at) setPlaying(null);
      });
    },
  };
}
