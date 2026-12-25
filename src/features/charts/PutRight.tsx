// What a learner can put right about a chord sheet of their own: how long its
// chords last, how fast it goes, where it is at home. Most of it the app works
// out by itself once it knows at which second each line is sung. That it looks
// up, or it is tapped along with the record.

import { useState } from 'preact/hooks';
import { plural } from '../../app/format';
import { go, href } from '../../app/router';
import { NoAnswer } from '../../app/host';
import { beatOf } from '../../engine/charts/chart';
import { chartMoved, keyMoved } from '../../engine/charts/keys';
import { whenOf, type LineLength } from '../../engine/charts/lengths';
import { linesOf, nameOf, type KnownLine, type OwnSheet } from '../../engine/charts/own';
import type { SheetLine } from '../../engine/charts/sheet';
import { isSameSong, whenSung } from '../../engine/lyrics/align';
import { keyWith, type Meter } from '../../engine/score/sheet';
import type { Key } from '../../engine/music/scales';
import { nameOfKey } from '../chords/words';
import { findWords, type FoundWords } from './lyrics';
import { changeSheet, dropSheet, type Kept } from './own';
import { TapAlong } from './TapAlong';
import { chordText } from './words';

/** What is known about each line, with something added to it. */
function linesWith(
  { opened }: Kept,
  add: (line: SheetLine, i: number) => Partial<KnownLine> | undefined,
): KnownLine[] {
  return linesOf(opened.sheet).map(({ line }, i) => ({
    ...opened.known[i],
    of: nameOf(line),
    ...add(line, i),
  }));
}

const keep = ({ id }: Kept, change: Partial<OwnSheet> | ((now: Kept) => Partial<OwnSheet>)) =>
  changeSheet(id, (now) => ({
    ...now.own,
    ...(typeof change === 'function' ? change(now) : change),
  }));

/** The text whose words fit best, and what it says about the lines. Null where all are of other songs. */
function bestOf(found: readonly FoundWords[], lines: readonly SheetLine[]) {
  const words = lines.map((line) => line.words);
  const all = found.map((text) => ({ text, ...whenSung(words, text.lines) }));
  const best = all.reduce<(typeof all)[number] | null>(
    (so, one) => (one.same > (so?.same ?? 0) ? one : so),
    null,
  );
  if (!best || !isSameSong(best)) return null;
  return { text: best.text, whens: lines.map((line, i) => whenOf(line, best.lines[i]!)) };
}

type State = 'none' | 'asking' | 'nothing' | 'other' | NoAnswer;

export function PutRight({ kept }: { kept: Kept }) {
  const [isTapping, setTapping] = useState(false);
  if (isTapping)
    return (
      <TapAlong
        lines={linesOf(kept.opened.sheet).map(({ line }) => line)}
        onDone={(seconds) => {
          setTapping(false);
          if (!seconds) return;
          void keep(kept, (now) => ({
            lines: linesWith(now, (_, i) => ({
              when: { from: seconds[i] ?? null, chords: [] },
            })),
            timesFrom: 'taps',
          }));
        }}
      />
    );
  return (
    <section class="card" data-testid="put-right">
      <h2>Put it right</h2>
      <Lengths kept={kept} onTap={() => setTapping(true)} />
      <About kept={kept} />
      <div class="row left">
        <a class="button" href={href(`sheet/${kept.id}`)} data-testid="change-text">
          Change the text
        </a>
        <Drop kept={kept} />
      </div>
    </section>
  );
}

// ---- how long its chords last ---------------------------------------------------------------

