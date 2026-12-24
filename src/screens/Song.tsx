import { useEffect, useRef, useState } from 'preact/hooks';
import { playSequence, type Sequence } from '../audio/engine';
import { go, href } from '../app/router';
import { catalog, learner, now, prefs, removeSong, savePrefs } from '../app/state';
import { hasDrill } from '../drills/registry';
import { songProgress } from '../engine/progress';
import { chunkLabel } from '../engine/score/chunks';
import { wholeTune } from '../engine/score/excerpt';
import { performVoice, ticksToSeconds } from '../engine/score/score';
import { currentSong } from '../engine/session/planner';
import { KNOWN_THRESHOLD } from '../engine/skills/bkt';
import { Notation } from '../ui/Notation';
import { Gauge } from './board/parts';
import { isBuilt } from './registry';
import { PageTop } from '../ui/PageTop';

function Status(props: { skill: string }) {
  const model = learner();
  const state = model.get(props.skill);
  if (!state) return <span class="pill">new</span>;
  if (state.pKnow >= KNOWN_THRESHOLD) return <span class="pill good">known</span>;
  return <span class="pill warn">learning</span>;
}

/** One song: the notation, playback, and each part to practise. Nothing here is locked. */
export function SongScreen(props: { songId: string }) {
  const song = catalog.value.song(props.songId);
  const path = catalog.value.path(props.songId);
  const [playing, setPlaying] = useState<number | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const player = useRef<Sequence | null>(null);
  useEffect(() => () => player.current?.stop(), []);

  if (!song || !path) {
    return (
      <main class="page" data-testid="missing-song">
        <p>This song is not in your library.</p>
        <a class="button" href={href('songs')}>
          Back to the songs
        </a>
      </main>
    );
  }
  const model = learner();
  const performed = performVoice(song.score, 0);
  const cut = wholeTune(song.score);
  const chosen = prefs.value.songId === song.id;
  const isSessionSong = currentSong(model, catalog.value, prefs.value.songId) === song.id;
  const { parts, notes, time, fresh } = songProgress(model, catalog.value, song.id, now())!;
  const root = model.get(`song.${song.id}.notes.${song.plan.rootId}`);
  const milestone = root?.knownAt ? new Date(root.knownAt + 30 * 86_400_000) : null;

  const play = () => {
    player.current?.stop();
    if (playing !== null) {
      setPlaying(null);
      return;
    }
    const events = performed.map((p) => ({
      at: ticksToSeconds(song.score, p.startTick),
      dur: Math.max(0.12, ticksToSeconds(song.score, p.note.durTicks) * 0.92),
      midi: Math.round(p.note.midi),
    }));
    player.current = playSequence(events, {
      voice: song.instrument === 'guitar' ? 'pluck' : 'keys',
      onNote: (i) => setPlaying(performed[i]!.note.startChar),
      onEnd: () => setPlaying(null),
    });
  };

  const kinds: { key: 'notes' | 'time' | 'sing' | 'chords' | 'hands'; label: string }[] = [
    { key: 'notes', label: 'Note by note' },
    { key: 'time', label: 'In time' },
    { key: 'sing', label: 'Sing' },
    { key: 'chords', label: 'With chords' },
    { key: 'hands', label: 'Both hands' },
  ];

  return (
    <main class="page" data-testid="song">
      <PageTop title={song.title} label="Song" tone="rust" back="songs" backTo="Songs" />
      <p class="muted small">
        {song.purpose ? `${song.purpose} ` : ''}
        {song.source}. {song.score.meter.num}/{song.score.meter.den},{' '}
        {Math.round(song.score.tempoBpm)} beats a minute
        {song.score.tempoGiven ? '' : ' (no tempo was written, so this is a default)'}.
      </p>
      <div class="card">
        <Notation
          abc={cut.abc}
          current={playing !== null && cut.charAt(playing) !== null ? [cut.charAt(playing)!] : []}
          label={`The notation of ${song.title}`}
        />
        <div class="row">
          <button type="button" onClick={play} data-testid="play-song">
            {playing !== null ? 'Stop' : 'Play it'}
          </button>
          {isSessionSong ? (
            <span class="pill good" data-testid="session-song">
              Your sessions work on this song
            </span>
          ) : (
            <button
              type="button"
              onClick={() => void savePrefs({ songId: song.id })}
              data-testid="make-session-song"
            >
              Work on this in my sessions
            </button>
          )}
          {chosen && (
            <button type="button" class="quiet" onClick={() => void savePrefs({ songId: null })}>
              Let the app choose again
            </button>
          )}
        </div>
      </div>

      <section class="card" data-testid="song-stands">
        <h2>How it stands</h2>
        <div class="gauges">
          <Gauge name="Note by note" says={`${notes} of ${parts} parts`} share={notes / parts} />
          <Gauge name="In time" says={`${time} of ${parts} parts`} share={time / parts} />
          <Gauge
            name="Fresh in memory"
            says={fresh === null ? 'nothing learned yet' : `${Math.round(fresh * 100)}%`}
            share={fresh ?? 0}
          />
        </div>
        <p class="small muted">
          What you have learned of it is fresh just after you have played it, half gone when it is
          time to bring it back, and empty when it has waited twice as long as it should. Playing it
          fills it up again, and each time it then empties more slowly.
        </p>
      </section>

      <section class="card">
        <h2>Practise a part</h2>
        <p class="small muted">
          The sessions bring these in one at a time. You can also start any of them here.
        </p>
        {/* The roles are spelled out: on a narrow page the table is laid out as blocks, and a
            screen reader should still find a table. */}
        <div class="fit">
          <table class="parts" role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader">Part</th>
                {kinds.map((k) => (
                  <th role="columnheader">{k.label}</th>
                ))}
              </tr>
            </thead>
            <tbody role="rowgroup">
              {path.steps.map((step) => (
                <tr role="row">
                  <td role="cell">{chunkLabel(step.chunk)}</td>
                  {kinds.map((k) => {
                    const id = step[k.key];
                    const def = id ? catalog.value.get(id) : null;
                    if (!id || !def || !hasDrill(def.drill))
                      return (
                        <td role="cell" class="muted none">
                          ·
                        </td>
                      );
                    // For the timed parts: the fastest tempo this part has been played through at.
                    const best =
                      k.key === 'time' || k.key === 'chords' ? (model.get(id)?.level ?? 0) : 0;
                    return (
                      <td role="cell" data-label={k.label}>
                        <a href={href(`practise/${id}`)} data-testid={`practise-${id}`}>
                          <Status skill={id} />
                          {best > 0 && <span class="small muted"> {best}</span>}
                        </a>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p class="small muted">
          A number beside a timed part is the fastest tempo you have played it through at, in beats
          a minute. This song is marked at {Math.round(song.score.tempoBpm)}.
        </p>
        {song.score.voices.length > 1 && (
          <p class="small muted">
            Both hands together need the cable: a microphone cannot follow two notes at once.
          </p>
        )}
      </section>

      <section class="card" data-testid="milestone-card">
        <h2>The month-later play-through</h2>
        {milestone ? (
          <p>
            You could play every part of this song on{' '}
            {new Date(root!.knownAt!).toLocaleDateString(undefined, {
              day: 'numeric',
              month: 'long',
            })}
            . The real test is whether it is still there a month on, with no warm-up: that falls on{' '}
            <strong>
              {milestone.toLocaleDateString(undefined, {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </strong>
            . It holds nothing back in the meantime.
          </p>
        ) : (
          <p>
            Once you can play the whole song note by note, the app sets a date one month later to
            play it through cold. It holds nothing back in the meantime.
          </p>
        )}
        <a class="button" href={href(`practise/song.${song.id}.whole`)} data-testid="play-whole">
          Play it through now
        </a>
      </section>

      {song.origin === 'mine' && (
        <section class="card">
          {confirmRemove ? (
            <div class="row">
              <span>
                Remove “{song.title}” from this device? Your practice record of it is kept.
              </span>
              <button
                type="button"
                class="danger"
                data-testid="confirm-remove"
                onClick={async () => {
                  await removeSong(song.id);
                  go('songs');
                }}
              >
                Remove it
              </button>
              <button type="button" onClick={() => setConfirmRemove(false)}>
                Keep it
              </button>
            </div>
          ) : (
            <div class="row">
              {isBuilt('editor') && (
                <a class="button" href={href(`editor/${song.id}`)}>
                  Edit the notation
                </a>
              )}
              <button
                type="button"
                onClick={() => setConfirmRemove(true)}
                data-testid="remove-song"
              >
                Remove this song
              </button>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
