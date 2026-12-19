import { APP_NAME, APP_VERSION, BUILD_TIME } from '../app/brand';
import { href } from '../app/router';
import { registerScreen } from '../screens/registry';

/** The limits of the app, said once and plainly. Later parts of the app add their own entries. */
function AboutScreen() {
  return (
    <main class="page" data-testid="about">
      <div class="topbar">
        <a class="back" href={href('explore')} aria-label="Back">
          ←
        </a>
        <h1>What this app can and cannot know</h1>
      </div>
      <p>
        {APP_NAME} is a practice coach with a memory. It measures a few things exactly, estimates
        others, and cannot see the rest. This page says which is which.
      </p>

      <section class="card">
        <h2>What it hears</h2>
        <p>
          <strong>Through the keyboard cable</strong> nothing is guessed. The keyboard itself
          reports each key: which one, how hard, and when. Chords and two hands are read exactly.
          Only the channel named in Settings counts as your playing, so a backing band on other
          channels is ignored.
        </p>
        <p>
          <strong>Through the microphone</strong> the app works the note out from the sound. About
          ninety times a second it takes the last twentieth of a second of sound and finds how long
          the wave takes to repeat; that length is the pitch. This follows one note at a time. It
          cannot separate notes that sound together, so it cannot check two hands. Two strikes of
          the same key are heard as two only if the sound dies away in between. Its commonest
          mistake is the right note name in the wrong octave. Talking, a television or the
          keyboard's own backing band will confuse it.
        </p>
        <p>
          <strong>The on-screen keys</strong> are exact, but they show only that you know which key
          is meant, not that your hand can find it on the instrument.
        </p>
        <p class="small">
          The <a href={href('setup')}>Set-up check</a> shows live what the app is hearing on this
          device.
        </p>
      </section>

      <section class="card">
        <h2>What it cannot see</h2>
        <p>
          Your hands. Fingering, posture, tension and tone are invisible to it: a wrong fingering
          that still lands on the right key looks perfect. A teacher, or a video of your own hands,
          covers what the app cannot.
        </p>
      </section>

      <section class="card">
        <h2>What it believes about you</h2>
        <p>
          Every try is written to a log on this device: what was asked, what you answered, whether
          it was right, and how long it took. Two estimates are worked out from that log and from
          nothing else.
        </p>
        <ul>
          <li>
            <strong>Do you know it now?</strong> A probability for each skill, moved up or down
            after every answer. One miss after many right answers barely moves it; two misses in a
            row move it a lot. A belief of 90 percent still means that about one such skill in ten
            is not really known.
          </li>
          <li>
            <strong>When will you forget it?</strong> A forgetting curve for each skill sets its
            next review, timed for when your chance of recalling it has fallen to about 97 in 100.{' '}
            <a href={href('why/spacing')}>Why reviews are spaced</a>.
          </li>
        </ul>
        <p>
          Both start from general numbers, not from you: a slip rate of 10 to 15 percent, a 10
          percent chance that one try teaches the skill, and review spacing fitted to other people's
          flashcard reviews. They are starting points. The log is kept so that they can be checked
          against your own record.
        </p>
      </section>

      <section class="card">
        <h2>What it does not contain</h2>
        <ul>
          <li>
            <strong>Music in copyright.</strong> The app carries only tunes written for it or old
            enough to be free to share. Your own songs, such as pieces from a book you own, are
            added on your device and stay there.
          </li>
          <li>
            <strong>Results you have not made yet.</strong> A screen that needs your verdicts, your
            recordings or your practice history says what it is waiting for. It never shows invented
            findings in their place.
          </li>
          <li>
            <strong>An account or a server.</strong> The app has no server of its own. Your practice
            record, your songs and your verdicts live in this browser on this device. A second
            device keeps its own record, and the backup file in{' '}
            <a href={href('settings')}>Settings</a> carries one across. Where a feature asks an
            outside service a question, such as a search for a song, the screen says so first, and
            only the search text is sent.
          </li>
        </ul>
      </section>

      <section class="card">
        <h2>How it was tested</h2>
        <p>
          Every part was tested on simulated input: generated tones in place of a microphone, and a
          pretend keyboard in place of the cable. No test has heard a real keyboard, guitar or
          voice, and none has run on your own laptop or phone. Where the real thing behaves
          differently, the Set-up check is the place to see it.
        </p>
      </section>

      <section class="card">
        <h2>What only time can add</h2>
        <p>
          The play-through a month after learning a song needs the month. Checking the review dates
          against your own forgetting needs weeks of your reviews.
        </p>
      </section>

      <p class="small muted" data-testid="version">
        {APP_NAME} version {APP_VERSION}
        {BUILD_TIME ? `, built ${BUILD_TIME.slice(0, 10)}` : ''}.
      </p>
    </main>
  );
}

registerScreen('about', AboutScreen);
