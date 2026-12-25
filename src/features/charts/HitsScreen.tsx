// The book of hits: which of them can be played with the few chords somebody
// knows, which chord is worth learning next, and one that is looked for.

import { useEffect, useLayoutEffect, useMemo, useState } from 'preact/hooks';
import { plural } from '../../app/format';
import { go, href } from '../../app/router';
import { prefs, savePrefs } from '../../app/state';
import { playChord } from '../../audio/engine';
import {
  lacks,
  nameOfPlain,
  plainOf,
  playable,
  whatOpens,
  type Plain,
} from '../../engine/charts/able';
import { chartOf, type Entry } from '../../engine/charts/book';

import type { Found } from '../../engine/songs/pieces';
import { PageTop } from '../../ui/PageTop';
import { findHits, lookedThrough, type LookedThrough } from './book';
import { ChordKeys, keysOf } from './ChordKeys';
import { SKY, songHills } from './hills';
import { toneOf } from './Landscape';
import { OwnSongs } from './OwnSongs';
import { called, EVERY, toLearn } from './words';

/** The chords in the order in which a keyboard book has them, and then the rest. */
const FIRST: readonly Plain[] = ['0', '5', '7', '9m', '2m', '4m', '2', '9', '4', '10'];
const OTHERS: readonly Plain[] = [
  ...Array.from({ length: 12 }, (_, root) => plainOf(root, false)),
  ...Array.from({ length: 12 }, (_, root) => plainOf(root, true)),
].filter((chord) => !FIRST.includes(chord));

/** So many songs are listed before somebody asks for more. */
const FEW = 12;
const DECADES = [1950, 1960, 1970, 1980, 1990];

/** Its address may hold the words of a search. */
export function HitsScreen({ args: [words = ''] }: { args: string[] }) {
  const [book, setBook] = useState<LookedThrough[] | null | 'failed'>(null);
  useEffect(() => {
    let isWanted = true;
    lookedThrough().then(
      (all) => isWanted && setBook(all),
      () => isWanted && setBook('failed'),
    );
    return () => {
      isWanted = false;
    };
  }, []);
  return (
    <main class="page" data-testid={book === null ? 'loading' : 'hits'}>
      <PageTop title="Play a hit" label="Chords" tone="slate" above="songs" />
      <p class="muted">
        The chords of 742 songs that were in the American charts between 1958 and 1991, as musicians
        at a university wrote them down from the records. There is no tune in them: you play the
        chords and sing, or the record does the singing.
      </p>
      <section class="card" data-testid="own-card">
        <h2>Not among them?</h2>
        <p>
          The chords of nearly every other song are written down somewhere on the internet. Paste
          them here, and the band plays that song too.
        </p>
        <OwnSongs />
        <a
          class="button"
          href={href(words ? `sheet/new/${encodeURIComponent(words)}` : 'sheet')}
          data-testid="paste-chords"
        >
          Paste the chords of a song
        </a>
      </section>
      {book === null && <p>Looking through the songs…</p>}
      {book === 'failed' && (
        <p class="note-box warn">
          The book of hits could not be opened. If you are offline, it comes when you are back.
        </p>
      )}
      {book && book !== 'failed' && <Book book={book} words={words} />}
    </main>
  );
}

function Book({ book, words }: { book: readonly LookedThrough[]; words: string }) {
  const stored = prefs.value.knownChords;
  // (What another version may have written there is not asked for.)
  const known = useMemo(() => new Set(stored.filter((chord) => EVERY.has(chord))), [stored]);
  const [isAll, setAll] = useState(() => OTHERS.some((chord) => known.has(chord)));
  const asks = useMemo(() => book.map((one) => one.asks), [book]);
  const byId = useMemo(() => new Map(book.map((one) => [one.entry.id, one])), [book]);
  const can = useMemo(() => playable(asks, known), [asks, known]);
  const opens = useMemo(() => whatOpens(asks, known), [asks, known]);
  const toggle = (chord: Plain) => {
    const next = new Set(known);
    if (!next.delete(chord)) next.add(chord);
    void savePrefs({ knownChords: [...next] });
    playChord(keysOf(nameOfPlain(chord)), { dur: 0.9 });
  };
  const pick = () => {
    const { id, by } = can[Math.floor(Math.random() * can.length)]!;
    go(`chart/${id}/${by}/plain`);
  };
  const list = <Songs byId={byId} known={known} can={can} words={words} />;
  return (
    <>
      {words && list}
      <section class="card" data-testid="able" data-known={[...known].join(' ')}>
        <h2>Which chords can you play?</h2>
        <div class="able-chords">
          {(isAll ? [...FIRST, ...OTHERS] : FIRST).map((chord) => (
            <button
              type="button"
              class={`chord able${known.has(chord) ? ' on' : ''}`}
              aria-pressed={known.has(chord)}
              onClick={() => toggle(chord)}
              data-testid={`knows-${chord}`}
            >
              <b>{called(chord)}</b>
              <ChordKeys symbol={nameOfPlain(chord)} />
            </button>
          ))}
          {!isAll && (
            <button
              type="button"
              class="quiet"
              onClick={() => setAll(true)}
              data-testid="all-chords"
            >
              The other fourteen
            </button>
          )}
        </div>
        <p class="able-count" data-testid="able-count" data-count={can.length}>
          <strong>{can.length}</strong> of {book.length} hits, from the first bar to the last
        </p>
        <span class="meter" aria-hidden="true">
          <span style={{ width: `${(100 * can.length) / book.length}%` }} />
        </span>
        <div class="row able-pick">
          <button
            type="button"
            class="primary"
            disabled={can.length === 0}
            onClick={pick}
            data-testid="pick-hit"
          >
            Pick one for me
          </button>
        </div>
      </section>
      <NextChord opens={opens} onLearn={toggle} />
      {!words && list}
    </>
  );
}

