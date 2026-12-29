import { useComputed, useSignal, type Signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';

import { dayPhrase, speedPhrase } from '../app/format';
import { showWhole } from '../app/scroll';
import { barNow, isOn, play, resumeOf, shareNow, stop } from '../app/player';
import { goBackTo, href } from '../app/router';
import {
  catalog,
  chooseSong,
  isLearned,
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
import { tempoOf } from '../engine/score/score';
import { currentSong } from '../engine/session/planner';
import { timeOfBar } from '../engine/player/piece';
import { playersOn } from '../engine/player/stage';
import { placeIn, sectionsOf, stepsOf } from '../engine/songs/glance';
import {
  sayHeard,
  instrumentsOf,
  knownOf,
  pieceNameOf,
  pieceOfSong,
  playersOfSong,
} from '../features/songs/player';
import { More } from '../ui/More';
import { NotesWindow } from '../ui/NotesWindow';
import { PartRows } from '../ui/PartRows';
import { Gauge } from './board/parts';
import { ToFreestyle } from '../features/freestyle/way';
import { PageTop } from '../ui/PageTop';
import { Terms } from '../ui/Terms';
import { WordsPicture } from '../ui/WordsPicture';
import { goingOn, Quest } from './skills/Quest';
import { AtAGlance } from './song/AtAGlance';
import { Newer } from './song/Newer';
import { Notes } from './song/Notes';

/** A piece longer than this shows as many bars at first: they fill whole lines, be there one bar on each, two, three or four. */
const LONG = 32;
const SOME_BARS = 12;
/** And as many parts beyond those that have been begun. */
const SOME_PARTS = 8;

function Status(props: { skill: string }) {
  if (isLearned(props.skill)) return <span class="pill good">known</span>;
  if (learner().get(props.skill)) return <span class="pill warn">learning</span>;
  return <span class="pill">new</span>;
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

/** What the words over the notes mean, beside all of the notes: they are too long to look for it at their end. */
const Meanings = ({ said }: { said: Signal<ComponentChildren> }) => (
  <>{said.value || <p class="small muted">No words stand over the notes of this part.</p>}</>
);

/** One song: the notation, playback, and each part to practise. Nothing here is locked. */
export function SongScreen(props: { songId: string }) {
  const song = catalog.value.song(props.songId);
  const path = catalog.value.path(props.songId);
  const isPlaying = isOn(pieceNameOf(props.songId));
  /** How it goes on, where it is paused. */
  const goOn = resumeOf(pieceNameOf(props.songId));
  const [confirmRemove, setConfirmRemove] = useState(false);
  /** What is seen of it in a window of its own: all of its notes, or the stage. And whose notes are seen, there and on the page. */
  const [shows, setShows] = useState<'notes' | 'stage' | null>(null);
  const [seen, setSeen] = useState(0);
  /** What the words over those notes mean. */
  const said = useSignal<ComponentChildren>(null);
  const saidIn = useCallback((list: ComponentChildren) => void (said.value = list), []);
  const [showsParts, setShowsParts] = useState(false);
  /** The section that is looked at. */
  const [picked, setPicked] = useState<number | null>(null);
  const sheet = useRef<HTMLDivElement>(null);
  /** How often it has been started here. The sheet may be another one then, and is brought to where it can be read. */
  const [starts, setStarts] = useState(0);
  useEffect(() => {
    if (starts > 0 && sheet.current) showWhole(sheet.current);
  }, [starts]);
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
  const isLong = bars.length > LONG;
  const section = picked === null ? null : sections[picked]!;
  const chosen = prefs.value.songId === song.id;
  // Who is heard when it plays, where it is not the piano alone.
  const { ownSounds } = prefs.value;
  /** The song with everybody who plays in it. */
  const known = useMemo(() => knownOf(song), [song]);
  const players = useMemo(() => (ownSounds ? playersOfSong(known) : []), [known, ownSounds]);
  const cast = instrumentsOf(players);
  const hasDrums = !!song.score.drums;
  /** All of it as it plays. */
  const piece = useMemo(() => pieceOfSong(song, known), [song, known, ownSounds]);
  const hasStage = useMemo(() => playersOn(piece.parts).length > 0, [piece]);
  const hasWords = known.score.voices.some(({ says }) => says.length > 0);
  /** What sounds now, in the picture of the song. */
  const at = useComputed(() => {
    const bar = isOn(piece.name) ? piece.bars[barNow.value] : undefined;
    return bar ? placeIn(song.score, sections, bar.number, shareNow.value) : null;
  });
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

  /** Plays all of it from a bar on, or from the beginning. */
  const hear = (from?: number) => {
    setStarts((n) => n + 1);
    play(piece, from === undefined ? undefined : timeOfBar(piece.bars, from));
  };

  /** The part that comes next. */
  const next = goingOn({ steps: path.steps }, isLearned);

  const kinds: { key: 'notes' | 'time' | 'sing' | 'chords' | 'hands'; label: string }[] = [
    { key: 'notes', label: 'Note by note' },
    { key: 'time', label: 'In time' },
    { key: 'sing', label: 'Sing' },
    { key: 'chords', label: 'With chords' },
    { key: 'hands', label: 'Both hands' },
  ];

  return (
    <main class="page" data-testid="song">
      <PageTop title={song.title} label="Song" above="songs" />
      <div class="song-ways">
        <button
          type="button"
          class="song-way"
          onClick={goOn ?? (() => (isPlaying ? stop() : hear(section?.fromBar)))}
          data-sign={isPlaying && !goOn ? 'stop' : 'play'}
          data-testid="play-song"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {isPlaying && !goOn ? <path d="M6 6h12v12H6Z" /> : <path d="M7 4.5v15l12.5-7.5Z" />}
          </svg>
          <strong>{goOn ? 'Go on' : isPlaying ? 'Stop' : 'Hear it'}</strong>
          <span>
            {section ? `The app plays it from bar ${section.fromBar}.` : 'The app plays it to you.'}
          </span>
        </button>
        {next ? (
          <a
            class="song-way is-first"
            href={href(`practise/${next.skill}`)}
            data-testid="learn-song"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 5h18v14H3ZM9 5v14M15 5v14M7.4 5h3.2v8H7.4ZM13.4 5h3.2v8h-3.2Z" />
            </svg>
            <strong>{model.introduced(next.skill) ? 'Go on learning it' : 'Learn it'}</strong>
            <span>
              You play: {chunkLabel(next.step.chunk)}
              {next.isInTime ? ', in time' : ''}.
            </span>
          </a>
        ) : (
          <a class="song-way is-first" href={href(`practise/${path.whole}`)}>
            <strong>Play all of it</strong>
            <span>You know every part. Play it through without stopping.</span>
          </a>
        )}
      </div>
      <nav class="song-more" aria-label="What else can be done with this song">
        {piece.words && piece.words.length > 0 && song.instrument !== 'guitar' && (
          <a href={href(`line/${song.id}`)}>Sing it line by line</a>
        )}
        <ToFreestyle home={`song/${song.id}`}>Freestyle over it</ToFreestyle>
        {song.score.chordSymbols.length > 1 && (
          <a href={href(`walk/${song.id}`)} data-testid="to-walk">
            What its chords do
          </a>
        )}
        <a href={href(`edit/${song.id}`)} data-testid="change-notes">
          Change the notes
        </a>
        <a href={href(`drums/${song.id}`)} data-testid="change-drums">
          {hasDrums ? 'Change the drums' : 'Give it drums'}
        </a>
      </nav>
      <p class="muted small">
        {song.purpose ? `${song.purpose} ` : ''}
        {song.terms ? '' : `${song.source}. `}
        {song.score.meter.num}/{song.score.meter.den},{' '}
        {speedPhrase(song.score.tempoBpm, tempoOf(song.score))}
        {song.score.tempoGiven ? '' : ' (no tempo was written, so this is a default)'}.
      </p>
      {song.terms && <Terms terms={song.terms} />}
      <Newer key={song.id} song={song} />
      {sections.length > 1 && (
        <AtAGlance
          song={song}
          path={path}
          sections={sections}
          picked={picked}
          at={at}
          onPick={setPicked}
          onHear={hear}
          onStop={isPlaying && !goOn ? stop : null}
        />
      )}
      <div class="card">
        {/* (Above the sheet, which on a phone may be three screens long.) */}
        <div class="row">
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
        </div>
        <div ref={sheet}>
          <Notes
            key={song.id}
            song={song}
            known={known}
            piece={piece}
            seen={seen}
            onSee={setSeen}
            some={
              !isLong
                ? null
                : section
                  ? [section.fromBar, section.toBar]
                  : [bars[0]!.number, SOME_BARS]
            }
            more={
              (isLong || hasStage) && (
                <div class="mores">
                  {isLong && (
                    <More isWindow onMore={() => setShows('notes')} testId="show-all">
                      Show all {song.score.barCount} bars
                    </More>
                  )}
                  {hasStage && (
                    <More isWindow onMore={() => setShows('stage')} testId="open-stage">
                      Show the stage
                    </More>
                  )}
                </div>
              )
            }
          />
        </div>
        {(cast.length > 0 || hasDrums) && (
          <p class="small muted played-by" data-testid="song-players">
            {sayHeard(players, hasDrums)}
          </p>
        )}
        {/* (While it plays they are in the bar that holds it, at the bottom of the page.) */}
        {piece.parts.length > 1 && !isPlaying && (
          <div class="who-plays" data-testid="song-parts">
            <span class="small muted">
              Who plays it.{song.others && !known.isAlone ? ' The first one is yours.' : ''} Switch
              off what you want to play yourself:
            </span>
            <PartRows piece={piece} />
          </div>
        )}
        {known.isAlone && (
          <p class="note-box" data-testid="plays-alone">
            The others who play in it are silent. The song has other bars than it had when it was
            added, and theirs do not fit them any more.
          </p>
        )}
      </div>

      {piece.words && piece.words.length > 0 && (
        <section class="card" data-testid="song-words">
          <h2>Its words, on the beat</h2>
          <p class="small muted">
            Each syllable stands where it begins in its bar, and higher or lower with the tune. It
            lights up when it is due. Press a line to hear the song from there.
          </p>
          <WordsPicture piece={piece} />
          {song.instrument !== 'guitar' && (
            <div class="row left">
              <a class="button" href={href(`line/${song.id}`)} data-testid="to-lines">
                Sing it line by line
              </a>
            </div>
          )}
        </section>
      )}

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
          <More onMore={() => setShowsParts(true)} testId="all-parts">
            Show all {path.steps.length} parts
          </More>
        )}
        <p class="small muted">
          A number beside a timed part is the fastest tempo you have played it through at, in beats
          a minute. This song is marked at {speedPhrase(song.score.tempoBpm, tempoOf(song.score))}.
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
      {shows && (
        <NotesWindow
          id="notes"
          tone="rust"
          label="Song"
          title={song.title}
          onClose={() => setShows(null)}
          piece={piece}
          isStageFirst={shows === 'stage'}
          notes={
            <Notes
              song={song}
              known={known}
              piece={piece}
              seen={seen}
              onSee={setSeen}
              some={null}
              saidIn={saidIn}
              fills
            />
          }
          {...(hasWords
            ? { beside: { name: 'The words', what: <Meanings said={said} />, isOfNotes: true } }
            : {})}
        />
      )}
    </main>
  );
}
