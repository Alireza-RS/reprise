// The page of the ear games: what to play next, every game, and the learner's
// own records.

import { useEffect, useState } from 'preact/hooks';
import { useDocs } from '../../app/hooks';
import { href } from '../../app/router';
import { canRun, catalog, learner, now, prefs } from '../../app/state';
import { lessonById } from '../../content/lessons';
import { gameFor, type GameId } from '../../engine/ear/games';
import { GROOVES } from '../../engine/ear/groove';
import { HOMES } from '../../engine/ear/home';
import { measured } from '../../engine/ear/own';
import type { TrackVerdicts } from '../../engine/listen/verdicts';
import { nextForEar } from '../../engine/session/planner';
import { LINES_LEVELS, LINES_SKILL } from '../../engine/works/which';
import { PageTop } from '../../ui/PageTop';
import { allClips } from '../listening/clips';
import { Agreed, Own } from './Own';
import { Reached } from './parts';
import { WHICH } from '../works/words';
import { WORDS } from './words';

interface Listed {
  skill: string;
  name: string;
  good: string;
}

const game = (skill: string, id: GameId): Listed => ({
  skill,
  name: WORDS[id].name,
  good: WORDS[id].good,
});

/** The games, by what they are about. */
const GROUPS: readonly { title: string; games: readonly Listed[] }[] = [
  {
    title: 'How a tune moves',
    games: [
      game('ear.higher', 'higher'),
      game('ear.step-jump', 'step-jump'),
      { ...game('ear.interval.1', 'interval'), name: 'Four distances' },
      {
        skill: 'ear.interval.2',
        name: 'Seven distances',
        good: 'The third comes in two sizes now, and the fourth and the sixth join in.',
      },
      {
        skill: 'ear.interval.3',
        name: 'All twelve',
        good: 'Every distance there is within an octave.',
      },
    ],
  },
  {
    title: 'Where a tune is at home',
    games: [
      game('ear.mode', 'mode'),
      {
        skill: 'ear.tonic',
        name: 'Find home',
        good: 'The one note that a whole song is built around. Whoever finds it has the key.',
      },
    ],
  },
  {
    title: 'Time',
    games: [
      game('ear.meter', 'meter'),
      {
        skill: 'ear.tempo',
        name: 'Tap the beat',
        good: 'Find the beat of music you have never heard, and keep it when the music stops.',
      },
      game('ear.pace', 'pace'),
      game('ear.swing', 'swing'),
    ],
  },
  {
    title: 'Sound',
    games: [game('ear.bright', 'bright'), game('ear.busy', 'busy')],
  },
  {
    // Asked on a real piece, and so with the same bars again and again.
    title: 'Several lines at once',
    games: [{ skill: LINES_SKILL, name: WHICH.name, good: WHICH.good }],
  },
];

const ALL = GROUPS.flatMap((group) => group.games);

const levelsOf = (skill: string): number => {
  if (skill === 'ear.tempo') return GROOVES.levels;
  if (skill === 'ear.tonic') return HOMES.levels;
  if (skill === LINES_SKILL) return LINES_LEVELS;
  return gameFor(catalog.value.get(skill)!.params)!.levels;
};

const LESSONS = ['interval', 'mode', 'key', 'swing', 'brightness'] as const;

/** Songs shown before the others are asked for. */
const SOME = 5;

