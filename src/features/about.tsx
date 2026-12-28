import type { ComponentChildren } from 'preact';
import { APP_NAME, APP_VERSION, BUILD_COMMIT, BUILD_TIME, SOURCE_URL } from '../app/brand';
import { HOST } from '../app/host';
import { prefs } from '../app/state';
import { href } from '../app/router';
import { ENOUGH } from '../engine/schedule/pace';
import { ALL_PLACES } from '../screens/Roadmap';
import { isBuilt, registerScreen } from '../screens/registry';
import { PageTop } from '../ui/PageTop';

/**
 * How well both hands were followed by ear: measured on 30 recordings that were made up for it, as
 * they are, as a laptop's microphone hears them beside a metronome, and from across a noisy room.
 */
const ROOMS = ['Quiet room', 'Laptop, with clicks', 'Across a loud room'];
const BY_EAR: [string, number, number, number][] = [
  ['Keys that were played in time, found', 97, 95, 90],
  ['Hands that were left out, noticed', 94, 93, 94],
  ['Wrong keys, not taken for the right ones', 92, 94, 94],
  ['Places taken at the first go, where the app waits', 98, 95, 90],
];

/** Opens a licence text: a file beside the web page, or a screen of its own inside Obsidian. */
function LicenceLink({ of, children }: { of: string; children: ComponentChildren }) {
  return HOST === 'obsidian' ? (
    <a href={href(`licences/${of}`)}>{children}</a>
  ) : (
    <a href={`./licences/${of}.txt`} target="_blank" rel="noopener">
      {children}
    </a>
  );
}

