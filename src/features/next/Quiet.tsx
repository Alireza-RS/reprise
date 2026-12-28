// Old favourites: songs that were played a lot once and have gone quiet. They
// come out of lists of the most played songs, which the learner pastes in or
// opens as a file. Without such lists the page falls back on liked songs that
// were not heard here for the longest time.

import { useMemo, useRef, useState } from 'preact/hooks';
import { listed, plural, readFileText } from '../../app/format';
import { href } from '../../app/router';
import { docsVersion, now, prefs, store, today } from '../../app/state';
import { searchAt } from '../../engine/listen/services';
import type { TrackVerdicts } from '../../engine/listen/verdicts';
import {
  goneQuiet,
  guessColumns,
  listsFrom,
  tableIn,
  type Columns,
  type PlayedSong,
  type PlayList,
  type Span,
} from '../../engine/next/plays';
import { seedFrom, shuffled } from '../../engine/random';
import type { JudgedSong } from '../../engine/taste/songs';
import { Fold, forgetLeft } from '../../ui/Fold';
import { PLAYS } from './known';
import { listSays, spanSays } from './words';

/** So many are shown at first, and with each press more. */
const SHOWN = 3;

/** What the place where a list is given is remembered by, open or closed. */
const GIVE = 'take-in-plays';

/** Months and years a list may be about, the latest first. */
function spans(date: Date): Span[] {
  const months = Array.from({ length: 12 }, (_, i) => {
    const month = new Date(date.getFullYear(), date.getMonth() - i, 1);
    return `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`;
  });
  const years = Array.from({ length: 10 }, (_, i) => String(date.getFullYear() - i));
  return ['ever', ...years, ...months];
}

const COLUMN: Record<keyof Columns, string> = {
  title: 'Song',
  artist: 'Singer or band',
  at: 'When it was played',
  times: 'How often',
};

