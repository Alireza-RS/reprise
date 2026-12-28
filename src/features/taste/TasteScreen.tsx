// The taste lab: what the songs somebody likes have in common, if anything.
// It looks only at songs that have been judged, and it holds every finding
// against luck. It never says what it expects of a song without a verdict.

import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { plural } from '../../app/format';
import { useDocs } from '../../app/hooks';
import { href } from '../../app/router';
import { prefs, savePrefs } from '../../app/state';
import { summarise, type TrackVerdicts } from '../../engine/listen/verdicts';
import { vinylKey, type PackVinylTrack } from '../../engine/songs/library';
import {
  compareSongs,
  ENOUGH,
  FEWEST,
  groupsBy,
  openingAgainstWhole,
  tryModel,
  type Comparison,
  type Grouping,
  type Guess,
  type Kind,
  type Trial,
} from '../../engine/taste/judge';
import {
  judgedSongs,
  soundOf,
  type By,
  type JudgedSong,
  type Part,
} from '../../engine/taste/songs';
import type { SongYear } from '../../engine/taste/years';
import { Fold } from '../../ui/Fold';
import { PageTop } from '../../ui/PageTop';
import { EverySong, Shares, Sign, Strip } from './Strip';
import {
  byLuckWords,
  comparisonSays,
  duelSays,
  foundIn,
  groupingSays,
  groupSays,
  KINDS,
  luckDoes,
  trialSays,
  WEIGHT,
  weightOf,
  type Weight,
} from './words';
import { Years } from './years';

/** So many findings are shown at once. The rest is a press away. */
const FIRST = 4;

export function TasteScreen() {
  const vinyl = useDocs<PackVinylTrack>('vinyl');
  const verdicts = useDocs<TrackVerdicts>('verdict');
  const years = useDocs<SongYear>('year');
  const songs = useMemo(
    () =>
      vinyl && verdicts && years
        ? judgedSongs(
            vinyl.map((doc) => doc.data),
            verdicts.map((doc) => doc.data),
            years.map((doc) => doc.data),
          )
        : null,
    [vinyl, verdicts, years],
  );
  if (!songs) return <main class="page" data-testid="loading" />;
  const liked = songs.filter((song) => song.isLiked).length;
  const isJudged = new Set(songs.map((song) => song.key));
  const waiting = vinyl!.filter(
    ({ data }) => data.label === 'unheard' && !isJudged.has(vinylKey(data)),
  );
  const wanted = [
    ...songs,
    ...waiting.map(({ data: { title, artist, ...at } }) => ({ key: vinylKey(at), title, artist })),
  ];
  const isEnough = Math.min(liked, songs.length - liked) >= FEWEST;
  const isShown = waiting.length === 0 || prefs.value.seeTaste;
  return (
    <main class="page" data-testid="taste">
      <PageTop title="Taste lab" label="Listen" tone="rust" />
      <p>
        What do the songs you like have in common? The app looks for it in everything it knows about
        the songs you have judged, and asks each time how easily luck would do the same. It says
        nothing about a song you have not judged: a guess would lean on your ear.
      </p>
      <section class="card" data-testid="taste-counts">
        <h2>What it has to go by</h2>
        <p>
          {songs.length === 0
            ? 'No verdicts yet.'
            : `${plural(songs.length, 'song')} with a verdict: ${liked} liked and ${songs.length - liked} not.`}{' '}
          {measuredWords(songs)}
        </p>
        <div class="row">
          <a class="button" href={href('listen')}>
            Judge or measure songs
          </a>
        </div>
      </section>
      {!isEnough ? (
        <p class="note-box" data-testid="taste-waits">
          The first comparison appears here once there are {FEWEST} songs you like and {FEWEST} you
          do not. Songs you do not like tell as much as the ones you do.
        </p>
      ) : (
        waiting.length > 0 && <Unjudged count={waiting.length} isShown={isShown} />
      )}
      {isEnough && isShown && (
        <Findings songs={songs} verdicts={verdicts!.map((doc) => doc.data)} />
      )}
      <Years songs={wanted} known={years!.map((doc) => doc.data)} />
      <Limits />
    </main>
  );
}

/** Findings colour the ear, so they wait as long as there are songs on the list that it has not judged. */
function Unjudged(props: { count: number; isShown: boolean }) {
  const said = `${plural(props.count, 'song')} on your list ${props.count === 1 ? 'is' : 'are'} still without a verdict.`;
  return props.isShown ? (
    <p class="small muted" data-testid="taste-unjudged">
      {said}{' '}
      <button type="button" class="quiet" onClick={() => void savePrefs({ seeTaste: false })}>
        Hide the findings until then
      </button>
    </p>
  ) : (
    <section class="note-box" data-testid="taste-unjudged">
      <p>
        {said} What the app has found can lean on your ear: once you have read that you like slow
        songs, a slow song is harder to judge. So judge them first, if you can wait.
      </p>
      <div class="row">
        <a class="button primary" href={href('listen')}>
          Go on judging
        </a>
        <button
          type="button"
          onClick={() => void savePrefs({ seeTaste: true })}
          data-testid="see-taste"
        >
          Show me all the same
        </button>
      </div>
    </section>
  );
}

