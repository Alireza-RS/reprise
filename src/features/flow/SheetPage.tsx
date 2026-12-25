// The page of one flow: its slots, bar by bar, and everything that can be done
// with them. It is kept by itself after every change.

import { useMemo, useRef, useState } from 'preact/hooks';
import { dayPhrase, plural } from '../../app/format';
import { useBoxSize } from '../../app/hooks';
import { go, href } from '../../app/router';
import {
  isSameRhythm,
  moveAll,
  readAgain,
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
import { FIRST_HEARD, Hear } from './Hear';
import { useFlow, type OpenFlow } from './keep';
import { Parts, type Part } from './Parts';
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

function Sheet({ id, open, flow }: { id: string; open: OpenFlow; flow: Flow }) {
  const { change, undo, drop } = open;
  const [picked, setPicked] = useState<number | null>(null);
  const [part, setPart] = useState<Part | null>(null);
  const [how, setHow] = useState(FIRST_HEARD);
  const [isDropping, setDropping] = useState(false);
  const sound = useFlowSound();
  const wide = slotsIn(flow.cut);
  const words = useMemo(() => syllablesOf(flow.words).map(bare), [flow.words]);
  const heard = part ? someBars(flow, part.from, part.count) : flow;
  const at = sound.at === null || sound.at < 0 ? null : sound.at + (part?.from ?? 0) * wide;
  const count = flow.syllables.length;

  /** A change of the syllables. What was being played is no longer what is there, nor what was tapped back. */
  const alter = (next: Flow) => {
    if (sound.at !== null) sound.stop();
    const { best, ...rest } = next;
    change(best && isSameRhythm(flow, next) ? { ...rest, best } : rest);
    if (part && part.from + part.count > next.bars) setPart(null);
  };
  const push = (by: number, words: string, testId: string) => (
    <button
      type="button"
      onClick={() => {
        alter(moveAll(flow, by));
        setPicked(null);
      }}
      data-testid={testId}
    >
      {words}
    </button>
  );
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

      {flow.isUnsure && (
        <div class="note-box" data-testid="flow-unsure">
          <p>
            <strong>All of it may lie one slot too early or too late.</strong> The taps fit both
            ways, and the beat was not known well enough to decide. Play it, with the record beside
            it if you can, and push it if the drums say so.
          </p>
          <div class="row">
            {push(-1, 'A slot earlier', 'unsure-earlier')}
            {push(1, 'A slot later', 'unsure-later')}
            <button
              type="button"
              onClick={() => {
                const { isUnsure: _isUnsure, ...rest } = flow;
                change(rest);
              }}
              data-testid="unsure-right"
            >
              It is right
            </button>
          </div>
        </div>
      )}

      <Grid flow={flow} words={words} at={at} picked={picked} onPick={setPicked} onChange={alter} />
      <Tools
        flow={flow}
        picked={picked}
        word={words[flow.syllables.findIndex((one) => one.slot === picked)] ?? ''}
        onPick={setPicked}
        onChange={alter}
        undo={undo && (() => (setPicked(null), undo()))}
      />
      <p class="small muted">
        Press a slot to put a syllable there, or to change the one that is there. The bar over a
        slot stands for stress, a letter for a rhyme.
      </p>

      <Hear flow={flow} part={heard} sound={sound} how={how} onHow={setHow}>
        {flow.bars > 2 && (
          <Parts bars={flow.bars} part={part} onPick={(p) => (sound.stop(), setPart(p))} />
        )}
      </Hear>

      <section class="card">
        <h2>Tap it back</h2>
        <p>
          Now without the record: read it off the page and tap it, slowly at first.
          {flow.best &&
            ` Your best so far: ${flow.best.hits} of ${flow.best.of} syllables in time, at ${flow.best.percent} per cent of its speed.`}
        </p>
        <a class="button primary" href={href(`flow/on/${id}/tap`)} data-testid="to-tap-back">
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

      <Written flow={flow} />

      <section data-testid="flow-facts">
        <h2>What there is to see in it</h2>
        <ul class="left">
          {factsOf(flow).map((fact) => (
            <li>{fact}</li>
          ))}
        </ul>
        <p class="small muted">
          What the taps cannot show is whether the voice lies a little ahead of the beat or behind
          it: your hand adds a delay of its own.{' '}
          <a href={href('why/flow')}>Why a bar has sixteen slots</a>
        </p>
      </section>

      <section>
        <h2>Put all of it right</h2>
        <p>Does it sound shifted against the drums? Then every syllable moves together.</p>
        <div class="row left">
          {push(-1, 'A slot earlier', 'all-slot-earlier')}
          {push(1, 'A slot later', 'all-slot-later')}
          {push(-flow.cut, 'A beat earlier', 'all-beat-earlier')}
          {push(flow.cut, 'A beat later', 'all-beat-later')}
        </div>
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
      </section>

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
function Written({ flow }: { flow: Flow }) {
  const box = useRef<HTMLDivElement>(null);
  const { width } = useBoxSize(box);
  const bars = perLine(width, flow.words.trim() !== '');
  const abc = useMemo(() => flowAbc(flow, bars), [flow, bars]);
  return (
    <section>
      <h2>As notes</h2>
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
