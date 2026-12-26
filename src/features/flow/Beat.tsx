// A beat to look at and to choose: the five styles, and the picture of one,
// with a light that runs along while it sounds, as on the machines these beats
// are made with.

import { useMemo, useState } from 'preact/hooks';
import { prefs, savePrefs } from '../../app/state';
import {
  changed,
  feelOf,
  grooveOf,
  GROOVES,
  isGroove,
  ROUND,
  STEPS,
  type Changes,
  type GrooveId,
  type Lane,
} from '../../engine/flow/grooves';
import { slotName } from '../../engine/flow/written';
import { isLit, pictureOf, type Line, type Mark } from './picture';

/** Which beat was chosen last, and what is left out of it. */
export function chosenBeat(): { id: GrooveId; without: readonly Lane[] } {
  const { id, without } = prefs.value.beat;
  return { id: isGroove(id) ? id : GROOVES[0], without };
}
export const chooseBeat = (more: Partial<ReturnType<typeof chosenBeat>>) =>
  void savePrefs({ beat: { ...prefs.value.beat, ...chosenBeat(), ...more } });

/** What is left out once a line has been pressed. */
export const toggled = (without: readonly Lane[], lane: Lane): Lane[] =>
  without.includes(lane) ? without.filter((one) => one !== lane) : [...without, lane];

/** The buttons for the style. */
export function BeatStyles(props: {
  /** The one that is chosen. None of them where a recorded beat is. */
  id: GrooveId | null;
  disabled?: boolean;
  onPick: (id: GrooveId) => void;
}) {
  const { id, disabled = false, onPick } = props;
  return (
    <div class="tempo-row beat-styles" role="group" aria-label="Which beat">
      {GROOVES.map((one) => (
        <button
          type="button"
          class={`chip${one === id ? ' on' : ''}`}
          aria-pressed={one === id}
          disabled={disabled}
          onClick={() => onPick(one)}
          data-testid={`beat-${one}`}
        >
          {grooveOf(one).called}
        </button>
      ))}
    </div>
  );
}

/** One step is so wide in the picture, and a line so high. */
const WIDE = 10;
const HIGH = 30;

function Stroke({ mark, at }: { mark: Mark; at: number | null }) {
  return (
    <rect
      class={isLit(mark, at) ? 'now' : undefined}
      x={(mark.x + (0.56 - mark.wide) * 0.1 + 0.16) * WIDE}
      y={(1 - mark.high) * HIGH}
      width={mark.wide * WIDE}
      height={mark.high * HIGH}
    />
  );
}

function Held({ mark, at }: { mark: Mark; at: number | null }) {
  const { x, wide, low, to } = mark;
  const [from, end] = [(x + 0.08) * WIDE, (x + 0.08 + wide) * WIDE];
  const y = (share: number) => (1 - share) * HIGH;
  return (
    <path
      class={isLit(mark, at) ? 'now' : undefined}
      // A note that slides stays where it is for a quarter of its time, and arrives after three.
      d={
        to === undefined
          ? `M${from} ${y(low)}H${end}`
          : `M${from} ${y(low)}H${from + (end - from) / 4}L${from + (3 * (end - from)) / 4} ${y(to)}H${end}`
      }
    />
  );
}

/** The steps of a bar on which something begins, as they are counted. */
const spokenSteps = (marks: readonly Mark[]) =>
  [...new Set(marks.map(({ step }) => step % STEPS))].map((step) => slotName(step, 4)).join(', ');

function LineOf(props: {
  line: Line;
  bar: number;
  at: number | null;
  onLane?: (lane: Lane) => void;
}) {
  const { line, bar, at, onLane } = props;
  const marks = line.bars[bar]!;
  const isOut = line.bars.every((one) => one.length === 0);
  return (
    <div class={`beat-line ${line.kind}${isOut ? ' out' : ''}`} data-lane={line.lane}>
      {onLane ? (
        <button
          type="button"
          class="beat-lane"
          aria-pressed={!isOut}
          title={isOut ? `Bring it back` : `Leave it out`}
          onClick={() => onLane(line.lane)}
          data-testid={`lane-${line.lane.toLowerCase().replace(' ', '-')}`}
        >
          {line.lane}
        </button>
      ) : (
        <span class="beat-lane">{line.lane}</span>
      )}
      <svg
        viewBox={`0 0 ${STEPS * WIDE} ${HIGH}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={
          isOut
            ? 'left out'
            : marks.length === 0
              ? 'nothing in this bar'
              : `on ${spokenSteps(marks)}`
        }
      >
        {at !== null && (
          <rect class="beat-running" x={(at % STEPS) * WIDE} y={0} width={WIDE} height={HIGH} />
        )}
        {marks.map((mark) =>
          line.kind === 'strokes' ? <Stroke mark={mark} at={at} /> : <Held mark={mark} at={at} />,
        )}
      </svg>
    </div>
  );
}

/** The picture of a beat, one bar at a time. While it sounds the picture goes along with it. */
export function BeatPicture(props: {
  id: GrooveId;
  changes?: Changes;
  /** The step of the round that sounds now. */
  at: number | null;
  /** What pressing the name of a line does. */
  onLane?: (lane: Lane) => void;
}) {
  const { id, changes = {}, at, onLane } = props;
  const [picked, setPicked] = useState(0);
  const lines = useMemo(() => {
    const whole = grooveOf(id);
    const groove = changed(whole, changes);
    return pictureOf(groove, whole, feelOf(groove));
  }, [id, JSON.stringify(changes)]);
  const bar = at === null ? picked : Math.floor(at / STEPS);
  return (
    <div class="beat-picture" data-testid="beat-picture" data-beat={id} data-at={at ?? ''}>
      <div class="beat-line beat-count" aria-hidden="true">
        <span />
        <div>
          {[1, 2, 3, 4].map((beat) => (
            <span>{beat}</span>
          ))}
        </div>
      </div>
      {lines.map((line) => (
        <LineOf key={line.lane} line={line} bar={bar} at={at} {...(onLane ? { onLane } : {})} />
      ))}
      <div class="beat-line beat-bars">
        <span class="small muted">Bar</span>
        <div role="group" aria-label="Which bar is shown">
          {Array.from({ length: ROUND }, (_, i) => (
            <button
              type="button"
              class={i === bar ? 'on' : ''}
              aria-pressed={i === bar}
              aria-label={`Bar ${i + 1}`}
              onClick={() => setPicked(i)}
              data-testid={`beat-bar-${i + 1}`}
            >
              {i + 1}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
