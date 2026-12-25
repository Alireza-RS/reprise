// What came out of a recording: a few facts about it, the picture with
// everything in it, and the page of music.

import type { ComponentChildren } from 'preact';
import { useMemo } from 'preact/hooks';
import { prettyChord } from '../../engine/music/chords';
import { noteName } from '../../engine/music/notes';
import { namedChords, type Wanted } from '../../engine/transcribe/draft';
import { howClear, shareRight } from '../../engine/transcribe/how';
import { THERE, type HeardNote } from '../../engine/transcribe/notes';
import type { Reading } from '../../engine/transcribe/reading';
import type { Player } from '../songs/player';
import { keyName } from '../songs/Head';
import { PageCard, usePage } from './Page';
import type { Take } from './take';

const HOW = {
  clear: 'It went well.',
  patchy: 'It went fairly well.',
  thick:
    'There is a lot going on in it, more than can be told apart. The beat and the chords are worth more here than the tune.',
} as const;

export function Whole(props: {
  now: Take;
  reading: Reading;
  wanted: Wanted;
  onWanted: (wanted: Wanted) => void;
  /** Draws the picture, with these names. */
  picture: (
    nameOf: (midi: number) => string,
    chords: { at: number; name: string }[],
  ) => ComponentChildren;
  transport: ComponentChildren;
  /** The note that was touched last. */
  touched: HeardNote | null;
  place: number;
  player: Player;
  onQuiet: () => void;
  children: ComponentChildren;
}) {
  const { now, reading, wanted, touched } = props;
  const { page, nameOf } = usePage(reading, wanted, now.name);
  const chords = useMemo(
    () => namedChords(reading).map(({ at, name }) => ({ at, name: prettyChord(name) })),
    [reading],
  );
  const right = useMemo(() => shareRight(now.heard!.notes), [now.heard]);
  const ofTen = Math.round(right * 10);
  return (
    <>
      <dl class="chart-facts" data-testid="take-facts">
        <div>
          <dt>Beats a minute</dt>
          <dd data-testid="take-bpm">{Math.round(reading.beats.bpm)}</dd>
        </div>
        <div>
          <dt>Time</dt>
          <dd data-testid="take-meter">
            {page.meter.num}/{page.meter.den}
          </dd>
        </div>
        <div>
          <dt>Key</dt>
          <dd data-testid="take-key">{keyName(page.key)}</dd>
        </div>
        <div>
          <dt>Probably right</dt>
          <dd data-testid="take-right">{ofTen} of 10 notes</dd>
        </div>
      </dl>
      <p>{HOW[howClear(right)]}</p>
      {props.picture(nameOf, chords)}
      <p class="roll-legend small muted" data-testid="legend">
        {touched ? (
          <>
            <strong>{noteName(touched.midi)}</strong>:{' '}
            {touched.sure > 0.85
              ? 'I am quite sure of it.'
              : touched.sure > THERE
                ? 'It was probably there.'
                : 'I hardly heard it, and took it for the sake of the tune.'}
          </>
        ) : (
          <>
            <span>
              <i class="is-tune" />
              the tune
            </span>
            <span>
              <i class="is-other" />
              what goes with it
            </span>
            <span>
              <i class="is-glow" />
              what is in the sound.
            </span>
            Pull the picture along, and touch a note to hear it.
          </>
        )}
      </p>
      {props.transport}
      {props.children}
      <PageCard
        reading={reading}
        page={page}
        wanted={wanted}
        onWanted={props.onWanted}
        at={props.place}
        player={props.player}
        onQuiet={props.onQuiet}
      />
    </>
  );
}
