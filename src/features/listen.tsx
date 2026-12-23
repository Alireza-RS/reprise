// The Listening lab: play any record or track on another device, tap its
// tempo, find its resting note, and give a verdict fifteen seconds in and
// again at the end. The app keeps time and keeps the answers. It makes no
// prediction of its own.

import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { clockText, plural, saveTextFile } from '../app/format';
import { useDocs, useElapsed } from '../app/hooks';
import { HOST, listenToKeys, momentOf } from '../app/host';
import { go, href } from '../app/router';
import { now, putDoc, store, today } from '../app/state';
import { playChord } from '../audio/engine';
import { micState, onMicFrame, setNoteEvents, startMic } from '../audio/mic';
import type { PitchFrame } from '../engine/input/pitchtracker';
import { paceWord, tapTempo, tempoRelation, type TapReading } from '../engine/listen/tempo';
import { homeName, keyLabel, keyRelation, parseKey, steadyPitch } from '../engine/listen/tonic';
import {
  GUT_SECONDS,
  INSTRUMENTS,
  emptyListening,
  summarise,
  verdictOf,
  verdictsCsv,
  type Listening,
  type TrackVerdicts,
} from '../engine/listen/verdicts';
import { songSlug, vinylKey, type PackVinylTrack } from '../engine/songs/library';
import { notes } from '../input/hub';
import { registerScreen } from '../screens/registry';
import { Keyboard } from '../ui/Keyboard';
import { Title } from '../ui/Title';
import { rem } from '../ui/rem';

const SURENESS = ['a coin toss', 'leaning', 'fairly sure', 'sure', 'certain'] as const;

function place(v: Pick<PackVinylTrack, 'record' | 'side' | 'track'>): string {
  return `record ${v.record}, side ${v.side}, track ${v.track}`;
}

function byPlace(a: PackVinylTrack, b: PackVinylTrack): number {
  return a.record - b.record || a.side.localeCompare(b.side) || a.track - b.track;
}

