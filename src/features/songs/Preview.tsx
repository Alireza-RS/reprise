// What was understood of a song, before it is added: its notes, its key and
// its time, which part of it is the tune, and what it asks for.

import { useMemo, useState } from 'preact/hooks';
import { plural, speedPhrase } from '../../app/format';
import { isOn, play, stop } from '../../app/player';
import { prefs } from '../../app/state';
import type { Piece } from '../../engine/player/piece';
import { namesOf, type FileSong } from '../../engine/files/filesong';
import { namesIn } from '../../engine/music/notes';
import { mainPace } from '../../engine/score/pace';
import { isVoice } from '../../engine/score/players';
import {
  hasPickup,
  inTime,
  onlyVoices,
  signatureOf,
  sounding,
  type Sheet,
} from '../../engine/score/sheet';
import { playersOfSheet, sungIn } from '../../engine/score/who';
import { saysOf } from '../../engine/songs/demands';
import type { SongTerms } from '../../engine/songs/library';
import {
  orderOf,
  pageOf,
  readyToAdd,
  usualPick,
  voicesOnPage,
  wholeOf,
  type Picked,
} from '../../engine/songs/offer';
import { playersIn } from '../../engine/songs/views';
import { More } from '../../ui/More';
import { Sheet as Overlay } from '../../ui/Sheet';
import { Terms } from '../../ui/Terms';
import { WordsPicture } from '../../ui/WordsPicture';
import { Bars } from './Bars';
import { keyName } from './Head';
import { hasDrumsIn, heardIn, pieceOfSheet, sayHeard } from './player';
import { Whose } from './Whose';

/** Something found or opened that can be added. */
export interface Offer {
  songs: FileSong[];
  /** Where it is from, for the song's own page: "From the file tune.mid". */
  source: string;
  terms?: SongTerms;
  /** Reads it again with so many quarter notes before the first full bar. */
  again?: (pickup: number) => Promise<FileSong[]>;
}

/** What a page of music says of itself, in a few words: "G major, 3/4, 32 bars". */
export function aboutPage(sheet: Sheet): string {
  const { meter, bars, tempo } = sheet;
  return [
    keyName(sheet.key),
    `${meter.num}/${meter.den}`,
    plural(bars.length - (hasPickup(sheet) ? 1 : 0), 'bar'),
    tempo ? speedPhrase(tempo, tempo * mainPace(inTime(sheet))) : 'no speed on the page',
  ].join(', ');
}

/** How many lines of notes are seen at first. */
const SOME = 4;
/** As many parts are listed before "all of them" is asked for. */
const FEW = 5;

function Parts(props: {
  song: FileSong;
  pick: Picked;
  /** For each voice: who plays it, in words, where it is not the piano. */
  cast: readonly string[];
  /** What each part is called while it plays by itself. */
  called: (voice: number) => string;
  onTune: (voice: number) => void;
  onPlay: (voice: number) => void;
}) {
  const { song, pick, called } = props;
  const [showsAll, setShowsAll] = useState(false);
  const names = useMemo(() => namesOf(song), [song]);
  const about = useMemo(() => {
    const all = sounding(song.sheet);
    return song.sheet.voices.map((_, v) => {
      const midis = all.filter((n) => n.voice === v).map((n) => n.midi);
      if (midis.length === 0) return 'no notes';
      const [low, high] = [Math.min(...midis), Math.max(...midis)];
      const nameOf = namesIn(signatureOf(song.sheet.key));
      return `${plural(midis.length, 'note')}, ${nameOf(low)} to ${nameOf(high)}`;
    });
  }, [song]);
  const many = song.sheet.voices.length;
  const shown = song.sheet.voices
    .map((_, v) => v)
    .filter((v) => showsAll || many <= FEW + 1 || v === pick.tune || v < FEW);
  return (
    <section class="offer-parts" data-testid="offer-parts">
      <h3>Which part do you want to learn?</h3>
      <p class="small muted">
        Your sessions work on that one. All the others are kept with it: they play along when you
        play the song, and each has a switch.
      </p>
      <ul>
        {shown.map((v) => {
          const isTune = v === pick.tune;
          return (
            <li class={isTune ? 'is-tune' : ''} data-testid={`part-${v}`}>
              <label class="part-name">
                <input
                  type="radio"
                  name="tune"
                  checked={isTune}
                  onChange={() => props.onTune(v)}
                  data-testid={`tune-${v}`}
                />
                <span>
                  <strong>{names[v]}</strong>{' '}
                  <span class="small muted">
                    {about[v]}
                    {props.cast[v] && <span data-testid={`cast-${v}`}>, {props.cast[v]}</span>}
                  </span>
                </span>
              </label>
              <button
                type="button"
                onClick={() => props.onPlay(v)}
                aria-label={`${isOn(called(v)) ? 'Stop' : 'Hear'} ${names[v]}`}
                data-testid={`hear-${v}`}
              >
                {isOn(called(v)) ? 'Stop' : 'Hear it'}
              </button>
            </li>
          );
        })}
      </ul>
      {shown.length < many && (
        <More onMore={() => setShowsAll(true)} testId="all-parts">
          Show all {many} parts
        </More>
      )}
    </section>
  );
}

