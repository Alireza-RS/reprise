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
common, and since version 1.2 it trains your ear. Version 1.4 brought the chord
patterns, and version 1.5 the chords of 742 hits, and of any song whose chords you
paste, with a small band to play them with. Version 1.9 brought the guitar: a tuner,
the first chords, and changes and strumming that the app hears through the microphone.
Version 1.12 brought both hands: rhythms for two fingers, and songs on two staves that
the app follows through a cable, on the keys of the screen, or by ear through the
microphone. Since version 1.14 everything that plays is held in one player, with a switch
for each instrument, and any song with words lights them up on the beat, sung or spoken.
Since version 1.17 you can play your own part into any of it, over the song or in a gap that
is opened between two of its bars. Version 1.18 brought the lines of a song: said, sung with a
band, sung alone, and in the end sung as early or as late as you like. Since version 1.23 every
piece is played the way its page asks, dots and slurs and trills included, one person sings where
one person is meant, and three real pieces show how music works. Since version 1.25 everything in
the app has a door on the first page and in the menu, and music of your own, a recording or notes,
is opened in one place, where the app asks what you would like to do with it.
`TESTLOG.md` records what has been tested, and how.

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

   This writes the plugin into that folder and touches nothing else: its
   code (`main.js`), its description, its style sheet, the recordings of the
   piano (`sounds/piano.flac`), and in the folder `parts` everything that
   the app needs and that is not code. It stops, and writes nothing, if the
   folder belongs to another plugin.

4. **Switch it on.** In Obsidian open Settings, Community plugins, press the
   button that reads the list again, and switch on Reprise. Its icon, three
   dots and a gold note, is now in the strip on the left.

To update, run `git pull`, `npm ci` and `npm run build:vault`, then switch the
plugin off and on again. A phone gets the plugin the way it gets the rest of
the vault: if your sync copies the `.obsidian` folder it is there already, and
otherwise the plugin's folder can be copied by hand.

A sync may bring a plugin's three usual files and leave the two folders
behind. (Whether Obsidian's own Sync does is not said in its documentation,
and we could not try it.) The app is ready for that. What does not lie in
the plugin's folder is fetched from this repository, once, and kept there
from then on: the parts when the icon is first clicked, and the piano the
first time a note is wanted. A line on the screen says so. Only the very
files this version was built with are taken: the build writes the length and
the fingerprint (SHA-256) of each into the code, and whatever comes with
another length or fingerprint is thrown away, be it a file cut short on the
way or the page of a network that wants a sign-in first. Until the piano is
there the app's own plain tones play. A piece that is begun waits for it,
three seconds at most.

