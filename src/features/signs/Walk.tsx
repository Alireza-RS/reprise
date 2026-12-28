// A page of a few bars, and the way through it. Under each bar is a button, and
// whoever walks the page presses the bar that is played next. The order is the
// one in which the player goes through the bars of a song, and so are the
// reasons it gives after a wrong step.

import { useMemo, useState } from 'preact/hooks';
import { audio, playSequence } from '../../audio/engine';
import { pageText } from '../../content/signs';
import { spelledToMidi } from '../../engine/music/notes';
import { readPlaced } from '../../engine/score/abc';
import { orderOf } from '../../engine/score/repeats';
import { needOfLine, settingOf } from '../../engine/score/room';
import { barLength, eventTicks, type Sheet } from '../../engine/score/sheet';
import { TICKS_PER_WHOLE } from '../../engine/score/ticks';
import { withItsTurns } from '../../engine/songs/turns';
import { Play, useStage } from '../../ui/demos/kit';
import { PADDING } from '../../ui/drawing';
import { timesOn } from '../../ui/grid';
import { Notation } from '../../ui/Notation';

export interface Page {
  abc: string;
  sheet: Sheet;
  /** Where the note of each bar stands in the text. */
  chars: number[];
  /** The bars as they are played, counted from 0. */
  order: number[];
}

export function pageOf(bars: string): Page {
  const { abc } = withItsTurns({ abc: pageText(bars) });
  const { sheet, places } = readPlaced(abc);
  return { abc, sheet, chars: places[0]!.map(([first]) => first!), order: orderOf(sheet) };
}

/** Why the way goes on as it does after so many steps. */
export function whyNext({ sheet, order }: Page, steps: number): string {
  const { bars, ways = [] } = sheet;
  const [from, to] = [order[steps - 1], order[steps]];
  if (from === undefined) return 'You begin with the first bar.';
  const wasSent = ways.some(
    ({ behind, again }) =>
      again && order.slice(0, steps - 1).includes(bars.findIndex(({ id }) => id === behind)),
  );
  if (to === undefined)
    return from === bars.length - 1
      ? 'Nothing sends you back any more, and no bar is left.'
      : 'You have been sent back, so now Fine is the end.';
  if (to === from + 1) {
    if (bars[from]!.closes)
      return 'These dots have sent you back once already. The second time you walk past them.';
    const says = bars[from]!.voices[0]!.map((note) => note.says ?? '').join(' ');
    return !wasSent && /Fine|Coda/.test(says) && !/D\./.test(says)
      ? 'Fine and the cross count only after you have been sent back. Until then you walk past them.'
      : `Nothing at the end of bar ${from + 1} sends you anywhere, so the next bar comes.`;
  }
  if (to > from)
    return bars[from + 1]!.ending
      ? 'The bar under the 1 is for the first round only. In the second round the 2 comes in its place.'
      : 'You have been sent back, so now the cross counts: from here you jump to the tail.';
  if (ways.some(({ behind }) => bars[from]!.id === behind) && !bars[from]!.closes)
    return to === 0
      ? 'D.C. means “from the head”: back to the very beginning.'
      : 'D.S. means “from the sign”: back to the bar with the S.';
  return bars[to]!.opens
    ? 'The two dots send you back to the dots that face them.'
    : 'The two dots send you back. No others face them, so it is back to the beginning.';
}

/** How long a bar sounds when the page plays, in seconds. */
const BAR = 0.62;