/** The list of songs to judge, the verdicts so far, and the way to take them out of the app. */
function ListenIndex() {
  const vinyl = useDocs<PackVinylTrack>('vinyl');
  const verdicts = useDocs<TrackVerdicts>('verdict');
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [savedAs, setSavedAs] = useState('');
  if (!vinyl || !verdicts) return <main class="page" data-testid="loading" />;

  const done = new Map(verdicts.map((v) => [v.id, v.data]));
  const tracks = vinyl.map((v) => v.data).sort(byPlace);
  const judged = (key: string) => (done.get(key) ? verdictOf(done.get(key)!) : null);
  const waiting = tracks.filter((t) => t.label === 'unheard' && !judged(vinylKey(t)));
  const heardBefore = tracks.filter((t) => t.label !== 'unheard' && !done.has(vinylKey(t)));
  const all = verdicts.map((v) => v.data);
  const withListening = all.filter((t) => t.listenings.length > 0);
  const sum = summarise(all);

  const startOther = () => {
    const name = title.trim();
    if (!name) return;
    go(
      `listen/x-${songSlug(`${name} ${artist}`)}/${encodeURIComponent(name)}/${encodeURIComponent(artist.trim())}`,
    );
  };

  const row = (t: PackVinylTrack) => (
    <li>
      <a class="tile" href={href(`listen/${vinylKey(t)}`)} data-testid={`track-${vinylKey(t)}`}>
        <strong>{t.title}</strong>
        <span class="small muted">
          {t.artist}. {place(t)}
          {t.recordTitle ? ` (${t.recordTitle})` : ''}.
        </span>
      </a>
    </li>
  );

  return (
    <main class="page" data-testid="listen">
      <div class="topbar">
        <a class="back" href={href('roadmap')} aria-label="Back">
          ←
        </a>
        <Title text="Listening lab" />
      </div>
      <p>
        Put a record on, or a track on another device, and press Start as the song begins. Fifteen
        seconds in, the app asks for your gut verdict; at the end it asks again. In between you can
        tap the beat to get the tempo and hum the note the song rests on to get its key. The app
        keeps your answers. It does not listen to the record and it predicts nothing here.
      </p>

      <section class="card" data-testid="verdict-summary">
        <h2>Your verdicts so far</h2>
        {sum.judged === 0 ? (
          <p data-testid="no-verdicts">
            None yet. A song counts once it has both verdicts: the one at fifteen seconds and the
            one at the end.
          </p>
        ) : (
          <>
            <p data-testid="summary-counts">
              {plural(sum.judged, 'song')} judged, {sum.liked} liked. Your fifteen-second verdict
              matched your final one for {sum.gutMatched} of {sum.judged}.
            </p>
            <p class="small muted" data-testid="summary-sure">
              When you were sure or certain: {sum.sure.matched} of {sum.sure.of}. When you were less
              sure: {sum.unsure.matched} of {sum.unsure.of}.
              {sum.judged < 20
                ? ' These are counts, not rates: with so few songs a percentage would claim more than the numbers can carry.'
                : ''}
            </p>
          </>
        )}
        {withListening.length > 0 && (
          <div class="row">
            <button
              type="button"
              data-testid="export-verdicts"
              onClick={() =>
                void saveTextFile(
                  `reprise-verdicts-${today()}.csv`,
                  verdictsCsv(all),
                  'text/csv',
                ).then(setSavedAs)
              }
            >
              Save the verdicts as a spreadsheet file
            </button>
            {savedAs && <span class="small muted">Saved as {savedAs}.</span>}
          </div>
        )}
      </section>

      <section>
        <h2>Not heard yet</h2>
        {tracks.length === 0 ? (
          <p class="note-box" data-testid="no-vinyl">
            Your record list is not on this device. It comes from your private file: open{' '}
            <a href={href('songs')}>Songs</a> and choose “Add my songs”. Until then, any song can be
            judged with the box below.
          </p>
        ) : waiting.length === 0 ? (
          <p data-testid="none-waiting">Every song marked as unheard in your list has a verdict.</p>
        ) : (
          <ul
            style={{ listStyle: 'none', padding: 0, margin: 0 }}
            class="stack"
            data-testid="waiting-list"
          >
            {waiting.map(row)}
          </ul>
        )}
      </section>

      {withListening.length > 0 && (
        <section>
          <h2>Listened to here</h2>
          <ul
            style={{ listStyle: 'none', padding: 0, margin: 0 }}
            class="stack"
            data-testid="judged-list"
          >
            {withListening.map((t) => {
              const v = verdictOf(t);
              const last = t.listenings[t.listenings.length - 1]!;
              return (
                <li>
                  <a class="tile" href={href(`listen/${t.key}`)} data-testid={`judged-${t.key}`}>
                    <strong>{t.title}</strong>
                    <span class="small muted">
                      {t.artist ? `${t.artist}. ` : ''}
                      {v
                        ? `At 15 seconds: ${v.gut === 'like' ? 'like' : 'not for me'} (${SURENESS[(v.sureness ?? 1) - 1]}). At the end: ${v.final === 'liked' ? 'liked' : 'not liked'}.`
                        : 'No complete verdict yet.'}
                      {last.tempo ? ` About ${Math.round(last.tempo.bpm)} beats a minute.` : ''}
                      {last.tonic && last.mode && last.mode !== 'unsure'
                        ? ` ${keyLabel(last.tonic.pc, last.mode)} by ear.`
                        : ''}
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section class="card">
        <h2>Another song</h2>
        <p class="small muted">Any record or streaming track. Only the title is needed.</p>
        <div class="row">
          <input
            type="text"
            placeholder="Title"
            value={title}
            onInput={(e) => setTitle((e.target as HTMLInputElement).value)}
            data-testid="other-title"
            aria-label="Title"
          />
          <input
            type="text"
            placeholder="Artist (optional)"
            value={artist}
            onInput={(e) => setArtist((e.target as HTMLInputElement).value)}
            data-testid="other-artist"
            aria-label="Artist"
          />
          <button
            type="button"
            class="primary"
            disabled={!title.trim()}
            onClick={startOther}
            data-testid="other-start"
          >
            Listen to this one
          </button>
        </div>
      </section>

      {heardBefore.length > 0 && (
        <details>
          <summary>
            Songs from your list that you have already judged on paper ({heardBefore.length})
          </summary>
          <p class="small muted">
            Their marks came with your file. Listening again here adds the tempo and the key; it
            does not change the mark.
          </p>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }} class="stack">
            {heardBefore.map(row)}
          </ul>
        </details>
      )}
    </main>
  );
}

/** One song, from the moment it starts to the final verdict. */
function ListenTrack(props: { trackKey: string; title?: string; artist?: string }) {
  const [info, setInfo] = useState<TrackVerdicts | null | undefined>(undefined);
  const [phase, setPhase] = useState<'ready' | 'running' | 'final' | 'saved'>('ready');
  const [startMs, setStartMs] = useState<number | null>(null);
  const [l, setL] = useState<Listening>(() => emptyListening(0));
  const taps = useRef<number[]>([]);
  const [tapCount, setTapCount] = useState(0);
  const [tempo, setTempo] = useState<TapReading | null>(null);
  const [hum, setHum] = useState<'idle' | 'listening' | 'failed'>('idle');
  const elapsed = useElapsed(startMs, phase === 'running');
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  // Find the track: an earlier listening, the record list, or the title typed in.
  useEffect(() => {
    let live = true;
    void (async () => {
      const earlier = await store.getDoc<TrackVerdicts>('verdict', props.trackKey);
      const vinyl = await store.getDoc<PackVinylTrack>('vinyl', props.trackKey);
      if (!live) return;
      if (earlier) setInfo(earlier);
      else if (vinyl)
        setInfo({
          key: props.trackKey,
          title: vinyl.title,
          artist: vinyl.artist,
          source: 'vinyl',
          record: vinyl.record,
          side: vinyl.side,
          track: vinyl.track,
          listenings: [],
        });
      else if (props.title)
        setInfo({
          key: props.trackKey,
          title: props.title,
          artist: props.artist ?? '',
          source: 'other',
          listenings: [],
        });
      else setInfo(null);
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
    taps.current = [];
    setTapCount(0);
    setTempo(null);
    setL(emptyListening(now().getTime()));
    setStartMs(performance.now());
    setPhase('running');
  };

  const listenForHum = async () => {
    setHum('listening');
    if (!(await startMic())) {
      setHum('failed');
      return;
    }
    // Raw pitch readings are wanted here, not notes: a hum must not count as a key press.
    setNoteEvents(false);
    const frames: PitchFrame[] = [];
    let finished = false;
    const finish = (reading: ReturnType<typeof steadyPitch>) => {
      if (finished) return;
      finished = true;
      stop();
      window.clearTimeout(giveUp);
      setNoteEvents(true);
      if (reading)
        patch({ tonic: { pc: reading.pc, cents: reading.cents, hz: reading.hz, by: 'hum' } });
      setHum(reading ? 'idle' : 'failed');
    };
    const stop = onMicFrame((frame) => {
      frames.push(frame);
      if (frames.length % 20 !== 0) return;
      // A full second of one steady pitch is taken as the answer.
      const reading = steadyPitch(frames, { minMs: 1000 });
      if (reading) finish(reading);
    });
    // After eight seconds, settle for the best shorter stretch, or say that nothing was heard.
    const giveUp = window.setTimeout(() => finish(steadyPitch(frames)), 8000);
  };

  const save = async (finished: Listening) => {
    if (!info) return;
    const stored = (await store.getDoc<TrackVerdicts>('verdict', info.key)) ?? {
      ...info,
      listenings: [],
    };
    await putDoc<TrackVerdicts>('verdict', info.key, {
      ...stored,
      listenings: [...stored.listenings, finished],
    });
    setInfo({ ...stored, listenings: [...stored.listenings, finished] });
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
  const gutDue =
    phase === 'running' && elapsed >= GUT_SECONDS && (l.gut === null || l.sureness === null);
  const keyByEar =
    l.tonic && l.mode && l.mode !== 'unsure' ? { pc: l.tonic.pc, mode: l.mode } : null;
  const serviceKey = l.service?.key ? parseKey(l.service.key) : null;
  const root = l.tonic ? 48 + l.tonic.pc : 48;
  const active = phase === 'running' || phase === 'final';

  return (
    <main class="page" data-testid="listen-track" data-phase={phase}>
      <div class="topbar">
        <a class="back" href={href('listen')} aria-label="Back to the Listening lab">
          ←
        </a>
        <Title text={info.title} />
      </div>
      <p class="muted small">
        {info.artist}
        {info.record
          ? `${info.artist ? '. ' : ''}${place({ record: info.record, side: info.side ?? '', track: info.track ?? 0 })}`
          : ''}
      </p>

      {phase === 'ready' && (
        <section class="card" data-testid="listen-ready">
          {earlier && (
            <p class="note-box" data-testid="heard-before">
              You have judged this song here already, and that first verdict stands. Listening again
              can still add its tempo and key.
            </p>
          )}
          <p>
            Start the record. Press the button at the moment the song begins, then just listen. The
            first question comes at 15 seconds.
          </p>
          <button type="button" class="primary big" onClick={start} data-testid="listen-start">
            The song has begun
          </button>
        </section>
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
          {gutDue && (
            <section class="card" data-testid="gut-prompt" role="alert" style={{ marginBottom: 0 }}>
              <h2>Fifteen seconds. Your gut verdict?</h2>
              <div class="row">
                <button
                  type="button"
                  class={l.gut === 'like' ? 'primary' : ''}
                  onClick={() => patch({ gut: 'like', gutAtSeconds: l.gutAtSeconds ?? seconds() })}
                  data-testid="gut-like"
                >
                  Like
                </button>
                <button
                  type="button"
                  class={l.gut === 'not' ? 'primary' : ''}
                  onClick={() => patch({ gut: 'not', gutAtSeconds: l.gutAtSeconds ?? seconds() })}
                  data-testid="gut-not"
                >
                  Not for me
                </button>
              </div>
              {l.gut !== null && (
                <>
                  <p>How sure are you?</p>
                  <div class="row">
                    {SURENESS.map((word, i) => (
                      <button
                        type="button"
                        onClick={() => patch({ sureness: i + 1 })}
                        data-testid={`sure-${i + 1}`}
                      >
                        {i + 1}
                        <span class="small muted"> {word}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </section>
          )}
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
          <section class="card" data-testid="tempo-card">
            <div class="row spread">
              <h2>Tempo</h2>
              <a class="small" href={href('why/beat')}>
                Why?
              </a>
            </div>
            <p class="small muted">
              Tap along with the beat, here or with the space bar. Four taps give a first number;
              keep going and it settles.
            </p>
            <div class="center">
              <button
                type="button"
                class="tap-pad"
                data-testid="tap-pad"
                onPointerDown={(e) => {
                  e.preventDefault();
                  tap(momentOf(e));
                }}
              >
                Tap
              </button>
            </div>
            <p data-testid="tap-count" data-taps={tapCount}>
              {tempo ? (
                <>
                  <strong data-testid="tempo-bpm" data-bpm={tempo.bpm.toFixed(1)}>
                    {Math.round(tempo.bpm)} beats a minute
                  </strong>
                  : {paceWord(tempo.bpm)}. One beat lasts {(tempo.gapMs / 1000).toFixed(2)} seconds.
                </>
              ) : tapCount === 0 ? (
                'No taps yet.'
              ) : (
                `${plural(tapCount, 'tap')}. Keep going.`
              )}
            </p>
            {tempo && (
              <>
                <p class="small" data-testid="tempo-others">
                  It could as fairly be counted as{' '}
                  <span data-testid="tempo-half">{Math.round(tempo.bpm / 2)}</span> or{' '}
                  <span data-testid="tempo-double">{Math.round(tempo.bpm * 2)}</span>. Nothing in
                  the sound marks which pulse is the beat: a tap on every second beat, or two taps
                  to a beat, fit the song just as well.
                </p>
                <p class="small muted" data-testid="tempo-steady">
                  {tempo.steady
                    ? `Your taps were even: within about ${Math.max(1, Math.round(tempo.wobbleMs))} ms of each other.`
                    : `Your taps were uneven (about ${Math.round(tempo.wobbleMs)} ms apart from each other), so treat the number as rough. A few more taps will steady it.`}
                </p>
                <button
                  type="button"
                  class="quiet small"
                  data-testid="tempo-reset"
                  onClick={() => {
                    taps.current = [];
                    setTapCount(0);
                    setTempo(null);
                    patch({ tempo: null });
                  }}
                >
                  Count again
                </button>
              </>
            )}
          </section>

          <section class="card" data-testid="ear-card">
            <h2>What your ear catches</h2>
            <div class="row">
              {l.voiceAtSeconds === null ? (
                <button
                  type="button"
                  onClick={() => patch({ voiceAtSeconds: seconds() })}
                  data-testid="voice-in"
                >
                  The voice comes in now
                </button>
              ) : (
                <span class="pill" data-testid="voice-at">
                  The voice came in at {clockText(l.voiceAtSeconds)}
                  <button
                    type="button"
                    class="quiet small"
                    onClick={() => patch({ voiceAtSeconds: null })}
                  >
                    undo
                  </button>
                </span>
              )}
            </div>
            <p class="small muted">Which of these can you hear? Tick any; leave the rest.</p>
            <div class="row">
              {INSTRUMENTS.map((name) => {
                const on = l.instruments.includes(name);
                return (
                  <button
                    type="button"
                    class={on ? 'primary' : ''}
                    aria-pressed={on}
                    data-testid={`inst-${name.replace(/\s+/g, '-')}`}
                    onClick={() =>
                      patch({
                        instruments: on
                          ? l.instruments.filter((n) => n !== name)
                          : [...l.instruments, name],
                      })
                    }
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          </section>
        </>
      )}

      {active && (
        <section class="card" data-testid="tonic-card">
          <div class="row spread">
            <h2>The resting note</h2>
            <a class="small" href={href('why/key')}>
              Why?
            </a>
          </div>
          <p class="small muted">
            Most songs come to rest on one note, and most end on it. As the song ends, hum that
            note. Stop the record first, or the microphone will hear the record instead of you.
          </p>
          <div class="row">
            <button
              type="button"
              onClick={() => void listenForHum()}
              disabled={hum === 'listening'}
              data-testid="hum-start"
            >
              {hum === 'listening' ? 'Listening: hum one steady note…' : 'Listen to my hum'}
            </button>
            {micState.value === 'denied' && (
              <span class="pill bad">
                The microphone is not allowed {HOST === 'obsidian' ? 'here' : 'in this browser'}.
              </span>
            )}
          </div>
          {hum === 'failed' && (
            <p class="note-box bad" data-testid="hum-failed">
              No steady note was heard. Hum a little louder and hold it for a full second, or find
              the note on the keys below.
            </p>
          )}
          <p class="small muted">
            Or find it by trying keys. The last key you press is taken as the resting note.
          </p>
          <Keyboard
            low={60}
            high={71}
            labels
            marked={l.tonic ? [60 + l.tonic.pc] : []}
            hints={false}
            computerKeys={false}
          />
          {l.tonic && (
            <p data-testid="tonic" data-pc={l.tonic.pc} data-by={l.tonic.by}>
              Resting note:{' '}
              <strong>{homeName(l.tonic.pc, l.mode === 'minor' ? 'minor' : 'major')}</strong>
              {l.tonic.by === 'hum'
                ? ` (you hummed it ${Math.abs(l.tonic.cents) < 10 ? 'in tune' : `${Math.abs(Math.round(l.tonic.cents))} cents ${l.tonic.cents > 0 ? 'sharp' : 'flat'}`}; the note name is what counts here)`
                : ' (from the key you pressed)'}
              .
            </p>
          )}
          <div class="row spread">
            <p style={{ margin: 0 }}>Does the song sound major (brighter) or minor (darker)?</p>
            <a class="small" href={href('why/mode')}>
              Why?
            </a>
          </div>
          <div class="row">
            {(['major', 'minor', 'unsure'] as const).map((m) => (
              <button
                type="button"
                class={l.mode === m ? 'primary' : ''}
                aria-pressed={l.mode === m}
                onClick={() => patch({ mode: m })}
                data-testid={`mode-${m}`}
              >
                {m === 'unsure' ? 'Not sure' : m === 'major' ? 'Major' : 'Minor'}
              </button>
            ))}
          </div>
          {l.tonic && (
            <div class="row">
              <span class="small muted">Hear the two colours on your resting note:</span>
              <button
                type="button"
                class="quiet small"
                onClick={() => playChord([root, root + 4, root + 7], { dur: 1.4 })}
                data-testid="hear-major"
              >
                major
              </button>
              <button
                type="button"
                class="quiet small"
                onClick={() => playChord([root, root + 3, root + 7], { dur: 1.4 })}
                data-testid="hear-minor"
              >
                minor
              </button>
            </div>
          )}
          {keyByEar && (
            <p data-testid="key-by-ear">
              So the key, by your ear: <strong>{keyLabel(keyByEar.pc, keyByEar.mode)}</strong>.
            </p>
          )}
        </section>
      )}

      {active && (
        <section class="card" data-testid="service-card">
          <h2>What a streaming app says</h2>
          <p class="small muted">
            If the track is on a service that shows tempo and key, type them in to compare. Both
            boxes can stay empty.
          </p>
          <div class="row">
            <input
              type="number"
              min="20"
              max="400"
              placeholder="BPM"
              aria-label="Beats per minute shown by the service"
              style={{ width: rem(6) }}
              data-testid="service-bpm"
              value={l.service?.bpm ?? ''}
              onInput={(e) => {
                const value = Number((e.target as HTMLInputElement).value);
                patch({ service: { bpm: value > 0 ? value : null, key: l.service?.key ?? '' } });
              }}
            />
            <input
              type="text"
              placeholder="Key, such as A minor"
              aria-label="Key shown by the service"
              data-testid="service-key"
              value={l.service?.key ?? ''}
              onInput={(e) =>
                patch({
                  service: {
                    bpm: l.service?.bpm ?? null,
                    key: (e.target as HTMLInputElement).value,
                  },
                })
              }
            />
          </div>
          {tempo && l.service?.bpm ? (
            <p data-testid="service-tempo" data-relation={tempoRelation(tempo.bpm, l.service.bpm)}>
              {
                {
                  same: `Your taps say ${Math.round(tempo.bpm)} and the service says ${l.service.bpm}: the same beat.`,
                  double: `Your taps say ${Math.round(tempo.bpm)} and the service says ${l.service.bpm}: the same pulse, counted at twice the speed. Neither is wrong.`,
                  half: `Your taps say ${Math.round(tempo.bpm)} and the service says ${l.service.bpm}: the same pulse, counted at half the speed. Neither is wrong.`,
                  different: `Your taps say ${Math.round(tempo.bpm)} and the service says ${l.service.bpm}. They are not the same beat, nor half or double. Tap a few more bars and see which holds.`,
                }[tempoRelation(tempo.bpm, l.service.bpm)]
              }
            </p>
          ) : null}
          {l.service?.key && !serviceKey && (
            <p class="small muted" data-testid="service-key-unread">
              Write the key as a note and a colour, such as “F sharp minor” or “Bb”.
            </p>
          )}
          {keyByEar && serviceKey && (
            <p data-testid="service-key-relation" data-relation={keyRelation(keyByEar, serviceKey)}>
              {
                {
                  same: `Your ear and the service agree: ${keyLabel(serviceKey.pc, serviceKey.mode)}.`,
                  relative: `You say ${keyLabel(keyByEar.pc, keyByEar.mode)}, the service says ${keyLabel(serviceKey.pc, serviceKey.mode)}. Those two keys use exactly the same seven notes and differ only in which one is home, so software mixes them up easily. You may both be half right.`,
                  parallel: `You and the service agree on the home note and differ on the colour: ${keyLabel(keyByEar.pc, keyByEar.mode)} against ${keyLabel(serviceKey.pc, serviceKey.mode)}. Listen for the third note of the scale.`,
                  different: `You say ${keyLabel(keyByEar.pc, keyByEar.mode)}, the service says ${keyLabel(serviceKey.pc, serviceKey.mode)}. Hum the last note again and try the keys either side.`,
                }[keyRelation(keyByEar, serviceKey)]
              }
            </p>
          )}
          <input
            type="text"
            placeholder="A note to yourself about this song (optional)"
            aria-label="A note about this song"
            style={{ width: '100%' }}
            data-testid="listen-note"
            value={l.note}
            onInput={(e) => patch({ note: (e.target as HTMLInputElement).value })}
          />
        </section>
      )}

      {phase === 'running' && (
        <div class="row">
          <button
            type="button"
            class="primary"
            onClick={() => setPhase('final')}
            data-testid="song-ended"
          >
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

      {phase === 'saved' && (
        <section class="card" data-testid="listen-saved">
          <h2>Kept</h2>
          {(() => {
            const last = info.listenings[info.listenings.length - 1]!;
            return (
              <p>
                {last.gut !== null && last.final !== null
                  ? `At 15 seconds you said “${last.gut === 'like' ? 'like' : 'not for me'}”; at the end, “${last.final === 'liked' ? 'liked' : 'not liked'}”. ${(last.gut === 'like') === (last.final === 'liked') ? 'The opening told you.' : 'The song changed your mind.'}`
                  : last.final !== null
                    ? 'The final verdict is kept. There was no fifteen-second verdict this time, so this listening does not count towards the opening test.'
                    : 'Your notes are kept, with no verdict.'}
              </p>
            );
          })()}
          <div class="row">
            <a class="button primary" href={href('listen')} data-testid="listen-back">
              Back to the list
            </a>
          </div>
        </section>
      )}
    </main>
  );
}

function ListenScreen({ args }: { args: string[] }) {
  if (!args[0]) return <ListenIndex />;
  return (
    <ListenTrack key={args[0]} trackKey={args[0]} title={args[1] ?? ''} artist={args[2] ?? ''} />
  );
}

registerScreen('listen', ListenScreen);
