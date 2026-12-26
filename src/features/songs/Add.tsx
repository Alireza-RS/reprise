// Adding a song. One question comes first: which song? Everything that has it
// is asked at once, and each answer can be seen and heard before it is added.
// Below that stand the two other ways in: a page of notes, and a file.

import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { plural } from '../../app/format';
import { useSettled } from '../../app/hooks';
import { NoAnswer } from '../../app/host';
import { isOn, play, stop } from '../../app/player';
import { go, href } from '../../app/router';
import { addSongs, chooseSong, keepSong, putDoc, songs } from '../../app/state';
import { FileTrouble } from '../../engine/files/filesong';
import { asText, isRecording, readSongFile, SONG_FILES } from '../../engine/files/read';
import { saysOf } from '../../engine/songs/demands';
import { vinylKey } from '../../engine/songs/library';
import {
  firstBars,
  pageOf,
  placesOn,
  readyToAdd,
  toKeep,
  usualPick,
  wholeOf,
  type ToKeep,
} from '../../engine/songs/offer';
import {
  find,
  KINDS,
  kindsOf,
  searched,
  type Found,
  type Kind,
  type Piece,
} from '../../engine/songs/pieces';
import { PageTop } from '../../ui/PageTop';
import { findHits } from '../charts/book';
import { HitList } from '../charts/HitsScreen';
import { useSheets } from '../charts/own';
import type { Entry } from '../../engine/charts/book';
import { openRecording } from '../recording/take';
import {
  chordSites,
  fetchFolkTune,
  fetchPiece,
  findFolkTunes,
  findPieces,
  findPrinted,
  isSilent,
  museScoreSearch,
  onAButton,
  SESSION_TERMS,
  whyNoPiece,
  type FolkTune,
  type PrintedPage,
} from './libraries';
import { Bars } from './Bars';
import { listChanged } from './fresh';
import { ListLine } from './ListLine';
import { takeBeat } from './ownbeat';
import { pieceOfSheet } from './player';
import { aboutPage, Preview, type Offer } from './Preview';
import { Unfinished } from './screens';
import { isSound, useSoundFiles } from './soundfiles';
import { takeTracks } from './tracks';

/** How long the words stand still before the list follows them, and before its first pieces are fetched. */
const LIST_AFTER = 180;
const NOTES_AFTER = 800;
/** As many are listed at once, and as many show their notes without being asked. */
const LISTED = 6;
const SHOWN = 3;
/** Bars of a piece that are drawn in the list. Twice as many are played. */
const TASTE = 4;

const EXAMPLES = ['Für Elise', 'Scarborough Fair', 'Clair de lune', 'The Entertainer'];

// ---- adding -------------------------------------------------------------------------

/** What has been added from this page, by the name of the find it came from. */
interface Added {
  id: string;
  title: string;
  waits: boolean;
  isNew: boolean;
}

/** Puts a page into the library. Returns where it is now. */
async function keep(offer: Offer, { page, others }: ToKeep, waits: boolean): Promise<Added> {
  const { abc } = readyToAdd(page);
  const title = page.title || 'A song without a name';
  const { id, isNew } = await keepSong({
    title,
    abc,
    source: offer.source,
    ...(offer.terms ? { terms: offer.terms } : {}),
    ...(others
      ? { others: { abc: asText(others.page).abc, before: others.before, after: others.after } }
      : {}),
    ...(waits ? { waits } : {}),
  });
  return { id, title, waits, isNew };
}

function AddedLine({ added }: { added: Added }) {
  return (
    <p class="note-box good" data-testid="added">
      {added.isNew ? 'It is in your songs now' : 'You have it in your songs already'}
      {added.waits ? ', as a goal for later' : ''}.{' '}
      <a href={href(`song/${added.id}`)} data-testid="open-added">
        Open {added.title}
      </a>
    </p>
  );
}

// ---- one find -------------------------------------------------------------------------

interface FindProps {
  name: string;
  title: string;
  by: string;
  detail: string;
  library: string;
  /** Who plays in it, where its library says. */
  forWhat?: string;
  /** What is said in place of its buttons, where its library does not let this page fetch it. */
  silent?: ComponentChildren;
  /** Fetches it from where it is. */
  take: () => Promise<Offer>;
  why: (error: unknown) => ComponentChildren;
  /** Shows its notes without being asked. */
  isShown: boolean;
  added: Added | undefined;
  onLook: (offer: Offer) => void;
  onAdded: (added: Added) => void;
}

