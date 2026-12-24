// The card that looks up when each song first came out, one song after another.

import { useEffect, useRef, useState } from 'preact/hooks';
import { plural } from '../../app/format';
import { askFor, NoAnswer } from '../../app/host';
import { docsVersion, store } from '../../app/state';
import { decodeText } from '../../engine/files/xml';
import { yearIn, yearQuestions, type SongYear } from '../../engine/taste/years';

/** MusicBrainz asks every program to put no more than one question a second. */
const APART = 1100;

const later = (ms: number) => new Promise((done) => window.setTimeout(done, ms));

export interface Wanted {
  key: string;
  title: string;
  artist: string;
}

async function yearOf({ title, artist }: Wanted): Promise<number | null> {
  for (const url of yearQuestions(title, artist)) {
    const began = performance.now();
    let answer: unknown;
    try {
      answer = JSON.parse(decodeText(await askFor(url)));
    } catch (error) {
      if (error instanceof SyntaxError) throw new NoAnswer('refused');
      throw error;
    } finally {
      await later(Math.max(0, APART - (performance.now() - began)));
    }
    const year = yearIn(answer, title, artist);
    if (year !== null) return year;
  }
  return null;
}

type State =
  | { kind: 'idle' }
  | { kind: 'running'; done: number; of: number }
  | { kind: 'stopped'; why: string };

export function Years(props: { songs: readonly Wanted[]; known: readonly SongYear[] }) {
  const [state, setState] = useState<State>({ kind: 'idle' });
  const isWanted = useRef(true);
  useEffect(() => () => void (isWanted.current = false), []);

  const asked = new Map(props.known.map((one) => [one.key, one.year]));
  const open = props.songs.filter((song) => song.artist && !asked.has(song.key));
  const found = props.songs.filter((song) => typeof asked.get(song.key) === 'number').length;
  const unknown = props.songs.filter((song) => asked.get(song.key) === null);

  const lookUp = async (songs: readonly Wanted[]) => {
    isWanted.current = true;
    let [done, refusals] = [0, 0];
    setState({ kind: 'running', done, of: songs.length });
    for (const song of songs) {
      if (!isWanted.current) break;
      try {
        const year = await yearOf(song);
        await store.putDoc<SongYear>('year', song.key, {
          key: song.key,
          year,
          askedAt: Date.now(),
        });
        refusals = 0;
      } catch (error) {
        if (!(error instanceof NoAnswer)) throw error;
        refusals += 1;
        // One song that brings no answer is passed over. Three on end mean that nothing will come.
        if (error.why === 'offline' || refusals === 3) {
          docsVersion.value += 1;
          setState({
            kind: 'stopped',
            why:
              error.why === 'offline'
                ? 'There is no connection to the internet at the moment.'
                : 'MusicBrainz does not answer at the moment. Try again later: what has been found is kept.',
          });
          return;
        }
        await later(3 * APART);
      }
      done += 1;
      if (isWanted.current) setState({ kind: 'running', done, of: songs.length });
    }
    docsVersion.value += 1;
    if (isWanted.current) setState({ kind: 'idle' });
  };

  if (props.songs.length === 0) return null;
  const minutes = Math.ceil((open.length * 1.4) / 60);
  return (
    <section class="card" data-testid="years">
      <h2>When each song first came out</h2>
      <p>
        {found === 0 ? (
          'The year is not in the sound, but it says much about how a record was made.'
        ) : (
          <>
            The year of {plural(found, 'song')} is known.
            {unknown.length > 0 && ` MusicBrainz knew nothing that fits ${unknown.length} more.`}
          </>
        )}
      </p>
      {state.kind === 'running' ? (
        <div class="row">
          <progress max={state.of} value={state.done} aria-label="Songs looked up" />
          <span data-testid="years-progress">
            {state.done} of {state.of}
          </span>
          <button
            type="button"
            onClick={() => {
              isWanted.current = false;
              setState({ kind: 'idle' });
            }}
          >
            Stop
          </button>
        </div>
      ) : (
        <>
          {state.kind === 'stopped' && (
            <p class="note-box" role="alert">
              {state.why}
            </p>
          )}
          {open.length > 0 ? (
            <>
              <p class="small muted">
                MusicBrainz is a free catalogue of recordings that volunteers keep. The app sends it
                the title and the singer of {plural(open.length, 'song')}, one a second, and nothing
                else. That takes about {plural(minutes, 'minute')}, and you can stop and go on
                later.
              </p>
              <div class="row">
                <button type="button" onClick={() => void lookUp(open)} data-testid="look-up-years">
                  Ask MusicBrainz for the years
                </button>
              </div>
            </>
          ) : (
            unknown.length > 0 && (
              <div class="row">
                <button type="button" class="quiet" onClick={() => void lookUp(unknown)}>
                  Ask again for the {unknown.length}
                </button>
              </div>
            )
          )}
        </>
      )}
    </section>
  );
}
