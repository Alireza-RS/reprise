// What was understood of a song, before it is added: its notes, its key and
// its time, which part of it is the tune, and what it asks for.

import { useSignal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useCallback, useMemo, useState } from 'preact/hooks';
import { plural, speedPhrase } from '../../app/format';
import { isOn, play, resumeOf, setSilent, silent, stop } from '../../app/player';
import { prefs } from '../../app/state';
import type { Piece, Seats } from '../../engine/player/piece';
import { keptOf } from '../../engine/player/stage';
import { namesOf, type FileSong } from '../../engine/files/filesong';
import { namesIn } from '../../engine/music/notes';
import { mainPace } from '../../engine/score/pace';
import { isVoice } from '../../engine/score/players';
import { hasPickup, inTime, signatureOf, sounding, type Sheet } from '../../engine/score/sheet';
import { playersOfSheet } from '../../engine/score/who';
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
import { Fold } from '../../ui/Fold';
import { NotesWindow } from '../../ui/NotesWindow';
import { Terms } from '../../ui/Terms';
import { keyName } from './Head';
import { hasDrumsIn, partOfVoice, pieceOfSheet, sayHeard } from './player';
import { WholeSheet } from './WholeSheet';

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

/** Whose notes are seen. That is the part that is going to be learned, too. */
function WhichPart(props: {
  song: FileSong;
  tune: number;
  onTune: (voice: number) => void;
  /** Whether nobody else is heard just now, and how to change that. Null where nobody else plays. */
  alone: { isIt: boolean; turn: () => void } | null;
}) {
  const { song, alone } = props;
  const { sheet } = song;
  const names = useMemo(() => namesOf(song), [song]);
  const about = useMemo(() => {
    const all = sounding(sheet);
    const nameOf = namesIn(signatureOf(sheet.key));
    return sheet.voices.map((_, v) => {
      const midis = all.filter((n) => n.voice === v).map((n) => n.midi);
      if (midis.length === 0) return 'no notes';
      const [low, high] = [Math.min(...midis), Math.max(...midis)];
      return `${plural(midis.length, 'note')}, ${nameOf(low)} to ${nameOf(high)}`;
    });
  }, [song]);
  return (
    <div class="row whose-notes">
      <label>
        The part to learn:{' '}
        <select
          value={props.tune}
          onChange={(event) => props.onTune(Number(event.currentTarget.value))}
          data-testid="offer-part"
        >
          {names.map((name, v) => (
            <option value={v}>
              {name} ({about[v]})
            </option>
          ))}
        </select>
      </label>
      {alone && (
        <button type="button" onClick={alone.turn} data-testid="hear-part">
          {alone.isIt ? 'Hear everybody' : 'Hear only this one'}
        </button>
      )}
    </div>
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
  /** What it is called while it plays. */
  const name = (at === 0 && called) || `offer ${at}`;
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState('');
  // Who plays each part, where the learner has not asked for the piano throughout.
  const { ownSounds } = prefs.value;
  const players = useMemo(
    () => (ownSounds ? playersOfSheet(song.sheet) : song.sheet.voices.map(() => null)),
    [song, ownSounds],
  );
  const hasDrums = useMemo(() => hasDrumsIn(song.sheet), [song]);
  const isPlayed = players.some(Boolean) || hasDrums;

  const page = useMemo(() => pageOf(song, pick), [song, pick]);
  const nameOf = namesIn(signatureOf(song.sheet.key));
  const { lost, demands } = useMemo(() => readyToAdd(page), [page]);
  const whole = useMemo(() => wholeOf(song), [song]);
  const order = useMemo(() => orderOf(song), [song]);
  const mine = useMemo(() => voicesOnPage(song, pick), [song, pick.tune]);
  const title = [pick.title, pick.composer].filter(Boolean).join(', ');
  /** Who has been given another seat on its stage. That goes with it when it is added. */
  const seats = useSignal<Seats>(new Map());
  const made = useMemo(
    () =>
      pieceOfSheet(whole, {
        ...{ name, title: '' },
        seats: () => seats.value,
        onSeats: (next) => void (seats.value = next),
      }),
    [whole, name, ownSounds],
  );
  const piece = useMemo((): Piece => ({ ...made, title }), [made, title]);
  /** Everybody in the player but the one who plays a voice of the file. */
  const othersOf = (voice: number): string[] => {
    const own = partOfVoice(whole, order.indexOf(voice));
    return piece.parts.flatMap(({ id, isUnheard }) => (isUnheard || id === own ? [] : [id]));
  };
  const others = useMemo(() => othersOf(pick.tune), [piece, order, pick.tune]);
  const isAlone = isOn(name) && others.length > 0 && others.every((id) => silent.value.has(id));
  const turnAlone = () => {
    if (!isOn(name)) return play({ ...piece, silent: () => others });
    setSilent(isAlone ? (piece.silent?.() ?? []) : others);
    resumeOf(name)?.();
  };
  /** What its words mean: that stands beside the notes, which are too long to look for it at their end. */
  const said = useSignal<ComponentChildren>(null);
  const saidIn = useCallback((list: ComponentChildren) => void (said.value = list), []);
  const learn = (tune: number) => {
    setPick({ ...pick, tune });
    if (isAlone) setSilent(othersOf(tune));
  };

  const choose = (next: number) => {
    if (isOn(name)) stop();
    seats.value = new Map();
    setAt(next);
    setPick(usualPick(songs[next]!));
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
      const arranged = { ...pick, seats: keptOf(piece.parts, seats.peek()) };
      await props.onAdd(offer, song, arranged, waits);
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

  const beside = (
    <div class="offer">
      {songs.length > 1 && <Which songs={songs} at={at} onChoose={choose} />}
      <p data-testid="offer-about">
        <strong>{aboutPage(page)}.</strong> It goes from {nameOf(demands.low)} to{' '}
        {nameOf(demands.high)}. {saysOf(demands)}
      </p>
      {[...song.remarks, ...(lost ? [LOST(lost)] : [])].map((remark) => (
        <p class="note-box" data-testid="offer-remark">
          {remark}
        </p>
      ))}
      {offer.again && <BarLines song={song} onMove={(before) => void move(before)} />}
      <Fold name="offer names">
        <summary>Change its name, or who wrote it</summary>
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
      </Fold>
      {said.value && (
        <Fold name="offer words">
          <summary>What the words over the notes mean</summary>
          {said}
        </Fold>
      )}
      {(isPlayed || offer.terms) && (
        <Fold name="offer source">
          <summary>
            {!isPlayed
              ? 'Where it is from'
              : `Who plays in it${offer.terms ? ', and where it is from' : ''}`}
          </summary>
          {isPlayed && (
            <p class="small muted" data-testid="offer-players">
              {sayHeard(players, hasDrums)}
              {players.some(isVoice) && ' Whoever sings does so on an “ah”, without the words.'}
            </p>
          )}
          {offer.terms && <Terms terms={offer.terms} />}
        </Fold>
      )}
      <p class="small muted">
        {song.sheet.voices.length > 1 && 'The other parts are kept with it, and play along. '}
        Whatever is not right can be changed afterwards, note by note.
      </p>
    </div>
  );
  return (
    <NotesWindow
      id="offer"
      tone="rust"
      label="Before it is added"
      title={pick.title || 'A song without a name'}
      onClose={props.onClose}
      piece={piece}
      choice={
        song.sheet.voices.length > 1 && (
          <WhichPart
            song={song}
            tune={pick.tune}
            onTune={learn}
            alone={others.length > 0 ? { isIt: isAlone, turn: turnAlone } : null}
          />
        )
      }
      notes={
        <WholeSheet
          key={at}
          sheet={whole}
          own={mine}
          piece={name}
          label={`The notes of ${pick.title || 'the song'}`}
          saidIn={saidIn}
        />
      }
      beside={{
        name: 'Add it',
        what: beside,
        foot: (
          <>
            {problem && (
              <p class="note-box bad" data-testid="offer-problem">
                {problem}
              </p>
            )}
            <div class="row offer-add">{demands.isForLater ? [later, now] : [now, later]}</div>
          </>
        ),
      }}
    />
  );
}

const LOST = (count: number) =>
  `${plural(count, 'note')} could not be written down just as in the file. You can put ${count === 1 ? 'it' : 'them'} right on the page.`;
