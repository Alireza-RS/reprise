// The pages of what goes round: a beat, with a switch for each instrument, and
// a verse that is spoken over one, with its words as a picture and on a staff.

import { useMemo, useRef, useState } from 'preact/hooks';
import { plural } from '../../app/format';
import { useBoxSize } from '../../app/hooks';
import { resumeOf, isOn, pageBarNow, play, stop } from '../../app/player';
import { goBackTo, href } from '../../app/router';
import { changeSong, prefs, removeSong, songOf, verses } from '../../app/state';
import {
  bpmOf,
  IN_STEP,
  isSteady,
  keptAs,
  turned,
  type Beat,
  type OwnBeat,
} from '../../engine/beats/beats';
import { inHalves } from '../../engine/beats/flows';
import { plainTerms, siteName } from '../../engine/beats/source';
import type { Mark, Piece } from '../../engine/player/piece';
import { beginOf, cutOut, linesWith, wholeTune } from '../../engine/score/excerpt';
import type { Song } from '../../engine/songs/library';
import { More } from '../../ui/More';
import { Notation } from '../../ui/Notation';
import { NotesWindow } from '../../ui/NotesWindow';
import { PageTop } from '../../ui/PageTop';
import { PartRows } from '../../ui/PartRows';
import { PlayButton } from '../../ui/Sign';
import { WordsPicture } from '../../ui/WordsPicture';
import { ToFreestyle } from '../freestyle/way';
import { allBeats, beatNamed, beatUnder, pieceOfBeat, pieceOfVerse } from './beats';
import { useFewLines, type Text } from './lines';
import { dropBeat, keepBeat } from './ownbeat';
import { CARRIED, LEFT_BEHIND } from './soundfiles';

/** "73.1", or "88" where it is that or nearly. */
const saidSpeed = (bpm: number): string => String(Math.round(bpm * 10) / 10);

/** Starts it and stops it. */
export function Play({ piece }: { piece: Piece }) {
  const isPlaying = isOn(piece.name);
  return (
    <PlayButton
      isOn={isPlaying}
      onGoOn={resumeOf(piece.name)}
      class="primary"
      onClick={() => (isPlaying ? stop() : play(piece))}
      data-testid="play-round"
    />
  );
}

/** Who plays, each with a switch. While it plays they are in the bar that holds it, at the bottom of the page. */
export function Players({ piece }: { piece: Piece }) {
  const hasSwitches = piece.parts.filter(({ isUnheard }) => !isUnheard).length > 1;
  return isOn(piece.name) ? (
    hasSwitches ? (
      <p class="small muted">Who plays is in the bar below, each with a switch.</p>
    ) : null
  ) : (
    <div class="who-plays" data-testid="song-parts">
      {hasSwitches && (
        <span class="small muted">Switch off whatever you do not want, also while it plays:</span>
      )}
      <PartRows piece={piece} />
    </div>
  );
}

export function NotHere({ what }: { what: string }) {
  return (
    <main class="page" data-testid="missing-song">
      <p>{what}</p>
      <a class="button" href={href('songs')}>
        Back to the songs
      </a>
    </main>
  );
}

/** Asks once more before something is thrown away. */
export function Remove(props: { what: string; says: string; onRemove: () => Promise<void> }) {
  const [asks, setAsks] = useState(false);
  return (
    <div class="row">
      {asks ? (
        <>
          <span>{props.says}</span>
          <button
            type="button"
            class="danger"
            onClick={() => {
              stop();
              void props.onRemove().then(() => goBackTo('songs'));
            }}
            data-testid="confirm-remove"
          >
            Remove it
          </button>
          <button type="button" onClick={() => setAsks(false)}>
            Keep it
          </button>
        </>
      ) : (
        <button type="button" onClick={() => setAsks(true)} data-testid="remove-song">
          {props.what}
        </button>
      )}
    </div>
  );
}

// ---- a beat --------------------------------------------------------------------------------

/** What the app has found out about a sound file of the learner's own. */
function heardOf(beat: Beat, own: OwnBeat): string {
  if (!isSteady(own))
    return 'The app heard no steady beat in it, so all of it goes round, from its beginning to its end.';
  const says = own.byHand ? 'as you have counted it' : 'as the app hears it';
  return `${saidSpeed(bpmOf(beat))} beats a minute, ${says}. ${plural(beat.bars, 'bar')} of it go round, from one bar line to another.`;
}

