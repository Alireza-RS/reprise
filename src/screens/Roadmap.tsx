import { href } from '../app/router';
import { isBuilt } from './registry';
import { Stressed, Title } from '../ui/Title';
import { rem } from '../ui/rem';

interface Place {
  path: string;
  title: string;
  text: string;
}

const GROUPS: { title: string; places: Place[] }[] = [
  {
    title: 'Play',
    places: [
      {
        path: 'songs',
        title: 'Songs',
        text: 'Your songs and the tunes that come with the app, part by part.',
      },
      {
        path: 'time',
        title: 'Time',
        text: 'Metronome, rhythm tapping, and the calibration that makes timing marks fair.',
      },
      {
        path: 'guitar',
        title: 'Guitar',
        text: 'Tuner, chord cards, one-minute changes, strumming and the fretboard.',
      },
      {
        path: 'editor',
        title: 'Write or import a score',
        text: 'Type a tune, enter it note by note, or bring in a MusicXML or MIDI file.',
      },
      {
        path: 'find',
        title: 'Find a song',
        text: 'One search across your library, open catalogues and the sites that hold the rest.',
      },
    ],
  },
  {
    title: 'Sing',
    places: [
      {
        path: 'voice',
        title: 'Voice',
        text: 'Find your range, match a note, sing a tune in a key that fits, and voice drills.',
      },
      {
        path: 'avaz',
        title: 'Solo vocal study',
        text: 'Tools for studying a solo recording you own: pitch line, phrases, slow playback, call and response.',
      },
    ],
  },
  {
    title: 'Listen',
    places: [
      {
        path: 'listen',
        title: 'Listening lab',
        text: 'Tap a tempo, find the resting note, and record your verdict on a song.',
      },
      {
        path: 'ear',
        title: 'Ear games',
        text: 'Intervals, major or minor, three or four in a bar, tempo: with generated sound or your own record.',
      },
      {
        path: 'taste',
        title: 'Taste lab',
        text: 'Measure the songs you judged and see what, if anything, predicts your likes.',
      },
      {
        path: 'recommend',
        title: 'What to hear next',
        text: 'Candidates ranked by your taste profile, and old favourites from a listening history.',
      },
      {
        path: 'flow',
        title: 'Rap flow lab',
        text: 'Tap the beat, then every syllable, and see the rhythm on a sixteen-slot grid.',
      },
    ],
  },
  {
    title: 'Understand',
    places: [
      {
        path: 'skills',
        title: 'What I know',
        text: 'Every skill, what it rests on, and how sure the app is that you have it.',
      },
      {
        path: 'why',
        title: 'Why it works',
        text: 'The lessons behind every skill. Each builds one idea up from the ground, step by step.',
      },
    ],
  },
  {
    title: 'The app itself',
    places: [
      {
        path: 'setup',
        title: 'Set-up check',
        text: 'Live proof that the app can hear your keyboard, your microphone or the on-screen keys.',
      },
      {
        path: 'settings',
        title: 'Settings and backup',
        text: 'Session length, the backup file, moving between devices.',
      },
      {
        path: 'about',
        title: 'What this app can and cannot know',
        text: 'Its limits, said plainly.',
      },
    ],
  },
];

export const ALL_PLACES: Place[] = GROUPS.flatMap((g) => g.places);

/** Every part of the app on one page: what is built and what is still to come. Nothing is locked. */
export function RoadmapScreen() {
  const unbuilt = ALL_PLACES.filter((p) => !isBuilt(p.path)).length;
  return (
    <main class="page wide" data-testid="roadmap">
      <div class="topbar">
        <a class="back" href={href('')} aria-label="Back to the start">
          ←
        </a>
        <Title text="Roadmap" />
      </div>
      <p class="muted">
        The Start button is the recommended path: it works through one song and brings each skill
        back before it fades. Everything else is open whenever you want it.
      </p>
      {unbuilt > 0 && (
        <p class="note-box" data-testid="being-built">
          This app is still being built. {ALL_PLACES.length - unbuilt} of its {ALL_PLACES.length}{' '}
          parts are here and tested; the {unbuilt} marked “Not built yet” are still to come.
        </p>
      )}
      {GROUPS.map((group) => {
        const here = group.places.filter((p) => isBuilt(p.path)).length;
        return (
          <section>
            <h2 class="section-title">
              <span>
                <Stressed text={group.title} />
              </span>
              <span class="label">
                {here === group.places.length
                  ? `${here} here`
                  : `${here} of ${group.places.length} here`}
              </span>
            </h2>
            <div class="tiles" style={{ marginBottom: rem(1.2) }}>
              {group.places.map((p) =>
                isBuilt(p.path) ? (
                  <a
                    class="tile"
                    href={href(p.path)}
                    data-testid={`place-${p.path}`}
                    data-built="yes"
                  >
                    <strong>{p.title}</strong>
                    <span class="small muted">{p.text}</span>
                  </a>
                ) : (
                  <div class="tile unbuilt" data-testid={`place-${p.path}`} data-built="no">
                    <strong>{p.title}</strong>
                    <span class="small muted">{p.text}</span>
                    <span class="pill">Not built yet</span>
                  </div>
                ),
              )}
            </div>
          </section>
        );
      })}
    </main>
  );
}
