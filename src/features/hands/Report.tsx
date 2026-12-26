// What came of a run with two hands: each hand by itself, the picture with
// what was missing, and how well the two came down together.

import { plural } from '../../app/format';
import type { HandsJudgement } from '../../engine/hands/judge';
import type { Moment, Side } from '../../engine/hands/meet';
import { hasOctaves } from '../../engine/listen/follow';
import { Braid } from '../../ui/Braid';

const HAND: Record<Side, string> = { right: 'Right hand', left: 'Left hand' };

/** Milliseconds from the middle of the picture to its edge. */
const EDGE = 120;
/** Closer than this counts as together: so far apart the notes of skilled pianists were found to sound. */
export const AS_ONE = 30;

const across = (ms: number) => 50 + (50 * Math.max(-EDGE, Math.min(EDGE, ms))) / EDGE;

/** One dot for each place where both hands were to come together, and a line for their middle. */
export function Apart({ gaps, apart }: Pick<HandsJudgement, 'gaps' | 'apart'>) {
  if (apart === null) return null;
  const by = Math.round(Math.abs(apart));
  const isLate = apart > 0;
  return (
    <figure class="apart" data-testid="apart" data-apart={apart.toFixed(1)}>
      <div class="apart-line" aria-hidden="true">
        <span
          class="apart-one"
          style={{ left: `${across(-AS_ONE)}%`, right: `${100 - across(AS_ONE)}%` }}
        />
        {gaps.map((gap) => (
          <i style={{ left: `${across(gap)}%` }} title={`${Math.round(gap)} ms`} />
        ))}
        <b style={{ left: `${across(apart)}%` }} />
      </div>
      <div class="apart-ends small muted" aria-hidden="true">
        <span>left first</span>
        <span>together</span>
        <span>right first</span>
      </div>
      <figcaption>
        {Math.abs(apart) <= AS_ONE
          ? `Where both hands begin together they are ${by} ms apart in the middle. Skilled pianists were measured at about 30.`
          : `Where both hands begin together, the ${isLate ? 'left' : 'right'} one usually comes ${by} ms after the other. Listen for one sound instead of two.`}
      </figcaption>
    </figure>
  );
}

export function HandsReport(props: {
  judgement: HandsJudgement;
  moments: readonly Moment[];
  beats: number;
  beatsPerBar: number;
  /** Tapped with two fingers: there are no names to show. */
  isRhythm?: boolean;
  /** The microphone heard it, which is less sure than a cable. */
  byEar?: boolean;
}) {
  const { judgement } = props;
  const { hands, extras, marks } = judgement;
  const late = marks.filter(({ outcome }) => outcome === 'wrong').length;
  return (
    <div class="hands-report" data-testid="hands-report">
      <div class="hands-scores">
        {(['left', 'right'] as const).map((side) => {
          const { total } = hands[side];
          const right = marks.filter(
            ({ note, outcome }) => note.side === side && outcome === 'right',
          ).length;
          return (
            <p data-testid={`score-${side}`} data-right={right} data-total={total}>
              <span>{HAND[side]}</span>
              <strong>
                {right} of {total}
              </strong>
            </p>
          );
        })}
      </div>
      <Braid
        moments={props.moments}
        beats={props.beats}
        beatsPerBar={props.beatsPerBar}
        marks={marks}
        isRhythm={props.isRhythm ?? false}
        label="What was played"
      />
      <p class="small muted">
        A box with a dashed edge was left out
        {late > 0 ? ', and one with a cross was another key' : ''}.
        {extras.length > 0 &&
          ` ${plural(extras.length, 'key')} too many: ${extras.length === 1 ? 'it belongs' : 'they belong'} to nothing that is written.`}
      </p>
      <Apart gaps={judgement.gaps} apart={judgement.apart} />
      {props.byEar && (
        <p class="small muted" data-testid="by-ear">
          The microphone listened. In tests with made-up recordings of a piano it found 97 of 100
          keys in a quiet room and 90 in a loud one, and told to about two hundredths of a second
          when each came.
          {hasOctaves(props.moments) &&
            ' Where both hands play the same note an octave apart it may have taken one for both.'}
          {marks.some(({ outcome }) => outcome === 'missed') &&
            ' If you did play what is missing here, move the device closer and play it once more.'}
        </p>
      )}
    </div>
  );
}