/** The name of one of the learner's own, where its file came from, and how to be rid of it. */
function Own({ id, own }: { id: string; own: OwnBeat }) {
  const { source, bytes, title } = own;
  return (
    <section class="card">
      <label class="stacked">
        <span>What it is called</span>
        <input
          type="text"
          value={title}
          maxLength={80}
          onChange={({ currentTarget }) => {
            const next = currentTarget.value.trim();
            if (next) void keepBeat(id, { ...own, title: next });
          }}
          data-testid="beat-title"
        />
      </label>
      {source && (
        <p class="small" data-testid="beat-source">
          {source.by ? `By ${source.by}, found on ` : 'Found on '}
          {siteName(source.from)}. {plainTerms(source.terms)}{' '}
          {source.page && (
            <a href={source.page} target="_blank" rel="noopener noreferrer">
              Its page
            </a>
          )}{' '}
          {source.termsAt && (
            <a href={source.termsAt} target="_blank" rel="noopener noreferrer">
              Its terms
            </a>
          )}
        </p>
      )}
      <p class="small muted">
        The sound file has {(bytes / 1_000_000).toFixed(1)} MB and is kept with your record,
        unchanged.
        {bytes > CARRIED &&
          ` That is more than 5 MB: ${LEFT_BEHIND} On the other device this beat would then be listed without its sound.`}
      </p>
      <Remove
        what="Remove this beat"
        says={`Remove “${title}” with its sound file? This cannot be undone.`}
        onRemove={() => dropBeat(id, own)}
      />
    </section>
  );
}

/** One beat: its instruments, each with a switch, going round for as long as it is wanted. */
export function BeatScreen({ args }: { args: string[] }) {
  const id = args[0] ?? '';
  const sounding = beatNamed(id);
  const piece = useMemo(() => sounding && pieceOfBeat(sounding), [id, sounding?.own]);
  if (!sounding || !piece) return <NotHere what="This beat is not among your songs." />;
  const { beat, own } = sounding;
  const spoken = verses.value.filter((song) => beatUnder(song).beat.id === id);
  return (
    <main class="page" data-testid="beat">
      <PageTop title={beat.title} label="Beat" above="beats" />
      <p class="muted small">
        {own
          ? heardOf(beat, own)
          : `${beat.about} ${saidSpeed(bpmOf(beat))} beats a minute, ${plural(beat.bars, 'bar')} that go round until you stop them.`}
      </p>
      <section class="card">
        <div class="row">
          <Play piece={piece} />
          <ToFreestyle home={piece.name} />
          {spoken.map((song) => (
            <a class="button" href={href(`song/${song.id}`)}>
              With the words of “{song.title}”
            </a>
          ))}
        </div>
        <Players piece={piece} />
      </section>
      {own && <Own id={keptAs(id)!} own={own} />}
    </main>
  );
}

// ---- a verse -------------------------------------------------------------------------------

/** What it means for the sound that a beat is not played at the speed it was recorded at. Nothing where that cannot be heard. */
function saidTurn(rate: number): string | null {
  if (Math.abs(rate - 1) < IN_STEP) return null;
  const [pace, pitch] = rate > 1 ? ['faster', 'higher'] : ['slower', 'lower'];
  const much = Math.round(Math.abs(rate - 1) * 100);
  return `Here it goes ${much} percent ${pace} than it was recorded, and sounds that much ${pitch}, as a record does.`;
}

/** Which beat goes under the words. */
function Under({ song }: { song: Song }) {
  const { id, score, spoken } = song;
  const { beat: under } = beatUnder(song);
  const turn = saidTurn(turned(under, score.tempoBpm).rate);
  const choose = async (beat: string) => {
    const wasOn = isOn(pieceOfVerse(song).name);
    stop();
    // (On which bar of its beat a verse begins was said of the beat it had.)
    const { beatBar: _, ...rest } = spoken ?? {};
    await changeSong(id, { spoken: { ...rest, beat } });
    const next = songOf(id);
    if (wasOn && next) play(pieceOfVerse(next));
  };
  return (
    <div class="under" data-testid="under">
      <span class="small muted">The beat under it:</span>
      <div class="row left">
        {allBeats().map(({ beat }) => (
          <button
            type="button"
            class={`chip${beat.id === under.id ? ' on' : ''}`}
            aria-pressed={beat.id === under.id}
            onClick={() => void choose(beat.id)}
            data-testid={`under-${beat.id}`}
          >
            {beat.title}
          </button>
        ))}
      </div>
      {turn && <p class="small muted">{turn}</p>}
    </div>
  );
}