/** The limits of the app, said once and plainly. Later parts of the app add their own entries. */
function AboutScreen() {
  const unbuilt = ALL_PLACES.filter((p) => !isBuilt(p.path));
  return (
    <main class="page" data-testid="about">
      <PageTop title="What this app can and cannot know" label="The app itself" />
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
          the wave takes to repeat; that length is the pitch. This follows one note at a time. Two
          strikes of the same key are heard as two only if the sound dies away in between. Its
          commonest mistake is the right note name in the wrong octave. Talking, a television or the
          keyboard's own backing band will confuse it. For{' '}
          <a href={href('recording')}>recordings</a> and for songs with both hands there is a second
          ear, which does tell apart what sounds together. It takes a third of a second to do so,
          and is less sure of it.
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

      <section class="card" data-testid="about-timing">
        <h2>How it marks timing</h2>
        <p>
          In a timed drill every written note has its own moment, counted on the same clock that
          makes the metronome's click. A note played within about a tenth of a second of its moment
          counts as in time. For quick notes the allowance is smaller, so that one tap can never
          belong to two notes.
        </p>
        <p>
          Before comparing, the app takes off the delay it has measured for that way of playing on
          this device. That measurement is the weak point, and here is what it can and cannot be.
          Tapping along measures you and the device together and cannot tell the two apart. The
          round-trip check measures the device alone, but only the path from its speakers to its
          microphone. Until something has been measured, a run is marked only on how even it was,
          and the result says so.
        </p>
        <p>
          <strong>The click and the microphone.</strong> The click is pitched far above the notes
          the app listens for, and a filter removes it before any note is looked for. That works on
          generated sound and in a simulated room, where the app's own output was fed back into its
          microphone. It has never been run through a real speaker and a real microphone. A small
          speaker can rattle at lower pitches than the sound it was given, and a filter cannot
          remove that. The round-trip check on the <a href={href('time')}>Time page</a> tests
          exactly this on your device and reports what it found.
        </p>
        <p>
          <strong>Left-hand chords</strong> are read from the cable only. Three ways of making a
          chord are accepted: its own notes, the single-finger style, and the keyboard's backing
          band. The single-finger rules were taken from a Yamaha owner's manual (the key alone is
          the major chord; with a black key to its left, minor; with a white key to its left, a
          seventh; with both, a minor seventh). Other makes may differ, and none of it has been
          tried on a real keyboard.
        </p>
      </section>

      <section class="card" data-testid="about-hands">
        <h2>How it follows two hands by ear</h2>
        <p>
          Which of the 88 keys are in this sound? No program answers that for certain. But with the
          page in front of it the app may ask something easier: is it this key? For every key that
          ought to come it looks at three things: how surely that key seems to begin, how strongly
          it sounds on, and what else could explain the same sound.
        </p>
        <p>
          What else, that is mostly another string. A string swings as a whole and at the same time
          in halves, thirds and quarters. So a low C sounds the C above it as well, and the G above
          that. A left hand that plays C alone may look like two hands. Where everything that a hand
          has to play could be such a shadow of the other one, the app asks for more before it
          believes it.
        </p>
        <div class="fit">
          <table class="parts" role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader">Of 100, on 30 made-up recordings of a piano</th>
                {ROOMS.map((room) => (
                  <th role="columnheader">{room}</th>
                ))}
              </tr>
            </thead>
            <tbody role="rowgroup">
              {BY_EAR.map(([what, ...shares]) => (
                <tr role="row">
                  <td role="cell">{what}</td>
                  {shares.map((share, i) => (
                    <td role="cell" data-label={ROOMS[i]}>
                      {share}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          One thing it cannot tell for certain: whether both came where the two hands play the same
          note an octave apart. Of 100 upper notes that were left out there, it took about 25 for
          played. An organ sounds several octaves with every key and cannot be followed at all, so
          choose a piano sound. None of this has been tried on a real instrument yet. The cable has
          nothing to guess.
        </p>
      </section>

      <section class="card" data-testid="about-voice">
        <h2>How it hears you sing</h2>
        <p>
          A key is struck, and there is the note, at one moment and at one height. A voice arrives:
          it slides into a note, wavers around it and passes over into the next. So the app draws
          how high you are as a line, about ninety places a second, cuts the line where one note
          goes over into the next, and marks each note by where it had settled, not by its way
          there. Within {prefs.value.singWithin} cents of the note counts as on it. A hundred cents
          are a semitone.
        </p>
        <p>
          A deep voice and a high one sing the same tune an octave or two apart, and both are right.
          An octave is therefore never marked as a mistake.
        </p>
        <p>
          <strong>It measures height and time, and nothing else.</strong> It cannot tell which words
          you sing, whether the sound is beautiful, how you breathe, or whether your throat is
          tight. If something hurts, only you know it: stop then. A teacher in the room hears and
          sees what the app cannot.
        </p>
        <p>
          This ear was tested on made-up voices, with breath, vibrato and vowels, in a pretend room
          that also gave back the app’s own sound. It has not yet heard a person.{' '}
          <a href={href('voice')}>“Just look” on the Voice page</a> shows what it makes of you.
        </p>
      </section>

      <section class="card" data-testid="about-guitar">
        <h2>How it hears a guitar</h2>
        <p>
          A strummed chord is six strings at once, and no single note can be read from that. But a
          chord is not six notes. It is a set of names: E minor is E, G and B, on whichever strings.
          So the app measures how strongly each of the twelve notes sounds, and holds that against
          what a clean strum of each chord would give. Two chords are told apart by the notes that
          one of them has and the other has not. A chord that you have left rings on under the next
          one, so a strum is read by what it added to the sound.
        </p>
        <p>
          A strum begins where the sound suddenly changes fast. How loud it has to be is no fixed
          figure, because one microphone can give a hundred times what another does: it is held
          against the quietest moment heard so far, the room’s own hiss. So a faint microphone
          serves as well as a strong one, and for the same reason a film or talk in the room can be
          taken for strumming. The metronome’s click lies higher than anything the app listens to
          here, so it may come out of the loudspeaker while you strum.
        </p>
        <p>
          <strong>It tells the chord, not every string.</strong> A muted string whose note another
          string also gives is not noticed, and the app does not hear whether the hand went down or
          up. This ear was tested on plucked strings made up by a computer. It has not yet heard a
          real guitar: where it mishears yours, the fault is its own.{' '}
          <a href={href('guitar')}>The tuner on the Guitar page</a> shows what it makes of one
          string.
        </p>
      </section>

      <section class="card" data-testid="about-records">
        <h2>What it hears of a record</h2>
        <p>
          In the <a href={href('listen')}>Listening lab</a> the app can listen along through the
          microphone while you judge a record, or measure a sound file. It counts how fast the beat
          goes, how many notes begin in a second, how bright the sound is, how far it goes from soft
          to loud, and which notes there are most of. It does not know the words, it cannot name the
          instruments, and it cannot tell a voice you love from one you do not. Programs that name
          instruments and styles do exist. Their licences do not allow them in an app like this.
        </p>
        <p>
          On records made up for testing, of which everything was known, it had the tempo right in
          eight of ten, and otherwise it was nearly always out by exactly double or half. It had the
          key right in eight of ten too, and nearly always missed by one step. It has not heard a
          real record yet.
        </p>
        <p>
          What the <a href={href('taste')}>Taste lab</a> finds is always held against luck, because
          in a short list almost anything looks like a pattern somewhere.{' '}
          <a href={href('why/luck')}>How luck makes a pattern</a>. The songs under{' '}
          <a href={href('recommend')}>What to hear next</a> are others by the people who wrote what
          you like. Whether its guesses do better than luck it tries on your own verdicts, and says.
        </p>
      </section>

      <section class="card" data-testid="about-recordings">
        <h2>How it turns a recording into notes</h2>
        <p>
          A song that nobody has written down the app can try to{' '}
          <a href={href('recording')}>write down itself</a>, from a recording you have or from what
          you play into the microphone. A small network made by Spotify, Basic Pitch, tells for
          every key of a piano how likely it is that this key sounds, 86 times a second. What is
          made of that is the app’s own guess: which of these are notes, which of the notes are the
          tune, where the beat lies, and what the chords are.
        </p>
        <p>
          On 90 recordings made for testing, of which every note was known, nine notes of ten were
          right where one instrument played by itself or a piano played a tune over quiet chords,
          and six of ten in a whole band. It had the beat right at once in three of four, and in
          nearly all of them after somebody had tapped eight beats. It has not been tried on real
          recordings yet. Each page says how well it probably went, and every note on it can be
          changed.
        </p>
        <p>
          It writes down no words, and it does not say which instrument plays. The recording itself
          goes nowhere, and is forgotten when you close the app.
        </p>
      </section>

      <section class="card" data-testid="about-chords">
        <h2>What it counts in songs</h2>
        <p>
          What the page <a href={href('chords')}>Chord patterns</a> says about songs is counted in
          hits of 1958 to 1991, in old songs whose chord letters volunteers typed in, and in your
          own. It tells you what those songs do. It is no rule for what a song should do, and newer
          music has habits of its own. In which key a song is at home the app works out from how it
          begins and ends. For a song that begins and ends somewhere else it can be wrong. For the
          hits, people who heard the record have said it.
        </p>
        <p>
          The chords of the <a href={href('hits')}>hits</a> are from the McGill Billboard Project,
          whose musicians wrote them down by ear and gave them away: J. A. Burgoyne, J. Wild and I.
          Fujinaga, “An Expert Ground Truth Set for Audio Chord Recognition and Music Analysis”,
          2011. The band that plays them is the app’s own, and simple on purpose. It is not what you
          hear on the record.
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
          it was right, and how long it took. Three things are worked out from that log and from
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
            next review, timed for when your chance of recalling it has fallen to about{' '}
            {prefs.value.recall} in 100. <a href={href('why/spacing')}>Why reviews are spaced</a>.
          </li>
          <li>
            <strong>What is missing?</strong> When something keeps going wrong, the app looks for
            one mistake that would explain all the latest wrong answers at once, and asks about what
            the thing rests on. What it then names is the likeliest cause and not a certainty.
            Somebody who knows everything, and slips once in twenty answers, is told of a gap that
            is not there about once in fifteen sessions.{' '}
            <a href={href('why/gap')}>How it tells a slip from a gap</a>.
          </li>
        </ul>
        <p>
          They start from general numbers, not from you: a slip rate of 10 to 15 percent, a 10
          percent chance that one try teaches the skill, and review spacing fitted to other people's
          flashcard reviews. Once you have answered {ENOUGH} times on a later day, the spacing
          begins to follow your own record, unless you switch that off. It was tested on made-up
          learners. How well it reads a real one has not been measured.
        </p>
      </section>

      <section class="card" data-testid="about-lessons">
        <h2>What the lessons rest on</h2>
        <p>
          Every number in the <a href={href('why')}>lessons</a> is worked out again by a test each
          time the app is built, and where a lesson rests on a study, it names the study. What you
          write when you say a lesson back is kept, not judged: you compare it with the lesson
          yourself, and the ticks are yours. How much people learn from these lessons has not been
          measured.
        </p>
      </section>

      <section class="card">
        <h2>What it does not contain</h2>
        <ul>
          <li>
            <strong>Music in copyright.</strong> The app carries only tunes written for it or old
            enough to be free to share. Of the hits it has the chords and the order of the parts,
            and neither tune nor words. Words are fetched from a library on the web when you ask for
            them, and are not kept. Your own songs, such as pieces from a book you own or chords
            that you found and pasted, are added on your device and stay there.
          </li>
          <li>
            <strong>Results you have not made yet.</strong> A screen that needs your verdicts, your
            recordings or your practice history says what it is waiting for. It never shows invented
            findings in their place.
          </li>
          <li>
            <strong>An account or a server.</strong> The app has no server of its own.{' '}
            {HOST === 'obsidian' ? (
              <>
                Your practice record, your songs and your recordings are files in your own vault,
                with a working copy in Obsidian’s storage on this device.{' '}
                <a href={href('settings/record')}>Settings</a> says where they are and when they
                were last written. If your vault is copied to another device, they go with it.
              </>
            ) : (
              <>
                Your practice record, your songs and your verdicts live in this browser on this
                device, and a browser can empty that storage. So in Chrome and Edge the app can also
                write the record to a folder you choose on your own disk, and read it back from
                there; other browsers can only save it as a backup file. Both are in{' '}
                <a href={href('settings/record')}>Settings</a>. A second device keeps its own
                record, and the backup file carries one across.
              </>
            )}{' '}
            Where a feature asks an outside service a question, such as a search for a song, the
            screen says so first, and only the search text is sent. “What to hear next” sends the
            titles of songs you know, and none of your verdicts. There is one exception. If you sign
            in to Hooktheory on the page <a href={href('chords')}>Chord patterns</a>, your name and
            password there go to Hooktheory, and are kept nowhere. And one thing the app fetches
            without being asked: once a day, when you open “Add a song”, it asks the place its code
            is kept at whether a newer list of the free pieces has come. Nothing is sent with that
            question, and “Look for new free pieces” in <a href={href('settings/app')}>Settings</a>{' '}
            switches it off.
            {HOST === 'obsidian' &&
              ' Where the recordings of its piano do not lie beside the plugin, it fetches those from the same place, once, when a note is first wanted. And it fetches the recordings of another instrument from there, once, when a piece or the page “Instruments” first needs that instrument.'}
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

      <section class="card" data-testid="about-copy">
        <h2>Whose copy this is</h2>
        {HOST === 'obsidian' ? (
          <p>
            Yours. It is installed in this vault and runs on this device only. Nothing you do in it
            reaches the people who wrote it, or anyone else.
          </p>
        ) : (
          <p>
            This is a personal copy of {APP_NAME}: one person put it on the web for their own
            practice, and it can change or go away without notice. Nothing you do in it reaches them
            or anyone else. Your practice record stays in this browser, and in the folder you choose
            for it.
          </p>
        )}
        {SOURCE_URL && (
          <p>
            {HOST === 'obsidian'
              ? 'The code is kept at'
              : 'To have a copy that is yours and stays, publish one yourself. The code is kept at'}{' '}
            <a
              href={SOURCE_URL}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="source-link"
            >
              {SOURCE_URL.replace(/^https?:\/\//, '')}
            </a>
            {HOST === 'obsidian'
              ? ', for anyone who wants to read it, change it or install it.'
              : ', and the page there says how, under “Your own copy”. It takes a free GitHub account and a few minutes.'}
          </p>
        )}
      </section>

      <section class="card" data-testid="about-made-of">
        <h2>What it is made of</h2>
        <p>
          Parts of {APP_NAME} were written by other people and shared for anyone to build on.{' '}
          <LicenceLink of="third-party">The list of those parts</LicenceLink> names each one with
          the licence it is shared under.
        </p>
        <p>
          The ear for recordings is Basic Pitch, a network that people at Spotify trained and gave
          away under the Apache licence.
        </p>
        <p>
          The piano is the Salamander Grand Piano, a Yamaha C5 recorded by Alexander Holm and shared
          under the Creative Commons Attribution licence. It was cut and evened out for this app.
        </p>
        <p>
          The other instruments, from the violin to the tuba, were recorded for the Chamber
          Orchestra 2 and the Community Sample Library of Versilian Studios, and the guitar for the
          FreePats project. Their makers gave them away free of any condition.
        </p>
        <p>
          The soprano, the alto, the tenor, the baritone and the bass are made of single waves of
          real singers, who held long notes on an “ah” for VocalSet, a collection by Julia Wilkins,
          Prem Seetharaman, Alison Wahl and Bryan Pardo. They shared it under the Creative Commons
          Attribution licence.
        </p>
        <p>
          The choir comes from Fluid, a collection of sounds by Frank Wen and helpers, who shared it
          under the MIT licence. Its fifteen notes were brought into tune here, and made to last for
          as long as a key is down.
        </p>
        <p>
          The drums of a song are a jazz kit that the drummer Austin McMahon played for Virtuosity
          Drums of Versilian Studios, with hand percussion from the same collection and a hand clap
          from an open collection of body percussion. All of it was given away free of any
          condition.
        </p>
        <p>
          Many of the free pieces come with the app. People of the Mutopia Project have typed them
          in and given them away, or ask to be named, as they are beside each piece. Some ask in
          addition that whoever changes a piece and passes it on lets others do the same with it.
        </p>
        <p>
          The small band under the hits plays with recordings that musicians have given away: a drum
          kit and a double bass, which are free of any condition, and an electric piano based on
          jRhodes3d by Jeffrey Learman, under the Creative Commons Attribution licence. The four
          beats were written for this app. Nothing in them is taken from a record: they are played
          by these same instruments and a Roland TR-808, by the grand piano and by instruments of
          Versilian Studios. The same list names all of them.
        </p>
        <p>
          The Folio and Nocturne looks are set in three typefaces that come with the app, so no
          other site is asked for them:{' '}
          <LicenceLink of="cormorant-garamond-OFL">Cormorant Garamond</LicenceLink>,{' '}
          <LicenceLink of="playfair-display-OFL">Playfair Display</LicenceLink> and{' '}
          <LicenceLink of="dm-mono-OFL">DM Mono</LicenceLink>. What is written in Farsi is set in{' '}
          <LicenceLink of="avaz-nastaliq-OFL">IranNastaliq</LicenceLink>, drawn by Hossein Zahedi,
          and <LicenceLink of="avaz-zar-OFL">IRZar</LicenceLink>, both given away by the Information
          Technology Organization of Iran. Each name opens its licence, the SIL Open Font License.
        </p>
      </section>

      {unbuilt.length > 0 && (
        <section class="card" data-testid="about-building">
          <h2>What is not built yet</h2>
          <p>
            This app is published while it is still being built. What is here has been tested as
            this page describes. These parts are planned and are not here yet:{' '}
            {unbuilt.map((p) => p.title).join('; ')}.
          </p>
        </section>
      )}

      <p class="small muted" data-testid="version">
        {APP_NAME} version {APP_VERSION}
        {BUILD_TIME ? `, built ${BUILD_TIME.slice(0, 10)}` : ''}
        {BUILD_COMMIT ? ` from commit ${BUILD_COMMIT.slice(0, 7)}` : ''}.
      </p>
    </main>
  );
}

registerScreen('about', 'About', AboutScreen);