const countOf = (songs: readonly JudgedSong[], by: By) =>
  songs.filter((song) => song.heard[by]).length;

function measuredWords(songs: readonly JudgedSong[]): string {
  const [mic, file] = [countOf(songs, 'mic'), countOf(songs, 'file')];
  if (mic + file === 0) return 'The app has measured none of them so far.';
  return [
    mic > 0 && `The app has listened along to ${mic} of them`,
    file > 0 && `${mic > 0 ? 'and measured' : 'The app has measured'} ${file} from sound files`,
  ]
    .filter(Boolean)
    .join(' ')
    .concat('.');
}

/** Everything that can be said about the songs, worked out after the page is there: it takes a moment. */
interface Found {
  groupings: [Kind, Grouping][];
  compared: Comparison[];
  trial: { records: Trial; fifths: Trial } | null;
  duel: ReturnType<typeof openingAgainstWhole>;
}

function Findings(props: { songs: JudgedSong[]; verdicts: TrackVerdicts[] }) {
  const { songs } = props;
  const ways = (['mic', 'file'] as const).filter((by) => countOf(songs, by) > 0);
  const [by, setBy] = useState<By>(() =>
    countOf(songs, 'file') > countOf(songs, 'mic') ? 'file' : 'mic',
  );
  const [part, setPart] = useState<Part>('opening');
  const [found, setFound] = useState<Found | null>(null);
  useEffect(() => {
    const work = window.setTimeout(() => {
      const groupings = (['record', 'artist', 'writer'] as const).flatMap(
        (kind): [Kind, Grouping][] => {
          const grouping = groupsBy(songs, kind);
          return grouping ? [[kind, grouping]] : [];
        },
      );
      const [records, fifths] = [
        tryModel(songs, by, part, 'records'),
        tryModel(songs, by, part, 'fifths'),
      ];
      setFound({
        groupings,
        compared: compareSongs(songs, by, part),
        trial: records && fifths && { records, fifths },
        duel: openingAgainstWhole(songs, by),
      });
    }, 30);
    return () => window.clearTimeout(work);
  }, [songs, by, part]);

  if (!found)
    return (
      <p class="muted" data-testid="taste-working">
        Working it out…
      </p>
    );
  const { groupings, compared, trial, duel } = found;
  return (
    <>
      {groupings.length > 0 && <Groupings groupings={groupings} />}
      <section class="card taste-part" data-testid="taste-compared">
        <h2>One thing at a time</h2>
        {ways.length > 0 && (
          <div class="row" role="group" aria-label="Which part of the songs">
            {(
              [
                ['opening', 'First 15 seconds'],
                ['whole', 'The whole song'],
              ] as const
            ).map(([id, name]) => (
              <button
                type="button"
                class={part === id ? 'primary' : ''}
                aria-pressed={part === id}
                onClick={() => setPart(id)}
                data-testid={`part-${id}`}
              >
                {name}
              </button>
            ))}
            {ways.length === 2 &&
              ways.map((way) => (
                <button
                  type="button"
                  class={by === way ? 'primary' : ''}
                  aria-pressed={by === way}
                  onClick={() => setBy(way)}
                  data-testid={`by-${way}`}
                >
                  {way === 'mic' ? 'Heard in the room' : 'From files'}
                </button>
              ))}
          </div>
        )}
        {compared.length === 0 ? (
          <p data-testid="nothing-compared">
            Nothing to compare yet. Let the app listen along while you judge a record, or give it a
            whole side to measure: with {FEWEST} liked songs and {FEWEST} others it can begin.
          </p>
        ) : (
          <>
            {compared.slice(0, FIRST).map((one) => (
              <OneThing key={one.feature.id} one={one} of={compared.length} />
            ))}
            {compared.length > FIRST && (
              <Fold name="less-telling">
                <summary>
                  The other {compared.length - FIRST}, from the most telling to the least
                </summary>
                {compared.slice(FIRST).map((one) => (
                  <OneThing key={one.feature.id} one={one} of={compared.length} />
                ))}
              </Fold>
            )}
            <p class="small muted">
              Songs on one record have much in common, so each record as a whole counts as one
              witness and no more. Without that, one odd record would look like a taste.{' '}
              <a href={href('why/luck')}>How luck makes a pattern</a>.
            </p>
          </>
        )}
      </section>
      <Foretold trial={trial} songs={songs} by={by} part={part} />
      <Seconds duel={duel} verdicts={props.verdicts} />
    </>
  );
}