/** Of a longer verse so many lines are shown at first. A bar full of words fills one, and on a narrow page two. */
const SOME_LINES = 8;
/** Narrower than this, in pixels, a bar full of words does not fit on one line. */
const ONE_BAR = 620;

/** A verse on a staff: a few lines of it, or all in a window that they fill. Where it is narrow each bar has two lines. */
function Written(props: { song: Song; piece: string; fills?: boolean; onMore?: () => void }) {
  const { piece, fills = false, onMore } = props;
  const { score, title } = props.song;
  const { bars } = score;
  const box = useRef<HTMLDivElement>(null);
  const { width } = useBoxSize(box);
  const isNarrow = width < ONE_BAR * (prefs.value.notationSize / 100);
  const some = isNarrow ? SOME_LINES / 2 : SOME_LINES;
  const isCut = !fills && bars.length > some;
  const text = useMemo<Text>(
    () => ({ score, voices: score.voices.map((_, v) => v), before: 0 }),
    [score],
  );
  const rest = useMemo(
    () => (isCut ? linesWith(score, bars[0]!.number, bars[some - 1]!.number) : null),
    [score, isCut, some],
  );
  const { at, plays, isLater, need, onLong } = useFewLines(text, rest, piece);
  // (There a few bars are longer than the screen, and are turned like a page.)
  const from = isNarrow && plays ? Math.floor(pageBarNow.value / some) * some : 0;
  const halves = useMemo(
    () => (isNarrow ? inHalves(score, isCut ? { from, many: some } : {}) : null),
    [score, isNarrow, isCut, from, some],
  );
  const lines = useMemo(
    () => (at ? cutOut(score, at, text.voices) : wholeTune(score)),
    [text, at?.from, at?.to],
  );
  const cut = halves ?? lines;
  const lit = useMemo(() => {
    const charOf = (mark: Mark) => (typeof mark === 'number' ? cut.charAt(mark) : null);
    const charOfBar = (bar: number) => {
      const begins = beginOf(score, 0, bar);
      return begins === null ? null : cut.charAt(begins);
    };
    return { piece, charOf, ...(fills ? { charOfBar } : {}) };
  }, [cut, piece, fills]);
  return (
    <div class="written" ref={box}>
      <Notation
        abc={cut.abc}
        need={need}
        onLong={onLong}
        isLater={halves ? from > 0 : isLater}
        fills={fills}
        lit={lit}
        label={`The rhythm of ${title}`}
        asItStands={halves !== null}
        more={
          isCut &&
          onMore && (
            <More isWindow onMore={onMore} testId="show-all">
              Show all {bars.length} bars
            </More>
          )
        }
      />
    </div>
  );
}

/** Words that are spoken over a beat. */
export function VersePage({ song }: { song: Song }) {
  const { id, title, source, score, origin } = song;
  const piece = useMemo(() => pieceOfVerse(song), [song]);
  const [showsAll, setShowsAll] = useState(false);
  return (
    <main class="page" data-testid="verse">
      <PageTop title={title} label="Song" above="songs" />
      <p class="muted small">
        {source && `${source}. `}Spoken over a beat, {Math.round(score.tempoBpm)} beats a minute.
      </p>
      <section class="card">
        <WordsPicture piece={piece} />
        <div class="row">
          <Play piece={piece} />
          <ToFreestyle home={piece.name} />
        </div>
        <Under song={song} />
        <Players piece={piece} />
      </section>
      <section class="card">
        <h2>As notes</h2>
        <Written song={song} piece={piece.name} onMore={() => setShowsAll(true)} />
        <p class="small muted">
          Only where a syllable begins is written down. How long it is held hardly matters here, so
          each note lasts until the next one, or until its beat is over.{' '}
          <a href={href('why/flow')}>Why a bar has sixteen places</a>
        </p>
        <div class="row">
          <a class="button" href={href(`edit/${id}`)} data-testid="change-notes">
            Change the notes
          </a>
        </div>
      </section>
      {origin === 'mine' && (
        <section class="card">
          <Remove
            what="Remove this song"
            says={`Remove “${title}”? You can put it back.`}
            onRemove={() => removeSong(id)}
          />
        </section>
      )}
      {showsAll && (
        <NotesWindow
          id="notes"
          tone="rust"
          label="Song"
          title={title}
          onClose={() => setShowsAll(false)}
          piece={piece}
          notes={<Written song={song} piece={piece.name} fills />}
        />
      )}
    </main>
  );
}
