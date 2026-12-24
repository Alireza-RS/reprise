// What the settings come to, shown rather than told. Each example follows the
// setting that is being moved, and the setting under the pointer is marked in it.

import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { minutesPhrase, plural } from '../../app/format';
import { nextSession } from '../../app/plan';
import { href } from '../../app/router';
import { speedsAt100, type GroupId } from '../../app/settings';
import { catalog, learnerVersion, prefs } from '../../app/state';
import { audioReady, feedbackSound, playSequence, type Sequence } from '../../audio/engine';
import { startTransport, type Transport } from '../../audio/transport';
import { createScheduler, waitsAhead } from '../../engine/schedule/scheduler';
import type { PlanItem } from '../../engine/session/planner';
import { Keyboard } from '../../ui/Keyboard';
import { Notation } from '../../ui/Notation';
import { pointed, shown } from '../../app/draft';

/** A part of an example, lit up while a setting that bears on it is under the pointer. */
const lit = (part: string) => (pointed.value === part ? ' lit' : '');

const KINDS: readonly { reason: PlanItem['reason']; words: (n: number) => string }[] = [
  { reason: 'warmup', words: (n) => `${n} to warm up` },
  { reason: 'review', words: (n) => `${n} brought back` },
  { reason: 'new', words: (n) => `${n} new` },
  { reason: 'why', words: () => 'part of a lesson' },
  { reason: 'retry', words: (n) => `${n} once more` },
];

/** The session that would start now, as a strip: one box for each thing in it, as wide as it is long. */
export function NextSession() {
  const by = shown.value;
  const version = learnerVersion.value;
  const plan = useMemo(() => nextSession(by), [by, version, catalog.value]);
  const count = (reason: PlanItem['reason']) =>
    plan.items.filter((item) => item.reason === reason).length;
  const there = KINDS.filter(({ reason }) => count(reason) > 0);
  // Time that nothing fills is not hidden: early on there is little to go over yet.
  const falls = plan.seconds < by.minutes * 60 * 0.6;
  if (there.length === 0)
    return (
      <p class="muted" data-testid="next-session">
        Started now, a session would find nothing to do with these settings.
      </p>
    );
  return (
    <div data-testid="next-session" data-seconds={Math.round(plan.seconds)}>
      <p class="set-label">Your next session, if it began now</p>
      <div class="strip" aria-hidden="true">
        {plan.items.map((item) => (
          <span
            class={`strip-item is-${item.reason}${lit(item.reason)}`}
            style={{ flexGrow: item.seconds ?? 1 }}
            title={catalog.value.get(item.skill)?.title ?? ''}
          />
        ))}
      </div>
      <p class="strip-words">
        About {minutesPhrase(plan.seconds)}:{' '}
        {there.map(({ reason, words }, i) => (
          <>
            {i > 0 && ', '}
            <span class={`strip-key${lit(reason)}`} data-testid={`next-${reason}`}>
              <span class={`strip-item is-${reason}`} aria-hidden="true" />
              {words(count(reason))}
            </span>
          </>
        ))}
        .
        {falls && (
          <span data-testid="next-short">
            {' '}
            That is shorter than you asked for, because little is due yet. It fills up as you learn
            more. For more today, raise what is new.
          </span>
        )}
      </p>
    </div>
  );
}

const WAITS = 6;

/** When something comes back that is right every time. */
function Waits() {
  const { recall, longestWait } = shown.value;
  const [days, setDays] = useState<number[] | null>(null);
  useEffect(() => {
    let live = true;
    void createScheduler({ retention: recall / 100, longestWait }).then((scheduler) => {
      if (live) setDays(waitsAhead(scheduler, WAITS));
    });
    return () => {
      live = false;
    };
  }, [recall, longestWait]);
  if (!days) return null;
  const longest = Math.max(...days);
  const total = days.reduce((a, b) => a + b, 0);
  return (
    <div data-testid="waits" data-days={days.join(' ')}>
      <p class="set-label">Something new that you get right every time</p>
      <div class={`waits${lit('waits')}`} aria-hidden="true">
        {days.map((n) => (
          <span class="wait">
            <span class="wait-bar" style={{ height: `${Math.max(4, (n / longest) * 100)}%` }} />
          </span>
        ))}
        {days.map((n) => (
          <span class="wait-days">{n}</span>
        ))}
      </div>
      <p class="small">
        It comes back after {days.slice(0, -1).join(', ')} and {plural(days.at(-1)!, 'day')}: each
        time you remember it, it is safe to wait longer. That is {WAITS} reviews in{' '}
        {plural(total, 'day')}.
      </p>
    </div>
  );
}