function Stamp({ weight, children }: { weight: Weight; children?: ComponentChildren }) {
  return (
    <span class={`pill stamp-${weight}`} data-testid="weight" data-weight={weight}>
      {children ?? WEIGHT[weight]}
    </span>
  );
}

function Groupings({ groupings }: { groupings: [Kind, Grouping][] }) {
  return (
    <section class="card taste-part" data-testid="taste-groups">
      <h2>By record, by singer, by songwriter</h2>
      {groupings.map(([kind, grouping]) => {
        const { groups } = grouping;
        const best = groups[0]!;
        const weight = weightOf(best.byLuck);
        return (
          <div
            class="finding"
            data-testid={`group-${kind}`}
            data-chance={grouping.chance.toFixed(4)}
          >
            <h3>{KINDS[kind].title}</h3>
            <p>{groupingSays(kind, grouping)}</p>
            <p>
              The most lopsided is {groupSays(best)} <Stamp weight={weight} />{' '}
              <span class="small muted">
                {byLuckWords(best.byLuck, groups.length, KINDS[kind].many)}
              </span>
            </p>
            <Fold name={`all-by/${kind}`}>
              <summary>All {groups.length}</summary>
              <ul class="tallies">
                {groups.map(({ name, songs, liked }) => (
                  <li>
                    <span>{name}</span>
                    <Tally songs={songs} />
                    <span class="small muted">
                      {liked} of {songs.length}
                    </span>
                  </li>
                ))}
              </ul>
            </Fold>
          </div>
        );
      })}
    </section>
  );
}

/** One mark for each song of a group: a dot for a liked one, a cross for another. */
function Tally({ songs }: { songs: readonly JudgedSong[] }) {
  const sorted = [...songs].sort((a, b) => Number(b.isLiked) - Number(a.isLiked));
  return (
    <span class="tally">
      {sorted.map((song) => (
        <Sign isLiked={song.isLiked} title={song.title} />
      ))}
    </span>
  );
}

/** The game that trains an ear for one of the things compared. */
const GAMES: Readonly<Record<string, string>> = {
  tempo: 'ear.pace',
  starts: 'ear.busy',
  brightness: 'ear.bright',
  mode: 'ear.mode',
  swung: 'ear.swing',
};

function OneThing({ one, of }: { one: Comparison; of: number }) {
  const weight = weightOf(one.byLuck);
  const game = GAMES[one.feature.id];
  return (
    <div
      class="finding"
      data-testid={`compared-${one.feature.id.replace(/\s+/g, '-')}`}
      data-higher={one.gap.higher.toFixed(3)}
      data-chance={one.gap.chance.toFixed(4)}
    >
      <h3>
        {one.feature.name} <Stamp weight={weight} />
      </h3>
      <p class="small muted">
        {one.feature.about}{' '}
        {game && (
          <a href={href(`practise/${game}`)} data-testid={`game-${one.feature.id}`}>
            Train your ear for it
          </a>
        )}
      </p>
      <p>
        {comparisonSays(one)}{' '}
        <span class="small muted">
          {luckDoes(one.gap.chance)} {byLuckWords(one.byLuck, of, 'things compared')}
        </span>
      </p>
      {one.feature.isYesNo ? <Shares comparison={one} /> : <Strip comparison={one} />}
      <EverySong comparison={one} />
    </div>
  );
}

