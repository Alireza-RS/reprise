import { useComputed } from '@preact/signals';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';

import { dayPhrase, speedPhrase } from '../app/format';
import { showWhole } from '../app/host';
import { barNow, isOn, play, shareNow, stop } from '../app/player';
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
import { excerpt, wholeTune } from '../engine/score/excerpt';
import { tempoOf } from '../engine/score/score';
import { currentSong } from '../engine/session/planner';
import { timeOfBar, type Mark } from '../engine/player/piece';
import { placeIn, sectionsOf, stepsOf } from '../engine/songs/glance';
import {
  sayHeard,
  instrumentsOf,
  knownOf,
  pieceNameOf,
  pieceOfSong,
  playersOfSong,
} from '../features/songs/player';
import { Notation } from '../ui/Notation';
import { PartRows } from '../ui/PartRows';
import { Gauge } from './board/parts';
import { ToFreestyle } from '../features/freestyle/way';
import { PageTop } from '../ui/PageTop';
import { Terms } from '../ui/Terms';
import { WordsPicture } from '../ui/WordsPicture';
import { Quest } from './skills/Quest';
import { AtAGlance } from './song/AtAGlance';
import { Newer } from './song/Newer';

/** A longer piece shows as many bars at first, and as many parts beyond those that have been begun. */
const SOME_BARS = 16;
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

/** One song: the notation, playback, and each part to practise. Nothing here is locked. */
export function SongScreen(props: { songId: string }) {
  const song = catalog.value.song(props.songId);
  const path = catalog.value.path(props.songId);
  const isPlaying = isOn(pieceNameOf(props.songId));
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [showsAll, setShowsAll] = useState(isPlaying);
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
  /** The song with everybody who plays in it. On the page stands only what is learned. */
  const known = useMemo(() => knownOf(song), [song]);
  const players = useMemo(() => (ownSounds ? playersOfSong(known) : []), [known, ownSounds]);
  const cast = instrumentsOf(players);
  const hasDrums = !!song.score.drums;
  /** All of it as it plays, and the character that stands for each of its notes in the part that is shown. */
  const piece = useMemo(() => pieceOfSong(song, known), [song, known, ownSounds]);
  const charOf = useMemo(
    () => (mark: Mark) => (typeof mark === 'number' ? cut.charAt(mark) : null),
    [cut],
  );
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
    if (isLong) setShowsAll(true);
    setStarts((n) => n + 1);
    play(piece, from === undefined ? undefined : timeOfBar(piece.bars, from));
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
      <PageTop title={song.title} label="Song" tone="rust" above="songs" />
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
          onPick={(next) => {
            setPicked(next);
            // Of a long song only the bars that were chosen are shown.
            if (next !== null && !isPlaying) setShowsAll(false);
          }}
          onHear={hear}
          onStop={isPlaying ? stop : null}
        />
      )}
      <div class="card">
        {/* (Above the sheet, which on a phone may be three screens long.) */}
        <div class="row">
          <button
            type="button"
            onClick={() => (isPlaying ? stop() : hear(section?.fromBar))}
            data-testid="play-song"
          >
            {isPlaying ? 'Stop' : section ? `Play from bar ${section.fromBar}` : 'Play it'}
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
        </div>
        <div ref={sheet}>
          <Notation
            abc={cut.abc}
            need={cut.need}
            lit={{ piece: piece.name, charOf }}
            dim={outside}
            label={`The notation of ${song.title}`}
            follow={isLong && showsAll}
          />
        </div>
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
          <ToFreestyle home={`song/${song.id}`} />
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
    </main>
  );
}
