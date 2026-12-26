import { useEffect, useMemo, useRef, useState } from 'preact/hooks';

import { dayPhrase } from '../app/format';
import { goBackTo, href } from '../app/router';
import {
  catalog,
  chooseSong,
  keepForLater,
  learner,
  now,
  prefs,
  removeSong,
  savePrefs,
} from '../app/state';
import { hasDrill } from '../drills/registry';
import { milestoneOf, songProgress, type MilestoneTry } from '../engine/progress';
import { chunkLabel } from '../engine/score/chunks';
import { excerpt, wholeTune } from '../engine/score/excerpt';
import { currentSong } from '../engine/session/planner';
import { KNOWN_THRESHOLD } from '../engine/skills/bkt';
import { sectionsOf, stepsOf } from '../engine/songs/glance';
import {
  heardIn,
  instrumentsOf,
  namesOfSong,
  playersOfSong,
  playSong,
  restingIn,
  type Playing,
} from '../features/songs/player';
import { Notation } from '../ui/Notation';
import { Gauge } from './board/parts';
import { PageTop } from '../ui/PageTop';
import { SoundsLine } from '../ui/SoundsLine';
import { Terms } from '../ui/Terms';
import { Quest } from './skills/Quest';
import { AtAGlance, type Place } from './song/AtAGlance';

/** A longer piece shows as many bars at first, and as many parts beyond those that have been begun. */
const SOME_BARS = 16;
const SOME_PARTS = 8;

function Status(props: { skill: string }) {
  const model = learner();
  const state = model.get(props.skill);
  if (!state) return <span class="pill">new</span>;
  if (state.pKnow >= KNOWN_THRESHOLD) return <span class="pill good">known</span>;
  return <span class="pill warn">learning</span>;
}

/** "3 February 2027". */
const dateOf = (ms: number) =>
  new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

/** How one half of the test a month later went. */
function Went(props: { what: string; went: MilestoneTry }) {
  return (
    <p data-testid={`milestone-${props.what}`} data-right={props.went.right ? 'yes' : 'no'}>
      {props.went.right ? '✓' : '✗'} {props.what} on {dateOf(props.went.at)}:{' '}
      {props.went.right
        ? 'it was still there.'
        : 'some of it had slipped. The sessions bring those parts back.'}
    </p>
  );
}

/** The day, a month after a song was learned, on which it is played cold, and sung. */
function MonthLater({ songId }: { songId: string }) {
  const song = catalog.value.song(songId)!;
  const path = catalog.value.path(songId)!;
  const milestone = milestoneOf(learner(), catalog.value, songId);
  const canSing = song.instrument !== 'guitar';
  return (
    <section class="card" data-testid="milestone-card">
      <h2>A month later</h2>
      {milestone ? (
        <p>
          You could play every part of this song on {dayPhrase(milestone.learnedAt)}. The real test
          is whether it is still there a month on, with no warm-up: that falls on{' '}
          <strong>{dateOf(milestone.dueAt)}</strong>. You sit down cold and play the tune from the
          page{canSing ? ', and then you sing it' : ''}. It holds nothing back in the meantime.
        </p>
      ) : (
        <p>
          Once you can play the whole song note by note, the app sets a date one month later. On
          that day you sit down cold and play it from the page
          {canSing ? ', and then you sing it' : ''}. It holds nothing back in the meantime.
        </p>
      )}
      {milestone?.played && <Went what="Played" went={milestone.played} />}
      {milestone?.sung && <Went what="Sung" went={milestone.sung} />}
      <a class="button" href={href(`practise/${path.whole}`)} data-testid="play-whole">
        Play it cold now
      </a>
    </section>
  );
}

