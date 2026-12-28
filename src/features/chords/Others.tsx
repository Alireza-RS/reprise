// The same question put to Hooktheory, whose songs are newer: which of them go
// this way, and what comes next in them. It wants to know who is asking.

import { useEffect, useRef, useState } from 'preact/hooks';
import { HOST } from '../../app/host';
import type { Degree } from '../../engine/music/degrees';
import type { Key } from '../../engine/music/scales';
import type { TheirSong } from '../../engine/songs/trends';
import { Fold } from '../../ui/Fold';
import {
  asTheirs,
  nextAfter,
  PAGE,
  pageFor,
  pass,
  signIn,
  signOut,
  songsWith,
  Trouble,
} from './hooktheory';
import { NextRows } from './parts';
import { patternName } from './words';

const WHY: Readonly<Record<Trouble['why'], string>> = {
  offline: 'There is no connection to the internet at the moment.',
  refused:
    HOST === 'web'
      ? 'Hooktheory gave this page no answer. Either it is out of reach at the moment, or it does not let web pages ask it. Inside Obsidian the app can ask it all the same.'
      : 'Hooktheory gave no answer. Try again a little later.',
  unknown: 'Hooktheory does not know this name together with this password.',
  expired: 'The hour that Hooktheory gives has run out. Sign in once more.',
  busy: 'Hooktheory takes ten questions in ten seconds, and that was one too many. Try again in a moment.',
};

/** What went wrong, for the learner. A fault of the app's own is not hidden. */
const why = (error: unknown) =>
  error instanceof Trouble
    ? WHY[error.why]
    : `Something went wrong in the app itself. (${String(error)})`;

interface Answer {
  /** What was asked. */
  about: string;
  songs: TheirSong[];
  next: { degree: Degree; share: number }[];
  /** How many pages of songs have come. */
  pages: number;
  hasMore: boolean;
}

export function Others(props: {
  pattern: readonly Degree[];
  inKey: Key;
  onAdd: ((degree: Degree) => void) | null;
}) {
  const { pattern, inKey: key } = props;
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [answer, setAnswer] = useState<Answer | null>(null);
  const isHere = useRef(true);
  useEffect(() => () => void (isHere.current = false), []);
  const who = pass.value;

  const ids = key.mode === 'major' ? asTheirs(pattern) : null;
  const about = ids?.join() ?? '';
  const its = answer?.about === about ? answer : null;
  const name = patternName(pattern, key.mode);

  const trying = async (what: () => Promise<void>) => {
    setBusy(true);
    setProblem('');
    try {
      await what();
    } catch (error) {
      if (isHere.current) setProblem(why(error));
    }
    if (isHere.current) setBusy(false);
  };
  const ask = () =>
    trying(async () => {
      const songs = await songsWith(ids!, 1);
      const next = await nextAfter(ids!);
      setAnswer({ about, songs, next, pages: 1, hasMore: songs.length === PAGE });
    });
  const more = (had: Answer) =>
    trying(async () => {
      const songs = await songsWith(ids!, had.pages + 1);
      setAnswer({
        ...had,
        songs: [...had.songs, ...songs],
        pages: had.pages + 1,
        hasMore: songs.length === PAGE,
      });
    });

  return (
    <section class="card" data-testid="hooktheory">
      <h2>In newer songs</h2>
      {ids === null ? (
        <p>
          {key.mode === 'minor'
            ? 'Hooktheory can be asked about newer songs, but only in major: how it counts the chords of a minor key is not said in its guide, and the app does not guess.'
            : `Hooktheory can be asked about newer songs, but it has no number for every chord of ${name}.`}
        </p>
      ) : (
        <>
          <p>
            Hooktheory is a collection of newer songs whose chords its members have typed in. You
            can{' '}
            <a href={pageFor(ids)} target="_blank" rel="noreferrer" data-testid="their-page">
              look the pattern up there
            </a>
            {who
              ? ', or have it asked from here.'
              : ', or see its answer here with an account of yours. One is free.'}
          </p>
          {who ? (
            <>
              <div class="row left">
                {!its && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void ask()}
                    data-testid="ask-them"
                  >
                    {isBusy ? 'Asking' : `Which songs there go ${name}?`}
                  </button>
                )}
                <span class="small muted">Signed in as {who.name}.</span>
                <button type="button" class="quiet" onClick={signOut} data-testid="sign-out">
                  Sign out
                </button>
              </div>
              {its && (
                <Theirs
                  {...{ its, isBusy, name, inKey: key, onAdd: props.onAdd }}
                  onMore={() => void more(its)}
                />
              )}
            </>
          ) : (
            <SignIn
              isBusy={isBusy}
              onSignIn={(user, word) => void trying(() => signIn(user, word))}
            />
          )}
        </>
      )}
      {problem && (
        <p class="note-box bad" role="alert" data-testid="their-problem">
          {problem}
        </p>
      )}
    </section>
  );
}