function Foretold(props: {
  trial: { records: Trial; fifths: Trial } | null;
  songs: readonly JudgedSong[];
  by: By;
  part: Part;
}) {
  const { trial } = props;
  if (!trial) {
    const heard = props.songs.filter((song) => soundOf(song, props.by, props.part));
    const liked = heard.filter((song) => song.isLiked).length;
    return (
      <section class="card" data-testid="taste-model-waits">
        <h2>Can a verdict be foretold?</h2>
        <p>
          For that the app needs {ENOUGH} songs you like and {ENOUGH} you do not, all of them
          measured, from more than one record. So far it has {liked} and {heard.length - liked}.
        </p>
      </section>
    );
  }
  const { records, fifths } = trial;
  const of = records.guesses.length;
  const most = Math.max(...records.weights.map(Math.abs), 1e-9);
  const wrong = records.guesses
    .filter(({ chance, song }) => chance >= 0.5 !== song.isLiked)
    .sort((a, b) => Math.abs(b.chance - 0.5) - Math.abs(a.chance - 0.5))
    .slice(0, 3);
  return (
    <section
      class="card taste-part"
      data-testid="taste-model"
      data-right={records.right}
      data-lazy={records.lazy}
    >
      <h2>Can a verdict be foretold?</h2>
      <p class="small muted">
        The app took all your records but one, learned from them, and guessed your verdicts on the
        one it had not seen. Then it hid the next record, until each had been hidden once.
      </p>
      <p data-testid="trial-says">{trialSays(records)}</p>
      <Bar name="The app’s guess, records hidden" right={records.right} of={of} />
      <Bar name="Always the more common answer" right={records.lazy} of={of} isPlain />
      <Bar name="The app’s guess, single songs hidden" right={fifths.right} of={of} />
      <p class="small muted">
        The last bar hides a fifth of the songs at random. If it is much longer than the first, the
        app has only learned to recognise your records.
      </p>
      {foundIn(records) !== 'nothing' && (
        <>
          <h3>What speaks for a like, and how much</h3>
          <ul class="weights" data-testid="weights">
            {records.features.map((feature, i) => {
              const weight = records.weights[i]!;
              return (
                <li>
                  <span>{feature.name}</span>
                  <span class="bar" aria-hidden="true">
                    <i class="liked" style={{ width: `${(100 * Math.abs(weight)) / most}%` }} />
                  </span>
                  <span class="small">
                    {Math.abs(weight) < most / 20
                      ? 'next to nothing'
                      : weight > 0
                        ? feature.more
                        : feature.less}
                  </span>
                </li>
              );
            })}
          </ul>
          {wrong.length > 0 && (
            <>
              <h3>Where it was furthest off</h3>
              <ul class="small">
                {wrong.map((guess) => (
                  <li>{wrongSays(guess)}</li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      <Fold name="how-guessed">
        <summary>How such a guess is made</summary>
        <p class="small">
          Every song gets a few numbers: how far its tempo, its busyness, its brightness and so on
          lie from the usual. Each number is multiplied by a weight, the products are added up, and
          the sum is turned into a chance between 0 and 100. Learning means finding the weights
          under which your verdicts are the least surprising. It is called logistic regression, and
          it is about the simplest machine that learns.
        </p>
        <p class="small">
          A machine with many weights can learn a short list by heart, just as somebody can learn
          the answers to a test without understanding a word. So it gets no more than one number for
          every five songs of the rarer verdict, always the same ones in the same order, and only
          guesses on songs it has not seen are counted.{' '}
          <a href={href('why/model')}>When to believe such a model</a>.
        </p>
      </Fold>
    </section>
  );
}

const wrongSays = ({ song, chance }: Guess): string =>
  song.isLiked
    ? `${song.title}: you like it, and the app gave it ${Math.round(chance * 100)} in 100.`
    : `${song.title}: you do not like it, and the app gave it ${Math.round(chance * 100)} in 100.`;

function Bar(props: { name: string; right: number; of: number; isPlain?: boolean }) {
  return (
    <div class="share wide">
      <span class="small">{props.name}</span>
      <span class="bar" aria-hidden="true">
        <i
          class={props.isPlain ? 'plain' : 'liked'}
          style={{ width: `${(100 * props.right) / props.of}%` }}
        />
      </span>
      <span class="small">
        {props.right} of {props.of}
      </span>
    </div>
  );
}

/** Fifteen seconds against the whole song: for the app, and for the learner. */
function Seconds(props: { duel: Found['duel']; verdicts: TrackVerdicts[] }) {
  const { duel } = props;
  const own = summarise(props.verdicts);
  if (!duel && own.judged === 0) return null;
  return (
    <section class="card taste-part" data-testid="taste-seconds">
      <h2>Are fifteen seconds enough?</h2>
      {own.judged > 0 && (
        <p>
          For your ear: what you said at fifteen seconds matched what you said at the end for{' '}
          {own.gutMatched} of {plural(own.judged, 'song')}.
        </p>
      )}
      {duel && (
        <>
          <Bar
            name="The app, from fifteen seconds"
            right={duel.opening.right}
            of={duel.opening.guesses.length}
          />
          <Bar
            name="The app, from the whole song"
            right={duel.whole.right}
            of={duel.whole.guesses.length}
          />
          <p data-testid="duel-says">{duelSays(duel)}</p>
        </>
      )}
      <p class="small">
        <a href={href('why/opening')}>What fifteen seconds can tell, and what not</a>
      </p>
    </section>
  );
}

function Limits() {
  return (
    <Fold name="taste-limits" class="card">
      <summary>What this cannot know</summary>
      <p class="small">
        The app counts beats, beginnings of notes, brightness, loudness and which notes there are.
        It does not understand words, and it cannot tell a voice you love from one you do not.
        Ready-made programs exist that name instruments and styles from the sound. They may not be
        used in an app like this one: their licences forbid it. So which instruments there are is
        for your ear to say, in the Listening lab.
      </p>
      <p class="small">
        With a few dozen songs, two or three patterns are the most anybody can hope to find for
        certain. What is marked as a lead is a question to take back to your records.
      </p>
    </Fold>
  );
}
