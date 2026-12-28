// Which bars are the learner's, what is heard in them, how far the song steps
// back, who does and who does not, and how fast it goes.

import { computed } from '@preact/signals';
import { useMemo, useState } from 'preact/hooks';
import { plural } from '../../app/format';
import { barNow, isOn, position } from '../../app/player';
import { placed, type Place, type Under } from '../../engine/freestyle/plan';
import type { PiecePart } from '../../engine/player/piece';
import { Fold } from '../../ui/Fold';
import { RangeInput } from '../../ui/RangeInput';
import { change, isPlayingOn, stand, usualUnder, type Desk } from './desk';
import { backCalled, placeCalled, whoseTurn } from './words';

const GAPS = [2, 4, 8] as const;
/** The slowest that written notes go, in percent of their speed. */
const SLOWEST = 50;

const valueOf = (event: Event) => Number((event.currentTarget as HTMLInputElement).value);

function Chips<T extends string | number>(props: {
  called: string;
  all: readonly (readonly [T, string])[];
  is: T;
  onIs: (one: T) => void;
  testId: string;
}) {
  return (
    <div class="family">
      <span class="family-name">{props.called}</span>
      <span class="row">
        {props.all.map(([one, name]) => (
          <button
            type="button"
            key={one}
            class={`chip${one === props.is ? ' on' : ''}`}
            aria-pressed={one === props.is}
            onClick={() => props.onIs(one)}
            data-testid={`${props.testId}-${one}`}
          >
            {name}
          </button>
        ))}
      </span>
    </div>
  );
}

/** A number that goes up and down by one. */
function Steps(props: {
  called: string;
  says: string;
  less?: (() => void) | undefined;
  more?: (() => void) | undefined;
  testId: string;
}) {
  const { called, less, more, testId } = props;
  return (
    <span class="free-steps">
      <span>{called}</span>
      <button
        type="button"
        class="chip"
        disabled={!less}
        onClick={less}
        aria-label={`${called}: less`}
        data-testid={`${testId}-less`}
      >
        −
      </button>
      <strong data-testid={testId}>{props.says}</strong>
      <button
        type="button"
        class="chip"
        disabled={!more}
        onClick={more}
        aria-label={`${called}: more`}
        data-testid={`${testId}-more`}
      >
        +
      </button>
    </span>
  );
}

export function Where({ desk }: { desk: Desk }) {
  const base = desk.base.value;
  const count = base.bars.length;
  const place = desk.place.value && placed(desk.place.value, count);
  const { plan } = desk.round.value;
  const kind = !place ? 'all' : place.under === 'song' ? 'bars' : 'gap';
  /** The place that was chosen last, for whoever goes back to it. */
  const [last, setLast] = useState<{ bar: number; bars: number } | null>(null);
  const set = (next: Place | null) => {
    if (next) setLast({ bar: next.bar, bars: next.bars });
    change(desk, () => {
      desk.hearing.value = null;
      desk.place.value = next && placed(next, count);
    });
  };
  /** Where a place begins that is asked for without a bar: where the last one did, or else at the bar that sounds. */
  const begins = () =>
    place ?? last ?? { bar: isPlayingOn(desk) ? Math.max(0, barNow.peek()) : 0, bars: 4 };
  const hasDrums = base.parts.some(({ role }) => role === 'drums');
  const step = (by: Partial<Place>) => () => set({ ...place!, ...by });
  const number = (i: number) => String(base.bars[i]?.number ?? i + 1);

  return (
    <div class="free-where">
      <Chips
        called="You play"
        all={[
          ['all', 'Over all of it'],
          ['bars', 'Over some bars'],
          ['gap', 'In a gap'],
        ]}
        is={kind}
        onIs={(one) =>
          set(
            one === 'all'
              ? null
              : one === 'bars'
                ? { ...begins(), under: 'song' }
                : { ...begins(), bars: nearest(begins().bars), under: usualUnder(base) },
          )
        }
        testId="place"
      />
      {place && kind === 'bars' && (
        <div class="free-row">
          <Steps
            called="From bar"
            says={number(place.bar)}
            less={place.bar > 0 ? step({ bar: place.bar - 1 }) : undefined}
            more={place.bar + place.bars < count ? step({ bar: place.bar + 1 }) : undefined}
            testId="from-bar"
          />
          <Steps
            called="Bars"
            says={String(place.bars)}
            less={place.bars > 1 ? step({ bars: place.bars - 1 }) : undefined}
            more={place.bar + place.bars < count ? step({ bars: place.bars + 1 }) : undefined}
            testId="how-many"
          />
        </div>
      )}
      {place && kind === 'gap' && (
        <>
          <Chips
            called="How long"
            all={GAPS.map((many) => [many, plural(many, 'bar')] as const)}
            is={place.bars}
            onIs={(bars) => set({ ...place, bars })}
            testId="gap"
          />
          <Chips<Under>
            called="Under it"
            all={[
              ['nothing', 'Nothing'],
              ['drums', hasDrums ? 'The drums' : 'A plain drum beat'],
              ['band', 'The band goes on'],
            ]}
            is={place.under}
            onIs={(under) => set({ ...place, under })}
            testId="under"
          />
        </>
      )}
      <p class="small muted" data-testid="free-says">
        {!place
          ? 'Play whenever you like. For some bars of your own, tap the first of them above, or draw across them.'
          : kind === 'bars'
            ? `The bars before, then ${placeCalled(base, place)} ${place.bars === 1 ? 'is' : 'are'} yours, then a little more. Round and round.`
            : `The song stops before bar ${number(place.bar)}, you have ${plural(place.bars, 'bar')} to yourself, and it goes on where it stopped. Tap another bar to open the gap before that one.`}
        {plan.bars[0]?.empty === 'counted' && ' As nothing comes before, a bar is counted.'}
      </p>
      <More desk={desk} />
    </div>
  );
}