function SignIn(props: { isBusy: boolean; onSignIn: (name: string, password: string) => void }) {
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  return (
    <Fold name="hooktheory-account" class="fold">
      <summary data-testid="open-sign-in">I have an account at Hooktheory</summary>
      <form
        class="sign-in"
        onSubmit={(e) => {
          e.preventDefault();
          props.onSignIn(name.trim(), password);
          setPassword('');
        }}
      >
        <label>
          Its user name
          <input
            type="text"
            autocomplete="username"
            value={name}
            onInput={(e) => setName((e.target as HTMLInputElement).value)}
            data-testid="their-name"
          />
        </label>
        <label>
          Its password
          <input
            type="password"
            autocomplete="current-password"
            value={password}
            onInput={(e) => setPassword((e.target as HTMLInputElement).value)}
            data-testid="their-password"
          />
        </label>
        <button
          type="submit"
          disabled={props.isBusy || !name.trim() || !password}
          data-testid="sign-in"
        >
          {props.isBusy ? 'Signing in' : 'Sign in'}
        </button>
        <p class="small muted">
          Both go to Hooktheory, to nobody else, and are kept nowhere. What comes back is a pass
          that lasts for about an hour, or until you close the app.
        </p>
      </form>
    </Fold>
  );
}

function Theirs(props: {
  its: Answer;
  name: string;
  inKey: Key;
  isBusy: boolean;
  onAdd: ((degree: Degree) => void) | null;
  onMore: () => void;
}) {
  const { its, name } = props;
  if (its.songs.length === 0 && its.next.length === 0)
    return <p data-testid="their-songs">Hooktheory knows no song that goes {name}.</p>;
  return (
    <>
      {its.next.length > 0 && (
        <>
          <h3>What comes next there</h3>
          <NextRows
            rows={its.next.slice(0, 5).map(({ degree, share }) => ({
              degree,
              share,
              says: `${Math.round(100 * share) || 'less than 1'} in 100 times`,
            }))}
            inKey={props.inKey}
            onAdd={props.onAdd}
            testId="their-next"
          />
        </>
      )}
      <h3>Songs that go this way there</h3>
      <ul class="song-names" data-testid="their-songs">
        {its.songs.map((song) => (
          <li>
            {song.url ? (
              <a href={song.url} target="_blank" rel="noreferrer">
                {song.title}
              </a>
            ) : (
              song.title
            )}{' '}
            <span class="small muted">
              {[song.artist, song.section].filter(Boolean).join(', ')}
            </span>
          </li>
        ))}
      </ul>
      {its.hasMore && (
        <button
          type="button"
          class="quiet"
          disabled={props.isBusy}
          onClick={props.onMore}
          data-testid="more-of-theirs"
        >
          More of them
        </button>
      )}
      <p class="small muted">
        For Hooktheory a chord with a seventh, or with another note at the bottom, is another chord.
        So there may be more songs that go this way than it lists.
      </p>
    </>
  );
}
