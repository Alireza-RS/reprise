// The words of a hit, line by line under its chords. They are asked for when
// somebody wants them, and they are not kept.

import { useMemo, useState } from 'preact/hooks';
import { clockText } from '../../app/format';
import { NoAnswer } from '../../app/host';
import type { Chart } from '../../engine/charts/chart';
import { bestShift, wordsIn, type Stretch } from '../../engine/lyrics/timed';
import type { Placed } from './Landscape';
import { findWords, type FoundWords } from './lyrics';

type State = 'none' | 'asking' | 'nothing' | NoAnswer | readonly FoundWords[];

export interface HasWords {
  state: State;
  chosen: FoundWords | null;
  /** By how many seconds the words are moved on this record. */
  late: number;
  isHidden: boolean;
  /** The chart brings its words along. */
  isOwn: boolean;
  ask: () => void;
  choose: (id: string) => void;
  move: (by: number) => void;
  hide: (isHidden: boolean) => void;
  /** What is sung in the line of the chart that begins with this bar. Another function only when that is something else. */
  sung: (bar: number) => readonly string[];
}

/** The lines of a chart as stretches of the record, by the bar each of them begins with. */
function stretchesOf(chart: Chart, bars: readonly Placed[]) {
  const out: {
    bar: number;
    stretch: Stretch | undefined;
    isSung: boolean;
    words: string | undefined;
  }[] = [];
  let bar = 0;
  for (const { lines } of chart.parts)
    for (const { bars: its, at, leads, words } of lines) {
      out.push({ bar: bars[bar]!.index, stretch: at, isSung: leads.includes('voice'), words });
      bar += its.length;
    }
  return out;
}

export function useWords(chart: Chart, bars: readonly Placed[]): HasWords {
  const [state, setState] = useState<State>('none');
  const [chosen, setChosen] = useState<FoundWords | null>(null);
  const [late, setLate] = useState(0);
  const [isHidden, setHidden] = useState(false);

  const lines = useMemo(() => stretchesOf(chart, bars), [chart, bars]);
  const isOwn = lines.some(({ words }) => words !== undefined);

  const take = (found: FoundWords) => {
    setChosen(found);
    const sung = lines.flatMap(({ stretch, isSung }) => (isSung && stretch ? [stretch] : []));
    const apart = found.seconds && chart.seconds ? found.seconds - chart.seconds : 0;
    setLate(bestShift(sung, found.lines, apart));
  };
  const ask = () => {
    setState('asking');
    findWords(chart.title, chart.by, chart.seconds).then(
      (found) => {
        setState(found.length > 0 ? found : 'nothing');
        if (found[0]) take(found[0]);
      },
      (error: unknown) => setState(error instanceof NoAnswer ? error : new NoAnswer('refused')),
    );
  };
  const sung = useMemo(() => {
    if (isHidden) return () => [];
    if (isOwn) {
      const byBar = new Map(
        lines.map(({ bar, words }) => [bar, words === undefined ? [] : [words]]),
      );
      return (bar: number) => byBar.get(bar) ?? [];
    }
    if (!chosen) return () => [];
    const words = wordsIn(
      lines.map(({ stretch }) => stretch),
      chosen.lines,
      late,
    );
    const byBar = new Map(lines.map(({ bar }, i) => [bar, words[i]!]));
    return (bar: number) => byBar.get(bar) ?? [];
  }, [lines, chosen, late, isHidden]);
  return {
    state,
    chosen,
    late,
    isHidden,
    isOwn,
    ask,
    choose: (id) => {
      const next = Array.isArray(state)
        ? state.find((one: FoundWords) => one.id === id)
        : undefined;
      if (next) take(next);
    },
    move: (by) => setLate((now) => Math.round((now + by) * 10) / 10),
    hide: setHidden,
    sung,
  };
}

const atGenius = ({ title, by }: Chart) =>
  `https://genius.com/search?q=${encodeURIComponent(`${title} ${by}`)}`;

export function WordsPart({ chart, words }: { chart: Chart; words: HasWords }) {
  const { state, chosen, late } = words;
  const hide = (
    <button
      type="button"
      aria-pressed={words.isHidden}
      onClick={() => words.hide(!words.isHidden)}
      data-testid="words-hide"
    >
      {words.isHidden ? 'Show the words' : 'Hide the words and sing from memory'}
    </button>
  );
  if (words.isOwn)
    return (
      <div class="chart-words" data-testid="chart-words">
        {hide}
      </div>
    );
  const elsewhere = (
    <a href={atGenius(chart)} target="_blank" rel="noopener noreferrer" data-testid="at-genius">
      Look for them at Genius
    </a>
  );
  return (
    <div class="chart-words" data-testid="chart-words">
      {(state === 'none' || state === 'asking') && (
        <>
          <p>
            The words can stand under the bars. They come from LRCLIB, a free library that people
            who like to sing fill in, so now and then a line is wrong.
          </p>
          <button
            type="button"
            onClick={words.ask}
            disabled={state === 'asking'}
            data-testid="fetch-words"
          >
            {state === 'asking' ? 'Asking LRCLIB…' : 'Fetch the words'}
          </button>
        </>
      )}
      {state === 'nothing' && (
        <p data-testid="no-words">LRCLIB does not have this song. {elsewhere}.</p>
      )}
      {state instanceof NoAnswer && (
        <p class="note-box warn" data-testid="words-trouble">
          {state.why === 'offline'
            ? 'You are offline. The words are not in the app, they have to be fetched.'
            : 'LRCLIB did not answer.'}{' '}
          <button type="button" onClick={words.ask}>
            Try again
          </button>{' '}
          {elsewhere}.
        </p>
      )}
      {chosen && Array.isArray(state) && (
        <>
          <p data-testid="words-found" data-late={late}>
            {chosen.lines.length > 0
              ? 'The words stand under the bars, each line where it is sung.'
              : 'Nobody has written down when each line is sung, so the words stand here in one piece.'}{' '}
            From LRCLIB, for “{chosen.title}” by {chosen.by}
            {chosen.seconds > 0 && `, ${clockText(chosen.seconds)} long`}. They are not kept: the
            app fetches them again when you want them again.
          </p>
          <div class="row">
            {chosen.lines.length > 0 && (
              <>
                <button type="button" onClick={() => words.move(-0.5)} data-testid="words-earlier">
                  Words earlier
                </button>
                <button type="button" onClick={() => words.move(0.5)} data-testid="words-later">
                  Words later
                </button>
                {hide}
              </>
            )}
            {state.length > 1 && (
              <label class="stacked words-choice">
                <span class="small muted">Not the right ones?</span>
                <select
                  value={chosen.id}
                  onChange={(event) => words.choose((event.target as HTMLSelectElement).value)}
                  data-testid="words-choice"
                >
                  {state.map((one: FoundWords) => (
                    <option value={one.id}>
                      {[one.album || one.title, one.by, one.seconds && clockText(one.seconds)]
                        .filter(Boolean)
                        .join(', ')}
                      {one.lines.length > 0 ? '' : ' (without times)'}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {chosen.lines.length === 0 && <pre class="plain-words">{chosen.text}</pre>}
        </>
      )}
    </div>
  );
}