/** For a file that has no bar lines of its own: they can be moved until the strong beats are right. */
function BarLines(props: { song: FileSong; onMove: (before: number) => void }) {
  const { lines } = props.song;
  if (!lines || lines.full <= lines.step) return null;
  const { before, step, full } = lines;
  const counts =
    before === 0
      ? 'on the first beat of a bar'
      : `${beats(before / step)} before the first full bar`;
  const moved = (by: number) => props.onMove((((before + by) % full) + full) % full);
  return (
    <section class="offer-lines" data-testid="offer-lines">
      <h3>Do the bar lines stand right?</h3>
      <p class="small muted">
        This kind of file has no bar lines. Reprise begins it {counts}. When the strong notes do not
        come right after the lines, move them.
      </p>
      <div class="row">
        <button type="button" onClick={() => moved(-step)} data-testid="lines-earlier">
          One beat earlier
        </button>
        <button type="button" onClick={() => moved(step)} data-testid="lines-later">
          One beat later
        </button>
      </div>
    </section>
  );
}

function beats(count: number): string {
  if (Number.isInteger(count)) return plural(count, 'beat');
  const whole = Math.floor(count);
  const rest = count - whole;
  const part = Math.abs(rest - 0.5) < 0.01 ? 'half a beat' : 'a part of a beat';
  return whole ? `${plural(whole, 'beat')} and ${part}` : part;
}

