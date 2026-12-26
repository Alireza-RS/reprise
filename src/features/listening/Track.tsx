// One song, from the moment it starts to the final verdict. The app keeps time
// and keeps the answers. Where it has been asked to, it listens along, and it
// says what it heard once the verdict is given.

import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { clockText } from '../../app/format';
import { useElapsed } from '../../app/hooks';
import { listenToKeys, momentOf } from '../../app/host';
import { href } from '../../app/router';
import { now, prefs, putDoc, store } from '../../app/state';
import { micState } from '../../audio/mic';
import { tapTempo, type TapReading } from '../../engine/listen/tempo';
import {
  emptyListening,
  GUT_SECONDS,
  verdictOf,
  type Listening,
  type TrackVerdicts,
} from '../../engine/listen/verdicts';
import { searchAt, SERVICES } from '../../engine/listen/services';
import { leastNoted, type Tip } from '../../engine/next/tips';
import type { PackVinylTrack } from '../../engine/songs/library';
import { notes } from '../../input/hub';
import { PageTop } from '../../ui/PageTop';
import { rem } from '../../ui/rem';
import { TIP } from '../next/known';
import { CATCH, expectedSays } from '../next/words';
import { Along, useAlong } from './along';
import { EarCard, GutCard, RestingNoteCard, ServiceCard, SURENESS, TempoCard } from './cards';
import { keepClip } from './clips';
import { FileCard } from './FileCard';
import { HeardCard } from './heard';
import { FAINT_WORDS, ListenAlong } from './ListenAlong';
import { place, trackFrom } from './places';

type Phase = 'ready' | 'running' | 'final' | 'saved';