function Lengths({ kept, onTap }: { kept: Kept; onTap: () => void }) {
  const { own, opened } = kept;
  const [state, setState] = useState<State>('none');
  const lines = linesOf(opened.sheet).map(({ line }) => line);
  const known = opened.known.filter((one) => one?.when && one.when.from !== null).length;
  const hasWords = lines.some(({ words }) => words !== '');

  const ask = () => {
    setState('asking');
    findWords(own.title, own.by, own.seconds).then(
      (found) => {
        const best = bestOf(found, lines);
        setState(best ? 'none' : found.length > 0 ? 'other' : 'nothing');
        if (!best) return;
        const { seconds } = best.text;
        void keep(kept, (now) => ({
          lines: linesWith(now, (_, i) => ({ when: best.whens[i]! })),
          timesFrom: 'LRCLIB',
          ...(seconds > 0 && { seconds }),
        }));
      },
      (error: unknown) => setState(error instanceof NoAnswer ? error : new NoAnswer('refused')),
    );
  };
  const tempo = opened.tempo === null ? null : Math.round(opened.tempo);
  const faster = (times: number) => void keep(kept, { tempo: Math.round(tempo! * times) });
  return (
    <div data-testid="lengths" data-known={known} data-tempo={tempo ?? ''}>
      {known === 0 ? (
        <p>
          The text does not say how long each chord lasts. For now that is a guess: two bars to a
          line, or four. When it is known at which second of the record each line is sung, the app
          works it out.
        </p>
      ) : (
        <p>
          For {known} of {plural(lines.length, 'line')} it is known when they come,{' '}
          {own.timesFrom === 'taps' ? 'from your taps' : 'from LRCLIB'}
          {tempo !== null && `. So a beat comes ${tempo} times a minute`}. Does the band go too slow
          for the words, or too fast?
        </p>
      )}
      <div class="row left">
        {known > 0 && tempo !== null && (
          <>
            <button type="button" onClick={() => faster(2)} data-testid="twice-as-fast">
              Twice as fast, twice the bars
            </button>
            <button type="button" onClick={() => faster(0.5)} data-testid="half-as-fast">
              Half as fast, half the bars
            </button>
          </>
        )}
        {hasWords && (
          <button
            type="button"
            class={known === 0 ? 'primary' : 'quiet'}
            onClick={ask}
            disabled={state === 'asking'}
            data-testid="look-up-times"
          >
            {state === 'asking'
              ? 'Asking LRCLIB…'
              : known === 0
                ? 'Look up when each line is sung'
                : 'Look it up again'}
          </button>
        )}
        <button
          type="button"
          class={known === 0 ? '' : 'quiet'}
          onClick={onTap}
          data-testid="tap-along"
        >
          Tap it along with the record
        </button>
      </div>
      {state === 'nothing' && (
        <p data-testid="no-times">
          LRCLIB does not have “{own.title}”{own.by && ` by ${own.by}`}. Is that how it is written?
          You can change its name with the text. Or tap along with the record.
        </p>
      )}
      {state === 'other' && (
        <p data-testid="other-words">
          LRCLIB has a song of this name, but with other words, or nobody has written down when they
          are sung. Tap along with the record instead.
        </p>
      )}
      {state instanceof NoAnswer && (
        <p class="note-box warn" data-testid="times-trouble">
          {state.why === 'offline'
            ? 'You are offline, so nothing can be looked up.'
            : 'LRCLIB did not answer. Try again in a moment.'}
        </p>
      )}
      <p class="small muted">
        One line is wrong and the others are right? Go to it under “Bar by bar” and press Change.
      </p>
    </div>
  );
}

// ---- what is said about the whole song --------------------------------------------------------

const METERS: readonly Meter[] = [
  { num: 4, den: 4 },
  { num: 3, den: 4 },
  { num: 2, den: 4 },
  { num: 6, den: 8 },
  { num: 12, den: 8 },
];
const EVERY_KEY: readonly Key[] = (['major', 'minor'] as const).flatMap((mode) =>
  [0, 1, 2, 3, 4, 5, 6, -1, -2, -3, -4, -5].map((signs) => ({
    tonic: keyWith(signs, mode).tonic,
    mode,
  })),
);
const letters = ({ tonic, mode }: Key) =>
  `${tonic.letter}${tonic.alter > 0 ? '#' : tonic.alter < 0 ? 'b' : ''}${mode === 'minor' ? 'm' : ''}`;

