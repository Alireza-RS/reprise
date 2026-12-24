// A whole side of a record, measured while nobody is looking: the app hears
// where one song ends and the next begins, and measures each of them. It is
// meant for songs that have been judged before.

import { useEffect, useState } from 'preact/hooks';
import { clockText, plural } from '../../app/format';
import { useAwake, useDocs, useElapsed } from '../../app/hooks';
import { href } from '../../app/router';
import { now, prefs, putDoc, savePrefs, store } from '../../app/state';
import { micState, startMic } from '../../audio/mic';
import type { Stretch } from '../../engine/listen/side';
import { emptyListening, type TrackVerdicts } from '../../engine/listen/verdicts';
import { vinylKey, type PackVinylTrack } from '../../engine/songs/library';
import { MIC_TEXT } from '../../app/micwords';
import { PageTop } from '../../ui/PageTop';
import { rem } from '../../ui/rem';
import { Along, useAlong } from './along';
import { keepClip } from './clips';
import { FAINT_WORDS, LevelBar } from './ListenAlong';
import { sidesOf, trackFrom } from './places';

/** After so many seconds of quiet the side is over, and nobody needs to come and say so. */
const OVER = 40;
/** How often the app looks how far the record is, in milliseconds. */
const LOOK = 2000;

type Phase = 'ready' | 'running' | 'check' | 'lost' | 'measuring' | 'saved';