/** Takes in a list: pasted, typed or out of a file. It shows what it has read before it keeps anything. */
function TakeIn({ had }: { had: readonly PlayList[] }) {
  const isFirst = had.length === 0;
  const [text, setText] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const [span, setSpan] = useState<Span>('ever');
  const [chosen, setChosen] = useState<Columns | null>(null);
  const table = useMemo(() => tableIn(text), [text]);
  const columns = chosen ?? (table ? guessColumns(table) : null);
  const lists =
    table && columns
      ? listsFrom(table, columns, { span, now: now().getTime() })
      : ([] as PlayList[]);
  const first = lists[0]?.songs ?? [];
  const isHistory = lists.length > 1;
  const replaced = had.filter((old) => lists.some((list) => list.span === old.span));

  const change = (next: string) => {
    setText(next);
    setChosen(null);
  };
  const keep = async () => {
    for (const list of lists) await store.putDoc<PlayList>(PLAYS, list.span, list);
    docsVersion.value += 1;
    // (With the first list in, the songs are what matters, and not where they came from.)
    if (isFirst) forgetLeft(GIVE);
    change('');
  };

  return (
    <Fold name={GIVE} data-testid="take-in-plays">
      <summary>{isFirst ? 'Give the app such a list' : 'Another list'}</summary>
      <p class="small muted">
        Most streaming apps keep lists of what you play most, often under a name such as “Your
        history” or “Top songs”: for a month, for a year or for all time. Copy the songs from there,
        type them, one a line, or open a file with a table in it.
      </p>
      <textarea
        rows={5}
        style={{ width: '100%' }}
        value={text}
        placeholder={'Slow hands - Ann Lamp\nNight bus - Ann Lamp'}
        aria-label="The songs, one a line"
        onInput={(e) => change(e.currentTarget.value)}
        data-testid="plays-text"
      />
      <div class="row">
        <button type="button" onClick={() => picker.current?.click()}>
          Open a file
        </button>
        <input
          ref={picker}
          type="file"
          accept=".csv,.tsv,.txt,.json,text/*,application/json"
          hidden
          onChange={(e) => {
            const input = e.currentTarget;
            const file = input.files?.[0];
            input.value = '';
            if (file) void readFileText(file).then(change);
          }}
          data-testid="plays-file"
        />
      </div>
      {text.trim() !== '' && first.length === 0 && (
        <p class="note-box" role="alert">
          The app finds no songs in that.
        </p>
      )}
      {table && columns && first.length > 0 && (
        <>
          <p data-testid="plays-read">
            {plural(first.length, 'song')}. The first:{' '}
            {listed(
              first
                .slice(0, 2)
                .map(({ title, artist }) => `“${title}”${artist && ` by ${artist}`}`),
            )}
            .
          </p>
          {table.columns.length > 1 && (
            <div class="row">
              {table.columns.length === 2 ? (
                <button
                  type="button"
                  onClick={() =>
                    setChosen({ ...columns, title: columns.artist, artist: columns.title })
                  }
                  data-testid="plays-swap"
                >
                  Song and singer are the other way round
                </button>
              ) : (
                (Object.keys(COLUMN) as (keyof Columns)[]).map((name) => (
                  <label class="stacked">
                    <span>{COLUMN[name]}</span>
                    <select
                      value={columns[name]}
                      onChange={(e) =>
                        setChosen({ ...columns, [name]: Number(e.currentTarget.value) })
                      }
                    >
                      {name !== 'title' && <option value={-1}>nowhere</option>}
                      {table.columns.map((said, i) => (
                        <option value={i}>{said || `Column ${i + 1}`}</option>
                      ))}
                    </select>
                  </label>
                ))
              )}
            </div>
          )}
          <div class="row">
            {!isHistory && (
              <label class="stacked">
                <span>What was played most</span>
                <select
                  value={span}
                  onChange={(e) => setSpan(e.currentTarget.value)}
                  data-testid="plays-span"
                >
                  {spans(now()).map((one) => (
                    <option value={one}>
                      {one === 'ever' ? 'of all time' : `in ${spanSays(one)}`}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              type="button"
              class="primary"
              onClick={() => void keep()}
              data-testid="plays-keep"
            >
              Keep this list
            </button>
          </div>
          {replaced.length > 0 && (
            <p class="small muted">
              It takes the place of what you gave before: {listed(replaced.map(listSays))}.
            </p>
          )}
        </>
      )}
    </Fold>
  );
}

function Songs({ songs, says }: { songs: readonly PlayedSong[]; says?: (i: number) => string }) {
  const [shown, setShown] = useState(SHOWN);
  const { service } = prefs.value;
  return (
    <>
      <ol style={{ listStyle: 'none', padding: 0, margin: 0 }} class="stack" data-testid="quiet">
        {songs.slice(0, shown).map(({ title, artist }, i) => (
          <li>
            <a
              class="tile"
              href={searchAt(service, title, artist)}
              target="_blank"
              rel="noreferrer"
            >
              <strong>{title}</strong>
              <span class="small muted">
                {[artist && `${artist}.`, says?.(i)].filter(Boolean).join(' ')}
              </span>
            </a>
          </li>
        ))}
      </ol>
      <div class="row">
        {songs.length > shown && (
          <button type="button" onClick={() => setShown(shown + SHOWN)}>
            More of them
          </button>
        )}
        <span class="small muted">
          A press looks for the song in your streaming app.{' '}
          <a href={href('settings/listening')}>Choose which one</a>
        </span>
      </div>
    </>
  );
}

/** Liked songs, those first that were not heard here for the longest time. Of songs never heard here others come first each day. */
function longUnheard(
  judged: readonly JudgedSong[],
  tracks: readonly TrackVerdicts[],
): JudgedSong[] {
  const heardAt = new Map(tracks.map(({ key, listenings }) => [key, listenings.at(-1)?.at ?? 0]));
  const liked = judged.filter((song) => song.isLiked);
  return shuffled(liked.length, seedFrom(today()))
    .map((i) => liked[i]!)
    .sort((a, b) => (heardAt.get(a.key) ?? 0) - (heardAt.get(b.key) ?? 0));
}

export function Quiet(props: {
  lists: readonly PlayList[];
  judged: readonly JudgedSong[];
  tracks: readonly TrackVerdicts[];
}) {
  const { lists, judged, tracks } = props;
  const quiet = useMemo(() => goneQuiet(lists), [lists]);
  const old = useMemo(() => longUnheard(judged, tracks), [judged, tracks]);
  return (
    <section class="card" data-testid="old-favourites">
      <h2>Old favourites</h2>
      {quiet && quiet.length > 0 ? (
        <>
          <p>You played these a lot once, and they are in none of your latest lists.</p>
          <Songs
            songs={quiet}
            says={(i) => `Number ${quiet[i]!.place} of ${spanSays(quiet[i]!.span)}.`}
          />
        </>
      ) : (
        <>
          <p>
            {quiet
              ? 'Everything in your older lists is in the latest ones too: nothing has gone quiet.'
              : lists.length > 0
                ? 'It takes two lists to see what has gone quiet: one of all time or of an earlier year, and one of this month or this year.'
                : 'A song you loved once and have not played since is easy to forget. The app finds such songs in lists of what you play most: what stands high in an old list and is missing from the latest has gone quiet.'}
          </p>
          {!quiet && old.length > 0 && (
            <>
              <p>Until then, here are songs you like that you have not heard here for long.</p>
              <Songs songs={old} />
            </>
          )}
        </>
      )}
      {lists.length > 0 && (
        <ul class="small" data-testid="plays-kept">
          {lists.map((list) => (
            <li>
              {listSays(list)}{' '}
              <button
                type="button"
                class="quiet"
                onClick={() =>
                  void store.deleteDoc(PLAYS, list.span).then(() => (docsVersion.value += 1))
                }
              >
                Take it out
              </button>
            </li>
          ))}
        </ul>
      )}
      <TakeIn had={lists} />
    </section>
  );
}