/** Half the width of the picture of one click, in milliseconds: the widest window there is, and a little air. */
const EDGE_MS = 220;

/** One click with what counts as on it, and the speeds of a new passage. */
function Window() {
  const all = shown.value;
  const band = (ms: number) => ({
    left: `${50 - (ms / EDGE_MS) * 50}%`,
    width: `${(ms / EDGE_MS) * 100}%`,
  });
  return (
    <div data-testid="window">
      <p class="set-label">One click, and what counts as on it</p>
      <div class="window" aria-hidden="true">
        <span class={`window-hit${lit('window')}`} style={band(all.hitWindow)} />
        <span class={`window-even${lit('even')}`} style={band(all.evenWithin)} />
        <span class="window-click" />
      </div>
      <div class="window-words" aria-hidden="true">
        <span style={{ left: `${50 - (all.hitWindow / EDGE_MS) * 50}%` }}>
          {all.hitWindow} ms early
        </span>
        <span style={{ left: '50%' }}>the click</span>
        <span style={{ left: `${50 + (all.hitWindow / EDGE_MS) * 50}%` }}>
          {all.hitWindow} ms late
        </span>
      </div>
      <p class="small">
        A note between the two lines counts. The dark part is how far your notes may scatter and
        still count as even. A tune marked 100 is offered at{' '}
        <strong class={lit('speeds').trim()} data-testid="speeds">
          {speedsAt100(all).join(', ')}
        </strong>
        . <a href={href('time')}>Try it in Time</a>
      </p>
    </div>
  );
}

/** A bar of clicks with notes on them, and the sound of a right answer. */
function Listen() {
  const running = useRef<{ clicks: Transport; notes: Sequence } | null>(null);
  const [on, setOn] = useState(false);
  const stop = () => {
    running.current?.clicks.stop();
    running.current?.notes.stop();
    running.current = null;
    setOn(false);
  };
  useEffect(() => stop, []);
  const play = async () => {
    if (running.current) return stop();
    await audioReady();
    const beat = 0.6;
    const clicks = startTransport({
      bpm: 60 / beat,
      beatsPerBar: 4,
      beats: 4,
      volume: prefs.value.clickVolume,
      accent: prefs.value.clickAccent,
      onEnd: () => {
        feedbackSound(true);
        running.current = null;
        setOn(false);
      },
    });
    const notes = playSequence(
      [60, 64, 67, 72].map((midi, i) => ({ at: i * beat, dur: beat * 0.9, midi })),
      { startAt: clicks.start },
    );
    running.current = { clicks, notes };
    setOn(true);
  };
  return (
    <div class="row" data-testid="listen-example" data-playing={on ? 'yes' : 'no'}>
      <button type="button" class="primary" onClick={() => void play()} data-testid="hear-it">
        {on ? 'Stop' : 'Hear it'}
      </button>
      <p class="small">Four clicks, a note on each, and the sound of a right answer.</p>
    </div>
  );
}

function Page() {
  return (
    <div class={`page-example${lit('staff')}`} data-testid="page-example">
      <Notation
        abc={'X:1\nL:1/4\nM:4/4\nK:C\nC D E F | G A B c |]\n'}
        label="A scale of C"
        size={shown.value.notationSize / 100}
      />
    </div>
  );
}

function Keys() {
  const { keyNames, keyLetters } = shown.value;
  return (
    <div class={`keys-example${lit('names')}${lit('letters')}`} data-testid="keys-example">
      <Keyboard low={60} high={72} names={keyNames} hints={keyLetters} forShow />
    </div>
  );
}

/** The example that goes with a group of settings, where there is something to show. */
export const EXAMPLES: Partial<Record<GroupId, () => ComponentChildren>> = {
  reviews: Waits,
  time: Window,
  sound: Listen,
  look: Page,
  keys: Keys,
};