export function Track(props: { trackKey: string; title: string; artist: string; album: string }) {
  const [info, setInfo] = useState<TrackVerdicts | null | undefined>(undefined);
  /** Whether the list came with a verdict on this song. */
  const [isMarked, setIsMarked] = useState(false);
  /** The song as it was put forward on "What to hear next", and what is worth an ear in it. */
  const [tip, setTip] = useState<{ tip: Tip; catches: string } | null>(null);
  const [phase, setPhase] = useState<Phase>('ready');
  const [startMs, setStartMs] = useState<number | null>(null);
  const [l, setL] = useState<Listening>(() => emptyListening(0));
  const taps = useRef<number[]>([]);
  const [tapCount, setTapCount] = useState(0);
  const [tempo, setTempo] = useState<TapReading | null>(null);
  const ear = useAlong();
  const elapsed = useElapsed(startMs, phase === 'running');
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  // Find the track: an earlier listening, the record list, or the title typed in.
  useEffect(() => {
    let live = true;
    void (async () => {
      const earlier = await store.getDoc<TrackVerdicts>('verdict', props.trackKey);
      const vinyl = await store.getDoc<PackVinylTrack>('vinyl', props.trackKey);
      const put = await store.getDoc<Tip>(TIP, props.trackKey);
      const all = put ? await store.listDocs<TrackVerdicts>('verdict') : [];
      if (!live) return;
      if (put) setTip({ tip: put, catches: CATCH[leastNoted(all.map(({ data }) => data)).what] });
      setIsMarked(vinyl?.label === 'liked' || vinyl?.label === 'not_liked');
      setInfo(
        earlier ??
          (vinyl
            ? trackFrom(vinyl)
            : props.title
              ? {
                  key: props.trackKey,
                  title: props.title,
                  artist: props.artist,
                  source: 'other',
                  ...(props.album ? { album: props.album } : {}),
                  listenings: [],
                }
              : null),
      );
    })();
    return () => {
      live = false;
    };
  }, [props.trackKey]);

  const patch = (change: Partial<Listening>) => setL((old) => ({ ...old, ...change }));
  const seconds = () => (startMs === null ? 0 : (performance.now() - startMs) / 1000);

  const tap = (t: number) => {
    if (phaseRef.current !== 'running') return;
    taps.current.push(t);
    const reading = tapTempo(taps.current);
    setTapCount(taps.current.length);
    setTempo(reading);
    if (reading)
      patch({ tempo: { bpm: reading.bpm, gaps: reading.gaps, wobbleMs: reading.wobbleMs } });
  };
  const countAgain = () => {
    taps.current = [];
    setTapCount(0);
    setTempo(null);
  };

  // The space bar taps the beat; a key on the keyboard (screen, computer or cable) sets the resting note.
  useLayoutEffect(() => {
    const stopKeys = listenToKeys((event) => {
      // A button that has the focus answers the space bar itself.
      const target = event.composedPath()[0];
      const onButton = !!target && 'tagName' in target && target.tagName === 'BUTTON';
      if (event.key !== ' ' || event.repeat || onButton) return;
      event.preventDefault();
      tap(momentOf(event));
    });
    const unsubscribe = notes.subscribe((event) => {
      if (event.source === 'mic' || phaseRef.current === 'ready' || phaseRef.current === 'saved')
        return;
      const pc = ((Math.round(event.midi) % 12) + 12) % 12;
      patch({ tonic: { pc, cents: 0, hz: 0, by: 'key' } });
    });
    return () => {
      stopKeys();
      unsubscribe();
    };
  }, []);

  const start = () => {
    countAgain();
    setL(emptyListening(now().getTime()));
    setStartMs(performance.now());
    setPhase('running');
    ear.current?.stop();
    ear.current =
      prefs.value.listenAlong && (micState.value === 'on' || micState.value === 'asking')
        ? new Along({ clips: prefs.value.keepClips })
        : null;
  };

  const ended = () => {
    setPhase('final');
    ear.current?.stop();
    const heard = ear.current?.heard();
    if (heard) patch({ heard });
  };

  const save = async (finished: Listening) => {
    if (!info) return;
    const stored = (await store.getDoc<TrackVerdicts>('verdict', info.key)) ?? {
      ...info,
      listenings: [],
    };
    const kept = { ...stored, listenings: [...stored.listenings, finished] };
    await putDoc<TrackVerdicts>('verdict', info.key, kept);
    const clip = finished.heard?.opening && ear.current?.clip();
    if (clip) await keepClip(clip, kept);
    setInfo(kept);
    setPhase('saved');
  };

  // A short buzz on a phone when the fifteen-second question appears.
  const gutAsked = phase === 'running' && elapsed >= GUT_SECONDS;
  useEffect(() => {
    if (gutAsked && l.gut === null) navigator.vibrate?.(200);
  }, [gutAsked]);

  if (info === undefined) return <main class="page" data-testid="loading" />;
  if (info === null) {
    return (
      <main class="page" data-testid="listen-missing">
        <p>This song is not in your list on this device.</p>
        <a class="button" href={href('listen')}>
          Back to the Listening lab
        </a>
      </main>
    );
  }

  const earlier = verdictOf(info);
  const gutDue = gutAsked && (l.gut === null || l.sureness === null);
  const active = phase === 'running' || phase === 'final';
  const last = info.listenings.at(-1);
  /** The app's numbers wait for a verdict, so that they cannot lean on it. */
  const isJudged = isMarked || info.listenings.some((one) => one.final !== null);
  const heardBefore = info.listenings.findLast((one) => one.heard)?.heard;

  return (
    <main class="page airy" data-testid="listen-track" data-phase={phase}>
      <PageTop
        title={info.title}
        label="A song to judge"
        tone="rust"
        above={tip ? 'recommend' : 'listen'}
      />
      <p class="muted small">
        {[
          info.artist,
          info.record
            ? place({ record: info.record, side: info.side ?? '', track: info.track ?? 0 })
            : (info.album ?? ''),
        ]
          .filter(Boolean)
          .join('. ')}
      </p>

      {phase === 'ready' && (
        <>
          <section class="card" data-testid="listen-ready">
            {earlier && (
              <p class="note-box" data-testid="heard-before">
                You have judged this song here already, and that first verdict stands. Listening
                again can still add its tempo and key.
              </p>
            )}
            <p>
              Start the record, or find the song and start it there. Press the button at the moment
              it begins, then just listen. The first question comes at 15 seconds.
            </p>
            {tip && <p>One thing to listen for this time: {tip.catches}.</p>}
            <p>
              <a
                class="button"
                href={searchAt(prefs.value.service, info.title, info.artist)}
                target="_blank"
                rel="noreferrer"
                data-testid="find-song"
              >
                Find it on {SERVICES[prefs.value.service].name}
              </a>
            </p>
            <button type="button" class="primary big" onClick={start} data-testid="listen-start">
              The song has begun
            </button>
            <ListenAlong />
          </section>
          {heardBefore && isJudged && <HeardCard heard={heardBefore} />}
          <FileCard info={info} isJudged={isJudged} onMeasured={setInfo} />
        </>
      )}

      {phase === 'running' && (
        // The clock and the fifteen-second question stay in view however far down the page the tools are.
        <div class="sticky-head">
          <p
            class="center"
            data-testid="listen-clock"
            data-seconds={elapsed.toFixed(1)}
            style={{ margin: 0 }}
          >
            <strong style={{ fontSize: rem(1.6) }}>{clockText(elapsed)}</strong>{' '}
            <span class="small muted">
              {l.gut === null && elapsed < GUT_SECONDS
                ? `Gut verdict in ${Math.ceil(GUT_SECONDS - elapsed)} s.`
                : 'since the song began'}
            </span>
          </p>
          {ear.current && (
            <p
              class="small muted center"
              data-testid="along-state"
              data-seconds={ear.current.seconds.toFixed(1)}
              style={{ margin: 0 }}
            >
              {ear.current.seconds === 0
                ? 'The app is waiting for the microphone.'
                : ear.current.isFaint
                  ? FAINT_WORDS
                  : 'The app is listening along.'}
            </p>
          )}
          {gutDue && <GutCard l={l} patch={patch} seconds={seconds} />}
        </div>
      )}
      {active && l.gut !== null && l.sureness !== null && (
        <p class="pill" data-testid="gut-given">
          At {Math.round(l.gutAtSeconds ?? 0)} seconds: {l.gut === 'like' ? 'like' : 'not for me'},{' '}
          {SURENESS[l.sureness - 1]}.
        </p>
      )}

      {phase === 'running' && (
        <>
          <TempoCard
            tempo={tempo}
            taps={tapCount}
            onTap={(event) => tap(momentOf(event))}
            onAgain={() => {
              countAgain();
              patch({ tempo: null });
            }}
          />
          <EarCard l={l} patch={patch} seconds={seconds} />
        </>
      )}

      {active && (
        <>
          <RestingNoteCard
            l={l}
            patch={patch}
            onHum={(isHumming) => {
              if (ear.current) ear.current.isPaused = isHumming;
            }}
          />
          <ServiceCard l={l} patch={patch} />
        </>
      )}

      {phase === 'running' && (
        <div class="row">
          <button type="button" class="primary" onClick={ended} data-testid="song-ended">
            The song has ended
          </button>
        </div>
      )}

      {phase === 'final' && (
        <section class="card" data-testid="final-prompt">
          <h2>Now that you have heard all of it</h2>
          <div class="row">
            <button
              type="button"
              class="primary"
              onClick={() => void save({ ...l, final: 'liked', finalAtSeconds: seconds() })}
              data-testid="final-liked"
            >
              Liked
            </button>
            <button
              type="button"
              class="primary"
              onClick={() => void save({ ...l, final: 'not_liked', finalAtSeconds: seconds() })}
              data-testid="final-not"
            >
              Not liked
            </button>
            <button
              type="button"
              class="quiet"
              onClick={() => void save({ ...l, finalAtSeconds: seconds() })}
              data-testid="final-skip"
            >
              Keep what I noted, with no verdict
            </button>
          </div>
        </section>
      )}

      {phase === 'saved' && last && (
        <>
          <section class="card" data-testid="listen-saved">
            <h2>Kept</h2>
            <p>
              {last.gut !== null && last.final !== null
                ? `At 15 seconds you said “${last.gut === 'like' ? 'like' : 'not for me'}”; at the end, “${last.final === 'liked' ? 'liked' : 'not liked'}”. ${(last.gut === 'like') === (last.final === 'liked') ? 'The opening told you.' : 'The song changed your mind.'}`
                : last.final !== null
                  ? 'The final verdict is kept. There was no fifteen-second verdict this time, so this listening does not count towards the opening test.'
                  : 'Your notes are kept, with no verdict.'}
            </p>
            {tip && last.final !== null && (
              <p data-testid="tip-expected">{expectedSays(tip.tip, last.final === 'liked')}</p>
            )}
            <div class="row">
              <a
                class="button primary"
                href={href(tip ? 'recommend' : 'listen')}
                data-testid="listen-back"
              >
                {tip ? 'Back to what to hear next' : 'Back to the list'}
              </a>
              <a class="button" href={href('taste')}>
                What your likes have in common
              </a>
            </div>
          </section>
          {last.heard ? (
            <HeardCard heard={last.heard} yours={last} />
          ) : (
            ear.current && (
              <p class="note-box" data-testid="heard-nothing">
                The app listened along and heard too little to measure. {FAINT_WORDS}
              </p>
            )
          )}
        </>
      )}
    </main>
  );
}