/** A file that holds several songs: the movements of a sonata, or several ways of playing a tune. */
function Which(props: { songs: FileSong[]; at: number; onChoose: (at: number) => void }) {
  const { songs } = props;
  // ("Sonata (2 of 3)" stands behind the number 2 already.)
  const full = songs.map(({ sheet }) => sheet.title.replace(/ \(\d+ of \d+\)$/, ''));
  const areSame = new Set(full).size === 1;
  // What all of them begin with, "French Suite: ", is not said again with each.
  const [start = ''] = /^.*?: /.exec(full[0]!) ?? [];
  const titles = full.every((one) => one.startsWith(start))
    ? full.map((one) => one.slice(start.length))
    : full;
  return (
    <label class="stacked">
      <span>
        {areSame
          ? `There are ${songs.length} of it to choose from`
          : `There are ${songs.length} pieces in it`}
      </span>
      <select
        value={props.at}
        onChange={(event) => props.onChoose(Number(event.currentTarget.value))}
        data-testid="offer-which"
      >
        {songs.map(({ sheet }, i) => (
          <option value={i}>
            {i + 1}. {areSame ? '' : `${titles[i]}: `}
            {aboutPage(sheet)}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Preview(props: {
  offer: Offer;
  /** What its first song is called while it plays where this was opened: it plays on here. */
  called?: string;
  /** What the buttons do. They wait for it, and what goes wrong is said here. */
  onAdd: (offer: Offer, song: FileSong, pick: Picked, waits: boolean) => Promise<void>;
  onClose: () => void;
}) {
  const { offer, called } = props;
  const [songs, setSongs] = useState(offer.songs);
  const [at, setAt] = useState(0);
  const song = songs[at]!;
  const [pick, setPick] = useState<Picked>(() => usualPick(song));
  /** What it is called while it plays, all of it or one part. */
  const name = (at === 0 && called) || `offer ${at}`;
  const partCalled = (voice: number) => `offer ${at} part ${voice}`;
  const [showsAll, setShowsAll] = useState(isOn(name));
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState('');
  // Who plays each part, where the learner has not asked for the piano throughout.
  const { ownSounds } = prefs.value;
  const players = useMemo(
    () => (ownSounds ? playersOfSheet(song.sheet) : song.sheet.voices.map(() => null)),
    [song, ownSounds],
  );
  const sung = useMemo(() => sungIn(song.sheet), [song]);
  const hasDrums = useMemo(() => hasDrumsIn(song.sheet), [song]);
  const isSung = players.some(isVoice);

  const page = useMemo(() => pageOf(song, pick), [song, pick]);
  const nameOf = namesIn(signatureOf(song.sheet.key));
  const { lost, demands } = useMemo(() => readyToAdd(page), [page]);
  const whole = useMemo(() => wholeOf(song), [song]);
  const order = useMemo(() => orderOf(song), [song]);
  const everybody = useMemo(() => playersIn(whole.voices), [whole]);
  const mine = useMemo(() => voicesOnPage(song, pick), [song, pick.tune]);
  const playerOf = (voice: number) =>
    everybody.findIndex(({ voices }) => voices.includes(order.indexOf(voice)));
  const learned = playerOf(pick.tune);
  /** Whose notes are looked at. Null: those of whoever is learned. */
  const [looked, setLooked] = useState<number | null>(null);
  const seen = looked ?? learned;
  /** The part that was heard by itself last. */
  const [solo, setSolo] = useState(-1);
  const alone = useMemo(() => {
    if (solo < 0) return null;
    return { sheet: onlyVoices(song.sheet, [solo]), own: [0], piece: partCalled(solo) };
  }, [song, solo]);
  const isAlone = alone !== null && isOn(alone.piece) && playerOf(solo) === seen;
  const title = [pick.title, pick.composer].filter(Boolean).join(', ');
  /** All of it as it plays, for the picture of its words. */
  const spoken = useMemo(() => {
    const hasWords = song.sheet.bars.some(({ voices }) =>
      voices.some((voice) => voice.some(({ word }) => word)),
    );
    return hasWords ? pieceOfSheet(whole, { name, title: '' }) : null;
  }, [whole, ownSounds]);
  /** Plays something of it, or stops that when it is playing. */
  const hear = (piece: Piece) => {
    if (isOn(piece.name)) return stop();
    setShowsAll(true);
    play(piece);
  };
  const learn = (tune: number) => {
    setPick({ ...pick, tune });
    setLooked(null);
  };

  const choose = (next: number) => {
    setAt(next);
    setPick(usualPick(songs[next]!));
    setLooked(null);
    setSolo(-1);
    setShowsAll(false);
  };
  const move = async (before: number) => {
    stop();
    const read = await offer.again!(before);
    setSongs(read);
    setPick(({ title, composer, tune }) => ({
      title,
      composer,
      tune,
    }));
  };
  const add = async (waits: boolean) => {
    // (Whoever goes to practise it wants quiet for that.)
    if (!waits) stop();
    setIsBusy(true);
    setProblem('');
    try {
      await props.onAdd(offer, song, pick, waits);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
      setIsBusy(false);
    }
  };
  const now = (
    <button
      type="button"
      class={demands.isForLater ? '' : 'primary'}
      disabled={isBusy}
      onClick={() => void add(false)}
      data-testid="add-practise"
    >
      Add it and practise it
    </button>
  );
  const later = (
    <button
      type="button"
      class={demands.isForLater ? 'primary' : ''}
      disabled={isBusy}
      onClick={() => void add(true)}
      data-testid="add-later"
    >
      Add it as a goal for later
    </button>
  );

  return (
    <Overlay
      id="offer"
      tone="rust"
      label="Before it is added"
      title={pick.title || 'A song without a name'}
      onClose={props.onClose}
    >
      <div class="offer" data-testid="offer">
        {songs.length > 1 && <Which songs={songs} at={at} onChoose={choose} />}
        <p data-testid="offer-about">
          <strong>{aboutPage(page)}.</strong> It goes from {nameOf(demands.low)} to{' '}
          {nameOf(demands.high)}. {saysOf(demands)}
        </p>
        <div class="row">
          <button
            type="button"
            onClick={() => hear(pieceOfSheet(whole, { name, title }))}
            data-testid="offer-hear"
          >
            {isOn(name) ? 'Stop' : 'Hear it'}
          </button>
        </div>
        <div class="offer-page">
          <Bars
            {...(isAlone
              ? alone
              : {
                  sheet: whole,
                  own: seen === learned ? mine : everybody[seen]!.voices,
                  piece: name,
                })}
            lines={showsAll ? Infinity : SOME}
            isLookedAt
            label={`The notes of ${pick.title || 'the song'}`}
            follow={showsAll}
            more={
              <More onMore={() => setShowsAll(true)} testId="offer-more">
                Show all {demands.bars} bars
              </More>
            }
            choice={
              everybody.length > 1 && (
                <Whose players={everybody} seen={seen} onSee={setLooked}>
                  {seen === learned ? (
                    <span class="small muted">the part you would learn</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => learn(order[everybody[seen]!.voices[0]!]!)}
                      data-testid="learn-this"
                    >
                      Learn this part instead
                    </button>
                  )}
                </Whose>
              )
            }
          />
        </div>
        {spoken?.words?.length ? <WordsPicture piece={spoken} /> : null}
        {(players.some(Boolean) || hasDrums) && (
          <p class="small muted" data-testid="offer-players">
            {sayHeard(players, hasDrums)}
            {isSung && ' Whoever sings does so on an “ah”, without the words.'}
          </p>
        )}
        {[...song.remarks, ...(lost ? [LOST(lost)] : [])].map((remark) => (
          <p class="note-box" data-testid="offer-remark">
            {remark}
          </p>
        ))}
        {song.sheet.voices.length > 1 && (
          <Parts
            song={song}
            pick={pick}
            cast={players.map((one, v) =>
              one ? `${sung[v] ? 'sung' : 'played'} by ${heardIn([one])}` : '',
            )}
            called={partCalled}
            onTune={learn}
            onPlay={(voice) => {
              setSolo(voice);
              setLooked(playerOf(voice));
              hear(
                pieceOfSheet(
                  onlyVoices(song.sheet, [voice]),
                  { name: partCalled(voice), title: `${namesOf(song)[voice]}, ${title}` },
                  { cast: [players[voice] ?? null] },
                ),
              );
            }}
          />
        )}
        {offer.again && <BarLines song={song} onMove={(before) => void move(before)} />}
        <div class="offer-names">
          <label class="stacked">
            <span>Its name</span>
            <input
              type="text"
              value={pick.title}
              onInput={(event) => setPick({ ...pick, title: event.currentTarget.value })}
              data-testid="offer-title"
            />
          </label>
          <label class="stacked">
            <span>Who wrote it</span>
            <input
              type="text"
              value={pick.composer}
              onInput={(event) => setPick({ ...pick, composer: event.currentTarget.value })}
              data-testid="offer-composer"
            />
          </label>
        </div>
        {offer.terms && <Terms terms={offer.terms} />}
        {problem && (
          <p class="note-box bad" data-testid="offer-problem">
            {problem}
          </p>
        )}
        <div class="row offer-add">{demands.isForLater ? [later, now] : [now, later]}</div>
        <p class="small muted">
          Anything that is not as it should be can be changed afterwards, note by note. The page as
          it arrived is kept beside your own.
        </p>
      </div>
    </Overlay>
  );
}

const LOST = (count: number) =>
  `${plural(count, 'note')} could not be written down just as in the file. You can put ${count === 1 ? 'it' : 'them'} right on the page.`;
