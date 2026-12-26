// A search for beats that their makers share with everybody. It asks
// Openverse when the button is pressed and not before. What is found can be
// heard from the site it lies on, and kept as a beat of one's own.

import { useEffect, useRef, useState } from 'preact/hooks';
import { go, href } from '../../app/router';
import { sameSearchThere, siteName, tidalSearch, type FreeBeat } from '../../engine/flow/freebeats';
import { useOwnBeats } from '../flow/loops';
import { findBeats, keepFound, Trouble } from './search';
import { NotTaken } from './own';

/** How long something is, as it stands on a record sleeve. */
const lengthOf = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

const Outside = ({ to, children }: { to: string; children: preact.ComponentChildren }) => (
  <a href={to} target="_blank" rel="noopener noreferrer">
    {children}
  </a>
);

/** Why a search gave nothing, for the learner. */
function WhyNot({ why, words }: { why: Trouble['why']; words: string }) {
  const there = <Outside to={sameSearchThere(words)}>the same search on its own site</Outside>;
  return (
    <p class="note-box bad" role="alert" data-testid="find-said">
      {why === 'offline' && 'This device has no connection just now.'}
      {why === 'spent' && (
        <>
          Openverse answers a visitor a few times a day, and for now that is used up. Nobody counts{' '}
          {there}. What you find there you can save, and add here as a sound file.
        </>
      )}
      {(why === 'refused' || why === 'kept back') && (
        <>Openverse gave no answer. It may be busy. Try again in a while, or make {there}.</>
      )}
    </p>
  );
}

