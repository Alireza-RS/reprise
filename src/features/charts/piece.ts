// A hit as a piece: the small band plays its chords from the first bar to the
// last, and the bar at the bottom of the page holds it like any other.

import { bandLanes } from '../../audio/band';
import { beginLanes } from '../../audio/lanes';
import { bandPlays, PLAYERS, type Player } from '../../engine/charts/band';
import {
  barsOf,
  beatOf,
  chartChord,
  spansOf,
  tempoOf,
  type Chart,
} from '../../engine/charts/chart';
import type { Harmony, Piece, PiecePart, Spot } from '../../engine/player/piece';
import type { Key } from '../../engine/music/scales';
import { LETTER_SEMITONES } from '../../engine/music/notes';
import { partName } from './words';

export const CALLED: Readonly<Record<Player, string>> = {
  drums: 'Drums',
  bass: 'Bass',
  piano: 'Piano',
};

/** How fast a song goes of which nobody has written that down, in beats a minute. */
export const USUAL_TEMPO = 100;

/** How long a drum stays lit, in seconds. */
const LIT = 0.12;
/** The strokes on the drums from the lowest to the highest. */
const DRUMS = ['kick', 'snare', 'hat', 'open'];

const homeOf = ({ tonic, mode }: Key) => ({
  pc: (((LETTER_SEMITONES[tonic.letter] + tonic.alter) % 12) + 12) % 12,
  mode,
});

/** A song of the book of hits, or one of the learner's own sheets. `pace` is how many times as fast as the record it goes. */
export function pieceOfChart(
  chart: Chart,
  pace: number,
  about: Pick<Piece, 'name' | 'home' | 'silent' | 'onSwitch'>,
): Piece {
  const bars = barsOf(chart);
  const eighth = 60 / ((tempoOf(chart) ?? USUAL_TEMPO) * pace * beatOf(chart.meter));
  const strokes = bandPlays(bars);
  const last = bars.at(-1);
  const seconds = last ? (last.from + last.long) * eighth : 0;
  const spots = (by: Player): Spot[] =>
    strokes
      .filter((stroke) => stroke.by === by)
      .map(({ at, long, midi, sound }) =>
        by === 'drums'
          ? { at: at * eighth, dur: LIT, high: DRUMS.indexOf(sound) }
          : { at: at * eighth, dur: long * eighth, high: midi },
      );
  const chords = spansOf(bars).map(({ from, symbol, key }): Harmony['chords'][number] => ({
    at: from * eighth,
    symbol: symbol ?? '',
    tones: symbol === null ? [] : (chartChord(symbol)?.pitchClasses ?? []),
    key: homeOf(key),
  }));
  return {
    ...about,
    title: chart.title,
    parts: PLAYERS.map((player): PiecePart => ({
      id: player,
      name: CALLED[player],
      ...(player === 'drums' ? { role: 'drums' } : {}),
      spots: spots(player),
    })),
    bars: bars.map(({ from, long, bar, part }, i) => ({
      at: from * eighth,
      number: i + 1,
      beats: long / beatOf(bar.meter),
      ...(beatOf(bar.meter) === 3 ? { isThrees: true } : {}),
      ...(bars[i - 1]?.part === part ? {} : { part: partName(chart.parts[part]!) }),
    })),
    seconds,
    harmony: { key: homeOf(chart.key), chords },
    begin: beginLanes(bandLanes(strokes, eighth, seconds)),
  };
}