export function Walk({
  bars,
  canPlay = false,
  onEnd,
}: {
  bars: string;
  /** The page can also show its way by itself. */
  canPlay?: boolean;
  /** Is told how often a wrong bar was pressed. */
  onEnd?: (slips: number) => void;
}) {
  const page = useMemo(() => pageOf(bars), [bars]);
  const { abc, sheet, chars, order } = page;
  const [steps, setSteps] = useState(0);
  const [slips, setSlips] = useState(0);
  const [missed, setMissed] = useState(false);
  const [long, setLong] = useState(0);
  const stage = useStage();
  const need = useMemo(() => needOfLine(sheet), [sheet]);
  const isPlaying = stage.at >= 0;
  const walked = isPlaying ? stage.at + 1 : steps;
  const isOver = steps > order.length;
  const now = order[Math.min(walked, order.length) - 1];

  const setting = settingOf(need, long || 300);
  const on = timesOn(
    setting,
    PADDING,
    sheet.bars.map((bar) => barLength(bar) / TICKS_PER_WHOLE),
  );
  /** Where a bar begins under the drawing, and the last one ends, in percent. */
  const at = (bar: number) =>
    ((on(bar) - (bar < chars.length ? 9 : 0)) * 100) / (setting.room + 2 * PADDING);

  /** `bar` is null for the end. */
  const press = (bar: number | null) => {
    if (isPlaying || isOver) return;
    if ((order[steps] ?? null) !== bar) {
      setMissed(true);
      setSlips(slips + 1);
      return;
    }
    setMissed(false);
    setSteps(steps + 1);
    if (bar === null) onEnd?.(slips);
  };
  const play = () => {
    setSteps(0);
    setMissed(false);
    const start = audio().currentTime + 0.1;
    const events = order.flatMap((bar, i) => {
      const { voices } = sheet.bars[bar]!;
      let at = i * BAR;
      return voices[0]!.map((note) => {
        const lasts = (eventTicks(note) / barLength(sheet.bars[bar]!)) * BAR;
        const one = { at, dur: lasts * 0.94, midi: spelledToMidi(note.pitches[0]!) };
        at += lasts;
        return one;
      });
    });
    playSequence(events, { startAt: start, target: stage.open() });
    stage.light(
      start,
      order.map((_, i) => i * BAR),
      order.length * BAR,
    );
  };

  const said = () => {
    if (isPlaying) return 'Watch where it goes.';
    if (isOver)
      return `That is the whole way: ${order.length} bars are heard, ${chars.length} are printed.`;
    if (missed) return `Not there. ${whyNext(page, steps)}`;
    return steps === 0 ? 'Which bar is played first?' : 'Right so far. What comes next?';
  };
  return (
    <div
      class="page-walk"
      data-testid="walk"
      data-order={order.map((bar) => bar + 1).join(' ')}
      data-steps={steps}
    >
      <div class="sign-line">
        <Notation
          abc={abc}
          label={`${chars.length} bars of long notes`}
          current={now === undefined ? [] : [chars[now]!]}
          need={need}
          untold
          onLong={setLong}
        />
        <div class="page-walk-bars">
          {chars.map((_, bar) => (
            <button
              type="button"
              class={`choice${bar === now ? ' on' : ''}`}
              style={{ left: `${at(bar)}%`, width: `calc(${at(bar + 1) - at(bar)}% - 3px)` }}
              disabled={isPlaying || isOver}
              onClick={() => press(bar)}
              aria-label={`Bar ${bar + 1}`}
              data-testid={`bar-${bar + 1}`}
            >
              {bar + 1}
            </button>
          ))}
        </div>
      </div>
      <p class="demo-readout" aria-live="polite" data-testid="walk-says">
        {said()}
      </p>
      <p class="page-walk-way small muted" data-testid="walk-way">
        The way so far:{' '}
        {walked === 0
          ? '…'
          : order
              .slice(0, walked)
              .map((bar) => bar + 1)
              .join(' ')}
        {isOver && ', the end'}
      </p>
      <div class="row">
        <button
          type="button"
          disabled={isPlaying || isOver}
          onClick={() => press(null)}
          data-testid="bar-end"
        >
          It ends here
        </button>
        {canPlay && <Play onClick={play}>Show me the way</Play>}
        {canPlay && isOver && (
          <button
            type="button"
            class="quiet"
            onClick={() => {
              setSteps(0);
              setSlips(0);
            }}
          >
            Once more
          </button>
        )}
      </div>
    </div>
  );
}