/** One song: the notation, playback, and each part to practise. Nothing here is locked. */
export function SongScreen(props: { songId: string }) {
  const song = catalog.value.song(props.songId);
  const path = catalog.value.path(props.songId);
  const [playing, setPlaying] = useState<number | null>(null);
  /** From the press on, not only from the first note: a piece may wait a moment for the piano. */
  const [isOn, setIsOn] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [showsAll, setShowsAll] = useState(false);
  const [showsParts, setShowsParts] = useState(false);
  /** The section that is looked at. */
  const [picked, setPicked] = useState<number | null>(null);
  const player = useRef<Playing | null>(null);
  useEffect(() => () => player.current?.stop(), []);
  const sections = useMemo(
    () => (song ? sectionsOf(song.score, song.plan) : []),
    [song?.score, song?.plan],
  );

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
  const { bars } = song.score;
  const isLong = bars.length > 2 * SOME_BARS;
  const isCut = isLong && !showsAll;
  const section = picked === null ? null : sections[picked]!;
  const [fromBar, toBar] = section
    ? [section.fromBar, section.toBar]
    : [bars[0]!.number, bars[Math.min(SOME_BARS, bars.length) - 1]!.number];
  const cut = useMemo(
    () => (isCut ? excerpt(song.score, fromBar, toBar) : wholeTune(song.score)),
    [song.score, isCut, fromBar, toBar],
  );
  // Whole lines are shown, also where a section begins in the middle of one.
  const outside = !isCut
    ? []
    : song.score.notes
        .filter(({ bar }) => bar < fromBar || bar > toBar)
        .flatMap(({ startChar }) => cut.charAt(startChar) ?? []);
  const chosen = prefs.value.songId === song.id;
  // Who is heard when it plays, where it is not the piano alone.
  const { ownSounds } = prefs.value;
  const players = useMemo(
    () => (ownSounds ? playersOfSong(song.score, song.instrument === 'guitar') : []),
    [song, ownSounds],
  );
  const cast = instrumentsOf(players);
  // Who of them is silent, so that the learner can be that one: chosen here, and kept song by song.
  const hasDrums = !!song.score.drums;
  const names = useMemo(() => namesOfSong(song.score, song.instrument === 'guitar'), [song]);
  const resting = restingIn(song.id);
  const isResting = (who: number | 'drums') =>
    who === 'drums' ? resting.drums : resting.voices.includes(who);
  const isSessionSong = currentSong(model, catalog.value, prefs.value.songId) === song.id;
  const { parts, notes, time, fresh } = songProgress(model, catalog.value, song.id, now())!;
  const begun = path.steps.findLastIndex((step) =>
    [step.notes, step.time, step.sing, step.chords, step.hands].some((id) => id && model.get(id)),
  );
  const some = begun + 1 + SOME_PARTS;
  // (A button for two or three more would be longer than they are.)
  const listed = showsParts
    ? path.steps
    : section
      ? stepsOf(path, song.plan, section)
      : path.steps.length <= some + 3
        ? path.steps
        : path.steps.slice(0, some);

  const stop = () => {
    player.current?.stop();
    setPlaying(null);
    setIsOn(false);
  };
  /** Plays all of it from a bar on, or from the beginning. */
  const play = (from = bars[0]!.number) => {
    player.current?.stop();
    if (isLong) setShowsAll(true);
    setIsOn(true);
    player.current = playSong(song, from, {
      onNote: ({ startChar }) => setPlaying(startChar),
      onEnd: () => {
        setPlaying(null);
        setIsOn(false);
      },
      resting: restingIn(song.id),
    });
  };
  /** Lets somebody rest, or play again. What is playing goes on from its beginning with who is left. */
  const toggle = (who: number | 'drums') => {
    const { voices, drums } = restingIn(song.id);
    const before: (number | 'drums')[] = [...voices, ...(drums ? (['drums'] as const) : [])];
    const after = before.includes(who) ? before.filter((one) => one !== who) : [...before, who];
    const { [song.id]: _gone, ...others } = prefs.value.resting ?? {};
    const wasOn = isOn;
    if (wasOn) stop();
    void savePrefs({ resting: after.length > 0 ? { ...others, [song.id]: after } : others });
    if (wasOn) play(section?.fromBar);
  };

  /** What sounds now, in the picture of the song. */
  const sounding =
    playing === null ? undefined : song.score.melody.find((n) => n.startChar === playing);
  const inSection = sections.findIndex(
    (s) => !!sounding && s.fromBar <= sounding.bar && sounding.bar <= s.toBar,
  );
  const at: Place | null =
    sounding && inSection >= 0
      ? {
          section: inSection,
          x: sections[inSection]!.lines[
            song.score.melody
              .filter(({ bar }) => bar >= sections[inSection]!.fromBar)
              .indexOf(sounding)
          ]!.x,
        }
      : null;

  const kinds: { key: 'notes' | 'time' | 'sing' | 'chords' | 'hands'; label: string }[] = [
    { key: 'notes', label: 'Note by note' },
    { key: 'time', label: 'In time' },
    { key: 'sing', label: 'Sing' },
    { key: 'chords', label: 'With chords' },
    { key: 'hands', label: 'Both hands' },
  ];

  return (
    <main class="page" data-testid="song">
      <PageTop title={song.title} label="Song" tone="rust" above="songs" />
      <p class="muted small">
        {song.purpose ? `${song.purpose} ` : ''}
        {song.terms ? '' : `${song.source}. `}
        {song.score.meter.num}/{song.score.meter.den}, {Math.round(song.score.tempoBpm)} beats a
        minute
        {song.score.tempoGiven ? '' : ' (no tempo was written, so this is a default)'}.
      </p>
      {song.terms && <Terms terms={song.terms} />}
      {sections.length > 1 && (
        <AtAGlance
          song={song}
          path={path}
          sections={sections}
          picked={picked}
          at={at}
          onPick={(next) => {
            setPicked(next);
            // Of a long song only the bars that were chosen are shown.
            if (next !== null && !isOn) setShowsAll(false);
          }}
          onHear={play}
          onStop={isOn ? stop : null}
        />
      )}
      <div class="card">
        <Notation
          abc={cut.abc}
          current={playing !== null && cut.charAt(playing) !== null ? [cut.charAt(playing)!] : []}
          dim={outside}
          label={`The notation of ${song.title}`}
          follow={isLong && showsAll}
        />
        {isCut && (
          <button
            type="button"
            class="quiet"
            onClick={() => setShowsAll(true)}
            data-testid="show-all"
          >
            Show all {song.score.barCount} bars
          </button>
        )}
        <div class="row">
          <button
            type="button"
            onClick={() => (isOn ? stop() : play(section?.fromBar))}
            data-testid="play-song"
          >
            {isOn ? 'Stop' : section ? `Play from bar ${section.fromBar}` : 'Play it'}
          </button>
          {isSessionSong ? (
            <span class="pill good" data-testid="session-song">
              Your sessions work on this song
            </span>
          ) : (
            <button
              type="button"
              class={song.waits ? 'primary' : ''}
              onClick={() => void chooseSong(song.id)}
              data-testid="make-session-song"
            >
              {song.waits ? 'Start on it now' : 'Work on this in my sessions'}
            </button>
          )}
          {song.waits && (
            <span class="pill" data-testid="waits">
              a goal for later
            </span>
          )}
          {chosen && (
            <button type="button" class="quiet" onClick={() => void savePrefs({ songId: null })}>
              Let the app choose again
            </button>
          )}
          <a class="button" href={href(`edit/${song.id}`)} data-testid="change-notes">
            Change the notes
          </a>
          <a class="button" href={href(`drums/${song.id}`)} data-testid="change-drums">
            {hasDrums ? 'Change the drums' : 'Give it drums'}
          </a>
          {song.score.chordSymbols.length > 1 && (
            <a class="button" href={href(`walk/${song.id}`)} data-testid="to-walk">
              What its chords do
            </a>
          )}
        </div>
        {isOn && <SoundsLine />}
        {(cast.length > 0 || hasDrums) && (
          <p class="small muted played-by" data-testid="song-players">
            Played by {heardIn(players, hasDrums)}.
          </p>
        )}
        {names.length + (hasDrums ? 1 : 0) > 1 && (
          <div class="who-plays" data-testid="song-parts">
            <span class="small muted">
              Who plays it. Switch off the part that you want to play yourself:
            </span>
            <div class="row">
              {names.map((name, v) => (
                <button
                  type="button"
                  class={`chip ${isResting(v) ? '' : 'on'}`}
                  aria-pressed={!isResting(v)}
                  onClick={() => toggle(v)}
                  data-testid={`song-part-${v}`}
                >
                  {name}
                </button>
              ))}
              {hasDrums && (
                <button
                  type="button"
                  class={`chip ${isResting('drums') ? '' : 'on'}`}
                  aria-pressed={!isResting('drums')}
                  onClick={() => toggle('drums')}
                  data-testid="song-drums"
                >
                  Drums
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <Quest
        songId={song.id}
        foot={
          <p class="small muted">
            What you have learned of it is fresh just after you have played it, half gone when it is
            time to bring it back, and empty when it has waited twice as long as it should. Playing
            it fills it up again, and each time it then empties more slowly.
          </p>
        }
      >
        <div class="gauges">
          <Gauge name="Note by note" says={`${notes} of ${parts} parts`} share={notes / parts} />
          <Gauge name="In time" says={`${time} of ${parts} parts`} share={time / parts} />
          <Gauge
            name="Fresh in memory"
            says={fresh === null ? 'nothing learned yet' : `${Math.round(fresh * 100)}%`}
            share={fresh ?? 0}
          />
        </div>
      </Quest>

      <section class="card">
        <h2>Practise a part</h2>
        <p class="small muted">
          {section && !showsParts
            ? `These are the parts of ${chunkLabel(section)}${
                listed.some(({ chunk }) => chunk.isSeam) ? ', and the way into what follows' : ''
              }.`
            : 'The sessions bring these in one at a time.'}{' '}
          You can also start any of them here.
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
              {listed.map((step) => (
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
        {listed.length < path.steps.length && (
          <button
            type="button"
            class="quiet"
            onClick={() => setShowsParts(true)}
            data-testid="all-parts"
          >
            Show all {path.steps.length} parts
          </button>
        )}
        <p class="small muted">
          A number beside a timed part is the fastest tempo you have played it through at, in beats
          a minute. This song is marked at {Math.round(song.score.tempoBpm)}.
        </p>
        {song.score.voices.length > 1 && (
          <p class="small muted">
            Both hands together are heard exactly through the cable. Without one the microphone can
            follow them too, less surely.
          </p>
        )}
      </section>

      <MonthLater songId={song.id} />

      {song.origin === 'mine' && (
        <section class="card">
          {confirmRemove ? (
            <div class="row">
              <span>
                Remove “{song.title}”? Your practice record of it is kept, and you can put it back.
              </span>
              <button
                type="button"
                class="danger"
                data-testid="confirm-remove"
                onClick={async () => {
                  await removeSong(song.id);
                  goBackTo('songs');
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
              {!song.waits && (
                <button
                  type="button"
                  onClick={() => void keepForLater(song.id)}
                  data-testid="keep-for-later"
                >
                  Keep it as a goal for later
                </button>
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
