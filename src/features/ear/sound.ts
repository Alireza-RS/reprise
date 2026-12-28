// Plays what the ear games are made of.

import { useEffect, useRef, useState } from 'preact/hooks';
import { audio, audioReady, Later, playSequence, type Sequence } from '../../audio/engine';
import { endOf, type Piece } from '../../engine/ear/games';
import { midiToHz } from '../../engine/music/pitch';

/** What is told to whoever waits for a piece. */
export interface Along {
  /** Called at these moments of the piece, in seconds, with the number of each. */
  moments?: readonly number[];
  onMoment?: (index: number) => void;
  onEnd?: () => void;
}

export interface Player {
  /** Whether something sounds. */
  isOn: boolean;
  /** Plays a piece, and ends the one before it. Resolves to the moment it begins, on the audio clock. */
  play: (piece: Piece, along?: Along) => Promise<number>;
  stop: () => void;
}

/** One voice for a whole game: what is asked and what settles it never sound at the same time. */
export function usePlayer(): Player {
  const [isOn, setOn] = useState(false);
  const [player] = useState(() => {
    let current: Sequence | null = null;
    const later = new Later();
    /** Counts the pieces, so that one which was still waking the sound card does not start after a later one. */
    let turn = 0;
    const stop = () => {
      turn += 1;
      later.callOff();
      current?.stop();
      current = null;
      setOn(false);
    };
    const play = async (piece: Piece, along: Along = {}): Promise<number> => {
      stop();
      const mine = turn;
      setOn(true);
      await audioReady();
      if (mine !== turn) return NaN;
      const start = audio().currentTime + 0.12;
      current = playSequence(
        piece.map((one) =>
          'click' in one
            ? { at: one.at, dur: 0, midi: [], click: one.click }
            : {
                at: one.at,
                dur: one.dur,
                midi: one.midi,
                how: {
                  ...(one.voice ? { voice: one.voice } : {}),
                  ...(one.gain !== undefined ? { gain: one.gain } : {}),
                  ...(one.glideTo !== undefined ? { glideTo: midiToHz(one.glideTo) } : {}),
                  ...(one.harmonics ? { harmonics: one.harmonics } : {}),
                },
              },
        ),
        { startAt: start },
      );
      const wait = (moment: number) => start + moment - audio().currentTime;
      along.moments?.forEach((moment, i) => later.in(wait(moment), () => along.onMoment?.(i)));
      later.in(wait(endOf(piece)) + 0.08, () => {
        setOn(false);
        along.onEnd?.();
      });
      return start;
    };
    return { play, stop };
  });
  const last = useRef(player.stop);
  useEffect(() => last.current, []);
  return { isOn, ...player };
}
