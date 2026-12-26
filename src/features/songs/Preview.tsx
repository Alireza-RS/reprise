// What was understood of a song, before it is added: its notes, its key and
// its time, which part of it is the tune, and what it asks for.

import { useMemo, useState } from 'preact/hooks';
import { listed, plural } from '../../app/format';
import { prefs } from '../../app/state';
import { drumName, drumsUsed } from '../../engine/drums/kit';
import { namesOf, partnersOf, type FileSong } from '../../engine/files/filesong';
import { namesIn } from '../../engine/music/notes';
import { writeSheet } from '../../engine/score/abc';
import {
  hasPickup,
  onlyVoices,
  signatureOf,
  someBars,
  sounding,
  type Sheet,
} from '../../engine/score/sheet';
import { saysOf } from '../../engine/songs/demands';
import type { SongTerms } from '../../engine/songs/library';
import { pageOf, readyToAdd, usualPick, wholeOf, type Picked } from '../../engine/songs/offer';
import { Notation } from '../../ui/Notation';
import { Sheet as Overlay } from '../../ui/Sheet';
import { Terms } from '../../ui/Terms';
import { keyName } from './Head';
import { hasDrumsIn, heardIn, playersOfSheet, sungIn, usePlayer } from './player';
import { PlayerBar } from './PlayerBar';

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
    ...(tempo ? [`${Math.round(tempo)} beats a minute`] : []),
  ].join(', ');
}

/** The first bars of a page, as text for the drawing. */
function beginningOf(sheet: Sheet, bars: number): string {
  const to = Math.min(sheet.bars.length, bars + (hasPickup(sheet) ? 1 : 0));
  const options = { bare: true, open: to < sheet.bars.length };
  return writeSheet(someBars(sheet, 0, to - 1), options).abc;
}

/** How many bars are drawn at first, and how many more each time. */
const SOME = 8;
const MORE = 24;
/** As many parts are listed before "all of them" is asked for. */
const FEW = 5;

function Parts(props: {
  song: FileSong;
  pick: Picked;
  /** For each voice: who plays it, in words, where it is not the piano. */
  cast: readonly string[];
  playing: string | null;
  onTune: (voice: number) => void;
  onOther: (voice: number, comes: boolean) => void;
  onPlay: (voice: number) => void;
}) {
  const { song, pick } = props;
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
      <h3>Which part is the tune?</h3>
      <p class="small muted">
        This is the line you will practise. The others can come along: they stand under it on the
        page, and are there when you are ready for both hands.
      </p>
      <ul>
        {shown.map((v) => {
          const isTune = v === pick.tune;
          const isOther = pick.others.includes(v);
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
              {isTune ? (
                <span class="pill good">the tune</span>
              ) : (
                <label class="part-comes">
                  <input
                    type="checkbox"
                    checked={isOther}
                    onChange={(event) => props.onOther(v, event.currentTarget.checked)}
                    data-testid={`comes-${v}`}
                  />
                  <span>comes along</span>
                </label>
              )}
              <button
                type="button"
                class="quiet"
                onClick={() => props.onPlay(v)}
                aria-label={`${props.playing === `part-${v}` ? 'Stop' : 'Hear'} ${names[v]}`}
                data-testid={`hear-${v}`}
              >
                {props.playing === `part-${v}` ? 'Stop' : 'Hear it'}
              </button>
            </li>
          );
        })}
      </ul>
      {shown.length < many && (
        <button
          type="button"
          class="quiet"
          onClick={() => setShowsAll(true)}
          data-testid="all-parts"
        >
          Show all {many} parts
        </button>
      )}
    </section>
  );
}