/** Whose turn it is, while it plays. */
export function WhoseTurn({ desk }: { desk: Desk }) {
  const round = desk.round.value;
  const says = useMemo(
    () =>
      computed(() => {
        if (!isOn(round.piece.name)) return null;
        if (!round.isUnderWay.value) return { words: 'It begins in a moment', isYours: false };
        return whoseTurn(round.plan, position.value);
      }),
    [round],
  ).value;
  if (!says) return null;
  return <span class={says.isYours ? 'is-yours' : ''}>{says.words}</span>;
}

/** How far the song steps back in the learner's bars. In a gap with nothing in it there is nobody who could. */
export function StepBack({ desk }: { desk: Desk }) {
  const back = desk.back.value;
  if (desk.round.value.plan.bars.some(({ empty }) => empty === 'silent')) return null;
  return (
    <label class="free-choice free-slide">
      <span>
        The song steps back: <strong data-testid="back-says">{backCalled(back)}</strong>
      </span>
      <RangeInput
        min={0}
        max={100}
        step={5}
        value={Math.round(back * 100)}
        aria-label="How far the song steps back"
        aria-valuetext={backCalled(back)}
        data-testid="back"
        onInput={(event) => stand(desk, { back: valueOf(event) / 100 })}
      />
    </label>
  );
}

/** What is wanted less often. */
function More({ desk }: { desk: Desk }) {
  const { canSlow } = desk.into.value;
  const parts = desk.base.value.parts.filter(({ isUnheard }) => !isUnheard);
  const hasMany = parts.length > 1;
  if (!canSlow && !hasMany) return null;
  return (
    <Fold name="free-more" class="fold" data-testid="free-more">
      <summary>
        {[...(canSlow ? ['Speed'] : []), ...(hasMany ? ['who steps back'] : [])]
          .join(', and ')
          .replace(/^w/, 'W')}
      </summary>
      {canSlow && <Speed desk={desk} />}
      {hasMany && <WhoStays desk={desk} parts={parts} />}
    </Fold>
  );
}

/** Written notes can go slower. The piece goes on at the new speed once the knob is let go. */
function Speed({ desk }: { desk: Desk }) {
  const [held, setHeld] = useState<number | null>(null);
  const shown = held ?? desk.pace.value;
  return (
    <label class="free-choice free-slide">
      <span>
        Speed: <strong>{shown} percent</strong>
      </span>
      <RangeInput
        min={SLOWEST}
        max={100}
        step={5}
        value={shown}
        aria-label="Speed"
        aria-valuetext={`${shown} percent of the speed of the song`}
        data-testid="free-pace"
        onInput={(event) => setHeld(valueOf(event))}
        onChange={(event) => {
          const next = valueOf(event);
          setHeld(null);
          change(desk, () => void (desk.pace.value = next), true);
        }}
      />
    </label>
  );
}

const nearest = (bars: number): number =>
  GAPS.reduce((best, one) => (Math.abs(one - bars) < Math.abs(best - bars) ? one : best));

/** Who steps back and who does not. */
function WhoStays({ desk, parts }: { desk: Desk; parts: readonly PiecePart[] }) {
  const stay = desk.stay.value;
  return (
    <div data-testid="who-stays">
      <p class="small muted">
        Whoever is chosen here steps back in your bars. The others stay as loud as they are.
      </p>
      <div class="row left">
        {parts.map(({ id, name }) => (
          <button
            type="button"
            key={id}
            class={`chip${stay.has(id) ? '' : ' on'}`}
            aria-pressed={!stay.has(id)}
            onClick={() => {
              const next = new Set(stay);
              if (!next.delete(id)) next.add(id);
              stand(desk, { stay: next });
            }}
            data-testid={`steps-back-${id}`}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