/** So slow and so fast a song may be, in beats a minute. */
const [SLOWEST, FASTEST] = [30, 320];

function About({ kept }: { kept: Kept }) {
  const { own, opened } = kept;
  const { capo, meter, homes, tempo } = opened;
  // The key that the chords are written in, before the capo.
  const written = capo === 0 ? opened.chart : chartMoved(opened.chart, -capo);
  const now = letters(written.key);
  const likely = homes.map(({ key }) => key);
  const others = EVERY_KEY.filter((key) => !likely.some((one) => letters(one) === letters(key)));
  if (![...likely, ...others].some((key) => letters(key) === now)) likely.push(written.key);
  const option = (key: Key) => <option value={letters(key)}>{nameOfKey(key)}</option>;
  return (
    <div class="sheet-about">
      <label class="stacked">
        <span class="small muted">Beats a minute, if you know</span>
        <input
          type="number"
          inputMode="numeric"
          min={SLOWEST}
          max={FASTEST}
          value={own.tempo ?? ''}
          placeholder={tempo === null ? '' : String(Math.round(tempo))}
          onChange={(event) => {
            const said = Number((event.target as HTMLInputElement).value);
            void changeSheet(kept.id, ({ own: { tempo: _, ...rest } }) =>
              said >= SLOWEST && said <= FASTEST ? { ...rest, tempo: said } : rest,
            );
          }}
          data-testid="sheet-tempo"
        />
      </label>
      <label class="stacked">
        <span class="small muted">Beat</span>
        <select
          value={`${meter.num}/${meter.den}`}
          onChange={(event) => {
            const [num = 4, den = 4] = (event.target as HTMLSelectElement).value
              .split('/')
              .map(Number);
            void keep(kept, { meter: { num, den } });
          }}
          data-testid="sheet-meter"
        >
          {METERS.map(({ num, den }) => (
            <option value={`${num}/${den}`}>
              {num}/{den}
            </option>
          ))}
        </select>
      </label>
      <label class="stacked">
        <span class="small muted">At home on</span>
        <select
          value={now}
          onChange={(event) => void keep(kept, { home: (event.target as HTMLSelectElement).value })}
          data-testid="sheet-home"
        >
          <optgroup label="Likely">{likely.map(option)}</optgroup>
          <optgroup label="All others">{others.map(option)}</optgroup>
        </select>
      </label>
      <label class="stacked">
        <span class="small muted">Capo of the text</span>
        <select
          value={capo}
          onChange={(event) =>
            void keep(kept, { capo: Number((event.target as HTMLSelectElement).value) })
          }
          data-testid="sheet-capo"
        >
          {Array.from({ length: 12 }, (_, fret) => (
            <option value={fret}>
              {fret === 0
                ? 'none'
                : `fret ${fret}: sounds in ${nameOfKey(keyMoved(written.key, fret))}`}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function Drop({ kept }: { kept: Kept }) {
  const [isAsked, setAsked] = useState(false);
  if (!isAsked)
    return (
      <button type="button" class="quiet" onClick={() => setAsked(true)} data-testid="drop-sheet">
        Remove this song
      </button>
    );
  return (
    <span class="note-box warn">
      “{kept.own.title}” goes for good, with everything you put right.{' '}
      <button
        type="button"
        onClick={() => void dropSheet(kept.id).then(() => go('hits'))}
        data-testid="drop-sheet-now"
      >
        Remove it
      </button>{' '}
      <button type="button" class="quiet" onClick={() => setAsked(false)}>
        Leave it
      </button>
    </span>
  );
}

// ---- one line -----------------------------------------------------------------------------------

/** How long a chord may last, in beats of a bar of so many. */
const sizes = (count: number, now: number): number[] =>
  [...new Set([...Array.from({ length: count }, (_, i) => i + 1), now])]
    .concat([1.5, 2, 3, 4, 6, 8].map((bars) => bars * count))
    .filter((beats, i, all) => Number.isInteger(beats * 2) && all.indexOf(beats) === i)
    .sort((a, b) => a - b);

function asLong(beats: number, count: number): string {
  if (beats < count || (beats % count !== 0 && (beats * 2) % count !== 0))
    return plural(beats, 'beat');
  const whole = Math.floor(beats / count);
  const bars = `${whole}${beats % count === 0 ? '' : '½'}`;
  return `${bars} ${bars === '1' ? 'bar' : 'bars'}`;
}

/** The lengths of the chords of one line, to be changed. `i` counts the lines of the whole sheet. */
export function LineEditor({ kept, i, onDone }: { kept: Kept; i: number; onDone: () => void }) {
  const { opened } = kept;
  const lines = linesOf(opened.sheet).map(({ line }) => line);
  const line = lines[i]!;
  const count = Math.round((opened.meter.num * 8) / opened.meter.den / beatOf(opened.meter));
  const begins = opened.lengths[i]!.begins;
  const all = opened.lengths[i]!.bars * count;
  /** What comes before the first chord of the line, and then each chord. In beats. */
  const [longs, setLongs] = useState(() =>
    [0, ...begins].map((from, k) => ([...begins, all][k] ?? all) - from),
  );
  const [isForAll, setForAll] = useState(true);
  const names = line.chords.map(({ symbol }) => symbol ?? '-').join(' ');
  const same = lines.filter(
    (other, k) => k !== i && other.chords.map(({ symbol }) => symbol ?? '-').join(' ') === names,
  ).length;
  const sum = longs.reduce((so, long) => so + long, 0);
  const bars = Math.max(1, Math.ceil(sum / count));
  const set = (k: number, long: number) =>
    setLongs(longs.map((old, at) => (at === k ? long : old)));
  const done = () => {
    let at = longs[0]!;
    const said: LineLength = {
      bars,
      begins: longs.slice(1).map((long) => (at += long) - long),
    };
    void keep(kept, (now) => ({
      lines: linesWith(now, (other, k) =>
        k === i || (isForAll && other.chords.map(({ symbol }) => symbol ?? '-').join(' ') === names)
          ? { said }
          : undefined,
      ),
    }));
    onDone();
  };
  const choice = (name: string, k: number) => (
    <label class="stacked" key={k}>
      <b>{name}</b>
      <select
        value={longs[k]}
        onChange={(event) => set(k, Number((event.target as HTMLSelectElement).value))}
        data-testid={`long-${k}`}
      >
        {k === 0 && <option value={0}>nothing</option>}
        {sizes(count, longs[k]!).map((beats) => (
          <option value={beats}>{asLong(beats, count)}</option>
        ))}
      </select>
    </label>
  );
  return (
    <div class="line-editor" data-testid="line-editor">
      <div class="line-longs">
        {choice('Before', 0)}
        {line.chords.map(({ symbol }, k) => choice(chordText(symbol), k + 1))}
      </div>
      <p class="small" data-testid="line-sum" data-bars={bars}>
        Together {asLong(sum, count)}.
        {sum % count !== 0 &&
          ` The last chord gets the rest, so the line has ${plural(bars, 'bar')}.`}
      </p>
      {same > 0 && (
        <label class="check">
          <input
            type="checkbox"
            checked={isForAll}
            onChange={() => setForAll(!isForAll)}
            data-testid="same-lines"
          />
          {same === 1
            ? 'The other line with these chords as well'
            : `The other ${same} lines with these chords as well`}
        </label>
      )}
      <div class="row left">
        <button type="button" class="primary" onClick={done} data-testid="keep-lengths">
          So it is
        </button>
        <button type="button" class="quiet" onClick={onDone}>
          Leave it
        </button>
      </div>
    </div>
  );
}