/** The drums of a file: they are not a part on the page, and they can come along all the same. */
function Drums(props: {
  sheet: Sheet;
  comes: boolean;
  isPlaying: boolean;
  onComes: (comes: boolean) => void;
  onPlay: () => void;
}) {
  const { sheet } = props;
  const about = useMemo(() => {
    const bars = sheet.bars.map(({ drums }) => drums);
    const strokes = bars.reduce((sum, bar) => sum + (bar?.length ?? 0), 0);
    const used = drumsUsed(bars).map((key) => drumName(key).toLowerCase());
    const named = used.length > MANY_DRUMS ? [...used.slice(0, MANY_DRUMS), 'more'] : used;
    return `${plural(strokes, 'stroke')}: ${listed(named)}`;
  }, [sheet]);
  return (
    <section class="offer-parts offer-drums" data-testid="offer-drums">
      <h3>Its drums</h3>
      <p class="small muted">
        They are not printed. They are heard when the song plays, and they can keep the beat while
        you practise, in place of the click.
      </p>
      <ul>
        <li>
          <span class="part-name">
            <span>
              <strong>Drums</strong>{' '}
              <span class="small muted" data-testid="drums-about">
                {about}
              </span>
            </span>
          </span>
          <label class="part-comes">
            <input
              type="checkbox"
              checked={props.comes}
              onChange={(event) => props.onComes(event.currentTarget.checked)}
              data-testid="comes-drums"
            />
            <span>come along</span>
          </label>
          <button type="button" class="quiet" onClick={props.onPlay} data-testid="hear-drums">
            {props.isPlaying ? 'Stop' : 'Hear them'}
          </button>
        </li>
      </ul>
    </section>
  );
}
/** As many drums are named before "and more". */
const MANY_DRUMS = 5;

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
  const titles = songs.map(({ sheet }) => sheet.title.replace(/ \(\d+ of \d+\)$/, ''));
  const areSame = new Set(titles).size === 1;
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
  /** What the buttons do. They wait for it, and what goes wrong is said here. */
  onAdd: (offer: Offer, page: Sheet, waits: boolean) => Promise<void>;
  onClose: () => void;
}) {
  const { offer } = props;
  const [songs, setSongs] = useState(offer.songs);
  const [at, setAt] = useState(0);
  const song = songs[at]!;
  const [pick, setPick] = useState<Picked>(() => usualPick(song));
  const [bars, setBars] = useState(SOME);
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const player = usePlayer();
  const { playing, play, stop } = player;
  // Who plays each part, where the learner has not asked for the piano throughout.
  const { ownSounds } = prefs.value;
  const players = useMemo(
    () => (ownSounds ? playersOfSheet(song.sheet) : song.sheet.voices.map(() => null)),
    [song, ownSounds],
  );
  const sung = useMemo(() => sungIn(song.sheet), [song]);
  const hasDrums = useMemo(() => hasDrumsIn(song.sheet), [song]);
  const standsIn = players.some((one, v) => one && sung[v]);

  const page = useMemo(() => pageOf(song, pick), [song, pick]);
  const nameOf = namesIn(signatureOf(song.sheet.key));
  const { lost, demands } = useMemo(() => readyToAdd(page), [page]);
  const total = demands.bars;
  const drawn = useMemo(() => beginningOf(page, bars), [page, bars]);

  const choose = (next: number) => {
    stop();
    setAt(next);
    setPick(usualPick(songs[next]!));
    setBars(SOME);
  };
  const move = async (before: number) => {
    stop();
    const read = await offer.again!(before);
    setSongs(read);
    setPick(({ title, composer, tune, others, drums }) => ({
      title,
      composer,
      tune,
      others,
      ...(drums === undefined ? {} : { drums }),
    }));
  };
  const add = async (waits: boolean) => {
    stop();
    setIsBusy(true);
    setProblem('');
    try {
      await props.onAdd(offer, page, waits);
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
        <div class="offer-page">
          <Notation abc={drawn} label={`The first bars of ${pick.title || 'the song'}`} follow />
        </div>
        <div class="row">
          <button
            type="button"
            onClick={() => (playing === 'page' ? stop() : play('page', wholeOf(song, pick.tune)))}
            data-testid="offer-hear"
          >
            {playing === 'page' ? 'Stop' : 'Hear it'}
          </button>
          {bars < total && (
            <button
              type="button"
              class="quiet"
              onClick={() => setBars(bars + MORE)}
              data-testid="offer-more"
            >
              Show more of its {total} bars
            </button>
          )}
        </div>
        {(players.some(Boolean) || hasDrums) && (
          <p class="small muted" data-testid="offer-players">
            Played by {heardIn(players, hasDrums)}.
            {standsIn &&
              ' What is sung is bowed: nobody has given away recordings of singers without conditions.'}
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
              one ? `${sung[v] ? 'sung, played here by' : 'played by'} ${heardIn([one])}` : '',
            )}
            playing={playing}
            onTune={(tune) => {
              stop();
              setPick({ ...pick, tune, others: partnersOf(song, tune) });
            }}
            onOther={(voice, comes) =>
              setPick({
                ...pick,
                others: comes
                  ? [...pick.others, voice].sort((a, b) => a - b)
                  : pick.others.filter((v) => v !== voice),
              })
            }
            onPlay={(voice) =>
              playing === `part-${voice}`
                ? stop()
                : play(`part-${voice}`, onlyVoices(song.sheet, [voice]), undefined, [
                    players[voice] ?? null,
                  ])
            }
          />
        )}
        {hasDrums && (
          <Drums
            sheet={song.sheet}
            comes={pick.drums !== false}
            isPlaying={playing === 'drums'}
            onComes={(comes) => setPick({ ...pick, drums: comes })}
            onPlay={() =>
              playing === 'drums'
                ? stop()
                : play('drums', song.sheet, undefined, undefined, {
                    voices: song.sheet.voices.map((_, v) => v),
                  })
            }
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
        <PlayerBar player={player} />
      </div>
    </Overlay>
  );
}

const LOST = (count: number) =>
  `${plural(count, 'note')} could not be written down just as in the file. You can put ${count === 1 ? 'it' : 'them'} right on the page.`;
