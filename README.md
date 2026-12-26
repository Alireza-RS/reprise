# Reprise

A practice coach with a memory. Reprise listens while you play and sing, works
out what has really stuck, and brings each skill back just before you would
forget it.

It comes in two forms made from the same code: a plugin for
[Obsidian](https://obsidian.md), which keeps the practice record as ordinary
files in your own vault, and a web app that installs like a program and works
offline. There is no server and no account: practice records, imported songs
and recordings stay with whoever made them.

**Status:** version 1 is complete. It takes you through a song from the first
note to the whole of it: reading, playing, keeping time, singing, and finding out
what is missing when something keeps going wrong. Since version 1.1 it also
listens to your records with you, and shows what the ones you like have in
common, and since version 1.2 it trains your ear. Version 1.3 brought the rap
flow lab, version 1.4 the chord patterns, and version 1.5 the chords of 742 hits,
and of any song whose chords you paste, with a small band to play them with.
Version 1.9 brought the guitar: a tuner, the first chords, and changes and
strumming that the app hears through the microphone. Version 1.10 brought recorded
beats to rap over: four that come with the app, and any sound file of your own,
whose speed and bars the app finds by listening. Version 1.11 added a search
for beats that their makers share with everybody, and version 1.12 both hands:
rhythms for two fingers, and songs on two staves that the app follows through a
cable, on the keys of the screen, or by ear through the microphone. The next parts are being
built, and are marked "Not built yet" on the app's Roadmap page. `TESTLOG.md` records what has
been tested, and how.

The web copy at <https://alireza-rs.github.io/reprise/> is a personal one. It
shows the latest build that passed every test, and it may move or be switched
off without notice. To use Reprise, put the plugin into your own vault, or
make a web copy of your own. The next two sections say how.

## In Obsidian

You need [Node](https://nodejs.org) 22.18 or later, git, and Obsidian on a
computer.

1. **Get the code** and what it is built with:

   ```sh
   git clone https://github.com/Alireza-RS/reprise.git
   cd reprise
   npm ci
   ```

2. **Say where your vault keeps its plugins.** Make a file called
   `.vault-plugin-dir` in the `reprise` folder. Its first line is the path of
   the plugin's own folder, which does not have to exist yet:

   ```
   C:\path\to\your vault\.obsidian\plugins\reprise
   ```

   Git leaves this file out, so the path stays on your computer. The
   environment variable `REPRISE_PLUGIN_DIR` does the same job.

3. **Build it into the vault:**

   ```sh
   npm run build:vault
   ```

   This writes four files into that folder and touches nothing else: the
   plugin's code (`main.js`), its description, its style sheet and the
   recordings of the piano (`piano.mp3`). It stops, and writes nothing, if
   the folder belongs to another plugin.

4. **Switch it on.** In Obsidian open Settings, Community plugins, press the
   button that reads the list again, and switch on Reprise. Its icon, three
   dots and a gold note, is now in the strip on the left.

To update, run `git pull`, `npm ci` and `npm run build:vault`, then switch the
plugin off and on again. A phone gets the plugin the way it gets the rest of
the vault: if your sync copies the `.obsidian` folder it is there already, and
otherwise the four files can be copied by hand.

A sync may bring a plugin's three usual files and leave the fourth behind.
(Whether Obsidian's own Sync does is not said in its documentation, and we
could not try it.) The app is ready for that. Where `piano.mp3` does not lie
beside the plugin, it is fetched from this repository the first time a note
is wanted, once, and kept beside the plugin from then on. A line on the
screen says so. Only the very file this version was built with is taken: the
build writes the file's length and its fingerprint (SHA-256) into the code,
and whatever comes with another length or fingerprint is thrown away, be it a
file cut short on the way or the page of a network that wants a sign-in
first. Until the piano is there the app's own plain tones play. A piece that
is begun waits for it, three seconds at most.

The other instruments never travel with the plugin. Each is fetched in the same
way, with the same check of length and fingerprint, when a piece or the page
"Instruments" first needs it, and is kept beside the plugin as
`instrument-<name>.mp3`. A piece waits five seconds at most for them, and the
piano plays whatever part has not got its instrument by then. The recordings
of the drums are one more such file, `instrument-drums.mp3`. Nothing can stand
in for them: until they are there, a song plays without its drums. The four beats
that come with the app (see "Beats") are fetched in the same way, each when it is
first heard, and kept as `instrument-beat-<name>.mp3`. A sound file of your own
that you make a beat is another matter: it is yours, and is kept with the practice
record.

Until the icon is clicked the plugin does nothing but show it. On the computer
the tests run on, that adds about 0.05 seconds to Obsidian's own start, and
the first click takes about 0.13 seconds to show the app. Obsidian will tell
you your own figures: Settings, General, the timer button beside the line
about slow start-ups. `e2e-obsidian/measure.ts` is how ours were taken.

The plugin's code is one file of about 3.3 MB, and the build refuses to write
it once it weighs more than 4.5 MB (`build/budget.ts`). The limit behind this
is not ours: on its Standard plan
[Obsidian's own Sync](https://obsidian.md/help/sync/plans) carries no file of
more than 5 MB, so a heavier `main.js` would not arrive on a second device.
Up to version 1.6.3 the piano's recordings travelled inside the code and
brought it to 5.07 MB. Whatever is not code (recordings, long lists) is a
file beside the code or is fetched when it is wanted.

The icon opens the app in a tab. In its settings it can be told to use a window
of its own instead, and there is a command for each, so either can have a
keyboard shortcut. It is light or dark as Obsidian is, until you press the sun
or the moon in the corner of any page.

**All of its settings are where every plugin's settings are**: in Obsidian's
settings, on the page called Reprise. The gear beside the sun or the moon opens
the same settings inside the app. It makes no difference which of the two you
use, and what is changed in one shows at once in the other.

**Your record is in your vault**, in a folder you choose. It is called
`Reprise` until you do. In the settings, under "Your record", pick
another folder or type a new one: the app says what it will do, moves
everything there, and only then empties the old folder. A folder that holds a
record already is joined with this one. You can also rename or move the folder
in Obsidian's list of files, or with another program, and the app follows. In
it are the whole record in `reprise-record.json`, a copy a day in `history/`,
and your recordings. Removing the plugin leaves the folder where it is. To
bring over what you practised on the web page, save a backup file there and
bring it in with "merge" in the plugin's settings.

## Your own web copy

Your copy is yours alone. It has its own address, and whatever you practise
stays on your own device: nothing is sent to this repository or to anyone
else.

1. **Fork this repository** with the Fork button at the top of its page. The
   fork is your copy of the code.
2. **Switch the workflows on.** Open the Actions tab of your fork and press
   the button that enables workflows. GitHub switches them off in a new fork
   until you say so.
3. **Tell GitHub to publish what the workflow builds.** In your fork open
   Settings, then Pages. Under "Build and deployment", set Source to
   "GitHub Actions".
4. **Run it once.** In the Actions tab choose "Test and deploy", press
   "Run workflow", and run it on `main`. It type-checks, tests and builds the
   app and then publishes it. Some of the tests play whole exercises in real
   time, so allow about ten minutes.
5. **Open your copy.** When the run is green, its summary page shows the
   address, which has the form `https://<your-name>.github.io/<repository>/`.
   Settings, Pages shows it too. On a phone or in Chrome and Edge on a
   computer the page can be installed like a program.

To take in later changes, press "Sync fork" on your fork's page. That starts
the same workflow, and your copy is replaced only if every test passes.

To make the copy your own:

- The name, the tagline and the address of the code are in `brand.json`. The
  icons are in `public/icons/`; `scripts/make-icons.mjs` redraws the PNG
  files from the two SVG files.
- `index.html` asks search engines to leave the page out (the line with
  `noindex`). Remove that line if your copy should be found.
- The list of free pieces renews itself in your copy as well, once its workflows
  are switched on: "The list of free pieces" in the Actions tab runs every day,
  and "Run workflow" there runs it at once. Until it has run, your copy uses the
  list it was built with. "Where the free pieces come from" below says how it works.
- Step 3 has to come before step 4. A run in a repository that has no site
  switched on stops at its "configure pages" step, after the tests.

## Run it yourself

```sh
npm ci
npm run dev        # development server
npm run check      # type-check, unit tests, production build, end-to-end tests
```

Node 22.18 or later is required; the tests are run with Node 24. The
end-to-end tests drive Chromium through Playwright (`npx playwright install
chromium` once, or set `REPRISE_CHROME` to an installed Chrome).

The plugin has end-to-end tests of its own, which start the real Obsidian with
an empty vault and press its buttons. They run on Linux, with Xvfb for a screen
and xdotool for a mouse and a keyboard that the whole screen can feel:

```sh
npm run build:obsidian                             # the plugin, into dist-obsidian/
REPRISE_OBSIDIAN=<folder> npm run e2e:obsidian     # <folder>: Obsidian's Linux .tar.gz, unpacked
```

## Where the practice record is kept

The working copy lives in the storage a browser, or Obsidian, sets aside for
the app (IndexedDB). That storage can be emptied, for instance when "cookies
and site data" are cleared, so the record is also kept as ordinary files. The
plugin does that by itself, in the vault. The web app does it in Chrome and
Edge, in a folder the learner chooses once:

- `reprise-record.json`, the whole record, rewritten a moment after every
  piece of practice;
- `history/`, one copy a day of the record as it stood before that day's
  first save, the last fourteen, or as many as the settings say;
- `recordings/`, one file per recording and a list of them.

What the folder holds is always read and merged in before anything is
written, so an app whose storage was emptied cannot replace a full record
with an empty one: the plugin finds its files again by itself, and in the web
app choosing the same folder again brings everything back. A record file that
cannot be read is copied aside before a new one is written, and the newest
readable daily copy is used in its place. Firefox and Safari cannot write to a
folder; there the record leaves the browser only as a backup file saved by
hand. The code is in `src/store/vault.ts` (the rules), `src/store/move.ts`
(changing the folder), `src/app/vault.ts` (when to save, and the browser's
folder) and `src/obsidian/folder.ts` (the vault's).

## How it is published

Every push to `main` is type-checked, unit-tested, built, and tested in a
browser against that build, on four machines that share the tests between them.
The plugin is built and tested inside the real Obsidian, and built once more on a
machine with Windows, where names of files work differently. Only if all of that
passes are the web files published. A last check then opens the published address
in a real browser, makes sure it serves the commit that was just tested, and
reopens the app with the network switched off. The address is whatever GitHub
gives the repository the workflow runs in, so a fork publishes and checks its own.

No test asks another site for anything: what the libraries answer is made up in
them. Whether the real ones still answer is looked at once with each run, by
`npm run check:libraries`. Its table is on the summary page of the run, and holds
nothing up when a site is away for a day.

The list under Deployments is tidied after each publish by
`scripts/tidy-deployments.ts`. It holds one entry for each released version from
1.0.0 on, plus the build in progress when there is one. The version in
`package.json` says which of the two a build is: with nothing after the three
numbers it is a released version, and with something, as in `1.3.0-dev`, it is not.

## Songs

Press "Songs", then "Add a song". The page asks one thing, "Which song?", and
looks in your own songs first and then in a list of 3,616 pieces that are free
to have. The list is part of the app, so it answers while you type. Each piece
that fits says who plays in it and has a "Hear it" button, which fetches its notes
and plays all of them. For the first three the notes are fetched without asking,
so that their first bars are shown, with a sentence on what would be hard about
them. A row of buttons narrows what was found to one kind of player: piano alone,
with singing, guitar or harp, strings, winds and brass, orchestra. One press adds
a piece. If it is far too hard for now it is kept as a goal for later, which
sessions leave alone until you choose it. Under them stand the hits whose chords
the app knows (see "Hits to play along with").

**What plays is held at the bottom of the page:** its name, a pause, a stop, and a
slider that shows how far it has come and moves it to another place. A piece goes
on while the list above it changes or is cleared, and it ends when the page is
left.

What is not in the list comes in one of these ways:

- **A newer song.** Songs that are still in copyright are in no free library.
  People who wrote them out share their own versions, often for a whole band, at
  MuseScore.com, which no program may search or fetch from. So right under the
  search box stand three steps: a button that opens MuseScore's own search with
  your words in your browser, what to save there (the kind called MuseScore;
  MusicXML and MIDI work as well, PDF and MP3 do not; for many songs the site
  asks for its paid plan), and a button that takes the saved file. Every part
  with notes comes in, and so do the drums (see "The drums of a song"). While something is looked
  for, the three steps stand in a row like words in a line: each keeps the width
  it needs, and one that does not fit goes to the next line. A very long name is
  cut on the button at the end of a word; what is looked for is all of it.

- **From paper.** Press each key and tap the shape its note has on the page. The
  app draws the page as you go, counts the beats of each bar, and says when a
  bar is full or does not add up. It needs no knowledge of the names of notes.
  You can also play the notes on a keyboard at the cable or let the microphone
  listen, and choose each shape with a digit of the computer: 1 for a whole note,
  2 for a half, 4 for a quarter, 8 for an eighth.
- **As text.** Under the page stands the same music as ABC, in letters: `C D E F`.
  What you type there is drawn while you type it, with a mark at the note the
  cursor is at. What does not add up or means nothing is said at once, and one
  press leads to the place.
- **From a file:** MusicXML, MuseScore (version 2 and later), MIDI or ABC, on its
  own or several in a zip. Before anything is added you see what was understood,
  and choose which part is the tune and which others come along. A MIDI file does
  not say where its bars begin or how its notes are written. Both are worked out,
  and the bar lines can be moved when they stand wrong.
- **Only its chords.** Two links look for the chords of the song at Ultimate
  Guitar and at Chordify. Each says beforehand what you will find there.
- **From a recording** that you have, or that you make by playing or singing into the
  microphone. The app listens and writes down what it hears (see "A recording into notes").

A photo or a scan of a page is not read by the app itself. It says how to go about
it: [Audiveris](https://github.com/Audiveris/audiveris), a free program for the
computer, turns a clear picture of printed notes into a MusicXML file, which the app
opens and in which you can correct what was read wrongly.

**Every song can be corrected,** as often as you like: notes, lengths, ties,
triplets, chord letters, words, bar lines, keys. Tap a note, then press the right
key or drag it. Every step can be taken back. The page as it first came is kept
beside yours, and can be looked at or brought back. What you had learned of the
bars you did not touch stays learned. A part whose notes are other ones now
starts fresh, and when the old notes come back, so does its history. What is not
finished is kept as it goes, and offered again when you return.

### What a song sounds like

The app plays its notes on a grand piano: a Yamaha C5 that Alexander Holm recorded, every
third key of it. The keys in between are the nearest recorded one, run a little faster or
slower. On 22 keys from one end to the other what comes out of the loudspeakers was
measured, and none was more than six hundredths of a semitone out of tune
(`e2e/piano.spec.ts`).

The recordings are one file of 1.35 MB, `borrowed/piano/piano.mp3`. The web page
has it beside itself and keeps it with the rest of the app, so the piano is there
without a connection too. The plugin reads it from its own folder (see "In
Obsidian" for a device on which it is missing).

"Hear it" and "Play it" play all that is on the page and not only its tune: the other
hand, the piano under a singer, every instrument. Where a page has a tune and chord
letters and nothing else, the app plays the chords with it as a pianist would who has only
that page. And it plays as somebody plays, not as a machine does:

- the tune stands in front, and of many keys at once each is struck more softly;
- the pedal lets a harmony ring, and is changed with the bass, before two neighbours would
  ring together, and where the page has a silence;
- strokes come up to six thousandths of a second too early or too late;
- the end slows down as a runner does who is about to stop. That both follow the same curve
  was found by [Friberg and Sundberg](https://doi.org/10.1121/1.426687).

What it cannot do is play a piece as a pianist understands it. Loud and soft are not read
from the page yet, nor is a tempo that changes on the way. Under "Settings", "What the notes
sound like", there are plainer sounds as well, and lessons in which the tone itself is the
subject use their own.

**Nothing is added to the sound.** Between the notes and the loudspeaker stand two guards,
and both leave alone whatever is not too loud. A hand holds a piece down where its loudest
places would be more than a sound card takes (`src/audio/stage.ts`), and a bend rounds off
what is still too much instead of cutting it off, which would crackle
(`src/audio/engine.ts`). Until version 1.6.1 a piece also went through a made-up room and a
leveller. The room was built out of noise, and the leveller turned quiet endings up, so a
haze stood after the notes. Both are gone. The tests feed a pure tone in where the app's own
sound goes in, and measure what reaches the loudspeaker (`e2e/loudness.spec.ts`).

### Where the free pieces come from

| Library                                                 | Pieces                                       | What allows it                                            |
| ------------------------------------------------------- | -------------------------------------------- | --------------------------------------------------------- |
| [OpenScore Lieder](https://github.com/OpenScore/Lieder) | 1,462 songs with piano                       | given away by the people who typed them in (CC0)          |
| [Mutopia](https://www.mutopiaproject.org)               | 1,993 pieces, mostly for keyboard and guitar | each has its own licence, shown beside it                 |
| [OpenEWLD](https://github.com/00sapo/OpenEWLD)          | 161 songs with chord letters                 | everybody who wrote them died more than seventy years ago |

Of the first and the third library only the names of the pieces are in this
repository. Their notes stay where they are until somebody asks for one. Mutopia
lets no other web page read its files. So 1,951 of its pieces come with the app: all but
42, which today's LilyPond cannot read. `scripts/pieces.py` made their notes with it from
the library's own sources. Where a page has a first and a second ending, the piece goes back
in between, but for 30 pieces in which only one staff says so: there the endings follow each
other. The pieces lie beside the web page and are fetched one at a time.
`borrowed/mutopia` holds the 1,242 that may be passed on by anyone, or with their source
named. Whoever typed in the other 709 asks in addition that a changed version is passed on
under the same terms. So they have a folder of their own, `borrowed/mutopia-share-alike`,
which says so for each of them. OpenEWLD holds 502 songs and calls all of them
free. We looked at who wrote each of them and left out the ones for which that
is not certain: `scripts/libraries.mjs` makes the list and says why for each.

**The list renews itself.** The libraries grow, and a list that travels with the app is
as old as the app. So a job in this repository (`.github/workflows/list.yml`) looks every
day at 04:23 UTC whether one of the three libraries has changed. If one has, it makes the
list anew and puts it on a branch of its own, `lists`, with one line beside it that names
the list: when it was made, how many pieces it has, how long it is, and its fingerprint.
No release is made for that, and the main branch is not touched. The app looks at that
branch when "Add a song" is opened, once a day at most. It fetches the line, which is
about 110 letters, and the list, which is 0.44 MB, only when the line names a newer one
than it has.
Under the search box it says how many pieces its list has and of which day, and "Look for
new ones" there looks at once. New pieces are named, and one press looks one up.

The app takes only the very list that the line names, by its length and its fingerprint,
and only if it is a list from the first letter to the last
(`src/engine/songs/freshlist.ts`): three libraries in their order, every piece at a place
inside its library, nothing in it that is not written out. A list that has lost a tenth of
its pieces is a broken one and is not taken. Whatever else comes, such as the page of a
network that wants a sign-in, or half a list, changes nothing, and the app looks again an
hour later. A fetched list is kept in a store of the app's own (`reprise-lists-v1`). It is
no part of the practice record: where it is lost, the list the app was built with serves,
and the next look fetches the newer one again.

The job is two jobs. The first reads the libraries, which are other people's files, and
may write nothing. The second takes the one text that the first has made, checks it
again by the same rules as the app, refuses a list that is no newer than the one that is
out or in which a library has lost more than a fiftieth of its pieces, and only then
writes (`scripts/list.ts`, `scripts/put-list.sh`). What GitHub says of such jobs holds for
this one: it runs from the main branch only, it can start late or be left out when
GitHub is busy, and in a public repository GitHub switches it off after sixty days in
which nothing happened in the repository, and says so by mail. A failed run is also
reported by mail to whoever owns the repository. Until the job has run for the first time
there is no such branch, and every copy of the app keeps the list it was built with. A copy
built in a fork looks at the fork's own branch, which exists once the fork's own job has run.

**What the app asks of other sites, and when.** Looking up a piece in the list
asks nobody. Opening "Add a song" asks `raw.githubusercontent.com`, once a day at most,
for the one line that says whether a newer list of the free pieces has come, and for the
list when one has. Nothing is sent with that question, not even the address of the page
it comes from. It is the one thing the app asks for without having been asked to, and
"Look for new free pieces" under "This app" in the settings switches it off. Showing the
notes of a piece asks the site that has it:
`raw.githubusercontent.com` for the first and the third library, the page's own site for
the pieces of Mutopia that come with it (the plugin fetches them from this repository), and
`www.mutopiaproject.org` or one of its two copies (`www.ibiblio.org`,
`sca.uwaterloo.ca`) for the others. When you press "Search", your words also go
to [The Session](https://thesession.org), where folk tunes are, and to
[IMSLP](https://imslp.org), which has pictures of printed pages. Tunes from The
Session are under the Open Database License and carry a link to their page there.
Nothing else is sent: not what you play, not your record, and no name. (LRCLIB gets the
name of a song and of who sang it, and only when somebody presses "Fetch the words" or
"Look up when each line is sung". Hooktheory is asked only by whoever signs in there. See
"Chord patterns".) Sites with chord sheets are not read by the app at all: it only opens
their own search for you. The piano asks no other site on the web page. Inside Obsidian it
asks `raw.githubusercontent.com` once, and only where its recordings do not lie beside the
plugin, when a note is first wanted. The other instruments are fetched in the same two
ways, each once, when a piece or the page "Instruments" first needs it, and so are the
recordings of the drums, when a song with drums is first played, and each of the four beats,
when it is first heard. "Find a free one" on the page "Beats" sends the words you typed to
`api.openverse.org` when you press "Search", and nothing with them. "Hear it" plays a find
from the site it lies on, and "Keep it as a beat" fetches its file from there. Those sites
then see the address of your device, as every site does that is asked for something, but
not from which page it was asked: the app tells no other site where it lies.

A site may refuse a web page and still let a browser save the file. Then the page
says so and gives the link, and the file can be dropped on it. Of Mutopia this is
known, so on the web page a piece of its that does not come with the app says so at
once, stands after the ones that can be heard, and nobody waits for nothing. The
plugin asks through Obsidian, which is not refused in this way. `npm run check:libraries`
asks each site for one or two things and prints which of them answer.

The code is in `src/engine/files/` (the readers), `src/engine/score/` (the page,
how it is written down, and how it is changed), `src/engine/songs/` (the list,
what is hard about a song, and what a change does to its history) and
`src/features/songs/` (the pages).

### The other instruments

A part that was written for another instrument is played by recordings of that
instrument. There are twenty-four: violin, viola, cello and double bass, the double bass
plucked, flute, recorder, oboe, clarinet, bassoon and saxophone, trumpet, horn, trombone
and tuba, organ and harpsichord, guitar and harp, marimba, xylophone, vibraphone,
glockenspiel and kettledrums. Their makers gave the recordings away free of any condition
(`borrowed/instruments/`).

**How one sounds.** Of each instrument a few notes in every octave were recorded. A key
in between is the nearest recorded note, run a little faster or slower: twice as fast is
an octave higher, so one key is the twelfth root of two. How high each recorded note
really is was measured, so a key is in tune even where the player was not quite. A bowed
or blown note has to last as long as the page says, which may be longer than its
recording. Such a note has a stretch in its middle that runs round and round, and the end
of the stretch was faded into what stands before its beginning, so that no seam is heard.
A bow and a breath also take a moment to speak, a clarinet a tenth of a second. Players
begin that much before the beat without knowing it, and so does the app.

**Who plays a part.** A file says it in one of two ways: with the number of a sound from
the list that all MIDI instruments share, or with a name such as "Violino II", "Bratsche"
or "Cor en fa". The number is believed first, and names are read in English, German,
French, Italian and Spanish (`src/engine/score/players.ts`). Where a file only says
"strings", "brass" or "choir", the size is taken from where the part lies: a line around
middle C is the viola's. An instrument that has not the notes of its part leaves it to the
size that has. Whoever types a score in often gives every string the sound of the violin,
and a violin has nothing below the G under middle C. What is sung is played by a violin, a
viola or a cello, because nobody has given away recordings of a choir without conditions,
and the page says so where it happens. One sung line by itself stays with the piano: it is
a tune to learn, and there is nothing beside it that it would have to stand out from. A
song keeps what its file said in a line of its text (`% reprise-parts`). Songs that were
added before version 1.7.0 have no such line and stay with the piano until they are added
again.

For the free pieces the library is believed before the file. It says beside the title what
a piece is for: "2 Guitars", "Voice (SATB)". Whoever typed the piece in often let the
computer play all of it with one sound, a piano's as a rule, or stood a flute in for the
pipes of an organ. In 397 of the 1,951 pieces that come with the app the file and the library
did not agree (`src/engine/files/cast.ts`). Music for the guitar is printed an octave higher
than it sounds, and in 146 of those pieces it was typed as it is printed. They are set down
to where a guitar sounds.

**Where the recordings are.** Each instrument is one file of 0.07 to 0.8 MB, 10 MB
together, and none of them travels with the app. The web page fetches one from beside
itself when a piece first needs it, and the browser keeps it from then on. The plugin
fetches it from where this code is kept, says so once, and keeps it beside itself as
`instrument-<name>.mp3`. A piece waits for its instruments, and the page counts how many
are there. Where one cannot be had, the piano plays its part, and the page names it. On a
line of 1.5 megabits a second a duo for guitars began after 4 seconds, and an overture for 26
parts with twelve kinds of instruments after 35, the first time. "Each part on
its own instrument" in the settings, under "Sound", gives every part back to the piano.

**Playing one yourself.** The page "Instruments" puts any of them under your own keys: a
keyboard at the cable, the keys on the screen, or the letters of a computer. A note lasts
for as long as its key is down, as on the instrument, and a pedal that holds notes works.
Keys that an instrument has no note for are faint (`src/features/instruments/`).

**Measured.** Two notes of each instrument were played through the page and recorded
where the sound leaves it. Nearly all were within seven hundredths of a semitone of their
key. A violin and a cello that waver on purpose read up to 17, and a plucked string of the
double bass, which drifts as it rings, 25. Most began within four hundredths of a second
after the beat, the slowest, a low note of the double bass, nine. By a plain measure most
were within 4 dB of the piano's middle C. The deepest read up to 7 dB more and the short
bright bars up to 10 dB less, as the ear's own weighting makes them, by which they were
matched. The first movement of Beethoven's fifth symphony, as Mutopia has it, began 0.45
seconds after the press on the machine that tests the app, with its eight instruments
(3.6 MB) fetched from that same machine. In its first 90 seconds 2,137 notes were handed
to the sound card, each at least a twentieth of a second before it was due.

**Not there, and not proven.** A choir and a mandolin: no recordings free of conditions
were found. Kettledrums and plucked violins are in the same collections and are not packed
yet, so the piano plays the one and the harp the other. Nobody has listened to all of it
with ears yet: whether a held note of ten seconds sounds alive, and whether strings are
the right stand-in for singers. Firefox and Safari have not decoded these files here.

### The drums of a song

A file from MuseScore, a MusicXML file or a MIDI file often has a part for drums. It comes
in with the notes, so that the piano part of a song can be learned over the song's own
drums.

**What a drum part is.** For a piano a note says which key. For drums it says which drum is
struck, and how hard. All three kinds of file say which drum with the numbers that MIDI
gave them: 36 is the kick, 38 the snare, 42 the closed hi-hat, 46 the open one, 49 a crash,
and so on. The kit here knows 56 of them. A MIDI file keeps the drums on its tenth channel,
with the force of every stroke. A MuseScore file gives each note of a drum staff its
number. A MusicXML file does the same, or names only the note's place on the five lines,
which the app then reads as drummers write: the kick in the lowest space, the snare in the
third, the hi-hat above the top line as a cross. An accent is a hard stroke, and a note in
brackets a ghost stroke, the kind that is felt more than heard. A noise that the kit has
not, such as a record scratch, is left out and counted in a remark
(`src/engine/files/`, `src/engine/drums/kit.ts`).

**How they are kept.** The drums of a song are one line of its text (`% reprise-drums`):
each kind of bar once, and for every bar which kind it is. A groove that goes on for six
minutes is a few hundred letters. They are not printed: the page stays the page of the part
that is learned.

**How they sound.** A jazz kit that the drummer Austin McMahon played with sticks, and hand
percussion: 45 sounds in one file of 0.8 MB, fetched like an instrument when a song with
drums is first played (`borrowed/instruments/drums.mp3`, made by `scripts/drums.py`). A
soft stroke is not a hard one turned down. The snare was recorded softly, firmly and as a
ghost stroke, and the strength of a stroke chooses the recording. An open hi-hat stops
ringing when the closed one is struck, as it does on the kit. Nothing is added to the
sound: no room, no pressing together. A song with drums does not slow down at its end,
because a drummer does not.

**How loud.** Beside drums everybody else steps back by three tenths, and the drums stand a
quarter above their file's own level. Measured as broadcasters measure loudness, a plain
groove then lies about three units under a plain phrase of the piano, and the guard at the
loudspeaker stays idle. "The drums" in the settings, under "Sound", goes from nothing to
one and a half times that.

**Who plays.** On a song's page every part and the drums have a switch. Switch off the
piano and play it yourself over the drums, or switch off the drums and hear the notes
alone. The page still follows a part that rests. The choice is kept with the song.

**In timed practice** the song's own drums keep the beat in place of the click, after four
clicks that count you in. A microphone hears the drums as well as your keys, so they stay
silent while the microphone listens, and the click goes on. "A song's own drums in place of
the click" in the settings has three answers: never, unless the microphone listens, and
always, which is for headphones.

**Putting them right.** "Change the drums" on a song's page shows one bar as a grid: a row
for each drum, a column for each sixteenth. A touch puts a stroke in or takes it away, soft,
firm or hard. Bars that are beaten exactly alike change together unless you say otherwise,
so a groove is put right once. A stroke that lies between two steps, as in a roll or in
threes, is drawn as a square on its corner and stays where the file has it. A song without
drums can be given some in the same way (`src/features/songs/DrumGrid.tsx`).

**Measured.** A made-up song of six minutes (180 bars, 900 notes, 2,340 strokes on five
drums) was played through the page from its first bar to its last. The first stroke came
0.6 seconds after the press, with the kit fetched from the same machine. All 2,340 strokes
and all 900 notes were handed to the sound card, each stroke at least a twentieth of a
second before it was due, and the last one 359.75 seconds after the first, which is where
it belongs. The drums of the whole song are 705 letters of its text. Memory went from 19 to
49 MB. At half of "The drums" in the settings, half as much reaches the loudspeaker
(`e2e/settings.spec.ts`).

**Not there, and not proven.** Nobody has listened to the kit with ears yet. Files with
drums from MuseScore itself have not been read here, only made-up ones in its format. A
roll that is written as one note with strokes through its stem is one stroke. The drums
are not practised: there is no lesson for playing them.

## Long songs

Six minutes of music are well over a hundred bars, and nobody learns those from the first
to the last. Nobody has to: a song says most things more than once. The chorus comes back,
and the verses share a tune. So a piece of more than 32 bars or 160 notes is learned in
sections, and the app looks for them itself.

- **How it finds them.** It holds every bar against every other one. Where a run of bars
  that was there before begins again, something begins, and where the page has a double
  line, a repeat or a rest, it says so itself. Among all the ways to cut the piece it takes
  the one that leaves the fewest notes to learn. What comes back gets the same letter, and
  a mark where it comes back changed: A, B, A′.
- **One picture shows the whole song.** Each section is as wide as it is long, with its tune
  drawn as a line, and what you can play already is drawn thick wherever it comes back.
  Choose a section to see its notes, to hear the song from there, or to learn it first:
  the chorus, say.
- **What comes back is learned once.** A part never reaches across the end of a section, and
  holds 16 bars or 64 notes at most. The way from one section into the next is practised by
  itself, because that is where a song falls apart.
- **All of it in one go** waits on the first page once every part can be played in time.
- **A long song from before version 1.4.1** keeps its parts until you let the app look for
  the sections. Its page offers that, and says beforehand which parts you would learn again.

Nothing in the app has a limit that a song of a quarter of an hour would meet. These are
measurements in Chromium, on a computer with four cores, with made-up songs for two hands:

|                                                   | 6 minutes  | 10 minutes | 15 minutes |
| ------------------------------------------------- | ---------- | ---------- | ---------- |
| Bars, and notes in the tune                       | 180, 540   | 300, 905   | 450, 1,353 |
| The page of the song opens in                     | 0.19 s     | 0.17 s     | 0.25 s     |
| All of its bars are drawn in                      | 0.20 s     | 0.22 s     | 0.37 s     |
| "All of it in one go" opens in                    | 0.13 s     | 0.12 s     | 0.17 s     |
| A note changed in the editor is drawn in          | 0.05 s     | 0.05 s     | 0.05 s     |
| Played cold: each key is answered in              | 0.01 s     | not tried  | 0.02 s     |
| Played through in real time: notes judged rightly | 540 of 540 | 905 of 905 | not tried  |

A made-up learner with five minutes a day, who forgets as people do, could play all 540 notes
of the six-minute song after 88 days. Another one with half an hour a day needed 41. How long
it takes a person nobody has measured yet.

## Both hands

Playing with both hands is not twice as hard as playing with one. It is something else:
nobody can follow two rhythms at once. What a pianist does is one rhythm, made of
everything that begins, and at each place of it somebody has a turn: the right hand, the
left hand, or both. That is what the app draws. A row of tiles goes from left to right,
one for each place, with the right hand above, the left hand below, and a longer tile
where a hand holds its note. The lesson "Why both hands are hard" says where this comes
from, with its sources.

- **Seven rhythms for two fingers**, on the page "Time": one hand holds while the other
  walks, taking turns, a waltz, eighths against quarters, a dotted note, notes between the
  beats, and three against two. Two buttons or the keys F and J are enough, so a phone will do.
- **Songs with two staves.** First the app waits at every place until all of its keys are
  down, in whatever order. After that the same bars come in time, from a slow speed up to the
  one the song is marked at. Each hand has to get through by itself, or a quick tune would
  hide a left hand that is hardly there.
- **How far apart the hands land** where they are meant to land together. The keys of skilled
  pianists sound about 30 thousandths of a second apart, and nobody notices their own habit
  without being told.

The keyboard's cable tells every key exactly. Without a cable the **microphone** can listen,
and bars over the keys show what it hears. Finding out which of 88 keys are in a sound is
hard. But here the app knows what ought to come, and has to ask only: is it this one? Of 100
keys, on made-up recordings of a piano:

|                                                   | Quiet room | Laptop, with clicks | Across a loud room |
| ------------------------------------------------- | ---------- | ------------------- | ------------------ |
| Keys that were played in time, found              | 97         | 95                  | 90                 |
| Hands that were left out, noticed                 | 94         | 93                  | 94                 |
| Wrong keys, not taken for the right ones          | 92         | 94                  | 94                 |
| Places taken at the first go, where the app waits | 98         | 95                  | 90                 |

It hears a key about a third of a second after it was struck, and tells to about two
hundredths of a second when that was. One thing it cannot tell for certain: whether both
hands came where they play the same note an octave apart, because the upper one is among
the overtones of the lower one. An organ sound has the octaves built in and cannot be
followed at all. It has not been tried on a real instrument yet.

The code is in `src/engine/hands/` (one rhythm out of two staves, what is judged),
`src/engine/listen/` (the ear for keys that are known beforehand), `src/audio/listen.ts`
and `src/features/hands/`.

## Singing

"Voice" on the first page opens everything that has to do with singing. The app
listens through the microphone and draws how high you are, as a line, while you
sing. Nothing you sing is sent anywhere.

- **Where your voice is at home.** Hum a note, slide down, slide up: after half a
  minute the app knows which notes are easy for you. From then on every tune is
  moved to lie there, by whole octaves where that is enough, and you can move it
  further yourself.
- **A few bars of a song.** The first note is given. Each note is drawn as a bar,
  as high as the note is and as long as it lasts, and your voice is the line across
  them. Afterwards every note is marked as on it, too low, too high or not heard,
  and the app names the one thing that explains most of what went wrong. The tune
  was right but in another key, say, or the jumps came out too short, or the long
  notes sank because the air ran out.
- **Six exercises:** match a note, hold one on one breath, slide up and land, join
  three notes, jump, and come in on the beat.
- **Then and now.** The first recording of every part you sing is kept, and the
  latest one beside it. Both can be heard, with the mark running along the line.
  They stay with your record. Each can be deleted, and the settings can switch
  them off altogether. Half a minute of singing takes 0.3 MB, and a song of six
  minutes, with two recordings of every part, about 13.

Sessions ask for singing once the app has heard you sing, and bring in one new
thing at a time. Where you cannot sing, "Skip singing" leaves it out for two hours.

The tune can be played along while you sing, if you wear headphones. Without them
the microphone hears the app as well. It checks for that first, and says so.

**It measures height and time, and nothing else.** It cannot tell which words you
sing, whether it is beautiful, or whether your throat is tight. If something hurts,
stop. The app was tested with made-up voices in a pretend room and has not been
tested with recordings of people.

The code is in `src/engine/voice/` (hearing a voice, judging a passage, choosing a
key) and `src/features/voice/` (the pages). `tests/helpers/voice.ts` makes the
voices for the tests.

## Guitar

The page "Guitar" is for a six-string guitar in the usual tuning (E A D G B E), heard
through the microphone: a tuner, the first eight chords with diagrams of our own, changes
between two chords counted against the clock, strumming against the metronome, and the
notes of the first frets. A card on the home page leads to it. Nothing of it comes into a
session before you have tried it from that page; after that it comes back when it is due,
like everything else (`src/features/guitar/`, `src/engine/guitar/`).

**What a strum is to the ear.** A plucked string does not swing in one way only. It swings
as a whole and, at the same time, in halves, thirds and quarters, and each of these makes a
tone of its own: the note, the note an octave above it, a fifth above that, two octaves
above. Six strings give six such piles of tones at once. No single pitch can be read from
that, and the app does not try. A chord is not a set of pitches anyway. It is a set of
names: E minor is E, G and B, on whichever strings. So the app measures how strongly each
of the twelve notes sounds, between the open fifth string and the third fret of the first,
and holds that against what a clean strum of each chord would give.

**Telling two chords apart.** E minor and E major share five of their six strings. Held
against each other as wholes they are nearly the same, and the first version of this ear
took the one for the other. They differ in one note: the third string gives G in the one
and G sharp in the other. So between two chords only those notes count that one of them has
and the other has not, each beside what a clean strum would give there. Where neither is
heard, the app does not guess.

**What it answers.** One strum of a chord is answered in one of four ways. Yes: every note
of the chord was heard, and no other chord explains the sound as well. Another chord: it is
named, with what differs under the fingers ("E minor has the third string open, not at
fret 1"). Not clear: a note of the chord did not sound, or a note sounded that the chord
has not got. Then the app says which string to look at, counts nothing, and waits for the
next strum. No chord at all: a knock, a voice.

**Strums that ring into each other.** When the hand leaves a chord, its open strings go on
sounding under the next one. Taken as it stands, the second strum would be both chords at
once. So a strum is read by what it added: the notes in the third of a second after it
began, less what rang in the fifth of a second before it.

**When a strum begins.** A ringing chord is smooth, and the fingers on the strings are a
burst of quick change. The app follows how fast the sound changes from one sample to the
next, in slices of eight thousandths of a second, and a strum is where that jumps by a
third over its mean of the last eighty.

**How loud a strum has to be.** Not a fixed figure. The app asks the microphone for its
sound as it is, with nothing levelled, and how much a microphone then gives can differ
from one device to the next by a hundred times. A fixed figure that suits one would make
another deaf. So a strum is held against the room: the quietest tenth of a second
heard so far is the room's own hiss, and a strum has to be eight times as bright as that.
Hiss alone never comes near eight times its own mean, and a guitar beside the microphone
is far above it on any device. The price: the app cannot know that a sound is a guitar. A
film or talk in the same room rises out of the hiss too.

**The click.** The app listens only below 2,000 Hz, and the metronome's click lies at 4,400
Hz and above. For finding strums the sound goes through that filter twice, after which a
click is about a thousand times fainter than a strum of the same loudness. So the click
may come out of the loudspeaker while you strum, and headphones are not needed. The lights
of the beat are there for whoever wants the click silent.

**What is no strum.** Fingers that slide along a wound string on the way to the next chord
squeak. That is sudden and bright, and it brings no note with it. So where chords are read,
a start counts only if it added something to the notes that were ringing: at least a
twelfth of what sounds after it. In the strumming exercise this is not asked, because a
light stroke over strings that are ringing already adds little, and is a strum all the
same.

**The tuner.** One string is one pitch, and here the pitch has to be exact. The lower a
string, the fewer of its swings fit into a moment of sound, and the fewer swings, the less
exactly their speed can be told. So the tuner listens to longer stretches than the rest of
the app, a sixth of a second at a time, and shows the middle one of its last five readings,
so that the needle stands still. It names the string whose note is nearest, shows how far
off it is in hundredths of a semitone, and says which way to turn the peg. A string is
ticked when it has stayed within five hundredths for half a second. A string that is far
off is nearer to its neighbour's note, and from a semitone and a half on the app says that
it may be the string beside it: tap the name of the one you plucked, hear how it should
sound, and the needle keeps to that string. Loud enough for a reading is, here too, no
fixed figure: three times the quietest stretch heard so far. Hiss has no pitch and gives
no reading anyway; this is for a hum, which has one. The microphone of a laptop often
passes little of the lowest string's own tone, at 82 Hz. Once you have tapped a string's
name, a reading an octave up is taken for that string, and in a chord the low E is heard
by its second wave.

**One-minute changes.** Two chords, one strum on each in turn, for a minute, and the number
of changes says how well the hands know the way. The exercise and its two marks, thirty
changes a minute before going on to the next pair and sixty as the goal, are those of
JustinGuitar's lesson
["One Minute Changes"](https://www.justinguitar.com/guitar-lessons/one-minute-changes-exercise-b1-110).
The minute begins with your first strum. A lower count than last time is not shown as a
mistake: counts go up and down from day to day. The best count of each pair is kept.

**Strumming.** The hand swings down on every count and up on every "and", like a pendulum,
and a pattern only says which swings touch the strings. Four bars against the metronome,
and every strum is held against its place in the bar, as taps are on the Time page. The
app hears when a strum comes, not whether the hand went down or up: the chart shows that.

**The first frets.** "Find it" shows a note on the staff, written an octave above its
sound, as guitar music is, and asks for its place. Play it, or tap the drawn fretboard.
Tapping needs no guitar, so this part works on a phone.

**Without the guitar.** "Skip guitar" in a session leaves out, for two hours, everything
that needs the guitar in the hands. An exercise in which nothing was played is never
written down as a failed try, and a minute of changes that was stopped early is not
counted.

**Measured,** on plucked strings that a computer made up (`tests/helpers/pluck.ts`):
plucked at different places along the string, strummed down and up, within 10 to 58
thousandths of a second from the first string to the last, each string up to 15 hundredths
of a semitone off its note, with the hiss of a room.

- The tuner read every open string to within half a hundredth of a semitone, from 30
  hundredths under its note to 30 over.
- Of 128 full strums of the eight chords, all 128 were told as their own chord. Asked for
  each of the seven other chords instead, 896 questions in all, every strum was answered
  with "another chord", and with the right name.
- With one string muted, 64 strums: 50 were still told as the chord, 14 were "not clear",
  and none was taken for another chord.
- Changes at the pace of a hand, a strum every 0.5 to 1.3 seconds and each ringing into the
  next, in all eight pairs, under a click as loud as the guitar: all 106 strums were found
  and all 98 changes counted. One start was made up: two strings a little out of tune with
  each other swell and fade as they ring, and one such swell was taken for a strum. It
  brought no note and changed no count.
- The same through a microphone that gives a tenth, and a thirtieth, of everything: the
  same result. At a hundredth, where the loudest moment of a strum is about a
  three-hundredth of what the microphone can take, 98 of 106 strums and 85 of 98 changes.
  At a three-hundredth, nothing: the app then says that the microphone gives too little.
- A quiet guitar in a room that stays as loud, the strum six to twelve times over the hiss:
  99 of 106 strums, 85 of 98 changes. At two to three times over the hiss, nothing.
- 88 squeaks about as loud as the strums, one after each of 88 strums: none was read as a strum,
  and all 80 changes were counted.
- The click at nine tenths of all that a microphone can take, over a microphone with a
  hundredth of the usual hiss, and over one with none: no click was taken for a strum.
- Down on all strings and up on fewer, in eighths at 66 beats a minute, the pace of the
  strumming exercise: with the up-stroke at two fifths of the down-stroke's strength on
  three strings, all 104 strums were found. With the up-stroke under a quarter, only 8 of
  52 up-strokes: a very light stroke over a chord that rings is not heard.
- A gap of nothing in what the microphone gives, such as a wireless headset drops: the
  sound coming back was taken for a strum once per gap, and a strum inside the gap is lost.
- In a real browser, with the made-up guitar played into the page's microphone
  (`e2e/guitar.spec.ts`): a string 18 hundredths flat was read as such, a string 1.8
  semitones flat brought the word about the string beside it, a muted third string was
  named, E major was named where E minor was asked for, 36 strums in a minute were counted
  as 35 changes, and 16 strums on the beat were all found in time.

The first two, a smaller set of the others and the browser's part are kept by tests
(`tests/guitar.test.ts`).

**Not there, and not proven.** No real guitar has been heard by any of this, and no real
microphone. A made-up string is cleaner than a nylon string in a room: it has no body and
no buzz, and its squeak of fingers is a rush of noise that we made up too. Expect the ear
to mishear more often than these figures say, and judge it by your own playing. It listens
to the room, not to the guitar: a film, a voice or a second instrument beside it is heard
as well, and can be taken for strumming. A strum tells the chord, not every string: a muted string whose note another
string also gives is not noticed, and there is no check string by string. The app knows the
eight open chords and nothing else: no barre chords, no capo, no other tuning. It does not
hear whether the hand went down or up. It does not read or show tablature. On the pages
"Play a hit" and "Chord patterns" the chords are shown for the keyboard, and the app does
not listen to a guitar there.

## When something goes wrong

Asking for the same thing again and again does not teach it. So when something
keeps going wrong, the app looks for the reason.

- **One wrong answer is taken for a slip.** Everybody makes them. It is asked once
  more a little later, and nothing else happens.
- **What was answered says more than that it was wrong.** The app keeps which key
  was pressed or which letter was named. Bass notes that are all called two letters
  too low are being read as if they stood in the treble clef. Keys that are always
  one to the right, flats that are always left out, long notes that are always let
  go too soon: each of these is one mistake on many notes, and one explanation mends
  all of them. The app knows thirty-two.
- **Where there is no pattern, it asks underneath.** To find a written note on the
  keys you have to read it and to know where its key lies. One or two quick questions
  about what a thing rests on, the least certain first, show which of them is
  missing. Six questions are the most it asks.
- **Then it says what is missing, and why it thinks so.** It shows it in a picture,
  lets you try it at once, and comes back to it on the next days. A gap is closed
  when it has held on two later days.

You can also press "Find the gap" yourself, after any miss.

**What I know**, on the first page under "Memory", shows all of it as a map. Every
field is one thing to learn and is filled as high as the app is sure that you have
it. The notes lie as they do on the keys, and what a thing rests on lies beneath it.
Press a field to see every try you made at it, how each of them moved the app's
opinion, and why the thing works. The map can also be read as a list.

**A song is a mountain on that map.** Its parts lie along the path up, first note by
note and then in time. The flag at the top goes up when you play all of it without
stopping. Wrong notes are forgiven there, since nobody who listens to you stops you
for one. What does not count is a stop of a whole bar. You can try it whenever you
like: nothing is locked. A month after you have learned a song the app asks you to
play it cold, and to sing it.

**The waits fit themselves to you.** When something is asked again is worked out by a
model of forgetting that was fitted to the flashcards of many other people. Once you
have answered a hundred things on a later day, the app works out from your own
answers how fast things fade for you, separately for notes, passages and the rest,
and stretches or shortens the waits. It tells forgetting from slipping by what goes
wrong on a day on which it had been right already. "What has stuck" says what it has
come to, and the settings can switch it off.

The code is in `src/engine/skills/` (what is known, the patterns, the search),
`src/engine/session/sitting.ts` (what a session does after each answer),
`src/engine/schedule/pace.ts` (the waits), `src/engine/map.ts` and
`src/screens/skills/` (the map). The words for each pattern are in
`src/content/gaps/`.

## Listening, and what you like

"Listening lab" on the first page is for records, or for music from anything else
that plays in the room.

- **Judge a song twice,** after fifteen seconds and again at its end, and say how
  sure you are. Tap its beat, hum the note it comes to rest on, tick the
  instruments you hear.
- **The app can listen along.** It measures the song through the microphone and
  shows its numbers after your verdict, not before, so that they do not lean on
  your ear. Or let it hear a whole side of a record: it finds the gaps between the
  songs by itself, once it knows how many there are. A sound file can be measured
  as well: one of six minutes in about nine seconds, one of 25 minutes in 36.
- **What it counts:** how fast the beat goes, whether it swings, how many notes
  begin in a second, where the balance point of the sound lies, how far it is from
  soft to loud, and the likeliest key. The crackle of an old record is taken out
  first.

"Taste lab" then asks what the songs you like have in common.

- **By record, by singer, by songwriter:** where are the likes?
- **One thing at a time:** every song is a mark on a scale of tempo, brightness and
  so on, the liked ones in one row and the others in the row beneath.
- **Can a verdict be foretold?** The app learns from all your records but one and
  guesses the one it has not seen, and so on through all of them. Beside that
  stands the lazy guess, always the more common verdict.
- **Are fifteen seconds enough?** The same guess from the openings alone and from
  the whole songs.

**Every finding is held against luck.** The verdicts are dealt out again at random
two thousand times, and the page says how often that parts the songs as far. Songs
of one record share their reasons, so a whole record counts as one witness. Where
luck would do as well, it says so. And it says nothing about a song that you have
not judged yet.

When a song first came out can be looked up with a button. The app then asks
[MusicBrainz](https://musicbrainz.org) for each song, one a second, and sends the
title and the singer and nothing else.

The sound itself is not kept, only the numbers. A setting keeps the first twenty
seconds of each song for the ear games. Those stay on the one device: they are in
no backup and in no folder.

All of this was measured on records made up by the tests, of which everything is
known (`tests/helpers/records.ts`). It has not heard a real one yet. `TESTLOG.md`
has the figures. The code is in `src/engine/listen/` (`sound.ts` measures, `side.ts`
finds the gaps), `src/engine/taste/`, `src/features/listening/` and
`src/features/taste/`.

## Ear games

"Ear games" on the first page trains what the Listening lab asks for. There are
eleven kinds of question: which note is higher, a step or a jump, how far apart two
notes are, major or minor, the note a tune wants to end on, three or four beats in a
bar, the beat itself, slower or faster than 100, straight or swung, which sound is
brighter, and in which stretch more is going on.

- **The right answer is certain.** Every sound is made on the spot, by dice, from a
  few rules in `src/engine/ear/`. So no two rounds are alike, and the app does not
  have to guess what it is asking about.
- **A round has five or six questions and one slip to spare.** Somebody who only
  guesses between two answers gets through about one round in nine, and between four
  answers one in sixty-four. How sure the app is that you can hear something takes
  this into account.
- **It begins with sounds that are far apart and brings them closer.** After two lost
  rounds it takes a step back. Some levels go further than music ever does, down to an
  eighth of the distance between two keys. They are there for whoever likes them, and
  losing there is not held against anything you know.
- **A miss is settled by ear.** You hear what it was and what you took it for, one
  after the other: a slide from the lower note to the higher one, the same chord in
  major and in minor, the same beats counted in three and in four.
- **For the beat you tap,** and half as fast or twice as fast is right as well, because
  nothing in a sound says which pulse is the beat. At the last level the music stops and
  you go on alone. Claps count from then on, not before: a microphone that hears the
  music cannot tell a clap from it.

**The same questions about your own records.** Nobody knows the answer there for
certain, so nothing is marked right or wrong. You say what you hear, and the app puts
beside it what it measured, and how often such a measurement was right on the made-up
records of its tests. For major and minor it gives you both chords on the home note it
found, and for the speed your own hand decides.

In a session the ear games come once the song you are learning is known, and then when
they are due again. Where songs are switched off in the settings, or there is nothing to
play them on, they come from the first day, beside reading and rhythm. If you cannot
listen just now, one press leaves them out for two hours. The pages are in
`src/features/ear/`.

## Rap flow

A rapped line has a tune as well, only it is made of time: which of the sixteen places in
a bar its syllables fall on, and which it leaves empty. "Rap flow" on the first page writes
that down.

- **Along with a record.** The record plays on anything. The app does not hear it and does
  not need to: you tap its beat until the app knows it, and then every syllable, with two
  fingers taking turns. The app draws a straight line through the taps on the beat, so that
  it knows the speed far better than any single tap could say, and looks for the way to lay
  the syllables on their slots that fits all of them best. The hand is always a little
  late. That does no harm here, because it is late on the beat and on the syllables alike.
- **Your own words, over a beat.** The beat is a recording, one of the four that come with the
  app or a sound file of your own (see "Beats" below), or one of five drum patterns, which
  keep their sound at any speed: boom bap, West Coast, trap, drill and old school. Now the app
  knows the beat exactly but not how late your taps arrive, so what the page "Time" has
  measured for your device is taken off.
- **The drum patterns can be taken apart.** "Rap beats" shows each of the five as the machines
  show it that such beats are made with: a line for every sound, sixteen steps to a bar, and a light that
  runs along. Press the name of a line and it is left out; choose "Nothing comes late" or
  "Every stroke equally loud", and hear what a hand puts into a beat. The patterns follow
  what is published about each style, and each beat names its sources. How loud and how late
  the strokes are was measured in 34 hip-hop performances by drummers.
- **A whole song in one go.** Six minutes at 90 beats a minute are 135 bars and a thousand
  syllables or more, and no band keeps its speed so exactly that eight taps at the start say
  where the five hundredth beat will be. So the line goes along: every few beats it is laid
  anew through what was tapped last. Tap the beat where nobody raps, and it does not lose its
  way in the breaks either. A picture shows all of the song, four bars to a tile; pick one
  and look at it, hear the song from there, or tap those bars back.
- **It says when it cannot know.** With only a few taps on the beat, all of the verse may lie
  one slot too early or too late, and the syllables fit both ways. The app then asks for four
  more beats after the verse. The same can happen to a verse after a long silence. Each such
  place is named, with a button to hear the song from there and two to push it. And where the
  taps lie so far from their slots that others would fit nearly as well, it says that it may
  have misread them. In tests with 576 made-up flows of 8 to 64 bars, tapped by a hand that
  scatters by 20 to 28 thousandths of a second, it called 518 certain, and each of them had
  at least 98 of 100 syllables on their slots. A hand twice as uneven was called certain in
  132 of 576, and 2 of those were wrong.
- **The music may change its speed.** Between two verses the app takes up the new beat, as soon
  as you have tapped eight beats of it in the break. Of 340 made-up songs that got up to 15 per
  cent faster or 25 per cent slower there, 319 were called certain, and one of those was wrong.
  If the music only stands still for a moment and goes on as before, that is harder to tell,
  because a stop of just one slot looks like a verse that was laid one slot off: 12 of 282
  that were called certain were wrong. And where the speed changes in the middle of a verse, the
  slots behind it are wrong and the app says from about which bar on. It did so in 309 of 312
  songs, and was silent in 3 whose speed changed by only 2 per cent. What comes after such a
  change is best taken down as a flow of its own.
- **It can be put right and marked.** Every slot can be filled, emptied and moved, with the
  mouse, a finger or the keys, and a syllable can be stressed or given a letter for its
  rhyme. Type the words with a hyphen inside a word wherever a new syllable begins, and they
  stand in the slots and under the notes. The app ships no lyrics. The one example has words
  that were written for it.
- **You can hear it.** Each syllable is a tap over the beat you put under it, with the flat
  hand where it is stressed or rhymes and else with a finger, slower or faster, bar by bar,
  on the slots or as you tapped it. Or only the beat plays, for you to rap over.
- **You can tap it back** from the page, slowly at first and faster once it holds.

The taps themselves are kept, so a flow can be read anew: in three slots to a beat, as in a
shuffle, or counted twice as fast. One flow holds up to 480 bars, which are 21 minutes at 90
beats a minute, and has one cut for all of them: a verse in triplets in the middle of a song in
sixteenths is written down in sixteenths. The sums are in
`src/engine/flow/`, the pages in `src/features/flow/`.

## Beats

A beat here is a recording that goes round: some bars of music that end where they begin, so
that they can play for as long as a verse needs. "Rap flow" plays them under your words. The
shelf where they all stand is the page "Beats", which "Add a song" leads to as well ("A beat").

- **Four come with the app.** "Dark trap", "Hard piano", "Soul sample" and "Skip the one" are
  eight bars each, cut from four pieces of music that were written for the app and played by
  recorded instruments. Nothing in them is taken from a record. Each is a file of 0.5 to 0.7 MB
  that is fetched when it is first heard, and kept from then on.
- **Any sound file of your own becomes one.** "Add a sound file" takes MP3, M4A, WAV and
  whatever else the browser can play, up to 50 MB and twelve minutes. A sound file does not say
  how fast its music is, nor where a bar begins, so the app listens for both. Two hundred times a
  second it asks whether a sound begins there, and it asks that three times over: for the low
  sounds, where the bass drum is, for the sharp ones, where the snare and the clap are, and for
  everything together. Music with a beat repeats itself from bar to bar. So the app looks for
  the length of time after which this row of beginnings is most like itself, and then lays all
  bars of the file on top of each other to make that length exact: an error too small to see
  in one bar pushes the hundredth bar visibly out of place. Where a bar begins it takes from how
  a bar of rap is built, with the bass drum on the one and the sharp stroke on the two and the
  four.
- **You see what it heard, and can put it right.** The page of a beat draws the whole file
  with its bar lines, and one bar as the app heard it: three rows of sixteen steps, as the
  drum patterns are drawn, with a light that runs along while it plays. If the first light does
  not come on where you would say "one", there are three buttons, "The one is a beat later",
  "Half as fast" and "Twice as fast". Or you tap along with it, four times or more, and the app
  looks for the beat near your taps. Where it found no steady beat at all it says that its
  count is a guess.
- **It plays as it was recorded.** At its own speed, a beat goes to the sound card sample for
  sample: nothing is worked out anew, also where the recording goes round. That takes care,
  because a browser that is told to begin between two samples, or to go round after a length
  that is no whole number of samples, makes up every sample from its two neighbours from then
  on. The app therefore begins a beat on a whole sample and makes its round a whole number of
  samples long, which moves either by one sample at most: a forty-thousandth of a second or
  less on a usual sound card.
- **Slower means lower.** A recorded beat can only be slowed down as a record is on a slower
  turntable: the same samples take longer, every wave with them, and so everything sounds
  lower as well, by nearly two semitones at nine tenths of the speed. The page says so wherever
  it happens, and by how much. The other way, keeping the pitch, has to cut the sound into
  slices and make up what lies between them, and drums are the first to suffer from that. The
  app does not do it. A beat that is wanted at any speed without a change of sound is what the
  five drum patterns are for.
- **A flow remembers what it was rapped over.** It keeps the beat and the bar of its round that
  the verse began on, so a verse that was rapped over the second half of a beat is heard again
  over those very bars. And it takes its speed from the recording itself, not from a rounded
  figure, so the syllables do not drift away from the drums however long it goes on.
- **A search for beats that are shared.** Many people who make beats give them to everybody,
  and [Openverse](https://openverse.org), a catalogue kept by the people of WordPress, knows
  where such music lies and on what terms. "Find a free one" on the page "Beats" asks it for
  what you type: a style, a mood, an instrument. Each find can be heard from the site it lies
  on, and kept as a beat of your own, which remembers who made it, where it was found, and
  what its maker allows, in plain words. To play it and rap over it at home is free with all
  of them. Openverse neither endorses nor certifies this app.
- **Your own beats belong to the record.** The file is kept unchanged with the practice record,
  in the record's folder as `recordings/<name>` beside your recordings, and comes back with it.
  Some ways of carrying a record between devices leave large files behind. Obsidian's own Sync
  does so above 5 MB on its standard plan, and the page of such a beat says it.

What was measured, on the computer the tests run on:

- The app's five drum patterns, each at three speeds, as sound files: the speed came out right in
  all fifteen, within 0.014 per cent, the first bar line 1 to 5 thousandths of a second late.
  The four beats above as the whole pieces they were cut from, 35 to 44 seconds each: 70.0000,
  75.0000 and 88.0000 beats a minute for exactly those, 73.0808 for 73.0754, and the one in the
  right place in all four.
- Six minutes at 91.3 beats a minute were heard as 91.2995, so the last of 137 bars lies less
  than two thousandths of a second off.
- A file that begins in the middle of a bar: the speed is still right every time, the one only
  about every second time, mostly off by whole beats. That is what "The one is a beat later"
  and the taps are for.
- Music whose speed wanders, and strokes at random: the app says that its count is a guess.
- A six-minute MP3 of 7.2 MB was added in 2.3 seconds, and played 1 second after "Hear it" was
  pressed, sample for sample. Unpacked it takes 127 MB, and the browser as a whole held 500 MB
  more while it played than before the file was added. A computer has that. A phone may not: a
  whole song as a beat is unproven there, and a loop of some bars is the safer file.
- In Chromium, a recording that goes round came out of the sound card's side of the browser
  with every sample as it went in, also after five rounds, when it began on a whole sample and
  its round was a whole number of samples long. With a round that was not, every sample after
  the first join was made up from its neighbours, and on plain hiss that was wrong by nearly a
  third of the sound's own strength.

Not there, and not proven:

- No instrumental from outside has been tried, only the app's own beats and made-up ones.
  Whatever has a bass drum and a snare should be counted right. Music in three or six beats to
  a bar is counted as if it had four, and a triplet feel has not been tried.
- An own file is not faded where it goes round. If it does not end where it begins, the join can
  be heard as a small jump.
- The speed must lie between 58 and 116 beats a minute as the app counts it. Faster music is
  counted half as fast at first, and "Twice as fast" puts that right.
- The drums of a song with notes as a beat, and a beat under singing, are not built yet.
  Firefox and Safari unpack sound files a little differently and have not been tried. Tapping
  the count right is tested in its sums, not in a browser.
- The search has never asked the real Openverse from the computer the tests run on, which
  cannot reach it. It was built from Openverse's published code, and tested against answers
  made up in that shape. A report that runs with every release asks the real one once and
  says whether it answered.
- Openverse answers a visitor without a key a few times a day: ten searches a day and five
  requests an hour, by its code as published in December 2026. That is enough to look for a
  beat now and then. So the app asks only when the button is pressed, twenty finds at a time,
  and never asks the same words twice in one sitting. Once the answers are used up, the page
  says so and leads to the same search on Openverse's own site, where nobody counts. Openverse
  gives free keys to people who register. A field for a key of your own is not built.
- Some sites let a web page play their music but not copy it. On the web copy such a find can
  be heard but not kept: the page says so, and its file can be saved from its own page and
  added as a sound file. Inside Obsidian every find can be kept. Which sites those are we
  could not try from here.
- The instrumental of a song that is sold and streamed is in no free library. For those the
  page only has a link that opens Tidal's search with what you typed.

The sums are in `src/engine/flow/findbeat.ts` and `src/engine/flow/loops.ts`, the sound in
`src/audio/loops.ts`, the pages in `src/features/beats/`. `scripts/beats.py` cut the four loops.

## Chord patterns

Move a song to another key and every chord gets another letter, but it sounds like the
same song. What stays is where each chord stands counted from the home note. So
"Chord patterns", on the first page under "Why it works", counts chords by numbers: I is
home, V is the chord on the fifth note, a small number is a minor chord.

- **Put a pattern together** by tapping, or take one from a song. The app plays it twice
  through and then home, and moves it to any key.
- **Each chord says what it does,** worked out from its three notes: which of them are in
  the home chord, which one leans on the home note, and how each of them gets home by the
  shortest way.
- **What usually comes next** is counted, not looked up in a rule. The app knows the
  chords of 159 old songs from OpenEWLD (148 in major, 11 in minor), of 742 hits, and of
  your own songs. It says in how many of them the pattern is, what follows it there, and
  which songs they are. One tap opens a hit, or looks an old song up.
- **A song of your library** shows its own chords as numbers, bar by bar, and what it
  does most.

`scripts/walk.ts` works the numbers out from the chord letters when the list of free
pieces is made. The hard part is to know where a song is at home, because in many files
the sharps and flats at the beginning are missing or say another key. How a song begins
and ends decides. The rules are in `src/engine/songs/walks.ts`, the pages in
`src/features/chords/`.

**Songs of today.** The hits end in 1991. [Hooktheory](https://www.hooktheory.com) has
collected the chords of many newer songs and answers questions about them to whoever has
an account there, which is free. The page links to its answer for
every pattern. Or you sign in on the page, and the app asks for you. Your name and
password then go to Hooktheory, to nobody else, and are kept nowhere. What comes back is
a pass for about an hour, which is forgotten when the app is closed. The answers are
shown and not stored. Its guide does not say how it counts the chords of a minor key, so
the app asks only about major ones. This was built from its guide and tested with a
made-up site: nobody has signed in with a real account yet.

## Hits to play along with

"Play a hit" is on the page "Songs", and a link on the first page leads there as well. It
holds the chords of 742 songs that were in the American charts between 1958 and 1991, from
the first bar to the last, each bar at its time on the record. Musicians at McGill
University wrote them down by ear, for research, and gave them away (CC0). There is no tune
in them and there are no words: you play the chords and sing, or the record does the
singing.

- **Say which chords you can play,** and the page says which hits you can play with them.
  C, F and G are enough for 70 of the 742, with A minor it is 115, with D minor and
  E minor 199. A song counts when all of its chords are among yours in some key, because
  it can be played in that key. The page also says which chord would bring you the most
  new songs if you learned it next.
- **A song as a landscape.** The home chord lies on the ground, and each other chord stands
  as high as its three notes have to go, in half steps, to become the home chord. So the
  way a song leaves home and comes back can be seen before it is heard.
- **A small band plays it,** with drums, bass and an electric piano, at any speed and in any
  key. Let one of them rest and take its part yourself, or let one part of the song go
  round and round. While it plays, what sounds now and what comes next stays in sight,
  with the keys to press.
- **With the record.** The app cannot hear the record. Tap when its first bar begins, and a
  light runs along with it. A tap on any later bar puts the light right again, and from
  two taps the app works out how fast your copy turns.
- **An easier key.** Two buttons move the song to where it has the fewest black keys, or tell a
  guitar player where to put the capo so that most of its chords have open strings.
- **The words** are fetched when you ask for them, from [LRCLIB](https://lrclib.net), and
  stand under the bars in which they are sung. They are not stored and not in this
  repository. If they were timed for another copy of the record, the app moves them so
  that they begin where the singing does, and you can move them further. A button hides
  them, for singing from memory.

The chords come from the [McGill Billboard
Project](https://ddmal.music.mcgill.ca/research/The_McGill_Billboard_Project_%28Chord_Analysis_Dataset%29):
J. A. Burgoyne, J. Wild, I. Fujinaga, "An Expert Ground Truth Set for Audio Chord
Recognition and Music Analysis", ISMIR 2011. `scripts/charts.ts` makes the book in
`borrowed/billboard/` from it. The band's sounds are the ones of the rap beats. The code
is in `src/engine/charts/`, `src/engine/lyrics/`, `src/audio/band.ts` and
`src/features/charts/`.

## The chords of any other song

The hits end in 1991, and nobody gives away the chords of everything. But of nearly every
song somebody has written them over the words, on some page on the internet. Copy such a
page and paste it ("Songs", "Paste the chords of a song"). The app makes a song of it, with
the same landscape, the same band and any key.

- **It reads what people write:** chords over the words or in brackets between them, bar
  lines, "x2", the names of the parts, the capo and the speed. Tablature is left out. While
  you paste, the page says what it understood, and lists what looks like a chord and is none.
- **How long a chord lasts** such a page does not say. That can be worked out from the
  singing. LRCLIB knows of many songs at which second each line begins. The app looks for the
  length of a bar with which the lines come out as two, four or eight bars, and places each
  chord by the word it stands over. Where LRCLIB does not have the song, you tap along with
  the record, once for every line.
- **What is wrong you put right:** twice or half as fast with one button, one line and all
  that are like it with another. When you change the text, what you put right stays with its
  lines.
- **How good it is** was measured on 644 sheets that were made from the hits, with invented
  words, because of these the right answer is known. The bar had the right length in 79 of
  100 songs, and half or twice the right one in 16 more. With the right one, 94 of 100 sung
  lines have the right number of bars, and 78 of 100 chords begin on the right beat, 83 no
  more than one beat beside it. How well it does with pages that real people have written
  nobody knows yet.

What you paste is kept in your record and goes nowhere else. The code is in
`src/engine/charts/` (`sheet.ts` reads the page, `lengths.ts` finds the bars, `own.ts` puts
it all together) and `src/engine/lyrics/align.ts`.

## A recording into notes

Somebody who listened closely has written down a great many songs already, and a person does
that better than any program. So the app looks first ("It may be there already"): in your own
songs, among the hits and in the free libraries. For everything else there is "Add a song",
"From a recording". Open a file of a recording you have, or play or sing into the microphone.
What comes out is a page of music, and every part of the way there can be seen, heard and put
right.

- **You see what it hears.** Time runs from left to right, and the keys of a piano stand at the
  edge. Behind glows the sound itself, note by note, and on top lie the notes that the app takes
  from it, the tune in another colour. Pull the picture along, come closer, touch a note.
- **You hear what it hears.** The recording plays, and over it, whenever you like, the notes and
  a click on every beat.
- **The beat is yours to put right.** Whether a song is counted fast or half as fast is not in
  the sound, and it is what a program gets wrong most often. Tap eight beats along with it, or
  say how fast it is, how many beats a bar has and with which one it begins.
- **The page** has the tune with the names of its chords, or everything for two hands. It opens
  in the editor, where every note can be changed, and from there it becomes one of your songs.
- **Live** the notes appear about a third of a second after you play them, and put themselves
  right when more is heard. At the end everything is looked at once more as a whole.

**How it works.** A small network, [Basic Pitch](https://github.com/spotify/basic-pitch) by
Spotify, says for every key of a piano and 86 times a second how likely it is that this key
sounds, and that it is struck just then. It has 16,702 numbers, 66 KB. Everything after that was
written for this app: which of these are notes and which are only overtones of others, which
of the notes are the tune, where the beats lie, which of them begin a bar, the key, the chords,
and how all this is written so that it can be read. It runs on your device, on several parts of
the processor at once, and nothing is sent anywhere. The recording is forgotten when the app is
closed.

**How good it is** was measured on 90 recordings, about 40 seconds each, that were made from
printed songs with sampled instruments and played unevenly on purpose, because of these the right
notes are known:

| So many of 100 are right                    | Notes | Notes of the tune |
| ------------------------------------------- | ----: | ----------------: |
| One voice, flute or string by itself        |    91 |                92 |
| A piano that plays a tune with quiet chords |    92 |                87 |
| A guitar                                    |    85 |                87 |
| A song with a full piano beneath it         |    72 |                45 |
| A band                                      |    59 |                71 |

The beat was right at once in 68 of the 90, and in 87 after eight taps. The chords had the right
root on 85 of 100 beats, and were rightly major or minor on 81. On the finished page of a piano
with a tune, 83 of 100 printed notes stood exactly where they belong, and 55 over all kinds
together. So it does well with clear, sparse recordings, and what it makes of a full band is a
start and no more. The page says of each recording how well it probably went. No real recording
has been measured yet: those have a room, a singer and an audience in them, and may go worse.

**How long it takes** in Chromium on a computer with four cores, from the file to the page:

| Length of the song | Time | Most memory | Longest moment in which the page did not answer |
| ------------------ | ---: | ----------: | ----------------------------------------------: |
| 6 minutes          |  7 s |      437 MB |                                          0.02 s |
| 10 minutes         | 14 s |      614 MB |                                          0.03 s |
| 15 minutes         | 20 s |      793 MB |                                          0.05 s |
| 25 minutes         | 35 s |      1.3 GB |                                          0.06 s |
| 60 minutes         | 84 s |      3.1 GB |                                          0.12 s |

Nearly all of the memory is what the browser takes to unpack the file. So files may last half an
hour; through the microphone, where nothing has to be unpacked, it may be a whole one.

The numbers of Basic Pitch, their licence and the paper about them are in `borrowed/basic-pitch/`,
the engine in `src/engine/transcribe/`, the page in `src/features/recording/`.

## The first page

One card for each part of the app that has something to say today. The large
one holds the session, with the button that starts it. The others show the song
that is being learned, the week, what has stuck, the lesson that was begun, and
what can be played with freely. A card opens when any part of it is pressed.

Two of the numbers on it are worth explaining, since they are what the app
works towards:

- **Days remembered.** Bring something back after seven days and it was
  remembered for seven days, so it adds seven. Playing the same thing ten times
  in one evening adds what playing it once adds. The number therefore grows by
  remembering and not by the minutes put in, and it never goes down.
- **Fresh in memory.** A part of a song is full when it has just been played
  right, half empty on the day it is due to come back, and empty when it has
  waited twice as long as that. The next right play fills it again, and because
  the wait grows each time, it then empties more slowly.

A week is full with three sessions on any days. There is no count of days in a
row, so a missed day breaks nothing. The rules are in `src/engine/progress.ts`,
and nothing of this is stored: it is worked out from the practice log each time
it is shown.

## Two ways back

A page can be left in two ways, side by side in its top corner. The house goes
straight to the first page from wherever you are. The arrow goes one step back,
to the page you came from, at the place on it where you left off, and that
page's name stands beside it. A session is not such a step: when it is over,
back leads to the page it was begun from. The rules are in `src/app/router.ts`.

## The settings

There are fifty-five, in groups: what a session is made of, when things come back, how
strictly time and pitch are judged, listening to records, sound, the look, the keys.
Each says in a sentence what it does. A slider also takes a typed number, and an example
above the group shows what the change would come to before it is made: the
session you would get now, the days between reviews, the room a note has
around the click. Every row can be put back, and a set of your own can be kept
as your default. What belongs to a computer and not to you, such as the
loudness and the size of the text, stays on the device it was set on.

`src/app/settings.ts` lists them and `src/app/prefs.ts` holds what they start
from. A new one is an entry in each and the line of code that works by it, and
a check of what it does: without that the tests do not compile.

## The look

Seven looks come with the app, chosen in Settings. They form two families.
Folio, the one the app starts with, and Nocturne, its dark sibling, are set
like a printed page: cream paper, ink and gold, square corners, and three
typefaces. Charcoal, Ember, Midnight, Paper and Daylight use the device's own
typeface and rounded shapes. The app wears one look when Obsidian, or the
device, is light and another when it is dark; which two is the learner's choice.
A button in the top corner of every page changes between light and dark on the
spot. When that makes the app the same as what is around it, it goes on
following it.

A look is a block of named values in `src/styles/base.css`: its colours in a
block of its own, its typefaces and shapes in a block shared with its family.
Screens never name a colour or a typeface, only the job it does, so a new
look is a new block and a line in `src/app/looks.ts`. `tests/themes.test.ts`
reads the stylesheet and measures every look: ordinary text reaches 7 to 1
against each background it lies on, quiet text, links and the right, wrong
and take-care colours 4.5 to 1, and shapes that carry meaning 3 to 1.

Seventeen of a look's colours can be changed one by one, under "Colours" in the
settings, each look for itself. They lie on top of the look and leave it as it
is, so any of them can be given back. A colour is picked from a field, typed as
a code, or copied with the pipette from anything that can be seen on the screen,
in another program too. (The pipette is part of Chromium on a computer. Phones,
Firefox and Safari do not have one, and there it is not shown.) What a chosen
colour touches is measured in the same way as the looks are: when words or a
sign become hard to read the page says which, and offers the nearest shade that
works. It is an offer and not a rule. The measures are in `src/app/colours.ts`.

A page arranges itself by the room it has, not by the window: inside Obsidian a
pane can be a third of a wide window. `e2e/look.spec.ts` walks one page of every
kind at many widths from 480 px up, in a look with wide letters and in one with
narrow ones, and reports every sentence that stands in a column of a few
letters and every short word that is broken in two. A second walk does the
same on phones, from 320 px wide up, with ordinary letters and with the
largest. Both are looked for inside Obsidian too, in a pane beside a note and
in its phone form.

Colour is never the only sign. A right answer carries a tick and a wrong one
a cross, a key shown as right carries a dot, the note to play has a pointer
under it, and a run's result draws a late note as a ring, a wrong note as a
square and a note left out as a dashed box.

The choice of look is kept in the practice record, so it comes back with it.

## Other people's work

The typefaces of the Folio looks come with the app, so no other site is asked
for them: Cormorant Garamond, Playfair Display and DM Mono, each under the
SIL Open Font License 1.1. Their licence texts are in `public/licences/`.

The piano is the [Salamander Grand Piano](https://github.com/sfzinstruments/SalamanderGrandPiano)
by Alexander Holm, under the Creative Commons licence Attribution 3.0, cut and evened out for the
app. The pieces in `borrowed/mutopia` and `borrowed/mutopia-share-alike` were typed in by the
people of the Mutopia Project. The other instruments are from [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) and
[VCSL](https://github.com/sgossner/VCSL) of Versilian Studios and from the
[Spanish classical guitar](https://github.com/freepats/spanish-classical-guitar) of the FreePats
project, all three free of any condition (CC0). The drums of a song are
[Virtuosity Drums](https://github.com/sfzinstruments/virtuosity_drums) of Versilian Studios, a kit
played by Austin McMahon, with a hand clap from
[Body Percussion](https://github.com/sfzinstruments/body_percussion), both free of any condition
as well. The four beats are played by these same recordings and by a few more: a Roland TR-808
recorded by Michael Fischer, a double bass plucked by D. Smolken and a kick by Rodrigo The Mad,
all three free of any condition, and an electric piano based on
[jRhodes3d](https://github.com/sfzinstruments/jlearman.jRhodes3d) by Jeffrey Learman, under the
Creative Commons licence Attribution 4.0. `borrowed/beats/LICENSE` names every one of them and
says what was changed. The search for free beats is made with
[Openverse](https://openverse.org), which neither endorses nor certifies this app. What it
finds belongs to its makers and is no part of this repository. Everything of this kind has a folder of its own under `borrowed/`, with its licence and
what was changed.

Every build also writes `licences/third-party.txt`, which lists each package
whose code ends up in the app with its version and the full text of its
licence. The list is read from the finished bundle, so a package added later
cannot be left out, and the build stops if a package is under a licence
other than MIT, ISC, BSD, Apache 2.0 or 0BSD, or comes with no licence text.
(Recordings and notes may also be under CC0 or a Creative Commons licence that asks only
for the source to be named. The one folder of pieces that are shared alike is named in that
check: nothing else may come under such a licence.)
The app's About page links to all of these.

## What is deliberately not in this repository

Songs from printed books, personal lists and practice data are private to
whoever uses the app. They are loaded from files on the user's own device and
are never committed here. The app itself ships only music that is in the
public domain, was given away by the people who typed it in, or was written for it, and
of the other free pieces only a list. Of the hits it has the chords, given away by the people who wrote
them down, and neither the tunes nor the words. Chord sheets come from you alone.