The other instruments never travel with the plugin. Each is fetched in the same
way, with the same check of length and fingerprint, when a piece or the page
"Instruments" first needs it, and is kept in the same folder, as
`sounds/<name>.flac`. A piece waits for as long as they keep coming, and forty
seconds at most for the next one, and the piano plays whatever part has not got
its instrument by then. The recordings of the drums are one more such file,
`sounds/drums.flac`. Nothing can stand in for them: until they are there, a song
plays without its drums. The four beats that come with the app (see "Beats, and
words over them") are fetched in the same way, each when it is first heard, and
kept as `sounds/beat-<name>.mp3`, one file for each of its instruments. "All
instruments at once" in the settings, under "Sound", fetches everything in one go:
92 MB, and nothing has to be waited for after that. A sound file of your own that
you make a beat, and the files of a song in separate sound files, are another
matter: they are yours, and are kept with the practice record.

Up to version 1.22.7 these files lay beside the plugin's code, and the
instruments were packed as MP3. At its first start the plugin moves those that
have not changed into the folder `sounds`. The old file of an instrument goes when
its new one has come and was found to be right. Only files that the plugin itself
had put there are touched, by the names it had given them
(`src/obsidian/oldfiles.ts`).

Until the icon is clicked the plugin does nothing but show it and read its own
small file of settings. On the computer the tests run on, that adds about 0.04
seconds to Obsidian's own start, and the first click takes about 0.2 seconds
to show the app. Obsidian will tell you your own figures: Settings, General,
the timer button beside the line about slow start-ups.
`e2e-obsidian/measure.ts` is how ours were taken.

Obsidian reads and writes every file of a vault one after another, in a single
queue. While other plugins go through a large vault at its start, whoever asks
for a file next can wait for half a minute, and up to version 1.20.0 a click on
the icon showed nothing for as long. Now the tab is there at once and says that
the app is opening, and the app reads its own files past that queue
(`src/obsidian/ownfiles.ts`). It writes through it, as every plugin should. In
a test with the queue held up for nine seconds the tab stood in under half a
second and the first page in under four. There is only ever one tab: further
clicks bring it to the front.

Obsidian goes through the whole of a plugin's code whenever it starts, whether
the app is opened or not. So the code is one file of 3.0 MB, and what is not
code lies beside it in `parts`: the texts of the lessons, the lists of free
pieces, hits and words, which notes of each instrument are recorded, the
sounds of the small band, the numbers of the net that hears notes, and the
typefaces, 21 files of 2.5 MB in all (`build/parts.ts`). None of them is
looked for before the icon is clicked. Then the lessons and the list of
recordings are read, for no page can be drawn without them, and each of the
others when a page wants it. The name of a file carries the beginning of its
fingerprint, so a new version lies beside the old one until nothing is missing,
and then the old files go (`src/obsidian/parts.ts`). Up to version 1.26.0 all of
this was inside the code, which weighed 4.5 MB. Taking it out made Obsidian's
start quicker by about 0.02 seconds, and the first click by as much.

The build refuses to write a `main.js` of more than 4.5 MB (`build/budget.ts`).
The limit behind this is not ours: on its Standard plan
[Obsidian's own Sync](https://obsidian.md/help/sync/plans) carries no file of
more than 5 MB, so a heavier one would not arrive on a second device.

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
- `recordings/`, one file per recording and a list of them;
- a note that says what all this is, for whoever finds it later: `READ ME.md` in a
  vault, `READ ME.txt` in any other folder.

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

Every push to `main` is type-checked and built, and then tested in a browser against
that build, on six machines that share the tests between them. The unit tests run beside
that, and those of them that count days run again in four time zones. The plugin is built
and tested inside the real Obsidian, and built once more on a machine with Windows, where
names of files work differently. Only if all of that passes are the web files published. A last check then opens the published address
in a real browser, makes sure it serves the commit that was just tested, and
reopens the app with the network switched off. The address is whatever GitHub
gives the repository the workflow runs in, so a fork publishes and checks its own.

No test asks another site for anything: what the libraries answer is made up in
them.

The list under Deployments is tidied after each publish by
`scripts/tidy-deployments.ts`. It holds one entry for each released version from
1.0.0 on, plus the build in progress when there is one. The version in
`package.json` says which of the two a build is: with nothing after the three
numbers it is a released version, and with something, as in `1.3.0-dev`, it is not.

## Songs

Type the name of a song into the box on the first page, or into the one at the top of the menu.
The page "Find a song" looks in your own songs first and then in a list of
3,616 pieces that are free to have. The list is part of the app, so it answers while
you type. Opened by itself, that page has the cursor in the box already. (On a phone the box waits
for a tap, or the keyboard would cover the page.) Each piece
that fits says who plays in it and has a button with the play sign, which fetches its notes
and plays all of them. For the first three the notes are fetched without asking,
so that their first bars are shown, with a sentence on what would be hard about
them. A row of buttons narrows what was found to one kind of player: piano alone,
with singing, guitar or harp, strings, winds and brass, orchestra. "Learn it" makes
a piece one of your songs. If it is far too hard for now it is kept as a goal for later, which
sessions leave alone until you choose it. Under them stand the hits whose chords
the app knows (see "Hits with a band"). On a song's own page two buttons come first: the app plays
it, or you do.

**While a piece plays you see whoever has the tune**, a few bars at a time, with the name of
the player above the staff. In an orchestra the tune goes from the violins to an oboe and on
to the horns, and the picture goes with it. When a singer waits, it is the piano that is
seen, and the singer again once the voice comes in. Who has the tune is worked out from
the notes (`src/engine/score/lead.ts`): it moves, and it mostly lies on top. Held against
the notes of scholars on eleven symphony movements by Mozart and Beethoven (Le, Giraud,
Levé, Maccarini 2022, https://doi.org/10.1145/3543882.3543884) that is right in 80 of 100
bars. The picture is calmer than that and does not follow every short answer: 77 of 100.

**Or whom you choose.** Over the notes stands whose they are. On a song's own page that is a list
of all players: whoever is chosen there is seen and lights up from then on, and what is heard stays
as it is. "Look closer" shows the part that you want to learn, and a button lets you hear that one
alone.

**A page shows a few lines, and a window all of them.** While a piece plays its few lines on the
page go on with it, and the one that sounds is always the first. "Look closer" at something you have
found, and "Show all" under the notes of a song, a verse or an exercise, open the whole sheet
(`src/ui/NotesWindow.tsx`). It scrolls in a box of its own, and nothing stands under it that you
would have to scroll to: the window keeps its size, and the button that closes it, the player and
whatever there is to do with the piece keep their places. The player is there before anything
plays, and its slider turns the pages. Where there is no room for the notes and the rest beside each
other, as on a phone, they are two pages to turn between. The window can be opened and closed while
a piece plays. It plays on, and the page behind is where it was.

**The stage, seen from above.** In that window "The stage" takes the place of the notes, and "Show
the stage" on a song's own page opens it there. Everybody who plays has a seat, on the side on which
they are heard, and lights up as they sound: only the leader where only the leader plays. Drag
somebody to another seat, and you hear them from there at once, while the piece plays on. To a side
they are louder in that ear and as loud as before on the whole; whoever plays alone also reaches the
other ear a moment later. Further back they are softer, their own sound by up to 12 decibels and
what the walls give back of it by 3, so there is more of the hall in it. Dashed circles show where
they sat, and one button puts everybody back. It is kept with the song, and until you move somebody
nothing sounds different (`src/ui/StagePicture.tsx`, `src/engine/player/stage.ts`,
`src/audio/seats.ts`). Whoever is only pressed is switched off, or on again, as in the player. The
arrow keys and Enter do the same. A piece with one player has no stage.

**The notes go along with the music.** In the window the line that sounds stands at the top, what
comes next stands under it, and the notes glide on from line to line. Whoever scrolls takes over,
with a wheel, a finger, a key or the scroll bar: from then on nothing moves by itself, and the
button "Back to the music" leads back to the place that sounds (`src/app/along.ts`).

**Bars and notes keep one size, from the first bar to the last.** The same length of time is the
same width on the page, whatever stands in it, so a quarter looks like a quarter all the way
through, while the piece plays as well. How wide that is follows from the whole piece: its most
crowded bars have to fit (`src/engine/score/room.ts`). Every line is as long as the page is wide
and holds whole bars, and notes that lead into the first bar hang before it. A phone shows fewer bars on a line for that, one or two as a rule, and squeezes none. A rare bar
that is far more crowded than all others takes twice the width of its time, or three times.

**The words over the notes are said in plain English.** "Poco a poco animato" is no help to
somebody who knows no Italian. So under the notes (in the window beside them) stands every such word
with what it means and what the player does, and a word that is pressed in the notes says it right
there. While the piece
plays, the line of the words that have just come is marked. The list (`src/content/words.txt`,
Italian, German, French and some more) knows words and how they are put together: in the 4,317
pages of the free pieces it covers 99 of 100. What it does not know, it says it does not know.
The signs are something else, and not explained there.

**What plays is held at the bottom, on every page:** its name, a pause, a stop, and a
slider that shows how far it has come and moves it to another place. A piece goes
on while you look at other pages. It pauses when something else is played, and ends
when a drill begins.

**The space bar holds whatever sounds,** a piece, a phrase of a singer or an example in a
lesson, and pressed again it goes on from the same spot, with the notes that light up. For
that the sound card's clock is stopped, and everything that goes by it waits
(`hold` in `src/audio/engine.ts`, `src/app/space.ts`). In a field the space bar writes a
space, a button that you went to with the Tab key is still pressed by it, and in a drill in
which you tap it is your tap.

**Every instrument has a row and a switch.** The same bar opens to a row for each of
them, in which its notes light up as they sound. Switch one off and it is silent at once,
also in the middle of a bar. Its row stays, dimmed, and nothing lights up in it any more.
In the sheet the note that sounds is lit too, in the search as well as on a song's own
page. Nothing of a file is left out when it is added: one part becomes the page that you
learn, and all others are kept beside it and play with it. An overture for twenty
instruments comes with twenty switches. On a song's own page the choice is remembered.

**Words** stand under the notes, as they do on paper. A song that has some also shows them
on the beat: a picture of the bars with sixteen places to each, every syllable on its
own, lit when it is due. It is the same picture for a song and for a verse that is spoken.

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
  can hear it, and choose which part you want to learn. A MIDI file does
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

The recordings are one file of 2.3 MB, `borrowed/piano/piano.flac`. The web page
has it beside itself and keeps it with the rest of the app, so the piano is there
without a connection too. The plugin reads it from its own folder (see "In
Obsidian" for a device on which it is missing).

Whatever is played from a page of notes, all that stands on it sounds and not only its tune: the
other hand, the piano under a singer, every instrument. Where a page has a tune and chord
letters and nothing else, the app plays the chords with it as a pianist would who has only
that page. And it plays as somebody plays, not as a machine does:

- the tune stands in front, and of many keys at once each is struck more softly;
- the pedal lets a harmony ring, and is changed with the bass and before two neighbours would
  ring together. At every rest of both hands it goes up with them. (Up to version 1.22.0 it stayed
  down in rests shorter than two fifths of a second, and a march sounded as if it had none.);
- strokes come up to six thousandths of a second too early or too late;
- the end slows down as a runner does who is about to stop. That both follow the same curve
  was found by [Friberg and Sundberg](https://doi.org/10.1121/1.426687).

On a song's page the notes go along: the one that sounds is lit, and the page moves so that it
stays in sight.

What it cannot do is play a piece as a pianist understands it. Under "Settings", "What the
notes sound like", there are plainer sounds as well, and lessons in which the tone itself is the
subject use their own.

**Changes of speed.** A sonata may begin slowly and run off after ten bars. Every kind of file says
where, and in 205 of the pieces that come with the app it does. Up to version 1.21.0 such a piece
was played at its first speed to the end: the first movement of the Pathétique sonata, as it lies
there, took 52 minutes instead of 8. Now every change stands in its bar, as so many times the speed
with which the piece begins, so whoever slows a piece down slows all of it alike
(`% reprise-paces` in the song's text, `src/engine/score/pace.ts`). They are heard and not printed.
The length of every packed piece was compared with its file, and none is off by more than three
hundredths.

**How slowly it can be practised.** A passage is practised at one speed, the one that holds longest
in it, and at first at seven tenths of that. A metronome ends at 40 beats a minute. Music does not:
161 of the packed pages are slower, and up to version 1.22.0 those were asked for faster than
they go. Now there is a slower speed for every piece. Where a beat lasts longer than a second and a
half nobody feels it as one any more, so there the click counts its halves or thirds as well, more
softly (`src/engine/time/timeline.ts`).

**How fast.** A number that stands on the page is the speed. But LilyPond counts sixty beats a
minute where a source says nothing, and many typists gave all movements of a piece one number. So
526 of the pieces that come with the app have their speeds in a table (`SPEEDS` in
`scripts/pieces.py`), set so that each movement lasts about as long as it usually does when people
play it. An art song without a number has a word as a rule, "Langsam" or "Allegro moderato", and
goes at the speed that this word means: the middle of what 916 songs have that show both a word and
a number that somebody chose (`src/engine/score/usual.ts`). 25 songs go as fast as they are sung on
records (`src/content/sung.ts`). Where nothing at all is known, the page says so.

**What stands at a note.** A dot, a curved line, a trill: with small signs a page says how a note
begins, how it ends and how it goes on to the next one. They are printed and they are played
(`src/engine/score/asks.ts`).

- A bow, a breath and a voice go on from note to note. A note lasts until the next one begins, and
  what lies between the two is a new stroke of the bow or the tongue, and no hole. Under a curved
  line there is not even that: the one goes over into the other. A gap is heard only where the page
  asks for one, at a rest or a dot (`src/engine/score/flow.ts`).
- A trill runs at 12 to 15 notes a second, in the scale of the piece, and ends on the written note.
  The notes of a mordent or a turn take seven hundredths of a second each
  (`src/engine/score/ornaments.ts`).
- A note with strokes through its stem is struck again and again. Two notes with strokes between them
  are struck in turn, and each stroke stands on the page (`src/engine/files/tremolo.ts`). A chord behind a wavy line comes one key
  after the other, and everybody waits on a note or a rest with an eye above it
  (`src/engine/score/figures.ts`, `src/engine/score/pace.ts`).
- Two dots at a bar line send whoever plays back, and the bars under a "1" are left out the second
  time. "D.C." (da capo) sends them to the beginning and "D.S." (dal segno) to a sign. From there it
  goes on to "Fine", the end, or by way of another sign to a last part of its own, the coda. On this
  last way everything comes once, and of two brackets the last (`src/engine/score/repeats.ts`).
- Printers said this in many ways, and left out half of it where everybody knew the custom: a minuet
  is over at the double line in front of its trio. So the app works the way out when it reads a page
  (`src/engine/score/ways.ts`), and for 32 pages it is set by hand (`src/content/ways.ts`). Eight
  pieces send whoever plays to another page of a book: there the music ends where the page does.

**Little notes.** What is printed small before a big note has no time of its own. Whoever plays
takes it from the note before, so that the big one still comes on its beat, and lets the little
ones go by about as quickly in a slow piece as in a fast one: a fourteenth of a second each here,
and all of them together at most half of the time that is there (`src/engine/score/little.ts`). Up
to version 1.21.0 they were printed and not heard, in 677 pieces. In practice they may be played or
left out: neither is counted as a mistake.

Songs that were added before version 1.22.0 have neither until they are brought up to date (see
"Songs from before").

**Loud and soft.** A page says how loud it wants to be with letters and wedges: _p_ is soft,
_f_ loud, a wedge that opens asks for growing and one that closes for fading. They are drawn
under the notes, played, and can be put in and changed under "Change the notes", "Signs". One
step of the ladder, from _mf_ to _f_, is 3 decibels here (`src/engine/score/loudness.ts`).

- What is struck or plucked takes the loudness of its moment and then fades as it does. What
  is bowed, blown or sung grows while it sounds. An organ that holds one note of four seconds
  from _pp_ to _ff_ was more than twice as loud in its fourth second as in its first, at the
  loudspeaker (`e2e/settings.spec.ts`).
- A letter holds until the next one, for both hands of a piano alike. A part in which nothing
  is said goes along with its neighbour. A piece that is soft from end to end is lifted as a
  whole, so that it is not hard to hear, and keeps its differences.
- In Vivaldi's day a page had a letter where an echo is soft, and none where it is over:
  whoever played knew that "Solo" and "Tutti" begin something new. On a page that has no
  wedges, and no letters but _pp_, _p_ and _f_, these two words bring a part back to _mf_
  (`src/engine/score/says.ts`). In "Spring" the birds would else sing as softly as the echo
  before them.
- In the bar at the bottom the blocks of a part are thick where it is loud and thin where it
  is soft.
- "Loud and soft as the page says" in the settings, under "Sound", switches it off.

MusicXML and MuseScore files carry these signs as signs, and the pieces that come with the app
bring them from their sources, as they were typed: 944 of the 1,990 have some, and 1,375 of
the 1,462 songs of OpenScore. A MIDI file of your own has none. It only says how hard each note is
struck, and there the letters have to be worked out (`src/engine/files/strengths.ts`). LilyPond,
from which many such files come, gives each letter a strength of its own, and squeezes them for some
instruments into a range. Where that does not fit, the ordinary stroke of each bar counts against
that of the whole part. Up to version 1.22.8 the packed pieces were read like this too, and about
one letter in ten on their pages was never typed by anybody.

**Nothing is added to the sound,** with one exception that has a switch: the hall around an
orchestra (see "An orchestra"). Between the notes and the loudspeaker stand two guards,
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
lets no other web page read its files. So 1,990 of its pieces come with the app: all but
two, which today's LilyPond cannot read, and one that is there twice. `scripts/pieces.py` made their notes with it from
the library's own sources. Where a page has a first and a second ending, the piece goes back
in between, but for 30 pieces in which only one staff says so: there the endings follow each
other. In 15 others somebody had written out all that comes again, note by note, and left the
signs for it standing as well: there the signs are taken away, or each verse would be sung
twice. The pieces lie beside the web page and are fetched one at a time.

Many of these sources are twenty years old, and LilyPond has changed since. A word that it no
longer knows does not stop it. It complains, puts a beat of silence where the word stood, leaves
out what it stood for, and writes a file all the same. Up to version 1.21.0 such files were taken
as they came, and in 77 of them something was missing or out of step: in "In the Hall of the
Mountain King" one hand ran half a bar behind the other, in Beethoven's Fifth the flutes came a
beat late. In ten more a voice stood in the wrong octave, because LilyPond counts octaves in
another way today, and it does not say so. So the script brings every source up to date first,
with LilyPond's own converter, and then counts: how often LilyPond complains, and how often a bar
is not full where the source says that it is. Where it counts any, it also tries the source as it
stands and without the words that nothing knows any more, and keeps the way with the least of
them. In 86 sources some are left. We read them one by one: they are about the look of the
page, or about bars around a cadenza or a repeat that are not meant to come out.

A file of notes does not say where the bar lines stand, only how long a bar is. Counting from the
beginning goes wrong behind an upbeat, and wherever a part of a piece ends in the middle of a bar.
So LilyPond writes down every bar line that it passes, and the script puts them into the files: in
about two hundred pieces counting would have missed some. Of the 2,694 pages 2,580 have exactly these lines
(counted in version 1.22.0). On nearly all others the source has longer bars than its time says, as old music and cadenzas do, and
the app draws lines in between.

And such a file has room for notes only. Slurs, dots, trills, letters and wedges, fingerings, words
such as "dolce", repeats and the names of the staves are not in it. So LilyPond writes each of them
down as it passes too, and the script puts them into the files as remarks, which other programs skip
(`src/engine/files/typed.ts`). 1,230 pieces have curved lines now, 537 have dots, 551 trills,
mordents or turns, 815 words, and 458 say what comes again. In 305 of them small numbers name the finger for a
note: 1 is the thumb, 5 the little finger. All of it was held against another reading of the same sources: 303,211 of 304,341 curved lines are there, 132,510 of 132,888 dots, and 3,508 of 3,510
trills.

Two more things were asked of every piece, because nothing complains when a whole bar is missing:
whether each line of a score is as long as the others, and whether a line fits the harmony of the
others better a beat or a bar earlier or later. In Mozart's clarinet concerto every player had lost
some bars of rest, each another number of them. And in the overture to "The Magic Flute" both oboes
had been typed with one bar of rest too few, and were ahead of everybody else from there on.

**Songs from before.** A song keeps the notes that it was added with, as the app read them on that
day. When the app has learned to read better since, the page of the song says so. One press fetches
the piece again and brings the song up to date: its notes, its signs and whoever plays along. For a
song from a file of your own it is enough to open that file once more. What you have learned goes
with its notes, so only bars that are other now start fresh, and a page that you have changed
yourself stays as you made it. A song finds its page again by its tune, among all pages and voices
of the piece (`src/engine/songs/again.ts`): of 2,694 pages of Mutopia as version 1.22.7 had stored
them, 2,654 do, and all 1,462 songs of OpenScore. (27 of the others are one opera, whose roles have
staves of their own now.) Up to version 1.22.0 adding a piece once more was meant to do all this and mostly did nothing. It
looked at the tune alone, and where that was the same, the old song stayed with its old players.

And nothing complains when a whole player is in the wrong key. So every player's notes were also held
against the chords of all the others, and what stood out was compared with its source. In 33 pieces
something had been typed wrongly: both clarinets of Beethoven's Seventh an octave too high, kettledrums
that struck C and G in every key, trumpets that forgot to change with the key half way through an
overture. The script puts each of them right and says why (`MENDED`). In 99 pieces for organ whoever
typed them had let the computer play some lines two or three times, an octave or two apart, to imitate
the stops. These are taken out, so that an organ piece can be read and learned as it is printed.

`borrowed/mutopia` holds the 1,262 that may be passed on by anyone, or with their source
named. Whoever typed in the other 728 asks in addition that a changed version is passed on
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
branch when "Find a song" is opened, once a day at most. It fetches the line, which is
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
asks nobody. Opening "Find a song" asks `raw.githubusercontent.com`, once a day at most,
for the one line that says whether a newer list of the free pieces has come, and for the
list when one has. Nothing is sent with that question, not even the address of the page
it comes from. It is the one thing the app asks for without having been asked to, and
"Look for new free pieces" under "This app" in the settings switches it off. Showing the
notes of a piece asks the site that has it:
`raw.githubusercontent.com` for the first and the third library, the page's own site for
the pieces of Mutopia that come with it (the plugin fetches them from this repository, in the state
from which it was built, so that it never gets one that it cannot read yet), and
`www.mutopiaproject.org` or one of its two copies (`www.ibiblio.org`,
`sca.uwaterloo.ca`) for the others. When you press "Search", your words also go
to [The Session](https://thesession.org), where folk tunes are, and to
[IMSLP](https://imslp.org), which has pictures of printed pages. Tunes from The
Session are under the Open Database License and carry a link to their page there.
Nothing else is sent: not what you play, not your record, and no name. (LRCLIB gets the
name of a song and of who sang it, and only when somebody presses "Fetch the words" or
"Look up when each line is sung". Hooktheory is asked only by whoever signs in there. See
"Chord patterns". Wikidata gets titles of songs you know, and only when somebody presses "Look
for songs". See "What to hear next".) Sites with chord sheets are not read by the app at all: it only opens
their own search for you. The piano asks no other site on the web page. Inside Obsidian it
asks `raw.githubusercontent.com` once, and only where its recordings do not lie beside the
plugin, when a note is first wanted. The other instruments are fetched in the same two
ways, each once, when a piece or the page "Instruments" first needs it, and so are the
recordings of the drums, when a song with drums is first played, and those of the four
beats, when each is first heard. A site that is asked for something sees the address of your
device, but not from which page it was asked: the app tells no other site where it lies.
There is one exception. Whoever presses a film on the page of traditional avaz opens YouTube's own
player there, from `www.youtube-nocookie.com`, and YouTube learns what it learns from any of its
films on another website. It is also told which website that is, though not which page of it, because
it shows no film otherwise. Inside Obsidian the film comes by way of `releases.obsidian.md`, the page
that Obsidian has for the films in notes.

A site may refuse a web page and still let a browser save the file. Then the page
says so and gives the link, and the file can be dropped on it. Of Mutopia this is
known, so on the web page a piece of its that does not come with the app says so at
once, stands after the ones that can be heard, and nobody waits for nothing. The
plugin asks through Obsidian, which is not refused in this way.

The code is in `src/engine/files/` (the readers), `src/engine/score/` (the page,
how it is written down, and how it is changed), `src/engine/songs/` (the list,
what is hard about a song, and what a change does to its history) and
`src/features/songs/` (the pages).

### The other instruments

A part that was written for another instrument is played by recordings of that
instrument. There are twenty-four: a violin by itself and a group of violins, viola, cello and
double bass, the double bass plucked, flute, recorder, oboe, clarinet and bassoon, trumpet, horn,
trombone and tuba, organ and harpsichord, guitar and harp, marimba, xylophone, vibraphone,
glockenspiel and kettledrums. Their makers gave the recordings away free of any condition
(`borrowed/instruments/`). There is a choir, on an "ah", from the sound collection Fluid
by Frank Wen and helpers, under the MIT licence (`borrowed/choir/`). And there are eleven people
who sing alone, three sopranos and two each of altos, tenors, baritones and basses, from the
collection VocalSet (`borrowed/singers/`). A saxophone was among them up
to version 1.21.0. It did not sound good enough, and no better one was found that may be given
away. A part that is written for one goes to the clarinet, or to the bassoon where it lies low,
and the bar at the bottom says so.

**How one sounds.** Of each instrument a few notes in every octave were recorded, and of the guitar
every key, so that a string that is struck again and again, as in a tremolo, is not one and the
same recording: the keys beside it take turns with it. A key
in between is the nearest recorded note, run a little faster or slower: twice as fast is
an octave higher, so one key is the twelfth root of two. How high each recorded note
really is was measured, so a key is in tune even where the player was not quite. So was how loud
it is to an ear: on the harp, the plucked bass, the marimba, the vibraphone and the
glockenspiel neighbours differed by 6 to 19 phon, and since version 1.26.0 by 5 at most
(`EVENED` in `scripts/instruments.py`). A bowed
or blown note has to last as long as the page says, which may be longer than its
recording. Such a note has a stretch in its middle that runs round and round, and the end
of the stretch was faded into what stands before its beginning, so that no seam is heard.
No player is quite steady for two seconds, so a long note also pulsed: by 1 to 4 decibels as
a rule, and by nearly 9 at the worst. What changes slowly in the stretch is evened out when
an instrument arrives, and less than 2 are left. What sways faster is the player's hand, and
stays (`src/audio/steady.ts`).
A bow and a breath also take a moment to speak, a clarinet a tenth of a second. Players
begin that much before the beat without knowing it, and so does the app.

**Who plays a part.** A file says it in one of two ways: with the number of a sound from
the list that all MIDI instruments share, or with a name such as "Violino II", "Bratsche"
or "Cor en fa". The number is believed first, and names are read in English, German,
French, Italian and Spanish (`src/engine/score/players.ts`). Where a file only says
"strings" or "brass", the size is taken from where the part lies: a line around
middle C is the viola's. An instrument that has not the notes of its part leaves it to the
size that has. Whoever types a score in often gives every string the sound of the violin,
and a violin has nothing below the G under middle C. A second voice on somebody's staff is
played by the same somebody, also where it goes lower than that: Bach wrote two voices for one
violin. A song keeps what its file said in a line of its text (`% reprise-parts`). Songs that were
added before version 1.7.0 have no such line and stay with the piano until they are brought
up to date.

**Who sings, one person or a choir.** No kind of file says it. Whoever types in a song writes the
words under a line and gives the line to an oboe, for the voices of old sound cards were not nice to
hear. Up to version 1.22.5 that oboe was heard, and up to version 1.22.8 the choir sang wherever
anybody did. Now everything that is known of a page is taken together once, when its file is read: the
words under the notes, the names and the sounds of the parts, how many lines are sung at once, and
what the library says beside the title (`src/engine/files/singers.ts`). One or two lines, the roles
of an opera and whatever is called "solo" are sung by one person each. Three lines and more, as in
hymns, motets and masses, are the choir's, unless they are roles that sing together. Which voice it
is, the name says as far as that voice has the notes, and the notes say it otherwise. In 186 of
the packed pieces somebody sings alone, in 250 the choir sings, and in the songs of OpenScore it
is one person as a rule and two in a duet. Nobody sings where only a staff is called so, as in the
chorales for organ. No instrument ever stands in for a singer. What a page shows only for
choice, another version of some bars, a further verse, a staff to practise from, rests to begin with and has a
switch of its own.

**What a part is called** is one plain English name for each player: "Violin 1" and "Violin 2",
"Solo violin" for a violino principale, "Piano, left hand" (`src/engine/score/names.ts`). It
is given once, when the file is read, and is the same in the list of parts, in the player and
above the notes. Names that say more, such as "Pamina", stay. An instrument that the app does
not have says which one plays for it: "Mandolin (guitar)".

For the free pieces the library is believed before the file. It says beside the title what
a piece is for: "2 Guitars", "Voice (SATB)". Whoever typed the piece in often let the
computer play all of it with one sound, a piano's as a rule, or stood a flute in for the
pipes of an organ, or oboes for a choir. In 501 of the 1,990 pieces that come with the app the
library's word changes who plays (`src/engine/files/cast.ts`). Where it names singers, the parts at
the top of the page are sung. And what the library names and nobody
plays goes to the part that has no name of its own. Music for the guitar is printed an octave higher
than it sounds, and in 150 of those pieces it was typed as it is printed. They are set down
to where a guitar sounds.

An orchestra's score has more such traps. A horn in E flat sounds nine keys lower than it is
printed, a trumpet in D two keys higher, a double bass an octave lower, and cello and double
bass often share one line. In about fifty pieces, most of them for orchestra, the notes give such a slip
away: horns and trumpets that were all typed as English horns, parts moved up where they go down,
a bass line with nobody an octave below it. There the right players get their parts back
(`src/engine/files/orchestra.ts`). In a file of your own nothing is changed.

**An orchestra.** Up to version 1.21.0 one violin stood for all the first violins, and a quick note
was the slow beginning of a long one, cut off. Where a
piece has two parts for violins and winds or a double bass, as 77 of the packed pieces have, it is
played like this now (`src/engine/score/seats.ts`, `src/engine/score/strokes.ts`):

- **Groups.** The violins, violas and cellos are recordings of groups that play together. The winds
  are soloists as in a real orchestra, two of them where their staff has two lines. Of the double
  bass there is one player, who is heard twice, with two different recordings.
- **Short notes are short strokes.** Each kind of player was also recorded playing short, two times
  on every few keys. What lasts less than a quarter of a second is such a stroke, never the same
  one twice running. On a long note of a bow it is laid over the beginning, the middle is taken up
  where the tone is full, and the note closes with the end that it had in the room.
- **Soft and loud are other recordings,** not only the volume. A horn that is played softly is
  round, and a trumpet that is played hard is bright. Violins, violas, cellos, basses, oboe and
  horn were recorded softly too, and the trumpet hard. (A device with little memory does without.)
- **Everybody has a seat.** The first violins sit to the left and the second ones across from them
  to the right, as they did when nearly all of this music was written, with cellos and violas between
  them, the double basses in the middle behind, horns left and trumpets right. Each is as loud beside
  the others as from a seat in the hall. Ears tell twenty parts apart far better when they come from
  twenty places, and both ears have the same to hear. (Up to version 1.22.8 all violins sat to the
  left, and in headphones the right ear had much less.)
- **The hall.** The walls give back what is played, over one and a half seconds, the high tones for
  a shorter time than the low ones. That answer is made by the app and is no recording of a real
  hall (`src/audio/hall.ts`). "An orchestra plays in a hall" in the settings, under "Sound",
  switches it off. No other music is played in it, but for a player whom you move to the back of a
  stage yourself.

A quartet is four soloists and stays so, and so does whatever its title calls a trio or a sextet.

**Several who play the same, each alone.** Three violins that play against each other, two soloists
of a concerto, the two violins of a quartet: if all of them were one set of recordings, begun in the
same thousandth of a second, an ear would hear one violin with too many fingers. So each has a wood
of its own, which makes other overtones strong, begins a little sooner or later than the others and
trills at another speed, and they stand in different places, without an orchestra too
(`src/engine/score/beside.ts`). How far two people drift apart was measured with two violinists who
play together: 28 thousandths of a second as a rule.

**One guitar, several voices.** The thumb's bass rings on while the fingers play the tune over
it. A MIDI file says only when each note begins and ends, so the voices have to be found again,
and up to version 1.20.0 there were two of them at most: a bass note was cut off where the next
note came. Now a string that is still sounding goes into a voice of its own. Of the 363 pieces for
guitar, lute or vihuela that come with the app, 108 had lost more than a tenth of the time their
notes should sound. Now none has. Songs that were added before version 1.21.0 stay as they were
until they are brought up to date.

**Where the recordings are.** Each instrument is one file of 0.1 to 5.4 MB, 82 MB together, packed
so that nothing of the sound is lost (FLAC). None of them travels with the app. The web page fetches
one from beside itself when a piece first needs it, and the browser keeps it from then on. The
plugin fetches it from where this code is kept, says so once, and keeps it in its folder as
`sounds/<name>.flac`. A piece waits for its instruments, and the page counts how many are there.
Where one cannot be had, the piano plays its part, and the page names it. The overture to Egmont
asks for 30 MB, and for 21 more with the soft and the loud recordings. On a line of 20 megabits a
second that is 12 seconds for the first, once. After that it begins at once. Whoever does not want
to wait at all fetches everything beforehand: "All instruments at once" in the settings, under
"Sound", says what is lacking and how much it is, and shows how far it has come. "Each part on its own instrument" in the settings, under "Sound", gives every part
back to the piano.

**Playing one yourself.** The page "Instruments" puts any of them under your own keys: a
keyboard at the cable, the keys on the screen, or the letters of a computer. A note lasts
for as long as its key is down, as on the instrument, and a pedal that holds notes works. On
what is bowed, blown or sung a held key can also grow, or grow and fade, by itself, within 1 to
30 seconds. And a finger that slides up on a key of the screen makes its note louder. Keys that an instrument has no note for are faint (`src/features/instruments/`).

**Measured.** With the recordings as they lie here since version 1.23.0: of the 226 held notes of
bows and winds nine out of ten are within three hundredths of a half step of their key, and the
worst, high in the violins, is 13 beside it. The violin that is played by itself wavers on purpose and
reads up to 20. Of 403 short strokes nine out of ten are within 13. A few low ones of double bass,
cello and tuba begin up to three tenths of a half step beside their key and slide into it, as they
were played. The app's own code played two stretches of 24 seconds out of every movement for an
orchestra, 287 in all: half of them are as strong in one ear as in the other to within 0.3 decibels,
nine out of ten to within 0.9, and the worst is 2.3 apart.
In version 1.22.0 the densest half minute of Beethoven's fifth symphony took 28 percent of one core of
the computer that tests the app. Unpacked, a whole orchestra is 119 MB in memory, or 197 with the soft
and the loud recordings.

**One person who sings.** The notes of a singer do not stand beside each other like the keys of a
piano: the voice goes from one to the next, and what lies between them is sung as well. So no
recording of a note is played here. For every breath the app draws a line that says how high the
voice is and how loud, a thousand times a second. Then it takes single waves out of a few seconds in
which a real singer held an "ah" and sets them down one after the other, as far apart as the line asks
for at that moment (`src/engine/score/singer.ts`). The vowel lies in the shape of the waves and the
height in the distance between them, so the voice can glide, sway, grow and fade and stays the same
voice. It takes a breath at rests, and in a long line without any after five seconds or more, before a
new syllable. Each syllable is heard as a short dip in loudness. There are no words: what a word
sounds like lies in no recording that is free to use.

**The choir.** Its fifteen notes are two or three seconds long, too short to be held, and up to
two fifths of a half step too low. Each is carried on out of its own steady part, piece after
piece, each from another place and faded into the last one where the waves lie best on each
other. Its neighbour sings along beside it, brought to the same height, left and right changed
over. In the file every key from the lowest C of a bass to a soprano's high C is within a
hundredth of a half step, and where a held note comes round nothing changes more than it does
everywhere else in a choir (`scripts/choir.py`).

**Not there, and not proven.** A mandolin: no recording free of conditions was found, and the
guitar plays for it. Plucked violins are in the same collections and are not packed yet, so the
harp plays them. The free orchestra has one horn player for all its horns, and
nothing was recorded between C4 and D5: those notes are made out of the nearest ones. The notes of a file
are as even as they were typed, and no conductor bends the time. Nobody has listened to all of it
with ears yet, for example whether a held note of ten seconds sounds alive, or how the hall sounds
on a phone. The choir and the single singers sing "ah" and no words. Firefox and Safari have not
decoded these files here.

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
percussion: 45 sounds in one file of 2.1 MB, fetched like an instrument when a song with
drums is first played (`borrowed/instruments/drums.flac`, made by `scripts/drums.py`). A
soft stroke is not a hard one turned down. The snare was recorded softly, firmly and as a
ghost stroke, and the strength of a stroke chooses the recording. An open hi-hat stops
ringing when the closed one is struck, as it does on the kit. Nothing is added to the
sound: no room, no pressing together. A song with drums does not slow down at its end,
because a drummer does not.

**How loud.** Beside drums everybody else steps back by three tenths, and the drums stand a
quarter above their file's own level. Measured as broadcasters measure loudness, a plain
groove then lies about three units under a plain phrase of the piano, and the guard at the
loudspeaker stays idle. "The drums" in the settings, under "Sound", goes from nothing to
one and a half times that. One big drum by itself, as in a pavan or under
a march, is no drum kit: it stands behind the others, at about a third of their level.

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
- **Whoever plays a longer part has the shorter ones in it.** Up to version 1.22.0 each of them had to
  be shown by itself, and one that had gone wrong early on could keep a song open for good.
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

Four doors on the first page have to do with singing: "Your voice", which is described here,
"Line by line", "Persian singing" and "Phrase by phrase", each with a part of its own below. The app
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
- **One line of a song**, as if you told it to somebody. More on that below.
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
stop. The app was tested with made-up voices in a pretend room. Of recordings of
people it has only been tried whether it finds their syllables (see below).

### A line as if you told it to somebody

The singers who grew up with swing bands and microphones sang much as one speaks, and took
liberties with the time. The band kept it strictly under them, and because it did, they
could leave the beat and come back to it. The app takes that apart into five steps, one
line of a song at a time:

1. **Say it.** Only the words, in the rhythm of the tune.
2. **One breath.** The line is one thought, and a breath in its middle cuts it in two.
3. **With the band.** Everybody in the song plays except the singer. A band that plays
   too high or too low for you can be moved to where you sang.
4. **Alone.** The app counts in and falls silent. Do you still have the pace at the end?
5. **Early or late.** Come in after the beat, or hurry ahead of it, and be back on the
   word that the line leads to. "Hear how it could go" gives three ways of doing that.

The words of the line stand on the beat, as they do in the player. Under them your voice
is drawn as a hill, and from every word a thread goes to where you gave it. "Hear
yourself" plays it back, together with the clicks or the band.

The ways are on the page of every song with words ("Sing it line by line") and on the
page "Voice". One slow song was written for this and comes with the app: eight lines of
six seconds each, with piano, plucked bass and drums. In the sessions the five steps
come one at a time, and only once the app has heard you match a note. Two lessons say
why a line breathes where it does, and why some singers come in late.

**Where a line ends** no page of music says. The app weighs what a singer looks at: rests,
long notes, the end of a sentence, capital letters, and how many bars have gone by. It
does not end a line on a word that leans on the next one, such as "the" or "my". A song
that goes back and ends in another way the second time has a line for each of its endings.
464 lead sheets of older songs with words became 5,696 lines, and nine in ten of them last
between 2.4 and 9.3 seconds.

**When a syllable happens.** Not when its first letter begins, but about when its vowel
does: "street" starts well before the beat that it is on. A mouth that opens lets through
what lies between about 500 and 1,500 vibrations a second, and the app takes the middle
of the rise in there. On short recordings of people, 287 spoken syllables and 60 sung
notes, about 8 in 10 were found where a listener had put them. In very fast talk it was 6
in 10. So a line counts as said in time when seven in ten of its syllables were.

**With a record.** The app cannot hear what your streaming app or a record player plays. Put
the record on your headphones and tap its beat while you sing. The app evens the taps out,
finds in which of the tapped bars your line began, and measures against that. Without
headphones the microphone hears the record as well, and then nothing can be told.

How late the microphone hands on what it hears is found from the clicks that count you in,
when they come from a loudspeaker. Until that has happened once, a line is measured from
its own middle, and the page says so.

What stands behind it: Ashley (2002), who measured five recordings of two ballads: the
soloists begin a phrase late, speed up, and tend to be with the band again where it closes
([doi](https://doi.org/10.1525/mp.2002.19.3.311)); Friberg and Sundström (2002), whose
soloists came after the cymbal on the beat, at slow tempi, and together with it off the beat
([doi](https://doi.org/10.1525/mp.2002.19.3.333)); Morton, Marcus and Frankish (1976) on
when a word happens ([doi](https://doi.org/10.1037/0033-295X.83.5.405)); Winkworth and
others (1995) on where people breathe when they talk
([doi](https://doi.org/10.1044/jshr.3801.124)).

The code is in `src/engine/voice/` (hearing a voice, judging a passage, choosing a key,
finding lines and syllables) and `src/features/voice/` (the pages). `tests/helpers/voice.ts`
makes the voices for the tests.

### Avaz (آواز سنتی), phrase by phrase

Avaz, the singing of the classical music of Iran, has no beat and is hardly ever written down. It
is learned by ear: a master sings a phrase, and the pupil gives it back. The page آواز سنتی
(traditional avaz), "Persian singing" on the first page, does that with a recording. "Phrase by
phrase" does the same in English with any other voice that sings alone, without the lessons and the
famous singers: a recording that is opened there keeps its pages in English.

- **Unforgettable moments.** The page begins with a famous singer on a dark screen: Mohammad-Reza
  Shajarian, singing beside a desk in the office of the radio station NPR. One press plays the
  film there, from the second that listeners write about. Seven more stand below it, by him, his
  son Homayoun, Homeyra, Hayedeh and Sohrab Pournazeri. A program cannot hear that a singer is
  astonishing, so the page says who finds so: a radio station, an archive, a singing teacher,
  people who wrote down the second, or that no other part of the film is played again as often.
  Beside each stands a question to listen with, and the lesson that answers it. Nothing of these
  films is in the app. YouTube plays them in its own player, and is asked for nothing before the
  press. A film, a song in the bar and an example on the page are never heard together.
- **Eleven lessons, one way.** They lead from one sound to a whole avaz: which sounds carry a note
  at all, the breath, the home note, what an opening does, how a poem is sung, how one tells one
  dastgah from another, the notes that a piano does not have, tahrir, how to sing it, the climb and
  the way back, and all of it together. The first begins with a hand on your own throat: it buzzes
  on “ah” and is still on “sh”, and the microphone shows the one as a line and the other as a band.
  The page shows how far you have come, and one button goes on from there. Every lesson is built on
  passages of studio recordings. You hear one first, with its line drawn while it sounds, and then
  you read what happened in it. You answer questions by ear, and sing the passage yourself. What is
  said of a recording was measured in it, and what is said of the music names its source. No sound in
  these lessons is made by the app. Where notes were measured in a recording that nobody may pass
  on, a cello plays them, recorded note by note.
- **The radio of old.** Homeyra, Iraj, Hayedeh and Shajarian also sang avaz itself, in the radio
  programmes called Golha. The page names the programme and the minutes and leads to them on the
  website of their archive, which holds the rights.
- **One thing at a time.** Whoever wants to sing finds one button. It fetches the opening of Mahur
  and plays its first phrase, which lasts 5 seconds. Then there is one thing to do after the other:
  listen, sing the same, see how it went, and on to the next phrase. Further down four words are
  explained that one needs, the home note, dastgah, daramad and tahrir, each with a singer to
  hear. All the rest is folded away until you want it, and stays open once you have opened it.
- **In Farsi.** This page, those behind it and the eleven lessons that go with it are written in
  Farsi, with the English under every line, and run from right to left. Titles and poems are in
  Nastaliq, and the two halves of a line of verse are equally wide. The app draws its own titles
  and verses as shapes, so that their edges are as sharp as a reed cuts them on every screen: the
  letters of a screen have coloured fringes on Windows. What is read or pressed is in Zar. The
  Farsi is the spoken one, and it is meant for somebody who knows the language and has never
  studied the music.
- **A recording.** The openings of the seven dastgah and the five avaz open when their names are
  touched. Farahnaz Sahebghalam and Reza Zalpour sing them without an instrument, and the app
  fetches them from the archive of the music university in Graz (KUG, CC BY-NC-ND 4.0).
- **Whose voice?** In six of them Mohammad Motamedi sings as well, a passage each from his album
  Monajat, prayers sung alone in a studio. He has told the press in public that everybody may use
  and share them. A web page cannot read the files on his site, so the app has copies of its own
  (`borrowed/motamedi/`), and wherever he is heard stand his name and a link to
  [his site](https://mohammadmotamedi.com). In the list each dastgah is one button, however many
  sing in it. It opens as soon as one voice is there, the others come in by themselves, and one
  chooses among them on the page. A tick in the list means that all of its voices are there.
- **An avaz of your own.** The page has a card for a recording that you bring. It is opened on your
  device, kept with your record, and sent nowhere. MP3 and WAV can last 40 minutes, other kinds 12.
  It gets its phrases and its map like all the others. The phrases are marks where the singer takes
  a breath, and the file itself is never cut. What sounds in the room, a record, your
  streaming app or one of the moments in the Golha radio programmes that the page leads to, can be
  heard through the microphone instead. Then the app keeps the line of the voice and not the sound,
  and a plain tone sings it to you.
- **Its place.** The app does not guess in which dastgah your recording is sung. You put it there:
  press a breath on the map to hear it, say with which breath your stretch begins and with which it
  ends, or take all of it, choose one of the twelve and name the singer. From then on it is one more
  voice there. Several stretches of a recording can stand in different ones, but a breath stands in
  one place only. A stretch can be moved, made longer or shorter and taken out again, and the
  recording stays as it was. What was sung well in the one counts in the other.
- **Its map.** Every recording is shown at one look: a piece of line for each breath, room between
  them for each silence, and a dot on those that end on the home note. Under it stand the places by
  which one finds one's way: the beginning, the longest note, the first return to the home note, the
  most tahrir, the peak, the way back and the end. Each can be heard, and leads to the lesson about it.
- **Its phrases.** The app cuts where the singer breathes, and once more where a phrase lasts
  longer than 8 seconds. You can cut a phrase in two as well, or join it to the next one.
- **The singer's own ladder.** A piano has twelve heights in an octave, once and for all. A voice
  has those that it keeps coming back to, and in this music some of them lie between two keys. So
  the app assumes no scale. It counts for how long the singer stays at which height, and shows
  the rungs that come out, each beside the nearest key, with how many keys it lies from the home
  note: 1.5 is halfway between two of them. Touch a rung and the singer holds it for you, cut from
  the recording; touch a key and the piano plays it. The app proposes the home note, and you can
  choose another.
- **Hear it, sing it.** At full speed or slower, always at the same height, or moved to where it
  suits your voice. A drone can hold the home note. A mark goes through the graph with the
  voice, drawn for the moment at which the screen shows it. Then your line is drawn over the
  singer's.
- **A graph to look into.** Every line of a voice, here and in the lessons, can be paused and
  gone on with. Press anywhere in it and it is heard from there; draw a finger or the mouse along
  it, and it is heard from where you let go. With the keyboard the arrow keys go half a second to
  either side. Where a sound without a note is said, such as “sh”, “p” or “ft”, the line stops, and
  an upright band stands in its place. Under each graph stands what is what in it: the voice, a
  sound without a note, a held note, the home note, the other notes. Press a name, and it lights up
  in the graph and is explained in one sentence.
- **What counts** is every note that the singer holds: did you come to it, as near as you want
  to be? The steps from one to the next count too, so one single note hummed all the way through
  is no tune. Where a rung lies between two keys, the key beside it is not near enough. Your own
  time is no mistake, for there is no beat, and an octave higher or lower is none either. Where you
  sang the same tune somewhere else, the page says so, and one press brings the singer there.
- **Tahrir**, the quick flips of the voice into its high register, are drawn, counted and, in the
  slowed sound, clear enough to follow. How many you sang stands beside how many there were. They
  are not marked as right or wrong.

One phrase at a time also comes up in your sessions.

**A finer ear.** A flip lasts between 25 and 80 thousandths of a second, and the ear that follows
you while you sing looks at 43 thousandths at a time. So a recording is read a second way, from
two vibrations at a time, two hundred times a second, and then the one line is taken that fits all
of these readings together. Of 384 made-up flips it found 377, and the other ear 186. On half a
minute of a real singer, whose line had been corrected by hand, 96 % of the moments were right and
none was an octave off.

**In a room that rings on.** After a note the walls still sound, and what is left of the old note
lies under the new one. So the ear reads each moment once more with that taken out: from what was
heard just before, it works out what the room must still be sounding, and takes it away. In a
made-up room it finds 188 of 288 flips now, and 66 before. The line ends where the voice ends, and
not where the walls fall silent, and it no longer falls an octave under a note or shoots away from
its end.

**Slower, and the same voice.** Every vibration of the throat is cut out and put down twice, or
closer together for a higher voice. Nothing is drawn out, so a voice that is moved does not turn
into a mouse or a giant. All of 570 made-up flips came through this, slowed, moved or both.

**Whole recordings.** With ten minutes of singing the page was ready after 18 seconds. The hundredth
phrase began a tenth of a second after the press.

**Not proven.** All of this was tried on made-up singers and on five recordings of real ones. Three
of these are avaz, and the steps the app found in them are those that the books give for their
dastgah. But nobody has yet sung avaz into it. It follows one voice: where an instrument answers the
singer, the line jumps from one to the other. Where a room rings on for long, a third of the quickest
flips are still lost. And it cannot hear whether a throat is tight, what a poem means, or whether a
phrase is beautiful.

The code is in `src/engine/solo/` and `src/features/solo/`.

## Guitar

The page "Guitar" is for a six-string guitar in the usual tuning (E A D G B E), heard
through the microphone: a tuner, the first eight chords with diagrams of our own, changes
between two chords counted against the clock, strumming against the metronome, and the
notes of the first frets. Nothing of it comes into a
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

**The map**, on the first page under "Your progress", shows all of it. Every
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

**A question does not give its answer away.** Up to version 1.22.0 it did: the line above "Which note
is this?" had the note's name in it. What was answered rightly there still counts as practice, but no
longer as proof. So those notes are asked for again.

The code is in `src/engine/skills/` (what is known, the patterns, the search),
`src/engine/session/sitting.ts` (what a session does after each answer),
`src/engine/schedule/pace.ts` (the waits), `src/engine/map.ts` and
`src/screens/skills/` (the map). The words for each pattern are in
`src/content/gaps/`.

## Listening, and what you like

"Judge a song" on the first page is for records, or for music from anything else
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

"What you like" then asks what these songs have in common.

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
not judged yet: that is for "What to hear next".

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

## What to hear next

Five songs at a time that you have not judged yet, and old favourites that have gone quiet.
The page has its door on the first page, under "Listen". It never comes up by itself.

- **Where the five come from.** The app asks [Wikidata](https://www.wikidata.org), a free
  catalogue, who wrote the songs you like and what else these people wrote. It sends the titles
  and then the numbers of the writers there, and never a verdict. Songs on your own list are not
  put forward, whether they are judged or not.
- **Which five.** Four are its best guesses, no two by one writer while there are others, and
  better-known songs first. One is a question: the song of which it knows least what you will say,
  because its verdict teaches it most.
- **How it guesses.** Before a song is heard there is only what ties it to songs with a verdict:
  the same writer, singer, kind of song or time. For each tie it counts how many of those songs
  you like. How much each tie weighs it learns from your own verdicts, one record hidden at a
  time.
- **What it says, and when.** Before the verdict, what the song has in common with songs you
  know. What it expected, and whether the song was the question, it says after the verdict.
- **How good the guesses are** stands on the page: what it would have put forward among the songs
  whose verdicts are known, beside your usual share and beside luck, and what became of the songs
  it did put forward. Records of which you like nothing are left out of that. They are easy to
  tell and would make any guess look good.
- **Old favourites.** Give it a list of what you play most, for all time or for an earlier year,
  and one of this month or this year. What stands high in the first and is missing from the second
  has gone quiet. A list may be typed, copied off a page or opened as a file, also a whole
  listening history with a line for every time.

A song opens as a search at the streaming service you use; the app plays nothing from there. The
code is in `src/engine/next/` and `src/features/next/`.

**Tried once with the real Wikidata**, in December 2026: it knew all of twenty well-known songs and
who wrote them, and of their 33 writers 275 songs, 119 of them with a page in eight Wikipedias or
more. Each question was answered in under a second, and a web page may read the answers. Films by
the same composers had taken the places of other songs, so they are left out of the question now.

## Ear games

"Ear games" on the first page trains what "Judge a song" asks for. There are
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

One more game stands on the same page and belongs to the next part: which of three
violins comes in, drops out, or is missing.

## The lessons, and the signs around the notes

There are 61 lessons in chapters, and the first chapter is about the app itself: what happens
when you press Start, when something comes back, and how the app finds out what is missing. The
sessions keep to that order. In the list each chapter can be folded away. It says how many of its
lessons are done, and stays as you left it.

- **Five weeks, planned before your eyes.** In the first lesson the part of the app that plans
  your sessions plans 35 days for somebody who does not exist and gets one answer in twenty
  wrong. Each day can be opened: what came back, what was new, which lesson was read.
- **The signs are taught, one group at a time.** Dots, lines and accents; slurs; what stops the
  clock; the way through a page with repeats, D.C., D.S. and Coda; ornaments; sharps and flats
  inside a bar; triplets. Seven lessons, each with something to try: a line of notes with the
  sign and without it, and under each note a block that shows when it begins, how long it is
  heard and how hard it is struck. The lines are played by the same player as the songs, so a
  sign does there what it does in a song.
- **And practised.** The page "Signs" shows 27 of them with what each asks. A question goes three
  ways: what does this sign ask, which sign asks this, and which one was just played. The last
  comes only for signs that can be told apart by ear, and can be skipped. For the ways through a
  page you press the bars in the order in which they are played, and a wrong step is explained.
- **Your songs bring their own.** When the notes of a passage can be found, the signs that stand
  in it are taught next. The other signs come one at a time between other new things.

The texts are in `src/content/lessons/`, the signs in `src/content/signs.ts`, their page and
their practice in `src/features/signs/`. What a lesson says about how the app plays a sign is
measured in `tests/signs.test.ts`.

## How a piece works

The lessons say what music is made of: notes, scales, chords, the beat. "How a piece
works", on the first page under "Understand", is about what a piece does with
them, and each subject is heard on a real piece that comes with the app. Three subjects
are there: several tunes at once, musical sentences, and what comes back. Five more
stand on the page as not built yet: tension and release, the small idea a tune grows
from, leaving home, who plays what, and the same piece changed.

- **The three birds.** A good half minute from the first movement of Vivaldi's "Spring", bars
  13 to 27, where three violins play and nobody else. Five steps: one violin alone, the second added, your own attention moved from one to the
  other, the third added, and then the bars right after, in which two of the three have
  the same notes and the third begins every note with them. Each violin has its switch,
  and one of them can be brought forward while the others step back and go on.
- **It is the piece itself that plays.** The whole movement is begun at that bar and
  ended at the other by the one player of the app, with the same recordings and the
  same switches as on the song's own page. Nothing is cut out and kept as a copy, so
  whatever the app learns to play better, these pages play better too.
- **What a page says is counted from the notes.** How many notes a violin has in the
  stretch, how many of them begin together with a note of another, between which keys
  it moves: all of it is counted from the written notes when the page is opened. No
  page here says how anything sounds. That is for your ears.
- **Which line?** An ear game on the same bars. Two of the three violins play and the
  third comes in on the way. At the next level one of them drops out, and at the last
  one is missing from the start. You say which. A round has five questions and one slip
  to spare, and somebody who only guesses among three gets through about one round in
  twenty-two. After a miss the bars are drawn with the notes that were not heard as
  hollow outlines, and you can hear the same again, that violin alone, and all three.
  Nothing is asked before the recordings of the violins are there: on a piano that
  stands in for all three it would be another question.
- **Three lessons go with it.** "How you hear several things at once": one movement
  reaches the eardrum, and hearing puts together what begins together and what lies
  close in height. "How you follow one line among several": what it helps to have two
  ears, a sudden beginning, and an idea of what to listen for. "How a composer keeps
  tunes apart": the old rules for writing several tunes, read as what hearing needs.
  What they say about hearing is what listeners did in experiments, and the papers are
  named under each lesson. Each has something to try by ear, such as two lines that
  differ only in the side they come from (for headphones), or a sound in which two tones
  grow louder, suddenly or slowly, with the question which of them was higher.
- **What comes back.** The whole first movement of "Spring", in five steps. Its opening
  tune in two halves, each played twice. The first time the tune comes back, after the
  birds, with a question before the answer: which half was it? Then the movement on one
  line, with the tune marked wherever it stands and a row for every stretch that can be
  played from there. Then the line is put away, the movement plays, and you press a
  button whenever the tune is back; afterwards your presses are shown against the plan.
  At the end the tune stands beside itself moved and changed.
- **The returns are found, not written down.** The page is given one thing: where the
  tune stands for the first time. Everything else is found by laying its notes over the
  line of the first violins wherever a note of it could fall. In this movement that
  gives seven places: the same notes four times, once half a bar later than the bar
  lines would have it; once every note 5 keys lower; once the rhythm and the ups and
  downs with steps of other sizes; and once 21 of its 24 notes. The first half of the
  opening tune is found twice, at the beginning, and never again.
- **A lesson goes with it.** "Why a piece comes back": music cannot be looked at again,
  so a piece gets its shape from what it lets you hear again, and a tune is known by
  more than its exact notes. Two experiments are named under it. Five made-up notes can
  be said again in four ways, and what stays the same in each is counted beside it.
- **Musical sentences.** The tune of the "Ode to Joy" in a setting for four voices,
  sixteen bars, in five steps. First the tune alone plays, and you press a button
  wherever a sentence seems to end; afterwards your presses are shown against the line
  of the tune. Then its four sentences one by one, the endings of the first two side by
  side with the question after which of them the tune could stop for good, the two as a
  question and its answer, and at the end all four voices with what the lowest of them
  has under each ending. No answer about an ending is called wrong: that is for the ear.
- **The sentences are found, not written down.** A sentence is taken to end on a long
  note: one after which the tune waits at least twice as long as it usually does. In
  this tune that gives four sentences of four bars. Counted from the notes, they end on
  A, G, D and G in a tune whose home note is G; the second begins with the same 12
  notes as the first, and the fourth has the very same 15 notes as the second. A long
  note is one sign of an ending among several, and the page says so.
- **A lesson goes with it.** "How a musical sentence ends": what marks an ending, why an ending
  on the home note closes and another leaves open, and how two sentences make a
  question and its answer. Four experiments are named under it. A row of twelve equal
  notes can have every third or fourth held longer, a little at a time.

The pages are in `src/features/works/`, the stretch, the counting, the search for a
tune and the cutting into sentences in `src/engine/works/`, and the lessons in
`src/content/lessons/piece.ts`.

## Beats, and words over them

A beat is a piece of music that goes round: some bars that end where they begin, so that it
can play for as long as somebody wants to speak, sing or play over it. Beats stand among the
songs, and play in the same bar at the bottom as everything else.

- **Four come with the app.** "Dark trap", "Hard piano", "Soul sample" and "Skip the one" are
  eight bars each, written for the app and played by recorded instruments. Nothing in them is
  taken from a record. Each of their instruments is a recording of its own, five to eight to a
  beat, so the piano can be heard without the drums and the drums without the bass. The files
  of one beat are 1.9 to 3.3 MB together. They are fetched when it is first heard, and kept
  from then on.
- **Together they are the beat, exactly.** The sum of the instruments goes through the same
  soft bend that the whole was mixed with, and then nothing is added or taken away. In
  Chromium the whole round, the place where it joins included, was laid over the mix it was cut
  from. What differs is what packing sound as MP3 costs: it lies about 50 dB under the music in
  the lows and 20 dB under it in the highest sounds.
- **They keep together.** The instruments of a beat are told to begin at one and the same
  moment, a little ahead. If the device was busy and that moment has nearly passed when the
  last of them is told, all are told anew. A browser that is told to begin between two samples,
  or to go round after a length that is no whole number of samples, makes up every sample from
  its two neighbours from then on. So a beat begins on a whole sample, and its round is a whole
  number of samples long.
- **Any sound file of your own becomes one.** Choose it under "Your own music" and press
  "Play or sing over it", or add it on the page "Beats". It may be an MP3, M4A,
  WAV and whatever else the browser can play, up to 50 MB and twelve minutes. A sound file does
  not say how fast its music is, nor where a bar begins, so the app listens for both. Two hundred
  times a second it asks whether a sound begins there: a low one, as of a bass drum, a sharp one,
  as of a snare, or any at all. Music with a beat repeats itself from bar to bar, so it looks for
  the length of time after which this row of beginnings is most like itself, and lays all bars on
  top of each other to make that length exact. Where a bar begins it takes from how such a bar is
  built, with the bass drum on the one and the sharp stroke on the two and the four. The beat
  then goes round from its first bar line to its last. Where no steady beat is found, all of the
  file goes round. One file has one row in the bar: the app does not take a recording apart.
- **Your own beats belong to the record.** The file is kept unchanged with the practice record,
  in the record's folder as `recordings/<name>`, and comes back with it. Some ways of carrying a
  record between devices leave large files behind. Obsidian's own Sync does so above 5 MB on its
  standard plan, and the page of such a beat says it.
- **Words over a beat are a song.** "Skip the one" has a verse of twelve bars that was written
  for it. It stands among the songs with its words as a picture on the beat, and as notes with
  the words under them. You choose which beat goes under it and switch each instrument on and off.
  Its notes and words can be changed like those of any song. Verses that were kept in versions
  1.3 to 1.13 are there in the same way, over the beat they had. The five drum patterns of
  those versions are gone: a verse on one of them has the one of the four beats that is nearest
  in speed. The app does not speak a verse: the words light up, and the voice is yours.
- **Slower means lower.** Under words of another speed a beat goes slower or faster as a record
  does on a turntable, and sounds lower or higher by as much. The page says so. The other way,
  keeping the pitch, has to cut the sound into slices and make up what lies between them, and
  drums are the first to suffer from that.

Measured, on the computer the tests run on: the four beats as whole pieces of 35 to 44 seconds
were heard at 70.0000, 75.0000, 73.0808 and 88.0000 beats a minute where 70, 75, 73.0754 and 88
are right, with the one in the right place in all four. Six minutes at 91.3 were heard as
91.2995, so the last of 137 bars lies less than two thousandths of a second off. A file that
begins in the middle of a bar has the right speed every time and the right one about every
second time. A six-minute MP3 of 7.2 MB was added in 2.3 seconds and played a second later. The
browser held 500 MB more while it played than before.

Not proven: no instrumental from outside has been tried, only the app's own beats and made-up
ones. Music in three or six beats to a bar is counted as if it had four. A whole song as a beat
is unproven on a phone, and a loop of some bars is the safer file there. An own file is not
faded where it goes round. Firefox and Safari have not been tried.

The sums are in `src/engine/beats/` and `src/engine/player/`, the sound in `src/audio/layers.ts`,
the player in `src/app/player.ts` and `src/ui/PlayerBar.tsx`, the pages in
`src/features/songs/`. `scripts/beats.py` cut the four beats.

## A song in separate sound files

Whoever mixes a song has a file for each instrument. Some shops for backing tracks sell famous
songs in that way, played anew by studio musicians. Under "Your own music" all of them are chosen,
or dropped, at once. They play together, each with a switch that works
while they play, and each lights up as it sounds.

- **A few seconds of each at a time.** Fourteen instruments, unpacked, take five million bytes for
  every second. A song of 2:15 would take 730 MB, and no phone gives that to a web page. So no
  file is unpacked whole. An MP3 is a row of small frames, 1,152 samples each. The app notes where
  each begins, unpacks a stretch of 5.12 seconds at a time, one ahead of what is heard, and lets
  go of what is over.
- **Why that has no seams.** A frame leans on those before it: some of its bits may lie in them,
  and its sound is laid over the end of theirs. So a stretch is unpacked from at least twelve
  frames earlier, and what comes out before its beginning is thrown away. The sound card may
  also count 48,000 samples to a second where the file has 44,100. Then two stretches fit
  together only where both counts agree. For all rates in use that is so 25 times a second, and
  5.12 seconds are 128 of those moments.
- **They keep together.** All files are told to begin at one and the same sample, and all are told
  anew if the device was held up in between. Every later stretch is told some seconds ahead.
- **Their names tell the rest.** What all file names have in common is the song, and what they
  differ in is the instrument. Both can be changed.
- **The bars come from the click.** Studios record to a click, a short stroke on every beat with
  another kind of stroke on the first of each bar, and such a set often has it as a file of its
  own. Where the tempo moves, the click moves with it. So it says for certain what can only be
  guessed from the music, and no fixed speed has to be assumed. It is switched off to begin with.
  Without a click the app listens for the beat, as it does with a beat of your own, and where it
  hears no steady one, the lines in the picture stand two seconds apart and the page says so.
- **One instrument as notes.** "Learn one of its instruments" hands its file to the page that
  writes a recording down. One instrument by itself is easier to hear than a whole band. The
  result is a draft all the same.
- **The files belong to the record.** They are kept unchanged with it, up to 300 MB for a song.
  MP3 and WAV files can be taken apart. Other kinds have to be unpacked whole, so there the limit
  comes sooner, and the app says it.

Measured, on the computer the tests run on, with made-up files: a set of 14 MP3 files of 2:15
(76 MB) was taken in after 3.4 seconds, and after 8.5 with the browser slowed six times. One of
6:12 (199 MB) took 14 and 29 seconds. The first sound came 0.2 to 0.6 seconds after the press. The
page held 56 to 76 MB while they played. What reached the loudspeaker was laid over the sum of the
files: every instrument on the same sample, across the joins too, with a difference of about a
millionth. MP3, WAV, FLAC, M4A and Ogg files were all in step.

## Your own music

A recording or a file of notes is chosen on the page "Your own music", or dropped anywhere on the
app. By its first bytes the app sees what it is, and not by its name. It never leaves the device.

- **A recording:** the app asks what you would like to do with it. Sing it, phrase by phrase, where
  one voice sings alone. Turn it into notes, and learn them. Or play and sing over it, while it goes
  round and round. A way for which the recording is too long says up to what length it goes.
- **Several recordings at once:** are they the instruments of one song? Then they play together.
- **Notes,** as MusicXML, MuseScore, MIDI or ABC: you see and hear them before they become one of
  your songs.
- **A PDF or a photo** is a picture, and the app cannot read notes from one. It says so, and says
  what can.

Below stands what you have brought so far, whatever has become of it, with the newest first. The
code is in `src/features/songs/brought.ts` and `Bring.tsx`.

## Freestyle: your own part, played into a song

The pages of a song, a beat, a hit and a set of sound files have a button "Freestyle". It starts
the piece at once, and the keys under it play along on an instrument of your choice, the piano
to begin with. They are the keys of a keyboard at the cable, those on the screen, or the letters
of a computer (`src/engine/freestyle/`, `src/features/freestyle/`).

- **Over the song, or in a gap.** A strip shows the bars, and a tap says where you come in. You
  play over all of the song, or over some of its bars, and there the song steps back as far as a
  slider says, down to silence, each instrument by itself if you like. Or the song is cut in two:
  a gap of 2, 4 or 8 bars opens before a bar line, with nothing under it, with the drums, or with
  the band repeating its last bars. After it the song goes on where it stopped.
- **Why the cuts lie on bar lines.** A listener counts along without noticing it, and expects the
  next strong beat after so many weak ones. What is put in between two bars, and is itself whole
  bars long, leaves that count as it was. The same gap one beat later would make everybody stumble.
- **It comes round.** It begins two bars before your place, goes on for two bars after it, and
  begins again until you stop it. Every time round is a take of its own. There is nothing to press
  for that: what you played is there when you want it, and what you do not keep is forgotten.
- **Which keys fit.** The notes of the chord that sounds are marked strongly, the other notes of
  the key faintly. Where only the key is known, as with a beat, five of its seven notes are
  marked. The two that are left out are the ones that lie a half step beside another, and half
  steps are what grates when it is met by chance. The black keys of a piano are such a row of
  five, so on request the keyboard is shifted until they are the ones that fit. The key is read
  off the page. Where none is written the app works it out from the notes, says so, and can be
  corrected.
- **A take is notes, not sound.** Which key, how hard, when and for how long, counted in bars from
  the beginning of your place. So it can be heard again with the song, on another instrument too,
  and be written down as sheet music. It takes a few kilobytes, and the song itself is neither
  changed nor copied.
- **It is kept as you heard it.** From the press of a key to its sound some hundredths of a second
  go by, and the page shows how many. Whoever plays listens, and brings the sound, not the finger,
  onto the beat. So a note is put down for the moment at which it sounded.
- **Slower.** What comes from written notes also goes at 50 to 100 percent of its speed. A
  recording would sound lower with that, so recordings keep theirs.

On what is bowed, blown or sung, a held note can sway after half a second, about five times a second
and a fifth of a half step to each side, as many players do: a switch on the page "Instruments". A
note that is struck while the last one is still held takes over from it without a new stroke of the
bow or the tongue.

Measured, on the computer the tests run on: with a silent gap of two bars in a beat, what reached
the loudspeaker after the gap was the beat itself, to within a forty-thousandth. A song of written
notes went on after its gap just as it sounds without one, the strings that were still ringing
included. What was played at the cable came back within two thousandths of a second of where it had
been heard. A symphony movement of 31 minutes was ready to be played into after a quarter of a
second, and fourteen sound files of 6:12 after a fifth.

Not there: a voice or an instrument through the microphone, the result as a sound file, and a
brighter recording for a harder stroke. The delay from key to sound is only known from the test
computer.

## Chord patterns

Move a song to another key and every chord gets another letter, but it sounds like the
same song. What stays is where each chord stands counted from the home note. So
"Chord patterns", on the first page under "Understand", counts chords by numbers: I is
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

## Hits with a band

"Hits with a band", on the first page among the songs, holds the chords of 742 songs that were in the American charts between 1958 and 1991, from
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
`borrowed/billboard/` from it. The code
is in `src/engine/charts/`, `src/engine/lyrics/`, `src/audio/band.ts` and
`src/features/charts/`.

## The chords of any other song

The hits end in 1991, and nobody gives away the chords of everything. But of nearly every
song somebody has written them over the words, on some page on the internet. Copy such a
page and paste it ("Your own music", "Chords from a website"). The app makes a song of it, with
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
songs, among the hits and in the free libraries. For everything else there is "Your own music",
"Turn it into notes and learn them". Open a file of a recording you have, or play or sing into the
microphone.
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

Everything there is in the app has a door here: a line with its name and with what is behind it.
The first card holds the session, with the button that starts it, and the song that you are
learning. The others are what one may want to do:

| Card              | Behind its doors                                                                   |
| ----------------- | ---------------------------------------------------------------------------------- |
| **Find a song**   | the search itself, Your own music, My songs, Hits with a band, Beats, Write a tune |
| **Play**          | Guitar, Freestyle, Instruments, Rhythm                                             |
| **Sing**          | Your voice, Line by line, Persian singing (آواز سنتی), Phrase by phrase            |
| **Listen**        | Ear games, Judge a song, What you like, What to hear next                          |
| **Understand**    | Lessons, Signs, How a piece works, Chord patterns                                  |
| **Your progress** | This week, What has stuck, The map                                                 |

The same doors stand in the menu, with Sound check, Settings and About this app under them. The
menu is beside every page where there is room for both, and behind one button where there is
not. In a session and in an exercise it stays away. A thing is called the same on its door, in the menu and over
its own page, because all of them take the name from one list, `src/content/places.ts`. A new
page that is in no part of that list fails a test (`tests/doors.test.ts`).

Two of the numbers on the page are worth explaining, since they are what the app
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
The name of the app, at the top of the menu, leads to the first page as well.

## The settings

There are fifty-eight, in groups: what a session is made of, when things come back, how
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

What can be pressed is measured in the browser, on the pages themselves, at rest and with the
pointer on it (`e2e/readable.ts`): 4.5 to 1 for words, 3 to 1 for large ones, for pictures and
for what is switched off. A pointer lays a thin veil in the colour of the writing over a button
and leaves the button's own colour under it, so a new button with a colour of its own is as safe
as the rest.

Twenty of a look's colours can be changed one by one, under "Colours" in the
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

Play, pause, stop and back to the beginning are four drawn signs without words, the same on every
page (`src/ui/Sign.tsx`), and a screen reader says their names. A button has words where they say
what will be heard, such as "Hear this bar", and where they begin an exercise.

The choice of look is kept in the practice record, so it comes back with it.

## Other people's work

The typefaces of the Folio looks come with the app, so no other site is asked
for them: Cormorant Garamond, Playfair Display and DM Mono, each under the
SIL Open Font License 1.1. So do those of the pages in Farsi, in every look:
IranNastaliq, drawn by Hossein Zahedi, and IRZar, both of the Information
Technology Organization of Iran and under the same licence. Only the letters of
Farsi are left in them, each as it was drawn. The licence asks for a new name
then, so they are called Avaz Nastaliq and Avaz Zar (`borrowed/typefaces/`). The
licence texts are in `public/licences/`.

The piano is the [Salamander Grand Piano](https://github.com/sfzinstruments/SalamanderGrandPiano)
by Alexander Holm, under the Creative Commons licence Attribution 3.0, cut and evened out for the
app. The pieces in `borrowed/mutopia` and `borrowed/mutopia-share-alike` were typed in by the
people of the Mutopia Project. The other instruments are from [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) and
[VCSL](https://github.com/sgossner/VCSL) of Versilian Studios and from the
[Spanish classical guitar](https://github.com/freepats/spanish-classical-guitar) of the FreePats
project, all three free of any condition (CC0). The choir is from the sound collection
Fluid (R3) by Frank Wen and helpers, under the MIT licence. Those who sing alone are eleven of the
singers of [VocalSet](https://zenodo.org/records/1442513), a collection by Julia Wilkins, Prem
Seetharaman, Alison Wahl and Bryan Pardo, under the Creative Commons licence Attribution 4.0: a few
seconds of an "ah" that they held, evened out for the app. The drums of a song are
[Virtuosity Drums](https://github.com/sfzinstruments/virtuosity_drums) of Versilian Studios, a kit
played by Austin McMahon, with a hand clap from
[Body Percussion](https://github.com/sfzinstruments/body_percussion), both free of any condition
as well. The four beats are played by these same recordings and by a few more: a Roland TR-808
recorded by Michael Fischer, a double bass plucked by D. Smolken and a kick by Rodrigo The Mad,
all three free of any condition, and an electric piano based on
[jRhodes3d](https://github.com/sfzinstruments/jlearman.jRhodes3d) by Jeffrey Learman, under the
Creative Commons licence Attribution 4.0. `borrowed/beats/LICENSE` names every one of them and
says what was changed. Everything of this kind has a folder of its own under `borrowed/`, with
its licence and what was changed.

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
