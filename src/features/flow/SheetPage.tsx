// The page of one flow: its slots, bar by bar, and everything that can be done
// with them. It is kept by itself after every change.

import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { dayPhrase, plural } from '../../app/format';
import { useBoxSize } from '../../app/hooks';
import { showWhole } from '../../app/host';
import { go, href } from '../../app/router';
import {
  doubtsOf,
  isSameRhythm,
  moveAll,
  moveFrom,
  readAgain,
  settled,
  slotsIn,
  someBars,
  syllablesOf,
  type Flow,
} from '../../engine/flow/flow';
import { flowAbc, perLine } from '../../engine/flow/written';
import { Notation } from '../../ui/Notation';
import { PageTop } from '../../ui/PageTop';
import { factsOf } from './facts';
import { Grid, Tools } from './Grid';
import { FIRST_HEARD, Hear, type HearHow } from './Hear';
import { useFlow, type OpenFlow } from './keep';
import { AT_ONCE, partAt, partName, Parts, type Part } from './Parts';
import { useLoops } from './loops';
import { useFlowSound } from './sound';

/** What a flow is called: as the learner has named it, or by its day. */
export const nameOf = ({ title, made }: Flow) => title.trim() || `Flow of ${dayPhrase(made)}`;

/** A syllable without the comma or the full stop behind it, which would only take room in a slot. */
const bare = (word: string) => word.replace(/[^\p{L}\p{N}'’-]+$/u, '');

export function SheetPage({ id }: { id: string }) {
  const open = useFlow(id);
  const { flow } = open;
  if (!flow)
    return (
      <main class="page" data-testid={flow === null ? 'no-flow' : 'loading'}>
        <PageTop title="Rap flow" label="Listen" tone="slate" above="flow" />
        {flow === null && (
          <p class="note-box">
            There is no such flow on this device. <a href={href('flow')}>All your flows</a>
          </p>
        )}
      </main>
    );
  return <Sheet id={id} open={open} flow={flow} />;
}

/** How much of a long flow is heard: the bars that are shown, everything from there on, or all of it. */
type Reach = 'part' | 'on' | 'all';

function Sheet({ id, open, flow }: { id: string; open: OpenFlow; flow: Flow }) {
  const { change, undo, drop } = open;
  const [picked, setPicked] = useState<number | null>(null);
  const [chosen, setChosen] = useState<Part | null>(null);
  const [reach, setReach] = useState<Reach>('part');
  const [how, setHow] = useState(FIRST_HEARD);
  const [isDropping, setDropping] = useState(false);
  const sound = useFlowSound();
  const loops = useLoops();
  /** The bar that what is played begins with. */
  const [begun, setBegun] = useState(0);
  const wide = slotsIn(flow.cut);
  const words = useMemo(() => syllablesOf(flow.words).map(bare), [flow.words]);
  const at = sound.at === null || sound.at < 0 ? null : sound.at + begun * wide;
  const count = flow.syllables.length;

  // A long flow is looked at a few bars at a time, and goes along with what is heard.
  const isLong = flow.bars > AT_ONCE;
  const partOf = (slot: number) => partAt(flow.bars, Math.floor(slot / wide));
  const part = chosen && chosen.from < flow.bars ? partAt(flow.bars, chosen.from) : null;
  const view = isLong ? (part ?? partAt(flow.bars, 0)) : null;
  const shown = isLong && at !== null ? partOf(at) : view;
  const seen = useMemo(
    () => (shown ? someBars(flow, shown.from, shown.count) : flow),
    [flow, shown?.from, shown?.count],
  );
  /** What is heard next. */
  const heard: Part | null =
    !view || reach === 'part'
      ? (view ?? part)
      : reach === 'on'
        ? { from: view.from, count: flow.bars - view.from }
        : null;

  /** So often one's own words go over it. After a whole song nobody wants to begin again at once. */
  const times = isLong && reach !== 'part' ? 1 : 4;

  const head = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  /** Whether the bars that were chosen are still to be brought onto the screen. */
  const wantsView = useRef(false);
  useLayoutEffect(() => {
    if (wantsView.current && head.current && grid.current) showWhole(head.current, grid.current);
    wantsView.current = false;
  }, [chosen]);

  /** Ends what is being played. The bars where it was stopped stay on the page. */
  const stop = () => {
    if (sound.at === null) return;
    if (shown) setChosen(shown);
    sound.stop();
  };
  const play = (what: Part | null, more: Partial<HearHow>, times = 1, countIn = 0) => {
    const { drums, percent, syllables, asTapped } = { ...how, ...more };
    const first = what?.from ?? 0;
    setBegun(first);
    const beat = drums ? loops.under(flow) : null;
    void sound.play(what ? someBars(flow, what.from, what.count) : flow, {
      beat,
      // It is heard over the part of the beat that it was taken down over.
      ...(beat === flow.beat && flow.beatBar ? { beatBar: flow.beatBar } : {}),
      ...{ first, percent, syllables, asTapped, times, countIn },
    });
  };
  /** Shows other bars, or chooses the ones to be heard. */
  const choose = (next: Part | null) => {
    sound.stop();
    setPicked(null);
    setChosen(next && { ...next });
    wantsView.current = isLong;
  };
  const hearFrom = (bar: number) => {
    choose(partAt(flow.bars, bar));
    play({ from: bar, count: flow.bars - bar }, { syllables: true });
  };
  const pick = (slot: number | null) => {
    setPicked(slot);
    if (!isLong || slot === null) return;
    // While it plays the page goes on by itself, away from the syllable that is meant.
    sound.stop();
    setChosen(partOf(slot));
  };
  /** A change of the syllables. What was being played is no longer what is there, nor what was tapped back. */
  const alter = (next: Flow) => {
    stop();
    const { best, ...rest } = next;
    change(best && isSameRhythm(flow, next) ? { ...rest, best } : rest);
  };
  const shift = (next: Flow) => {
    alter(next);
    setPicked(null);
  };
  const type = (field: 'title' | 'artist' | 'words') => (event: Event) =>
    change({ ...flow, [field]: (event.target as HTMLInputElement).value }, true);

  return (
    <main
      class="page wide flow-sheet"
      data-testid="flow-sheet"
      data-bars={flow.bars}
      data-cut={flow.cut}
      data-bpm={flow.bpm}
    >
      <PageTop title={nameOf(flow)} label="Rap flow" tone="slate" above="flow" />
      <div class="flow-names">
        <label>
          <span class="label">Title</span>
          <input
            type="text"
            value={flow.title}
            placeholder={nameOf({ ...flow, title: '' })}
            onInput={type('title')}
            data-testid="flow-title"
          />
        </label>
        <label>
          <span class="label">By</span>
          <input
            type="text"
            value={flow.artist}
            onInput={type('artist')}
            data-testid="flow-artist"
          />
        </label>
      </div>
      <p class="muted" data-testid="flow-line">
        {Math.round(flow.bpm)} beats a minute, {plural(flow.bars, 'bar')} of {wide} slots,{' '}
        {plural(count, 'syllable')}
        {words.length > 0 && words.length !== count
          ? `, ${plural(words.length, 'word or part of one', 'words or parts of words')}`
          : ''}
        .
      </p>

      <InDoubt flow={flow} onShift={shift} onHear={hearFrom} onRight={change} />
      {flow.looseFrom !== undefined && (
        <Loose
          flow={flow}
          from={flow.looseFrom}
          onHear={hearFrom}
          onRight={({ looseFrom: _loose, ...rest }) => change(rest)}
        />
      )}

      {shown && (
        <section class="flow-whole">
          <h2>All of it</h2>
          <Parts flow={flow} part={shown} at={at} onPick={choose} />
          <p class="small muted">
            A line for every syllable, and four bars in every picture. Press one, and its bars are
            below.
          </p>
          <View bars={flow.bars} part={shown} onPick={choose} box={head} />
        </section>
      )}
      <div ref={grid}>
        <Grid
          flow={flow}
          some={shown}
          words={words}
          at={at}
          picked={picked}
          onPick={pick}
          onChange={alter}
        />
      </div>
      <Tools
        flow={flow}
        picked={picked}
        word={words[flow.syllables.findIndex((one) => one.slot === picked)] ?? ''}
        onPick={pick}
        onChange={alter}
        undo={undo && (() => (setPicked(null), undo()))}
      />
      <p class="small muted">
        Press a slot to put a syllable there, or to change the one that is there. The bar over a
        slot stands for stress, a letter for a rhyme.
      </p>

      <Hear
        flow={flow}
        sound={sound}
        how={how}
        onHow={setHow}
        onBeat={(beat) => {
          // Where in another beat it began nobody knows.
          const { beatBar: _, ...rest } = flow;
          change({ ...rest, beat });
        }}
        onHear={() => play(heard, { syllables: true })}
        onRap={() => play(heard, { syllables: false, drums: true }, times, 1)}
        times={times}
        onStop={stop}
      >
        {view ? (
          <Reaches view={view} reach={reach} onPick={(next) => (stop(), setReach(next))} />
        ) : (
          flow.bars > 2 && <Parts flow={flow} part={part} at={at} hasAll onPick={choose} />
        )}
      </Hear>

      <section class="card">
        <h2>Tap it back</h2>
        <p>
          Now without the record: read it off the page and tap it, slowly at first.
          {flow.best &&
            ` Your best so far: ${flow.best.hits} of ${flow.best.of} syllables in time, at ${flow.best.percent} per cent of its speed.`}
        </p>
        <a
          class="button primary"
          href={href(`flow/on/${id}/tap${view ? `/${view.from + 1}` : ''}`)}
          data-testid="to-tap-back"
        >
          Tap it back
        </a>
      </section>

      <section class="flow-words">
        <h2>
          <label for="flow-words">The words</label>
        </h2>
        <textarea
          id="flow-words"
          rows={Math.min(10, Math.max(3, flow.bars))}
          value={flow.words}
          spellcheck={false}
          placeholder="to-mor-row"
          onInput={type('words')}
          data-testid="flow-words"
        />
        <p class="small muted" data-testid="flow-words-count">
          {wordsLine(words.length, count)}
        </p>
      </section>

      <Written flow={seen} part={shown} />
      <Facts flow={flow} />

      <Together flow={flow} from={(view ?? part)?.from ?? 0} onShift={shift}>
        {flow.taken && (
          <details class="flow-again" data-testid="flow-again">
            <summary>Count it in another way</summary>
            <p>
              The app has kept your taps, and can read them anew. What you have changed by hand is
              then gone, but it can be undone.
            </p>
            <div class="row left">
              <button
                type="button"
                onClick={() => alter(readAgain(flow, { cut: flow.cut === 4 ? 3 : 4 }))}
                data-testid="again-cut"
              >
                {flow.cut === 4 ? 'Three slots to a beat, as in a shuffle' : 'Four slots to a beat'}
              </button>
              <button
                type="button"
                onClick={() => alter(readAgain(flow, { faster: 2 }))}
                data-testid="again-faster"
              >
                Twice as fast: I tapped every other beat
              </button>
              <button
                type="button"
                onClick={() => alter(readAgain(flow, { faster: 0.5 }))}
                data-testid="again-slower"
              >
                Half as fast: I tapped twice on every beat
              </button>
            </div>
          </details>
        )}
      </Together>

      <div class="row left">
        {isDropping ? (
          <>
            <span>Delete this flow for good?</span>
            <button
              type="button"
              onClick={() => void drop().then(() => go('flow'))}
              data-testid="flow-drop-yes"
            >
              Yes, delete it
            </button>
            <button type="button" class="quiet" onClick={() => setDropping(false)}>
              Keep it
            </button>
          </>
        ) : (
          <button
            type="button"
            class="quiet"
            onClick={() => setDropping(true)}
            data-testid="flow-drop"
          >
            Delete this flow
          </button>
        )}
      </div>
    </main>
  );
}

/** Where the taps did not settle which slots a flow lies on, all of it or from one bar on: how to find out, and to put it right. */
function InDoubt(props: {
  flow: Flow;
  onShift: (next: Flow) => void;
  onHear: (bar: number) => void;
  onRight: (flow: Flow) => void;
}) {
  const { flow, onShift, onHear, onRight } = props;
  const [first, ...more] = doubtsOf(flow);
  if (!first) return null;
  const { from } = first;
  const isAll = from <= flow.syllables[0]!.slot;
  const bar = Math.floor(from / slotsIn(flow.cut));
  const isBeat = first.by > 1;
  const one = isBeat ? 'beat' : 'slot';
  const push = (by: number, words: string, testId: string) => {
    const next = isAll ? moveAll(flow, by) : moveFrom(flow, from, by);
    return (
      <button type="button" disabled={!next} onClick={() => onShift(next!)} data-testid={testId}>
        {words}
      </button>
    );
  };
  return (
    <div class="note-box" data-testid="flow-unsure">
      <p>
        <strong>
          {isAll ? 'All of it' : `From bar ${bar + 1} on it`} may lie {isBeat ? 'a whole' : 'one'}{' '}
          {one} too early or too late.
        </strong>{' '}
        {!isAll &&
          'Nobody raps for a while before it, and the music may have got a little ahead of the beat you had tapped, or behind it. '}
        {isBeat
          ? 'The beat that you tapped after it shows where the slots are, but one beat sounds like the next. '
          : isAll
            ? 'The taps fit both ways, and the beat was not known well enough to decide. '
            : ''}
        Play it{isAll ? '' : ' from there'}, with the record beside it if you can, and push it if
        the beat says so.
      </p>
      {more.length > 0 && (
        <p class="small muted" data-testid="more-doubts">
          {more.length === 1
            ? 'Further on there is one more place like this. It comes up when this one is settled.'
            : `Further on there are ${more.length} more places like this. They come up one after the other.`}
        </p>
      )}
      <div class="row">
        {!isAll && (
          <button type="button" onClick={() => onHear(bar)} data-testid="unsure-hear">
            Hear it from bar {bar + 1} on
          </button>
        )}
        {push(-first.by, `A ${one} earlier`, 'unsure-earlier')}
        {push(first.by, `A ${one} later`, 'unsure-later')}
        <button type="button" onClick={() => onRight(settled(flow))} data-testid="unsure-right">
          It is right
        </button>
      </div>
    </div>
  );
}

/** Where the taps lay so far from the slots that others would have fitted nearly as well, all of them or from one bar on: what to do about it. */
function Loose(props: {
  flow: Flow;
  from: number;
  onHear: (bar: number) => void;
  onRight: (flow: Flow) => void;
}) {
  const { flow, from, onHear, onRight } = props;
  const bar = Math.floor(from / slotsIn(flow.cut));
  const right = (
    <button type="button" onClick={() => onRight(flow)} data-testid="loose-right">
      It is right
    </button>
  );
  if (from > flow.syllables[0]!.slot)
    return (
      <div class="note-box" data-testid="flow-loose">
        <p>
          <strong>From about bar {bar + 1} on the app may have read this wrongly.</strong> There
          your taps begin to fall between the slots. That happens where the music changes its speed,
          and where a few bars were tapped unevenly. Play it from there and hear whether it is what
          you tapped.
        </p>
        <p class="small muted">
          If the music does change its speed: a flow takes up a new beat only in a break, when you
          tap eight beats of it before the next word. Where there is no break, take down what comes
          after the change as a flow of its own.
        </p>
        <div class="row">
          <button type="button" onClick={() => onHear(bar)} data-testid="loose-hear">
            Hear it from bar {bar + 1} on
          </button>
          {right}
        </div>
      </div>
    );
  const slot = 60_000 / flow.bpm / flow.cut;
  const off = flow.syllables.flatMap((one) => (one.off === undefined ? [] : [Math.abs(one.off)]));
  const usual = off.reduce((sum, d) => sum + d, 0) / Math.max(1, off.length);
  return (
    <div class="note-box" data-testid="flow-loose">
      <p>
        <strong>The app may have read this wrongly.</strong> Your taps came {Math.round(usual)}{' '}
        thousandths of a second beside their slots on average, and the next slot is only{' '}
        {Math.round(slot)} away. So other slots would fit nearly as well. Play it and hear whether
        it is what you tapped. If it is not, tap it once more: sixteen beats before the first word,
        so that the app knows the beat better, and then two fingers taking turns.
      </p>
      <div class="row">{right}</div>
    </div>
  );
}

/** Which bars of a long flow are shown, and the way to the ones before and after them. */
function View(props: {
  bars: number;
  part: Part;
  onPick: (part: Part) => void;
  box: { current: HTMLDivElement | null };
}) {
  const { bars, part, onPick, box } = props;
  const last = part.from + part.count;
  const step = (to: Part, words: string, testId: string) => (
    <button type="button" onClick={() => onPick(to)} data-testid={testId}>
      {words}
    </button>
  );
  return (
    <div class="flow-view" ref={box}>
      <h3 data-testid="flow-shown">
        {partName(part)} <span class="muted">of {bars}</span>
      </h3>
      <span class="row">
        {part.from > 0 && step(partAt(bars, part.from - 1), 'The ones before', 'bars-before')}
        {last < bars && step(partAt(bars, last), 'The next ones', 'bars-next')}
      </span>
    </div>
  );
}

/** How much of a long flow is heard. */
function Reaches(props: { view: Part; reach: Reach; onPick: (reach: Reach) => void }) {
  const { view, reach, onPick } = props;
  const all: [Reach, string][] = [
    ['part', partName(view)],
    ...(view.from > 0 ? [['on', `From bar ${view.from + 1} on`] as [Reach, string]] : []),
    ['all', 'All of it'],
  ];
  // At the very beginning "from here on" is all of it.
  const now = reach === 'on' && view.from === 0 ? 'all' : reach;
  return (
    <div class="tempo-row flow-parts" role="group" aria-label="How much of it">
      {all.map(([one, words]) => (
        <button
          type="button"
          class={`chip${one === now ? ' on' : ''}`}
          aria-pressed={one === now}
          onClick={() => onPick(one)}
          data-testid={`hear-${one}`}
        >
          {words}
        </button>
      ))}
    </div>
  );
}

/** Everything moves together, or everything from the bars on that are looked at. */
function Together(props: {
  flow: Flow;
  /** The first of these bars. */
  from: number;
  onShift: (next: Flow) => void;
  children: ComponentChildren;
}) {
  const { flow, from, onShift } = props;
  const [isFromHere, setFromHere] = useState(false);
  const isSome = isFromHere && from > 0;
  const push = (by: number, words: string, testId: string) => {
    const next = isSome ? moveFrom(flow, from * slotsIn(flow.cut), by) : moveAll(flow, by);
    return (
      <button type="button" disabled={!next} onClick={() => onShift(next!)} data-testid={testId}>
        {words}
      </button>
    );
  };
  return (
    <section>
      <h2>Put all of it right</h2>
      <p>Does it sound shifted against the beat? Then every syllable moves together.</p>
      {from > 0 && (
        <div class="tempo-row flow-parts" role="group" aria-label="Which syllables">
          {[false, true].map((some) => (
            <button
              type="button"
              class={`chip${some === isSome ? ' on' : ''}`}
              aria-pressed={some === isSome}
              onClick={() => setFromHere(some)}
              data-testid={some ? 'shift-on' : 'shift-all'}
            >
              {some ? `From bar ${from + 1} on` : 'All of it'}
            </button>
          ))}
        </div>
      )}
      <div class="row left">
        {push(-1, 'A slot earlier', 'all-slot-earlier')}
        {push(1, 'A slot later', 'all-slot-later')}
        {push(-flow.cut, 'A beat earlier', 'all-beat-earlier')}
        {push(flow.cut, 'A beat later', 'all-beat-later')}
      </div>
      {props.children}
    </section>
  );
}

function Facts({ flow }: { flow: Flow }) {
  const facts = useMemo(() => factsOf(flow), [flow.syllables, flow.bars, flow.cut, flow.bpm]);
  return (
    <section data-testid="flow-facts">
      <h2>What there is to see in it</h2>
      <ul class="left">
        {facts.map((fact) => (
          <li>{fact}</li>
        ))}
      </ul>
      <p class="small muted">
        What the taps cannot show is whether the voice lies a little ahead of the beat or behind it:
        your hand adds a delay of its own.{' '}
        <a href={href('why/flow')}>Why a bar has sixteen slots</a>
      </p>
    </section>
  );
}

/** How the words and the syllables fit together. */
function wordsLine(words: number, count: number): string {
  if (words === 0)
    return 'Type them as they are said, with a hyphen inside a word wherever a new syllable begins: “to-mor-row”. They then stand in the slots and under the notes.';
  if (words === count) return 'One for every syllable that was tapped. They fit.';
  const [more, fewer] = [words - count, count - words];
  return more > 0
    ? `${plural(more, 'syllable')} more here than were tapped. Either a tap is missing, or a word has a hyphen too many.`
    : `${plural(fewer, 'syllable')} fewer here than were tapped. Is there a hyphen in every word of more than one syllable?`;
}

/** The flow as notes, with its words under them. */
function Written({ flow, part }: { flow: Flow; part: Part | null }) {
  const box = useRef<HTMLDivElement>(null);
  const { width } = useBoxSize(box);
  const bars = perLine(width, flow.words.trim() !== '');
  const abc = useMemo(() => flowAbc(flow, bars), [flow, bars]);
  return (
    <section>
      <h2>As notes{part && `: ${partName(part).toLowerCase()}`}</h2>
      <div ref={box} data-testid="flow-notes" data-bars-a-line={bars}>
        <Notation
          abc={abc}
          asItStands
          label={`The rhythm of ${plural(flow.bars, 'bar')}, as notes`}
        />
      </div>
      <p class="small muted">
        Only where a syllable begins is written down. How long it is held hardly matters in rap, so
        each note simply lasts until the next one, or until its beat is over.
        {bars < 1 &&
          ' On a screen this narrow a bar takes two lines: it ends where a bar line stands.'}
      </p>
    </section>
  );
}
