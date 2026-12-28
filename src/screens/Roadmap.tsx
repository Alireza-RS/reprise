import { href } from '../app/router';
import { isBuilt } from './registry';
import { Stressed } from '../ui/Title';
import { rem } from '../ui/rem';
import { InFarsi, Named } from '../ui/farsi';
import { PageTop } from '../ui/PageTop';

interface Place {
  path: string;
  title: string;
  text: string;
  /** The same in Farsi, where the part is read in it. */
  farsi?: { title: string; text: string };
}

const GROUPS: { title: string; places: Place[] }[] = [
  {
    title: 'Play',
    places: [
      {
        path: 'songs',
        title: 'Songs',
        text: 'Your songs, the tunes that come with the app, and beats, each instrument with a switch. Practise them part by part, with both hands, or say their words on the beat.',
      },
      {
        path: 'hits',
        title: 'Play a hit',
        text: 'The chords of 742 songs from the charts, or of any song whose chords you paste, a small band, and a light that runs along with the record.',
      },
      {
        path: 'instruments',
        title: 'Instruments',
        text: 'A violin, a guitar, a soprano, a choir and twenty-six more, from recordings of real ones, under your own keys.',
      },
      {
        path: 'freestyle',
        title: 'Freestyle',
        text: 'Play your own part into a song: over some of its bars while the rest steps back, or in a gap that you open in it. The keys that fit are marked.',
      },
      {
        path: 'time',
        title: 'Time',
        text: 'Metronome, rhythms to tap with one hand or with two, and the calibration that makes timing marks fair.',
      },
      {
        path: 'guitar',
        title: 'Guitar',
        text: 'Tuner, chord cards, one-minute changes, strumming and the fretboard.',
      },
      {
        path: 'add',
        title: 'Add a song',
        text: 'Look it up by name in the free libraries, hear it, and add it. Or bring a file of it, or a recording, and the app writes down its notes.',
      },
      {
        path: 'write',
        title: 'Write a tune',
        text: 'From a book or out of your head: press the key, tap the shape of the note.',
      },
    ],
  },
  {
    title: 'Sing',
    places: [
      {
        path: 'voice',
        title: 'Voice',
        text: 'Find your range, match a note, sing a tune in a key that fits, and phrase a line as if you told it.',
      },
      {
        path: 'avaz',
        title: 'Traditional avaz',
        text: 'Phrase by phrase, and slowly: listen, sing, and see where you sang it like the singer.',
        farsi: {
          title: 'آواز سنتی',
          text: 'جمله‌به‌جمله و آهسته: گوش کن، بخون، و ببین کجا مثل خواننده خوندی.',
        },
      },
    ],
  },
  {
    title: 'Listen',
    places: [
      {
        path: 'listen',
        title: 'Listening lab',
        text: 'Play a record and judge it after fifteen seconds and at its end. The app can listen along and measure it.',
      },
      {
        path: 'ear',
        title: 'Ear games',
        text: 'Intervals, major or minor, three or four in a bar, tempo: with generated sound or your own record.',
      },
      {
        path: 'works',
        title: 'How a piece works',
        text: 'What a piece does with its notes, heard on real pieces. First: three violins at once in Vivaldi’s “Spring”, and how to follow one of them.',
      },
      {
        path: 'taste',
        title: 'Taste lab',
        text: 'What the songs you like have in common, if anything, and how easily luck would do the same.',
      },
      {
        path: 'recommend',
        title: 'What to hear next',
        text: 'Five songs at a time by the people who wrote what you like, and old favourites that have gone quiet.',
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
        path: 'chords',
        title: 'Chord patterns',
        text: 'What each chord does in its key, and which songs go the same way.',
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
      {
        path: 'program',
        title: 'A program of its own on the PC',
        text: 'The same app and the same record, started by an icon of its own, without Obsidian.',
      },
    ],
  },
];

export const ALL_PLACES: Place[] = GROUPS.flatMap((g) => g.places);

/** What a part is called, and what is done there. */
function Says({ of: { title, text, farsi } }: { of: Place }) {
  const says = (
    <>
      <strong>
        <Named of={farsi ? [farsi.title, title] : title} />
      </strong>
      <span class="small muted">
        <Named of={farsi ? [farsi.text, text] : text} isSentence />
      </span>
    </>
  );
  return farsi ? <InFarsi>{says}</InFarsi> : says;
}

/** Every part of the app on one page: what is built and what is still to come. Nothing is locked. */
export function RoadmapScreen() {
  const unbuilt = ALL_PLACES.filter((p) => !isBuilt(p.path)).length;
  return (
    <main class="page wide" data-testid="roadmap">
      <PageTop title="Roadmap" label="The app itself" />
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
                    <Says of={p} />
                  </a>
                ) : (
                  <div class="tile unbuilt" data-testid={`place-${p.path}`} data-built="no">
                    <Says of={p} />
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