function OwnRecords() {
  const verdicts = useDocs<TrackVerdicts>('verdict');
  const [kept, setKept] = useState<ReadonlySet<string> | null>(null);
  const [showsAll, setShowsAll] = useState(false);
  useEffect(() => void allClips().then((all) => setKept(new Set(all.map((c) => c.key)))), []);
  if (!verdicts || !kept) return null;
  const songs = measured(verdicts.map((one) => one.data));
  const ready = songs.filter((song) => kept.has(song.key));
  const listed = showsAll || songs.length <= SOME + 1 ? songs : songs.slice(0, SOME);
  return (
    <section
      class="card"
      data-testid="own-records"
      data-songs={songs.length}
      data-kept={ready.length}
    >
      <h2>With your own records</h2>
      {songs.length === 0 ? (
        <>
          <p>
            The same questions about music you love: is it in minor, does it swing, is it brighter
            than your other records? You say what you hear, and the app sets what it measured beside
            it. For that it has to have listened along with a record once.
          </p>
          <a class="button" href={href('listen')} data-testid="to-listen">
            To the Listening lab
          </a>
        </>
      ) : (
        <>
          <p>
            You say what you hear, and the app sets what it measured beside it. Nothing is marked:
            of a real record nobody knows the answer for certain.
          </p>
          <Agreed />
          {ready.length > 0 ? (
            <a class="button primary" href={href('ear/own')} data-testid="own-round">
              Play a round with {ready.length === 1 ? 'the opening' : `${ready.length} openings`}{' '}
              you kept
            </a>
          ) : (
            <p class="small muted" data-testid="keep-hint">
              {prefs.value.keepClips
                ? 'The next records that the app listens along with will keep their first twenty seconds on this device. Then you can play without putting them on.'
                : 'If you like, the app keeps the first twenty seconds of each record on this device, and you can play without putting it on. '}
              {!prefs.value.keepClips && (
                <a href={href('settings/listening')}>That is in the settings.</a>
              )}
            </p>
          )}
          <ul class="own-songs">
            {listed.map((song) => (
              <li key={song.key}>
                <div>
                  <strong>{song.title}</strong>
                  <span class="small muted">
                    {song.artist}
                    {kept.has(song.key) ? `${song.artist ? '. ' : ''}Opening kept.` : ''}
                  </span>
                </div>
                <a
                  class="button"
                  href={href(`ear/own/${song.key}`)}
                  data-testid={`own-${song.key}`}
                >
                  {kept.has(song.key) ? 'Play' : 'Put it on'}
                </a>
              </li>
            ))}
          </ul>
          {listed.length < songs.length && (
            <button
              type="button"
              class="quiet"
              onClick={() => setShowsAll(true)}
              data-testid="own-all"
            >
              Show all {songs.length} songs
            </button>
          )}
        </>
      )}
    </section>
  );
}

export function EarScreen({ args }: { args: string[] }) {
  if (args[0] === 'own') return <Own songKey={args[1]} />;
  return <Games />;
}

function Games() {
  const next = nextForEar({ learner: learner(), catalog: catalog.value, now: now(), can: canRun });
  const suggested = ALL.find((one) => one.skill === next) ?? ALL[0]!;
  return (
    <main class="page" data-testid="ear">
      <PageTop title="Ear games" label="Listen" tone="slate" />
      <section class="card" data-testid="ear-next" data-skill={suggested.skill}>
        <h2>Next for your ear</h2>
        <p>
          <strong>{suggested.name}.</strong> {suggested.good}
        </p>
        <a
          class="button primary big"
          href={href(`practise/${suggested.skill}`)}
          data-testid="ear-start"
        >
          Play
        </a>
        <p class="small muted ear-note">
          A round takes about half a minute. Every sound is made on the spot, so no two rounds are
          alike and the right answer is certain.
        </p>
      </section>
      {GROUPS.map((group) => (
        <section class="voice-parts">
          <h2>{group.title}</h2>
          <div class="tiles">
            {group.games.map(({ skill, name, good }) => (
              <a class="tile" href={href(`practise/${skill}`)} data-testid={`game-${skill}`}>
                <strong>{name}</strong>
                <span class="small muted">{good}</span>
                <Reached skill={skill} levels={levelsOf(skill)} />
              </a>
            ))}
          </div>
        </section>
      ))}
      <OwnRecords />
      <section class="card">
        <h2>Why it works</h2>
        <p>
          An ear learns by telling two things apart that are nearly alike, again and again, with the
          answer right after. So every game begins with sounds that are far apart and brings them
          closer. A round has at most one slip to spare, because half of all guesses between two
          answers are right.
        </p>
        <div class="row left">
          {LESSONS.map((id) => (
            <a class="button" href={href(`why/${id}`)} data-testid={`lesson-${id}`}>
              {lessonById(id)!.title}
            </a>
          ))}
        </div>
      </section>
    </main>
  );
}