function Find(props: FindProps) {
  const { name, title, by, detail, take, added } = props;
  /** What it is called while it plays. */
  const called = `find ${name}`;
  const plays = isOn(called);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [trouble, setTrouble] = useState<ComponentChildren>(null);
  const isThere = useRef(true);
  useEffect(
    () => () => {
      isThere.current = false;
    },
    [],
  );

  const get = async (): Promise<Offer | null> => {
    if (offer) return offer;
    setIsBusy(true);
    setTrouble(null);
    try {
      const got = await take();
      if (isThere.current) setOffer(got);
      return got;
    } catch (error) {
      if (isThere.current) setTrouble(props.why(error));
      return null;
    } finally {
      if (isThere.current) setIsBusy(false);
    }
  };
  useEffect(() => {
    // (A library that is known to keep its files from this page is not asked for them.)
    if (props.isShown && !props.silent) void get();
  }, [props.isShown]);

  const usual = useMemo(() => {
    if (!offer) return null;
    const [song] = offer.songs as [Offer['songs'][number]];
    const pick = usualPick(song);
    const page = pageOf(song, pick);
    const first = firstBars(page, TASTE, true);
    return { page, first, find: placesOn(song, pick), ...readyToAdd(page) };
  }, [offer]);
  // Who plays is said once: some libraries say it in the detail as well.
  const forWhat = props.forWhat ?? '';
  const about =
    forWhat && detail.endsWith(forWhat)
      ? detail.slice(0, -forWhat.length).replace(/[. ]+$/, '')
      : detail;

  const look = async () => {
    stop();
    const got = await get();
    if (got) props.onLook(got);
  };
  /** Every find can be heard: its notes are fetched when somebody asks for them. */
  const hear = async () => {
    if (plays) return stop();
    const got = await get();
    if (!got || !isThere.current) return;
    const [song] = got.songs as [Offer['songs'][number]];
    const about = { name: called, title: [title, by].filter(Boolean).join(', ') };
    play(pieceOfSheet(wholeOf(song), about));
  };
  const add = async () => {
    stop();
    const got = await get();
    if (!got) return;
    // Where there is a choice, it is the learner's.
    if (got.songs.length > 1) return props.onLook(got);
    const [song] = got.songs as [Offer['songs'][number]];
    const all = toKeep(song, usualPick(song));
    try {
      props.onAdded(await keep(got, all, readyToAdd(all.page).demands.isForLater));
    } catch (error) {
      setTrouble(error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <li class="find" data-testid={`find-${name}`}>
      <div class="find-name">
        <h3>
          <button type="button" class="find-title" onClick={() => void look()} data-testid="look">
            {title}
          </button>
        </h3>
        <span class="small muted">
          {[by, about].filter(Boolean).join('. ')} <span class="pill">{props.library}</span>
        </span>
        {forWhat && (
          <span class="plays" data-testid="find-plays">
            <span class="muted">For</span> {forWhat}
          </span>
        )}
      </div>
      {usual && (
        <div class="find-notes">
          <Bars
            page={usual.page}
            first={usual.first}
            turns={TASTE}
            piece={called}
            find={usual.find}
            isTune
            label={`The first bars of ${title}`}
            size={0.8}
          />
          <p class="small muted" data-testid="find-about">
            {offer!.songs.length > 1 ? `${offer!.songs.length} to choose from. The first: ` : ''}
            {aboutPage(usual.page)}. {saysOf(usual.demands)}
          </p>
        </div>
      )}
      {trouble && (
        <div class="note-box warn" data-testid="find-trouble">
          {trouble}
        </div>
      )}
      {added ? (
        <AddedLine added={added} />
      ) : props.silent ? (
        <p class="small muted" data-testid="find-silent">
          {props.silent}
        </p>
      ) : (
        <div class="row">
          <button
            type="button"
            disabled={isBusy && !plays}
            onClick={() => void hear()}
            data-testid="find-hear"
          >
            {plays ? 'Stop' : 'Hear it'}
          </button>
          <button
            type="button"
            class={usual ? 'primary' : ''}
            disabled={isBusy}
            onClick={() => void add()}
            data-testid="find-add"
          >
            {offer && offer.songs.length > 1 ? 'Choose and add' : 'Add it'}
          </button>
          <button type="button" class="quiet" disabled={isBusy} onClick={() => void look()}>
            {isBusy ? 'Fetching its notes …' : usual ? 'Look closer' : 'Show its notes'}
          </button>
        </div>
      )}
    </li>
  );
}

// ---- what the search finds ---------------------------------------------------------------

interface Hand {
  added: ReadonlyMap<string, Added>;
  onLook: (name: string, offer: Offer) => void;
  onAdded: (name: string, added: Added) => void;
}

const takePiece = (piece: Piece) => async (): Promise<Offer> => ({
  songs: await fetchPiece(piece),
  source: `From ${piece.terms.library}`,
  terms: piece.terms,
});

/** A library that does not let a web page read its files still gives them to a browser. */
function whyNot(error: unknown, piece: Piece): ComponentChildren {
  const says = whyNoPiece(error, piece.terms.library);
  const why = error instanceof NoAnswer ? error.why : undefined;
  const to = (url: string, words: string) => (
    <a href={url} target="_blank" rel="noreferrer">
      {words}
    </a>
  );
  if (why === 'refused')
    return (
      <>
        {says} You can fetch it yourself: {to(piece.sites[0]![0]!, 'save its file')}, and drop it on
        this page.
      </>
    );
  if (why === 'missing' && piece.terms.url)
    return (
      <>
        {says} Perhaps {to(piece.terms.url, 'its page there')} knows where it has gone.
      </>
    );
  return says;
}

/** A library that keeps its files from web pages. Said before anybody has waited for nothing. */
const Silent = ({ piece }: { piece: Piece }) => (
  <>
    {piece.terms.library} does not let a web page fetch its files.{' '}
    <a href={piece.sites[0]![0]!} target="_blank" rel="noreferrer">
      Save its file
    </a>{' '}
    yourself and drop it on this page, or use Reprise inside Obsidian, which fetches it for you.
  </>
);

function FreePieces(props: Hand & { found: Found<Piece>; words: string }) {
  const { found, words } = props;
  const [count, setCount] = useState(LISTED);
  const [kind, setKind] = useState<Kind | null>(null);
  useLayoutEffect(() => {
    setCount(LISTED);
    setKind(null);
  }, [words]);
  const settled = useSettled(words, NOTES_AFTER);
  const { isWhole } = found;
  /** Who plays in what was found, and in how many of them. */
  const kinds = useMemo(
    () =>
      KINDS.map((one) => ({
        ...one,
        count: found.items.filter((piece) => kindsOf(piece).includes(one.kind)).length,
      })).filter((one) => one.count > 0),
    [found],
  );
  const items = useMemo(() => {
    const wanted = kind
      ? found.items.filter((piece) => kindsOf(piece).includes(kind))
      : found.items;
    // What can be heard here comes first. Among those the order of the search holds.
    return [...wanted.filter((piece) => !isSilent(piece)), ...wanted.filter(isSilent)];
  }, [found, kind]);
  if (found.items.length === 0)
    return (
      <p class="muted" data-testid="nothing-free">
        None of the free libraries that Reprise knows by heart has it.
      </p>
    );
  const choose = (one: Kind | null) => {
    setKind(one);
    setCount(LISTED);
  };
  return (
    <section data-testid="free-pieces">
      <h2>{isWhole ? 'Free to add' : 'Nothing has all of these words. The nearest are'}</h2>
      {kinds.length > 1 && (
        <div class="row left kinds" role="group" aria-label="Who plays" data-testid="kinds">
          <button
            type="button"
            class={`chip ${kind === null ? 'on' : ''}`}
            aria-pressed={kind === null}
            onClick={() => choose(null)}
            data-testid="kind-all"
          >
            All {found.items.length}
          </button>
          {kinds.map((one) => (
            <button
              type="button"
              class={`chip ${kind === one.kind ? 'on' : ''}`}
              aria-pressed={kind === one.kind}
              onClick={() => choose(one.kind)}
              data-testid={`kind-${one.kind}`}
            >
              {one.called} {one.count}
            </button>
          ))}
        </div>
      )}
      <ul class="finds">
        {items.slice(0, count).map((piece, i) => {
          const name = `piece-${piece.sites[0]![0]}`;
          return (
            <Find
              key={name}
              name={name}
              title={piece.title}
              by={piece.by}
              detail={piece.detail}
              library={piece.terms.library}
              forWhat={piece.forWhat}
              {...(isSilent(piece) ? { silent: <Silent piece={piece} /> } : {})}
              take={takePiece(piece)}
              why={(error) => whyNot(error, piece)}
              isShown={i < SHOWN && settled === words}
              added={props.added.get(name)}
              onLook={(offer) => props.onLook(name, offer)}
              onAdded={(added) => props.onAdded(name, added)}
            />
          );
        })}
      </ul>
      {count < items.length && (
        <button
          type="button"
          class="quiet"
          onClick={() => setCount(count + 2 * LISTED)}
          data-testid="more-pieces"
        >
          Show more of {items.length}
        </button>
      )}
    </section>
  );
}

/** As many hits are shown here. The page of the hits has all of them. */
const HITS = 4;

/** Songs of the charts, whose chords the app has. Only where all of the words fit. */
function Hits({ words }: { words: string }) {
  const [found, setFound] = useState<Found<Entry> | null>(null);
  useEffect(() => {
    let isWanted = true;
    findHits(words).then(
      (hits) => isWanted && setFound(hits),
      () => isWanted && setFound(null),
    );
    return () => {
      isWanted = false;
    };
  }, [words]);
  const items = found?.isWhole ? found.items : [];
  if (items.length === 0) return null;
  return (
    <section data-testid="hits-found" data-count={items.length}>
      <h2>Hits to play along with</h2>
      <p class="small muted">
        Their chords, bar by bar, with a band that plays them and with their words when you want
        them. The tune is not there.
      </p>
      <HitList hits={items.slice(0, HITS).map((entry) => ({ entry }))} />
      {items.length > HITS && (
        <a href={href(`hits/${encodeURIComponent(words)}`)} data-testid="all-hits">
          See all {items.length}
        </a>
      )}
    </section>
  );
}

/** What a site answers while the learner waits. */
type Asked<T> = { is: 'asking' } | { is: 'there'; items: T[] } | { is: 'refused' };

function useAsked<T>(words: string, ask: (words: string) => Promise<T[]>): Asked<T> | null {
  const [state, setState] = useState<{ words: string; asked: Asked<T> } | null>(null);
  useEffect(() => {
    if (!words) return;
    let isWanted = true;
    const say = (asked: Asked<T>) => {
      if (isWanted) setState({ words, asked });
    };
    say({ is: 'asking' });
    ask(words).then(
      (items) => say({ is: 'there', items }),
      () => say({ is: 'refused' }),
    );
    return () => {
      isWanted = false;
    };
  }, [words]);
  return state?.words === words ? state.asked : null;
}

function FolkTunes(props: Hand & { words: string }) {
  const asked = useAsked<FolkTune>(props.words, findFolkTunes);
  const [showsAll, setShowsAll] = useState(false);
  if (!asked) return null;
  const site = `https://thesession.org/tunes/search?q=${encodeURIComponent(props.words)}`;
  const items = asked.is === 'there' ? asked.items : [];
  return (
    <section data-testid="folk-tunes">
      <h2>Dances and folk tunes</h2>
      {asked.is === 'asking' && <p class="muted">Asking The Session …</p>}
      {asked.is === 'refused' && (
        <p class="muted">
          The Session gave the app no answer.{' '}
          <a href={site} target="_blank" rel="noreferrer">
            Look there yourself
          </a>
          , and drop the file of the tune on this page.
        </p>
      )}
      {asked.is === 'there' && items.length === 0 && (
        <p class="muted">
          The Session, where players of Irish music share tunes, does not have it.
        </p>
      )}
      <ul class="finds">
        {items.slice(0, showsAll ? undefined : SHOWN).map((tune) => {
          const name = `tune-${tune.id}`;
          return (
            <Find
              key={name}
              name={name}
              title={tune.name}
              by="Traditional"
              detail={tune.type}
              library={SESSION_TERMS.library}
              take={async () => ({
                songs: await fetchFolkTune(tune),
                source: 'From The Session',
                terms: { ...SESSION_TERMS, url: tune.url },
              })}
              why={(error) => whyNoPiece(error, SESSION_TERMS.library)}
              isShown={false}
              added={props.added.get(name)}
              onLook={(offer) => props.onLook(name, offer)}
              onAdded={(added) => props.onAdded(name, added)}
            />
          );
        })}
      </ul>
      {!showsAll && items.length > SHOWN && (
        <button type="button" class="quiet" onClick={() => setShowsAll(true)}>
          Show all {items.length}
        </button>
      )}
    </section>
  );
}

/** A free program that reads notes from a picture. It is far too large to be a part of this app. */
const Audiveris = () => (
  <a href="https://github.com/Audiveris/audiveris" target="_blank" rel="noreferrer">
    Audiveris
  </a>
);

/** How a shop says that each instrument of a song is had by itself (looked at on 26 December 2026). */
const ONE_BY_ONE =
  'https://www.karaoke-version.com/blog/1560-isolate-and-download-each-track-separately-on-version-karaoke.html';

/**
 * Songs that are still in copyright are in no free library. People share their own versions of
 * them, often for a whole band, at MuseScore.com, which no program may search. So the way there
 * is said step by step, where nobody can miss it.
 */
function NewerSong({ words, onChoose }: { words: string; onChoose: () => void }) {
  const named = words.trim();
  const there = (
    <a
      class="button"
      href={museScoreSearch(named)}
      target="_blank"
      rel="noreferrer"
      data-testid="at-musescore"
    >
      {named ? `Look for “${onAButton(named)}” at MuseScore.com` : 'Open MuseScore.com'}
    </a>
  );
  const choose = (
    <button type="button" onClick={onChoose} data-testid="choose-saved">
      Choose the saved file
    </button>
  );
  // While something is looked for, what was found should not be pushed off the page.
  if (named)
    return (
      <section class="card newer is-short" data-testid="newer-song">
        <p class="newer-says">
          <strong>A newer song?</strong> The free libraries hold music whose writers died long ago.
          People share their own versions of newer songs at MuseScore.com.
        </p>
        <ol class="steps">
          <li>{there}</li>
          <li>
            <p>Save its file there, the kind called MuseScore.</p>
          </li>
          <li>{choose}</li>
        </ol>
      </section>
    );
  return (
    <section class="card newer" data-testid="newer-song">
      <h2>A newer song</h2>
      <p>
        The free libraries hold music whose writers died long ago. Newer songs, from film tunes to
        rap, are shared by people who wrote them out, often for a whole band, at MuseScore.com. No
        app may fetch from there by itself, so it takes three steps.
      </p>
      <ol class="steps">
        <li>
          {there}
          <p class="small muted">
            It opens in your browser. Listen to the versions there and pick the one you like.
          </p>
        </li>
        <li>
          <p>
            Save its file there with Download. Of the kinds the site offers, take the one called
            MuseScore: it keeps the most of what was written.
          </p>
          <p class="small muted">
            Its other kinds with notes in them work as well. A PDF or an MP3 does not: the one is a
            picture, the other a recording. For many songs the site asks for its paid plan at this
            step.
          </p>
        </li>
        <li>
          {choose}
          <p class="small muted">
            Or drop it anywhere on this page. Every part with notes comes in, and so do its drums.
            You see and hear it before it is added.
          </p>
        </li>
      </ol>
      <p>
        What comes from there are notes, and the app plays them. To hear a famous song close to its
        record, with a switch for each instrument, its sound has to come in separate files. Some
        shops for backing tracks have that, played anew by studio musicians. At Karaoke Version, for
        one, you buy the song once, mute everything but one instrument, download, and do the same
        for the next:{' '}
        <a href={ONE_BY_ONE} target="_blank" rel="noreferrer">
          how it is done there
        </a>
        . Then choose all of its files at once, at “A song in separate sound files” below.
      </p>
    </section>
  );
}

/** Pictures of printed pages, and where the chords of nearly every song are written down. */
function Elsewhere({ words }: { words: string }) {
  const asked = useAsked<PrintedPage>(words, findPrinted);
  if (!asked) return null;
  const items = asked.is === 'there' ? asked.items : [];
  return (
    <section data-testid="elsewhere">
      <h2>Elsewhere</h2>
      <p>
        <strong>Only the chords</strong> of nearly every song are written down, by people who play
        it, at Ultimate Guitar. Chordify works them out from a recording by itself.
      </p>
      <div class="row left">
        {chordSites(words).map(({ site, url }) => (
          <a class="button" href={url} target="_blank" rel="noreferrer">
            Look at {site}
          </a>
        ))}
        <a
          class="button"
          href={href(`sheet/new/${encodeURIComponent(words)}`)}
          data-testid="paste-found"
        >
          Paste what you found
        </a>
      </div>
      {asked.is === 'asking' && <p class="muted">Asking IMSLP for printed pages …</p>}
      {(items.length > 0 || asked.is === 'refused') && (
        <>
          <p>
            <strong>Printed pages</strong> of older music are at IMSLP, as pictures. Put the notes
            of one in yourself, or have a program read them: <Audiveris /> is free, runs on Windows,
            Mac and Linux, and makes a MusicXML file of a clean print, which you drop on this page.
            Expect to correct some of its notes here.
          </p>
          {asked.is === 'refused' ? (
            <a
              class="button"
              href={`https://imslp.org/index.php?search=${encodeURIComponent(words)}`}
              target="_blank"
              rel="noreferrer"
            >
              Look for “{words}” at IMSLP
            </a>
          ) : (
            <ul class="printed">
              {items.map((page) => (
                <li>
                  <a href={page.url} target="_blank" rel="noreferrer">
                    {page.title}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function Mine({ words }: { words: string }) {
  const all = useMemo(
    () => songs.value.map((song) => searched({ ...song, by: '' }, song.source, 0)),
    [songs.value],
  );
  const sheets = useSheets();
  const charts = useMemo(
    () =>
      (sheets ?? []).map(({ id, own }) => searched({ id, title: own.title, by: own.by }, '', 0)),
    [sheets],
  );
  /** The first few in which all of the words are. */
  const whole = <T,>(found: Found<T>) => (found.isWhole ? found.items.slice(0, 4) : []);
  const tunes = whole(find(all, words));
  const chords = whole(find(charts, words));
  if (tunes.length + chords.length === 0) return null;
  return (
    <section data-testid="mine">
      <h2>In your songs already</h2>
      <ul class="printed">
        {tunes.map((song) => (
          <li>
            <a href={href(`song/${song.id}`)}>{song.title}</a>{' '}
            <span class="small muted">{song.source}</span>
          </li>
        ))}
        {chords.map(({ id, title, by }) => (
          <li>
            <a href={href(`chart/${id}`)}>{title}</a>{' '}
            <span class="small muted">
              {[by, 'its chords, as you pasted them'].filter(Boolean).join(', ')}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---- a file ------------------------------------------------------------------------------

interface Taken {
  offer?: Offer;
  /** For a pack: what has come in. */
  said?: string[];
}

/** Reads a file the learner has chosen: songs to look at, or a pack made for Reprise, which comes in whole. */
export async function takeFile(file: File): Promise<Taken> {
  const data = new Uint8Array(await file.arrayBuffer());
  const contents = await readSongFile(data, file.name);
  if (contents.kind === 'pack') {
    const { pack, problems } = contents;
    const count = await addSongs(pack.songs);
    for (const track of pack.vinyl) await putDoc('vinyl', vinylKey(track), track);
    const tracks = pack.vinyl.length
      ? ` and ${plural(pack.vinyl.length, 'track')} for the listening lab`
      : '';
    return { said: [`Added ${plural(count, 'song')}${tracks}.`, ...problems] };
  }
  const offer: Offer = { songs: contents.songs, source: `From the file ${file.name}` };
  if (!contents.songs[0]?.lines) return { offer };
  const again = async (pickup: number) => {
    const read = await readSongFile(data, file.name, { pickup });
    return read.kind === 'songs' ? read.songs : contents.songs;
  };
  return { offer: { ...offer, again } };
}

function WhichFiles() {
  return (
    <details class="fold" data-testid="which-files">
      <summary>Which files work</summary>
      <p>
        A file has to hold notes, not a picture and not sound. These do: <strong>MusicXML</strong>{' '}
        (.musicxml, .mxl), which every notation program can save; <strong>MuseScore</strong> (.mscz,
        .mscx); <strong>MIDI</strong> (.mid), which knows the keys but not how they are written, so
        look at the bar lines; and <strong>ABC</strong> (.abc), in which folk tunes are typed.
      </p>
      <p>
        A PDF or a photo of a page does not work by itself: let <Audiveris /> turn it into MusicXML
        first. A recording has a <a href={href('recording')}>page of its own</a>, where its notes
        are taken out of the sound. Reprise never asks for a file you do not own, and the file does
        not leave this device.
      </p>
    </details>
  );
}

// ---- the page --------------------------------------------------------------------------------

export function AddScreen({ args }: { args: string[] }) {
  const asked = args[0] ?? '';
  const [words, setWords] = useState(asked);
  // (Before anything can be typed: a moment later it could be somebody's first letters that go.)
  useLayoutEffect(() => setWords(asked), [asked]);
  const settled = useSettled(words.trim(), LIST_AFTER);
  const [found, setFound] = useState<{ words: string; found: Found<Piece> } | null>(null);
  // (After a newer list has come, what was looked for is looked for in that one.)
  const list = listChanged.value;
  useEffect(() => {
    if (!settled) return setFound(null);
    let isWanted = true;
    void findPieces(settled).then((pieces) => {
      if (isWanted) setFound({ words: settled, found: pieces });
    });
    return () => {
      isWanted = false;
    };
  }, [settled, list]);

  const [offer, setOffer] = useState<{ name: string; offer: Offer } | null>(null);
  const [added, setAdded] = useState<ReadonlyMap<string, Added>>(new Map());
  const note = (name: string, one: Added) => setAdded((all) => new Map([...all, [name, one]]));
  const [file, setFile] = useState<{ ok: boolean; lines: string[] } | null>(null);
  const [isOver, setIsOver] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const beat = useSoundFiles(takeBeat, { testId: 'beat' });
  const tracks = useSoundFiles(takeTracks, { testId: 'tracks', areMany: true });

  const open = async (given: File | null | undefined) => {
    if (!given) return;
    stop();
    setFile(null);
    if (isRecording(new Uint8Array(await given.slice(0, 64).arrayBuffer()))) {
      void openRecording(given);
      return go('recording');
    }
    try {
      const taken = await takeFile(given);
      if (taken.offer) setOffer({ name: 'file', offer: taken.offer });
      if (taken.said) setFile({ ok: true, lines: taken.said });
    } catch (error) {
      const text =
        error instanceof FileTrouble ? error.message : `Something went wrong. (${String(error)})`;
      setFile({ ok: false, lines: [text] });
    }
  };
  const hand: Hand = {
    added,
    onLook: (name, one) => setOffer({ name, offer: one }),
    onAdded: note,
  };
  const fromFile = added.get('file');

  return (
    <main
      class={`page add ${isOver ? 'is-over' : ''}`}
      data-testid="add"
      onDragOver={(event) => {
        if (!event.dataTransfer?.types.includes('Files')) return;
        event.preventDefault();
        setIsOver(true);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) setIsOver(false);
      }}
      onDrop={(event) => {
        setIsOver(false);
        if (!event.dataTransfer?.files.length) return;
        // (Otherwise the browser leaves the app and opens the file itself.)
        event.preventDefault();
        const files = [...event.dataTransfer.files];
        if (files.length > 1 && files.every(isSound)) tracks.take(files);
        else void open(files[0]);
      }}
    >
      <PageTop title="Add a song" label="Play" tone="rust" above="songs" />
      <Unfinished />
      <section class="card">
        <form
          class="ask"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            if (words.trim()) go(`add/${encodeURIComponent(words.trim())}`);
          }}
        >
          <label class="stacked">
            <span class="ask-label">Which song?</span>
            <input
              type="search"
              value={words}
              onInput={(event) => setWords(event.currentTarget.value)}
              placeholder="Its name"
              autocomplete="off"
              enterkeyhint="search"
              data-testid="which-song"
            />
          </label>
          <button type="submit" class="primary" data-testid="search">
            Search
          </button>
        </form>
        {words.trim() === '' ? (
          <p class="row small muted">
            Its name, or its name and who wrote it. For example{' '}
            {EXAMPLES.map((example) => (
              <a class="chip" href={href(`add/${encodeURIComponent(example)}`)}>
                {example}
              </a>
            ))}
          </p>
        ) : (
          <p class="small muted">
            The list of the free pieces is on this device. The notes of the first three that fit are
            fetched from their library, and when you press Search, your words are also sent to The
            Session and to IMSLP.
          </p>
        )}
        <ListLine />
      </section>

      <NewerSong words={words} onChoose={() => picker.current?.click()} />

      {settled && (
        <section
          class="card results"
          data-testid="results"
          // (The words that the free pieces below were found for: they follow the typing a moment later.)
          data-for={found?.words ?? ''}
          aria-live="polite"
        >
          <Mine words={settled} />
          {found && !found.found.isWhole && <Hits words={found.words} />}
          {found && <FreePieces {...hand} found={found.found} words={found.words} />}
          {found?.found.isWhole && <Hits words={found.words} />}
          {asked === settled && (
            <>
              <FolkTunes {...hand} key={`folk-${asked}`} words={asked} />
              <Elsewhere key={`else-${asked}`} words={asked} />
            </>
          )}
        </section>
      )}

      <section class="card">
        <h2>What do you have in front of you?</h2>
        <div class="ways">
          <a
            class="tile"
            href={href(settled ? `write/${encodeURIComponent(settled)}` : 'write')}
            data-testid="from-paper"
          >
            <strong>A page of notes</strong>
            <span class="small muted">
              A book, a print, a page on another screen. Press each key, tap the shape of its note.
              The app draws it, counts the beats, and plays it back.
            </span>
          </a>
          <button
            type="button"
            class="tile"
            onClick={() => picker.current?.click()}
            data-testid="add-songs"
          >
            <strong>A file</strong>
            <span class="small muted">
              One you have saved or bought. Choose it here, or drop it anywhere on this page. You
              see and hear what is in it before it is added.
            </span>
          </button>
          <a class="tile" href={href('recording')} data-testid="from-recording">
            <strong>A recording</strong>
            <span class="small muted">
              An MP3 and the like, or what you play into the microphone. The app listens and writes
              a first draft of its notes, which you put right.
            </span>
          </a>
          <button
            type="button"
            class="tile"
            disabled={beat.isBusy}
            onClick={beat.choose}
            data-testid="from-beat"
          >
            <strong>{beat.isBusy ? beat.busy : 'A beat'}</strong>
            <span class="small muted">
              An instrumental or a loop that you have as a sound file. The app finds how fast it
              goes and where its bars begin, and it goes round for as long as you like.
            </span>
          </button>
          <button
            type="button"
            class="tile"
            disabled={tracks.isBusy}
            onClick={tracks.choose}
            data-testid="from-tracks"
          >
            <strong>{tracks.isBusy ? tracks.busy : 'A song in separate sound files'}</strong>
            <span class="small muted">
              One recording for each instrument, as shops for backing tracks sell them. Choose all
              of them at once. They play together, and each gets a switch.
            </span>
          </button>
        </div>
        <input
          ref={picker}
          type="file"
          accept={SONG_FILES}
          hidden
          onChange={(event) => {
            const input = event.currentTarget;
            void open(input.files?.[0]);
            input.value = '';
          }}
          data-testid="song-file"
        />
        {beat.beside}
        {tracks.beside}
        {file && (
          <div class={`note-box ${file.ok ? 'good' : 'bad'}`} data-testid="import-message">
            {file.lines.map((line) => (
              <p>{line}</p>
            ))}
          </div>
        )}
        {fromFile && <AddedLine added={fromFile} />}
        <WhichFiles />
      </section>

      {offer && (
        <Preview
          offer={offer.offer}
          onClose={() => setOffer(null)}
          onAdd={async (one, song, waits) => {
            const kept = await keep(one, song, waits);
            note(offer.name, kept);
            setOffer(null);
            if (waits) return;
            await chooseSong(kept.id);
            go(`song/${kept.id}`);
          }}
        />
      )}
    </main>
  );
}