/** Which chord opens the most songs. */
function NextChord(props: {
  opens: ReturnType<typeof whatOpens>;
  onLearn: (chord: Plain) => void;
}) {
  const { opens, onLearn } = props;
  if (opens.length === 0) return null;
  return (
    <section class="card">
      <h2>The chord to learn next</h2>
      <p class="small muted">
        Each bar is how many more of these songs you could play if you learned that one chord.
      </p>
      <ul class="opens" data-testid="opens">
        {opens.slice(0, 5).map(({ chord, more }) => (
          <li>
            <button
              type="button"
              onClick={() => onLearn(chord)}
              aria-label={`I can play ${called(chord)}`}
              data-testid={`opens-${chord}`}
            >
              {called(chord)}
            </button>
            <span class="opens-bar" aria-hidden="true">
              <span style={{ width: `${(100 * more) / opens[0]!.more}%` }} />
            </span>
            <span>{plural(more, 'more song')}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Songs(props: {
  byId: ReadonlyMap<string, LookedThrough>;
  known: ReadonlySet<Plain>;
  can: ReturnType<typeof playable>;
  words: string;
}) {
  const { byId, known, can } = props;
  const [words, setWords] = useState(props.words);
  useLayoutEffect(() => setWords(props.words), [props.words]);
  const [found, setFound] = useState<Found<Entry> | null>(null);
  const [decade, setDecade] = useState<number | null>(null);
  const [count, setCount] = useState(FEW);
  const asked = words.trim();
  useEffect(() => {
    setCount(FEW);
    if (!asked) return setFound(null);
    let isWanted = true;
    void findHits(asked).then((all) => isWanted && setFound(all));
    return () => {
      isWanted = false;
    };
  }, [asked]);
  useEffect(() => setCount(FEW), [known]);

  const isIn = ({ year }: Entry) => decade === null || Math.floor(year / 10) * 10 === decade;
  const hits: Hit[] =
    asked && found
      ? found.items.map((entry) => ({ entry, ...lacks(byId.get(entry.id)!.asks, known) }))
      : can.map(({ id, by }) => ({ entry: byId.get(id)!.entry, by, chords: [] }));
  const shown = hits.filter(({ entry }) => isIn(entry));
  return (
    <section class="card">
      <h2>{asked ? 'Found' : can.length > 0 ? 'You can play these' : 'None yet'}</h2>
      <label class="stacked hit-search">
        <span class="small muted">Look for one: its name, or who sang it</span>
        <input
          type="search"
          value={words}
          onInput={(event) => setWords((event.target as HTMLInputElement).value)}
          autocomplete="off"
          enterkeyhint="search"
          data-testid="which-hit"
        />
      </label>
      {hits.length > 0 && (
        <div class="row left" role="group" aria-label="From when">
          <button type="button" aria-pressed={decade === null} onClick={() => setDecade(null)}>
            All years
          </button>
          {DECADES.map((year) => (
            <button
              type="button"
              aria-pressed={decade === year}
              onClick={() => setDecade(decade === year ? null : year)}
              data-testid={`from-${year}`}
            >
              {year}s
            </button>
          ))}
        </div>
      )}
      {asked && found && !found.isWhole && (
        <p data-testid="no-hit">
          None of the 742 songs has {found.items.length > 0 ? 'all of ' : ''}these words.
          {found.items.length > 0 && ' The nearest are:'}
        </p>
      )}
      {shown.length === 0 && hits.length > 0 && <p>None from these years.</p>}
      <HitList hits={shown.slice(0, count)} />
      {shown.length > count && (
        <button type="button" onClick={() => setCount(count + 40)} data-testid="more-hits">
          {Math.min(40, shown.length - count)} more
        </button>
      )}
    </section>
  );
}

/** A song of the book. With `by` its page opens so many half steps from the record, in plain chords. */
export interface Hit {
  entry: Entry;
  by?: number;
  /** What somebody would have to learn for it. */
  chords?: readonly Plain[];
}

export function HitList({ hits }: { hits: readonly Hit[] }) {
  return (
    <ul class="hit-list" data-testid="hit-list">
      {hits.map((hit) => (
        <Row {...hit} key={hit.entry.id} />
      ))}
    </ul>
  );
}

function Row({ entry, by, chords = [] }: Hit) {
  const { id, title, by: artist, year } = entry;
  const parts = useMemo(() => songHills(chartOf(entry)), [entry]);
  const last = parts.at(-1)!;
  return (
    <li>
      <a href={href(`chart/${id}${by === undefined ? '' : `/${by}/plain`}`)} data-testid={id}>
        {title}
      </a>
      <span class="small muted">
        {artist}, {year}
      </span>
      <svg
        class="hit-strip"
        viewBox={`0 0 ${last.from + last.long} ${SKY}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {parts.map(({ letter, from, long, hills }) => (
          <g class={toneOf(letter)} transform={`translate(${from} 0)`}>
            <rect width={long} height={SKY} />
            <path d={hills} />
          </g>
        ))}
      </svg>
      {chords.length > 0 && (
        <span class="small" data-testid={`lacks-${id}`}>
          {toLearn(chords)}
        </span>
      )}
    </li>
  );
}