export function FindBeats(props: {
  /** Counts up whenever something else on the page begins to sound. */
  quiet: number;
  /** Tells the page that something here is about to sound. */
  onSound: () => void;
}) {
  const own = useOwnBeats();
  const [typed, setTyped] = useState('');
  /** The words of the answer that is shown, and how many of its pages are. */
  const [words, setWords] = useState('');
  const [pages, setPages] = useState({ shown: 0, all: 0 });
  const [found, setFound] = useState<FreeBeat[]>([]);
  const [isAsking, setAsking] = useState(false);
  const [trouble, setTrouble] = useState<Trouble['why'] | null>(null);
  const [heard, setHeard] = useState<string | null>(null);
  const [keeping, setKeeping] = useState<string | null>(null);
  /** What was said about one of them: that it does not play, or why it was not kept. */
  const [said, setSaid] = useState<{ id: string; text: string } | null>(null);
  const player = useRef<HTMLAudioElement>(null);

  const hush = () => {
    player.current?.pause();
    setHeard(null);
  };
  useEffect(hush, [props.quiet]);
  useEffect(() => () => player.current?.pause(), []);

  const ask = async (asked: string, page: number) => {
    hush();
    setAsking(true);
    setTrouble(null);
    setSaid(null);
    try {
      const answer = await findBeats(asked, page);
      setFound((before) => (page === 1 ? answer.found : [...before, ...answer.found]));
      setPages({ shown: page, all: answer.pages });
      setWords(asked);
    } catch (error) {
      setTrouble(error instanceof Trouble ? error.why : 'refused');
      if (page === 1) {
        setFound([]);
        setPages({ shown: 0, all: 0 });
        setWords(asked);
      }
    } finally {
      setAsking(false);
    }
  };

  const hear = (beat: FreeBeat) => {
    const sound = player.current;
    if (!sound) return;
    if (heard === beat.id) return hush();
    props.onSound();
    setSaid(null);
    sound.src = beat.file;
    setHeard(beat.id);
    void sound.play().catch(() => {
      // Another one may have been asked for since.
      if (sound.src !== beat.file) return;
      setHeard(null);
      setSaid({
        id: beat.id,
        text: 'The site this lies on did not play it. Its page may.',
      });
    });
  };

  const keep = async (beat: FreeBeat) => {
    hush();
    setSaid(null);
    setKeeping(beat.id);
    try {
      go(`beats/${await keepFound(beat)}`);
    } catch (error) {
      setKeeping(null);
      setSaid({
        id: beat.id,
        text:
          error instanceof NotTaken
            ? error.message
            : error instanceof Trouble && error.why === 'offline'
              ? 'This device has no connection just now.'
              : 'The site this lies on did not let the app fetch the file. You can save it from its page, and add it here with “Add a sound file”.',
      });
    }
  };

  const asked = typed.trim();
  return (
    <section class="card" data-testid="find-beats">
      <h2>Find a free one</h2>
      <p>
        Many people who make beats share them with everybody. Type what you are after: a style, a
        mood, an instrument.
      </p>
      <form
        class="find-row"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          if (asked && !isAsking) void ask(asked, 1);
        }}
      >
        <input
          type="search"
          value={typed}
          onInput={(event) => setTyped(event.currentTarget.value)}
          placeholder="boom bap, lo-fi, trap"
          aria-label="What kind of beat"
          autocomplete="off"
          enterkeyhint="search"
          maxLength={80}
          data-testid="find-words"
        />
        <button type="submit" class="primary" disabled={!asked || isAsking} data-testid="find-go">
          {isAsking && pages.shown === 0 ? 'Asking' : 'Search'}
        </button>
      </form>
      <p class="small muted">
        The search is made with <Outside to="https://openverse.org">Openverse</Outside>, a catalogue
        of works that their makers share. Only the words you type go there, and only when you press
        the button: it answers a visitor a few times a day. Openverse neither endorses nor certifies
        this app.
      </p>
      {trouble && <WhyNot why={trouble} words={words} />}
      {words && !trouble && !isAsking && found.length === 0 && (
        <p role="status" data-testid="find-none">
          Nothing there fits “{words}”. Fewer words find more: a style alone, or a mood.
        </p>
      )}
      {found.map((beat, index) => {
        const kept = beat.page
          ? own?.find((one) => one.beat.source?.page === beat.page)
          : undefined;
        return (
          <div class="beat-row" key={beat.id} data-testid={`found-${index}`}>
            <div class="beat-row-says">
              <strong>{beat.title}</strong>
              <span class="small muted">
                {beat.by ? `By ${beat.by}, on ` : 'On '}
                {siteName(beat.from)}
                {beat.seconds === null ? '' : `, ${lengthOf(beat.seconds)} long`}.
              </span>
            </div>
            <div class="row left">
              <button type="button" onClick={() => hear(beat)} data-testid={`found-hear-${index}`}>
                {heard === beat.id ? 'Stop' : 'Hear it'}
              </button>
              {kept ? (
                <a
                  class="button"
                  href={href(`beats/${kept.id}`)}
                  data-testid={`found-kept-${index}`}
                >
                  Kept: its count
                </a>
              ) : (
                <button
                  type="button"
                  disabled={keeping !== null}
                  onClick={() => void keep(beat)}
                  data-testid={`found-keep-${index}`}
                >
                  {keeping === beat.id ? 'Fetching it' : 'Keep it as a beat'}
                </button>
              )}
              {beat.page && (
                <a class="button quiet" href={beat.page} target="_blank" rel="noopener noreferrer">
                  Its page
                </a>
              )}
            </div>
            {said?.id === beat.id && (
              <p class="note-box bad" role="alert" data-testid="found-said">
                {said.text}
              </p>
            )}
          </div>
        );
      })}
      {found.length > 0 && pages.shown < pages.all && (
        <div class="row left find-more">
          <button
            type="button"
            disabled={isAsking}
            onClick={() => void ask(words, pages.shown + 1)}
            data-testid="find-more"
          >
            {isAsking ? 'Asking' : 'Twenty more'}
          </button>
        </div>
      )}
      <audio ref={player} preload="none" onEnded={() => setHeard(null)} data-testid="find-player" />
      {found.length > 0 && (
        <p class="small muted">
          Everything found here is shared by its maker, and free to play and to rap over at home.
          What else one of them allows is said on the page of a beat you keep.
        </p>
      )}
      <p class="small">
        The instrumental of a song you know is another matter. Such music is sold and streamed, and
        given away nowhere.{' '}
        {asked ? (
          <Outside to={tidalSearch(asked)}>Look for “{asked}” on Tidal</Outside>
        ) : (
          'Type its name above, and a link to Tidal’s search stands here'
        )}
        . If you have it as a sound file, add it above.
      </p>
    </section>
  );
}