export function Side({ id }: { id: string }) {
  const vinyl = useDocs<PackVinylTrack>('vinyl');
  const verdicts = useDocs<TrackVerdicts>('verdict');
  const [phase, setPhase] = useState<Phase>('ready');
  const [startMs, setStartMs] = useState<number | null>(null);
  const [found, setFound] = useState<Stretch[]>([]);
  const [count, setCount] = useState(0);
  const ear = useAlong();
  const elapsed = useElapsed(startMs, phase === 'running');
  useAwake(phase === 'running');

  const songs = vinyl && sidesOf(vinyl.map((doc) => doc.data)).find((side) => isSide(side[0]!, id));

  const end = () => {
    const listening = ear.current;
    if (!listening || !songs) return;
    listening.stop();
    const cut = listening.songs(songs.length);
    setFound(cut?.songs ?? []);
    setPhase(cut ? 'check' : 'lost');
  };

  useEffect(() => {
    if (phase !== 'running') return;
    const look = window.setInterval(() => {
      if (ear.current && elapsedOf(startMs) > OVER && ear.current.quietFor >= OVER) end();
    }, LOOK);
    return () => window.clearInterval(look);
  }, [phase, songs?.length]);

  if (!vinyl || !verdicts) return <main class="page" data-testid="loading" />;
  if (!songs) {
    return (
      <main class="page" data-testid="side-missing">
        <p>This side is not in your list on this device.</p>
        <a class="button" href={href('listen')}>
          Back to the Listening lab
        </a>
      </main>
    );
  }

  const { record, side, recordTitle } = songs[0]!;
  const done = new Map(verdicts.map((doc) => [doc.id, doc.data]));
  const isJudged = (song: PackVinylTrack) =>
    song.label !== 'unheard' ||
    !!done.get(vinylKey(song))?.listenings.some((l) => l.final !== null);
  const fresh = songs.filter((song) => !isJudged(song));

  const begin = async () => {
    if (!(await startMic())) return;
    await savePrefs({ micOk: true });
    ear.current?.stop();
    ear.current = new Along({ clips: prefs.value.keepClips, all: true });
    setStartMs(performance.now());
    setPhase('running');
  };

  const keep = async () => {
    setPhase('measuring');
    for (const [i, song] of songs.entries()) {
      setCount(i + 1);
      // The page draws itself between two songs.
      await new Promise((drawn) => setTimeout(drawn, 20));
      const heard = ear.current?.heard(found[i]);
      if (!heard) continue;
      const key = vinylKey(song);
      const stored = (await store.getDoc<TrackVerdicts>('verdict', key)) ?? trackFrom(song);
      const kept = {
        ...stored,
        listenings: [...stored.listenings, { ...emptyListening(now().getTime()), heard }],
      };
      await putDoc<TrackVerdicts>('verdict', key, kept);
      const clip = ear.current?.clip(found[i]);
      if (clip) await keepClip(clip, kept);
    }
    setPhase('saved');
  };

  return (
    <main class="page airy" data-testid="listen-side" data-phase={phase}>
      <PageTop
        title={`Record ${record}, side ${side}`}
        label="A whole side"
        tone="rust"
        above="listen"
      />
      {recordTitle && <p class="muted small">{recordTitle}</p>}

      {(phase === 'ready' || phase === 'lost') && (
        <section class="card" data-testid="side-ready">
          {phase === 'lost' && (
            <p class="note-box bad" data-testid="side-lost">
              The app could not tell the songs apart. It was looking for{' '}
              {plural(songs.length, 'song')} with a second or two of quiet between them. Perhaps two
              of them run into each other, or the room was too loud. Nothing was kept.
            </p>
          )}
          {fresh.length > 0 && (
            <p class="note-box" data-testid="side-fresh">
              You have not judged{' '}
              {fresh.length === songs.length ? 'any song' : plural(fresh.length, 'song')} of this
              side yet: {fresh.map((song) => song.title).join(', ')}. If you hear{' '}
              {fresh.length === 1 ? 'it' : 'them'} in the background now, your first impression is
              gone. Judge {fresh.length === 1 ? 'it' : 'them'} first, one at a time.
            </p>
          )}
          <p>
            Press the button and put the needle down. The app listens to the whole side, finds the{' '}
            {plural(songs.length, 'song')} on it and measures each. You need not stay: it stops by
            itself once the side is over. Keep the room as quiet as you can.
          </p>
          <button
            type="button"
            class={fresh.length > 0 ? 'big' : 'primary big'}
            disabled={micState.value === 'asking'}
            onClick={() => void begin()}
            data-testid="side-start"
          >
            {fresh.length > 0 ? 'Listen all the same' : 'Listen to this side'}
          </button>
          {['denied', 'unavailable', 'error'].includes(micState.value) && (
            <p class="note-box bad">{MIC_TEXT[micState.value]}</p>
          )}
        </section>
      )}

      {phase === 'running' && (
        <section
          class="card"
          data-testid="side-running"
          data-seconds={ear.current?.seconds.toFixed(1)}
        >
          <p class="center" style={{ margin: 0 }}>
            <strong style={{ fontSize: rem(1.6) }}>{clockText(elapsed)}</strong>
          </p>
          <LevelBar />
          <p class="small muted center" data-testid="along-state">
            {ear.current?.isFaint ? FAINT_WORDS : 'The app is listening.'}
          </p>
          <div class="row">
            <button type="button" class="primary" onClick={end} data-testid="side-ended">
              The side is over
            </button>
          </div>
        </section>
      )}

      {phase === 'check' && (
        <section class="card" data-testid="side-check">
          <h2>Do these lengths look right?</h2>
          <p class="small muted">
            Compare them with the label or the sleeve. If they fit, the app has cut the side in the
            right places.
          </p>
          <SongTable songs={songs} found={found} />
          <div class="row">
            <button
              type="button"
              class="primary"
              onClick={() => void keep()}
              data-testid="side-keep"
            >
              They fit: measure the songs
            </button>
            <button
              type="button"
              class="quiet"
              onClick={() => setPhase('ready')}
              data-testid="side-drop"
            >
              Throw this away
            </button>
          </div>
        </section>
      )}

      {phase === 'measuring' && (
        <section class="card" aria-live="polite">
          <p data-testid="side-measuring">
            Measuring song {count} of {songs.length}.
          </p>
        </section>
      )}

      {phase === 'saved' && (
        <section class="card" data-testid="side-saved">
          <h2>{plural(songs.length, 'song')} measured</h2>
          <SongTable songs={songs} found={found} isLinked />
          <div class="row">
            <a class="button primary" href={href('listen')}>
              Back to the list
            </a>
            <a class="button" href={href('taste')}>
              What your likes have in common
            </a>
          </div>
        </section>
      )}
    </main>
  );
}

const isSide = (song: PackVinylTrack, id: string) => `${song.record}${song.side}` === id;
const elapsedOf = (startMs: number | null) =>
  startMs === null ? 0 : (performance.now() - startMs) / 1000;

function SongTable(props: { songs: PackVinylTrack[]; found: Stretch[]; isLinked?: boolean }) {
  return (
    <table class="numbers">
      <thead>
        <tr>
          <th scope="col">Song</th>
          <th scope="col">Began at</th>
          <th scope="col">Length</th>
        </tr>
      </thead>
      <tbody>
        {props.songs.map((song, i) => {
          const at = props.found[i];
          return (
            <tr data-testid="side-song">
              <td>
                {props.isLinked ? (
                  <a href={href(`listen/${vinylKey(song)}`)}>{song.title}</a>
                ) : (
                  song.title
                )}
              </td>
              <td>{at ? clockText(at.from) : ''}</td>
              <td>{at ? clockText(at.to - at.from) : ''}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
