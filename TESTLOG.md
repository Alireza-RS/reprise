# Test log

Each slice and each phase is tested before the next one begins. Every entry
says what was run, what passed, and what is proven only on simulated input.

Nothing in these tests has heard a real instrument or a real voice, and
nothing has run on a real laptop or phone. "Simulated input" below means:
clicks on the on-screen keys, a pretend MIDI keyboard that sends the same
bytes a real one would, and generated tones fed into the microphone path.

How to repeat any entry: `npm ci`, then `npm run check` (type check, unit
tests, production build, browser tests against that build).

## Version 1, slice 1: it follows your playing (19 December 2026)

The plan's test for this slice: do the five-minute session two days running
and see yesterday's notes come back.

**Run**

| Check | Result |
| --- | --- |
| Type check (`tsc --noEmit`, strict) | clean |
| Unit tests (Vitest) | 143 of 143 pass, 10 files |
| Production build (Vite) | builds; 29 files stored for offline use |
| Browser tests (Playwright, Chromium, against the production build served from a sub-path) | 22 of 22 pass |

**What the browser tests do**

1. A new learner presses Start and completes a first session with the
   on-screen keys: three notes read and found, the first two bars in wait
   mode, one lesson. One note is missed on purpose; it comes back inside the
   session, the session ends on a right answer, and every try is in the log
   with its skill, what was asked and what was answered.
2. The plan's test: the clock is moved on a day. The eight things met on
   day one are all due and come first, two easy ones as a warm-up, with
   nothing new in among them. Then bars 3 and 4 arrive. On day two only what
   was new on day one is due; what came back right waits until day three,
   and does come back then.
3. Wait mode moves on only for the right note, names a wrong one ("You
   played E4. This note is C4."), needs a fresh press for a repeated note,
   and stores the wrong key against the note it was meant to be.
4. The practice record survives a reload.
5. Export, wipe, import brings the record back exactly; a file that is not
   a backup is refused.
6. A second device's file merges in with no duplicates, and the merged
   record changes what that device teaches.
7. Pretend MIDI keyboard: a key on channel 1 is followed; the same key on
   channels 2, 3 and 10 is ignored, as are timing bytes and key releases. A
   harmony note within 10 ms of the right key is forgiven, before or after.
8. Generated 261.63 Hz tone into the microphone path: the Set-up check
   reads C4 within 10 cents. A note 30 cents flat is reported as flat.
9. Generated fading notes C D E E D C into the microphone path: wait mode
   follows all six, the repeated E included, with no wrong note counted.
10. Chrome's own pretend microphone, through the real permission prompt:
    the level bar moves.
11. A private song pack is imported, becomes the session song, shows its
    notation and can be removed. Files that are not packs are refused.
12. Any part of any song can be started on day one (nothing is locked), and
    a whole song can be played through cold.
13. Two misses in a row: the app says so, checks what the note rests on,
    shows the lesson, and tries the note again. Only the first try of the
    day moves the review date.
14. "Stop here" ends a session early and keeps what was done.
15. All 28 lessons open, their demonstrations run, and a lesson's question
    is recorded.
16. Settings are kept across a reload.
17. After about 25 minutes in one sitting the app suggests stopping on a
    right answer, once, and carries on if asked to.
18. The page of limits opens.
19. The app is installable (manifest, icons, service worker) and reloads
    with the network switched off, drills and microphone code included.

**Proven only on simulated input**

- The microphone path has heard generated triangle-wave tones, not a
  keyboard through a laptop microphone in a room. Real sound has room echo,
  background noise and overtones that these tones lack.
- The MIDI path has received the bytes a keyboard is documented to send,
  not bytes from a real keyboard through a real cable.
- Review dates were checked by moving the clock, not by waiting days.
- Nothing has been run on Windows, on a phone, or in Edge.

**Found and fixed while testing this slice**

- A key pressed in the first tenth of a second after a drill appeared was
  lost. Listeners now attach in the same step that draws the drill.
- A right answer was marked "slow" when it took 0.19 s against a usual
  0.06 s. Answers under 2.5 s are now never slow.
- A lesson could be placed in among the reviews. It now waits until the
  reviews are done.
- The level bar showed only the latest hundredth of a second, so a short
  sound was invisible. It now falls back slowly.
- On a phone the notation shrank to fit. It now refills its lines to the
  width of the screen.

## Version 1, slice 2: Listening lab (19 December 2026)

The plan's test for this slice: judge five of the unheard songs from the
record list.

**Run**

| Check | Result |
| --- | --- |
| Type check | clean |
| Unit tests | 163 of 163 pass, 11 files (20 new: tempo from taps, the resting note, key names, verdicts) |
| Production build | builds |
| Browser tests | 26 of 26 pass (4 new; the 22 from slice 1 run again and pass) |

**What the new browser tests do**

1. The plan's test, in real time. A made-up record list of eight tracks is
   imported as a private file. Six are marked unheard and wait in the lab.
   Five are judged: Start is pressed, the test waits the real fifteen
   seconds, the gut verdict and its sureness are given, the song is ended
   and the final verdict given. The lab then reports "5 songs judged, 3
   liked. Your fifteen-second verdict matched your final one for 3 of 5",
   split by sureness, and says these are counts, not rates.
2. On the first of the five every tool is used. Twelve taps half a second
   apart read as 120 beats a minute, shown with 60 and 240 beside it. The
   gut verdict is not offered before fifteen seconds. The resting note is
   found by trying keys (A), the colour chosen by ear (minor), and a
   streaming app's "240" and "C" are recognised as the same pulse at double
   speed and as the key that shares all seven notes.
3. The verdicts leave the app as a spreadsheet file with one line per
   listening. They are stored on the device as documents, not as practice.
4. A generated hum (a sawtooth on the A below middle C, 20 cents flat, with
   a slide up to it and a slow wobble) is read as "A", flat. Eight seconds
   of silence are reported as "no steady note was heard" and change nothing.
5. A song ended before fifteen seconds has no gut verdict, and the lab says
   it does not count towards the opening test.
6. Uneven taps are called rough. A pause of three seconds starts a new count.
7. With no record list on the device the lab says where the list comes
   from, and shows no list of its own.

**Proven only on simulated input**

- No record was played. The app does not listen to the record in this
  slice: the tempo comes from taps and the key from a hum or a key press.
- The hum was a generated tone, not a voice.
- The record list was made up for the test. The real list is private and
  was not used.

**Found and fixed while testing this slice**

- The fifteen-second question appeared at the top of a long page and could
  be scrolled out of sight. The clock and the question now stay in view.

## Version 1, slice 3: Time (19 December 2026)

The plan's test for this slice: play the full page at 80, then at 116.

**Run**

| Check | Result |
| --- | --- |
| Type check | clean |
| Unit tests | 256 of 256 pass, 14 files (93 new: the beat clock, laying a rhythm out in time, the tempo steps, judging taps and whole runs, measuring an input's usual lateness, the click and the filter that keeps it out of the listening, finding where notes start, reading left-hand chords) |
| Production build | builds |
| Browser tests | 36 of 36 pass (10 new; the 26 from slices 1 and 2 run again and pass, one of them changed as described below) |

**How timing is marked, so the numbers below can be read**

A tap or a note is compared with the moment its click was due. Both moments
are read on the sound card's own clock, because the page's clock and the
sound card's clock are two different clocks. A note counts as in time
within 110 ms either side, less for quick notes (four tenths of the gap to
the nearest neighbour). Every input arrives late by an amount that belongs
to the device, so the app first learns the usual lateness of each way in
(screen, computer keys, cable, microphone) and takes it off. Where nothing
has been measured it marks a run on its evenness instead, and says so.

**What the new browser tests do**

1. The metronome, measured from its own sound. The test records what the
   app sends to the speakers and finds each click in the recording. At 120
   beats a minute no gap between clicks was out by more than one sample
   (0.023 ms at 44,100 samples a second), over the whole stretch as well as
   click to click. With three in a bar, every third click is the higher
   one (read from the recording as 5,499 and 4,388 cycles a second, made at
   5,500 and 4,400). A change to 90 takes over cleanly. Stopped is silent.
   Turned down to nothing, the lights still keep the beat. Six taps half a
   second apart set it to 120.
2. Rhythm tapping. Eight taps about 30 ms behind the click: the run is
   marked on its evenness, and the app keeps 30 ms as the usual lateness of
   that way in. The four note lengths tapped with the same habit are then
   marked against the click itself and found in time. Taps 70 ms ahead of
   the habit are called rushing. Taps that suddenly sit 100 ms later are
   taken as a changed sound path, not as bad playing, and the app says so.
   The space bar is measured separately from the screen.
3. A long note cut short is named as that ("came in early ... keep counting
   inside the note"). A tap on a note tied over the bar line is one tap too
   many, and the app says the note was still sounding. "Hear it first"
   stores nothing and takes no taps.
4. Tapping along on the Time page: sixteen clicks tapped 60 ms late give a
   measurement of 60 ms from the last twelve taps. Ragged tapping and too
   few taps store nothing and keep the old measurement. The measurement
   stays on the device, survives a reload, and is forgotten with one tap.
5. Speakers to microphone, in a pretend room: the app's own output is fed
   back into its microphone input through a delay. With the room set to
   60 ms the app measured 81.8 ms, and with 160 ms it measured 181.8 ms, so
   moving the microphone 100 ms away moved the answer by 100 ms; the other
   21.8 ms is the test browser's own sound path. Ten clicks out of ten were
   found, steady to half a millisecond. The click reached the microphone at
   a level of 0.19 and 0.001 of it got past the filter, a tenth of what a
   note needs to be heard, and no click was taken for playing. With the
   room silent (headphones) the app says nothing came back and keeps what
   it had.
6. The plan's test. A sixteen-bar tune of 37 notes, made up for this test
   and marked at 116, is brought in as a file. The app offers 80, 92, 104
   and 116. The whole page is played over the pretend cable at 80: all 37
   notes in time, marked "hard" because it is below the marked speed, and
   the next offer is 92. Then at 116: all 37 in time, marked "good". The
   song's page shows 116 as the best speed.
7. On the on-screen keys, two notes of six played wrong: the strip shows
   which, the log holds "expected D4, got F4" against the passage and
   against the note D itself, and after two misses in a row the offer drops
   below the slowest step, from 60 to 52. The learner can still choose any
   speed. A run that is stopped stores nothing.
8. Playing by microphone in the pretend room, with the clicks sounding in
   the same room: six fading notes are found, none missing, none of the
   twelve clicks taken for a note, and the run is marked against the click
   using the measurement from test 5. The same notes a fifth of a second
   late are marked late. The app's own "Hear it" playing comes back in
   through the microphone and is not taken for the learner, in the timed
   drill and in wait mode.
9. Left-hand chords over the pretend cable, three ways: the chord's own
   notes pressed a few hundredths of a second apart, one key in the
   keyboard's single-finger style, and no left-hand keys at all with the
   keyboard's own backing on channels 2 and 3 (drums on 10 ignored). A
   wrong chord is named ("the app read F") and a missing one is noticed.
10. The Time page opens from the list of everything, and the page of limits
    says what was and was not proven.

**Proven only on simulated input**

- No real speaker, microphone or room. The pretend room is a delay with no
  echo, no background noise and a perfect microphone. A real room adds all
  three, and that is where a click is most likely to leak into the
  listening. The round-trip check on the Time page is there to show it on
  the real device.
- No person tapped. The taps were scripted, with a fixed lateness and a
  wobble of 5 to 12 ms. People are less even than that.
- No real keyboard and no cable. The chord shapes for single-finger playing
  and the channels of the backing band are taken from a Yamaha owner's
  manual. The manual does not say on which channel the keys of the
  accompaniment section are sent, so the app accepts the left hand either
  as keys on the played channel or as backing on the others. Which it is
  on the real instrument is not known.
- The plan's test shows that a page played in time at 80 and at 116 is
  followed, marked and stepped up correctly. It was played by a script.
- The two clocks were compared only in a test browser on a server. Real
  devices differ, Bluetooth speakers most of all, which is why the app
  measures each device and does not assume.

**Found and fixed while testing this slice**

- With chords, the tune and the chords were counted in one pile, so a
  perfect tune could carry missing chords: one chord of three wrong and one
  left out still passed. Each hand now has to pass on its own, and a failed
  run says how each hand did.
- For the first moments after the sound clock wakes, the browser's link
  between the two clocks is not settled, and the start moment shown to the
  page was out by about 11 ms. The marking was not affected, because each
  tap is converted when it arrives. The shown moment is now refreshed on
  every beat.
- A run marked on its own evenness reported "the middle of your taps" as
  about nought, which is true by construction and says nothing. The middle
  is now shown only when the run was marked against a measurement.
- The beat lights stayed lit on the result. The metronome did not report
  that it had stopped at the end of a counted passage.
- Sessions now bring in tapping and timed playing by themselves, so the
  slice 1 test of the second and third day was changed: it now also checks
  that tapping on every click arrives on the second day with its "why", and
  that the first timed bars arrive only after the tapping has come back
  right on a later day.
- Two faults were in the tests and not in the app: one read the log before
  it had been written, and one expected twelve notes in a passage of eleven.

## Publishing the latest tested build (19 December 2026)

From this entry on, the public link shows the app itself, as far as it has
been built and tested, in place of a holding page.

**What was added and checked**

| Check | Result |
| --- | --- |
| Type check | clean |
| Unit tests | 256 of 256 pass |
| Browser tests | 37 of 37 pass (1 new) |
| Check of a published copy | 3 of 3 pass against a copy served on this machine; the same three run against the public link after every publish |

- The new browser test reads the list of everything in the app. A part is
  a link exactly when it has been built; the others are marked "Not built
  yet" and say so at their own address. It then follows every link inside
  the app, three steps out from the main pages, and none may end on a
  missing page. Links to parts that are still to come were removed from the
  song pages and the session summary until those parts exist.
- The published files are the files the browser tests ran against, not a
  second build. Each build carries the commit it was made from, and the
  page of limits shows it.
- After each publish three checks open the public link in a real browser:
  it serves the commit that was just tested (asked again for up to three
  minutes while the host swaps the files over), it opens with no errors and
  its first drill draws its notation, and it opens again with the network
  switched off.

**Not proven here**

- The check of the public link itself can only run on GitHub, after a
  publish. On this machine it was run against a local copy.


## Keeping the record outside the browser's storage (19 December 2026)

The practice record lives in the browser's own storage for the site, and a
browser can empty that: when "cookies and site data" are cleared, when a
clean-up tool runs, when the browser is reset. From this entry on the record
is also written to a folder the learner chooses once (Chrome and Edge), and
read back from it.

**What was added and checked**

| Check | Result |
| --- | --- |
| Type check | clean |
| Unit tests | 278 of 278 pass (22 new) |
| Browser tests | 47 of 47 pass (10 new) |

The rules of the saving, each with a unit test on a pretend folder:

- The first save writes the whole record and leaves a note in the folder
  that says what the files are. A save with nothing new writes nothing.
- New practice is saved, and once a day the record as it stood before that
  day's first save is copied into `history`. Fourteen copies are kept; a
  file of the learner's own in that folder is left alone.
- An installation whose storage was emptied gets everything back from the
  folder (30 log entries, a song, the settings and a recording in the test,
  the recording with the same id, date and bytes), and the file in the
  folder is byte for byte what it was: the empty app wrote nothing over it.
- Practice done after the storage was emptied is joined with what the
  folder held, in both directions.
- Two installations that share one folder end up with the same log, and
  the newer copy of a song wins on both. A run of 12 rounds, each with
  three installations doing 40 random steps of practice, edits and saves,
  always ends with every entry on all three and in the folder.
- A record file that cannot be read is copied into `set-aside` untouched
  before a new one is written, and the newest daily copy that can be read
  is used in its place. The same when the record file has gone missing.
- A record written by a newer version of the app stops the save: nothing in
  the folder and nothing on the device is changed.
- A save that fails half way leaves the old record whole and loses nothing
  on the device; the next save completes.
- Recordings are written as files of their own with a list. A recording
  deleted on one installation leaves the folder and is dropped from a second
  installation too, and does not come back from either side.

To check that these tests can fail, each rule was broken on purpose in the
code (never merge, always write, no daily copy, no setting aside, a newer
record treated as damaged, deleted recordings kept): every one of the six
made at least one test fail, and the tests passed again on the real code.

In the browser, on a folder in the browser's private file system standing in
for a folder on disk:

- The plan for this piece, end to end: practise, choose a folder, see the
  record in it, practise more and see it saved by itself with a daily copy,
  change a setting and see that saved, empty the browser's storage, open the
  app (it is new and empty, and has written nothing to the folder), choose
  the folder again: every log entry is back with the same ids, the setting
  is back, the folder's file is unchanged, and on the next visit saving
  carries on.
- On a new visit the browser wants its permission asked again. Until it is
  given nothing is written to the folder and nothing is lost in the browser;
  "no" is said in words and the app keeps waiting; "yes" catches the folder
  up. The Start button asks too, then starts the session.
- Closing the folder window without choosing changes nothing.
- "Erase everything on this device" disconnects the folder first and leaves
  its files alone, and nothing creeps back on the next visit.
- Stopping, saving on request and choosing the folder again work from
  Settings; a folder that was disconnected catches up when reconnected.
- A folder that holds a record from a newer version is left exactly as it
  was, and the app says why.
- A torn record file is kept aside and the daily copy used, and the message
  says that practice after that copy may be missing (one try, in the test).
- A folder that disappears is reported on the home page, the practice stays
  in the browser, and choosing the folder again saves everything.
- With the folder window removed from the browser (as in Firefox and
  Safari) the app says it cannot write to a folder there, and reminds about
  the backup file until one has been saved within the last seven days.
- Settings that belong to the computer and not the learner (the cable's
  channel, measured input lateness) come back under the old installation's
  name. The app asks once whether this is the same computer: "use them"
  takes them over, "a different computer" leaves them and is not asked again.

**How long a save takes as the record grows**

Measured in Chromium 158 on this machine, from the tap to the message, with
log entries shaped like real tries at 50 a day:

| Log entries | Record file | Choosing the folder (first save) | A save with nothing to write | Longest stretch the page was held still |
| --- | --- | --- | --- | --- |
| 1,000 | 0.24 MB | 0.13 s | 0.11 s | under 50 ms |
| 5,000 | 1.2 MB | 0.32 s | 0.30 s | under 50 ms |
| 20,000 | 4.8 MB | 0.83 s | 0.81 s | under 50 ms |
| 50,000 | 11.9 MB | 1.85 s | 1.80 s | 0.13 s |

20,000 entries is about 400 days at 50 tries a day. Saves that are asked for
while one is running join a single waiting save, so they do not pile up.
Before a record nears 50,000 entries the save should move off the page's own
thread. Opening the app with 20,000 entries took 0.9 s, with one stretch of
0.17 s spent rebuilding the learner's state from the log.

**Found and fixed**

- A first draft skipped the write whenever the folder's file had not
  changed, even when the device had new practice. The write is now decided
  by comparing both sides.
- A recording deleted on one installation stayed on the other. It is now
  dropped there at the next save.
- The home page said "kept in the folder" a moment before the first save
  had finished: a browser test read the folder at that moment and found it
  empty. The state now turns on only when the first save has succeeded.
- "Replace everything with the file" and "Erase everything" would have been
  undone by the next save, which merges the folder's record back in. Both
  now disconnect the folder first and say so.

**Not proven here**

- The folder in the browser tests is the browser's private file system: the
  same kinds of handle and the same file calls as a folder on disk. The
  system's own folder window, the browser's own permission prompts
  (including "Allow on every visit"), a folder inside OneDrive, a full disk
  and a file held by another program were not exercised. The permission
  states were produced by answering the app's two permission questions from
  the test.
- Two computers sharing one folder through a sync service: the merging is
  tested with several installations and one folder, not what a sync service
  does when both write at once (it may leave a "conflict copy", which the
  app does not read).
- Firefox and Safari were not run. Their case is tested by removing the
  folder window from Chromium.
- No test here covers the Windows program, which does not exist yet; it is
  to keep the record in a normal file by itself, with no folder to choose.


## The look, the mark, and the Deployments list (19 December 2026)

Three changes that came from using the published app.

**What was added and checked**

| Check | Result |
| --- | --- |
| Type check | clean |
| Unit tests | 304 of 304 pass (26 new: 11 for the looks, 15 for the Deployments list) |
| Browser tests | 50 of 50 pass (3 new) |

- **Five looks, chosen in Settings.** Charcoal is the one the app starts
  with: dark grey with a violet accent. Ember is dark and warm, Midnight and
  Paper are the two the app had before, Daylight is light. The unit tests
  read the colours out of the stylesheet and measure them: ordinary text
  against each background it lies on has to reach 7 to 1, quieter text,
  links, the text on a filled button, the right, wrong and take-care colours
  and the letters on the piano keys 4.5 to 1 (the WCAG AA line), and filled
  shapes 3 to 1. Every look has to define the same set of colours.
  Two colours of the earlier light look fell just short (links at 4.43 and
  3.94, the "right" green at 4.48) and were darkened.
- The browser tests choose a look and read what the page is really drawn
  in: the background, the text, the colour of the browser's own bar. The
  choice holds on other screens and after the page is opened again. A second
  test opens the page with the app's own program held back and finds the
  chosen look already on, which is what spares a flash of other colours. A
  third saves the record to a folder, empties the browser's storage, finds
  the app back in the look it starts with, restores the record, and finds
  the chosen look again.
- **A new mark.** The earlier one was the repeat sign of printed music, and
  another music app uses the same sign. The new one is three dots spaced
  wider and wider, ending on a note: reviews that come further apart each
  time. Inside the app it is drawn in the colours of the chosen look.
- **The list under Deployments.** Until Version 1 is released the list holds
  one entry; from then on, one for each released version and one for the
  build in progress. The rule is a function with its own tests, including
  the day Version 1 arrives, a version published twice, and a release
  candidate that must not count as the release. The part that talks to
  GitHub is tested against a stand-in that refuses, as GitHub does, to
  remove an entry that is still active. Nothing is removed when the newest
  entry is not the one the run just made, or when a version cannot be read.

**Checked that the tests can fail**

- A quieter text colour set too dark made "keeps text readable in Charcoal"
  fail with the three ratios it found.
- A colour removed from one look made "gives every look the same set of
  colours" fail.
- With the first few lines taken out of the built page, the test "the chosen
  look is on the page before the app itself has started" failed.

**Not proven here**

- Whether the looks please the eye is a matter of taste, not of a test.
  Contrast is measured; colour-blind viewing was not simulated.
- The Deployments rule has only ever met GitHub itself in its first case
  (several entries, all before Version 1). The cases after Version 1 are
  tested against the stand-in.



## The Folio look, shapes beside colours, the Roadmap, and a copy of one's own (21 December 2026)

Four changes that came from using the published app.

**What was added and checked**

| Check | Result |
| --- | --- |
| Type check | clean |
| Unit tests | 314 of 314 pass (10 new, all for the looks and their typefaces) |
| Browser tests | 55 of 55 pass (5 new, and two earlier ones extended) |

- **A new starting look, Folio, and its dark sibling, Nocturne.** Folio is
  set like a printed page: cream paper, dark ink, gold, hairline rules,
  square corners, a light book face for titles with the last word in italic,
  a heavier one for headings and figures, and a typewriter face for text and
  small capital labels. The five earlier looks stay in the chooser and keep
  the device's own typeface and rounded shapes. A look is now two things,
  colours and a family of type and shape, and the unit tests require every
  look to define the same full set of names (more than 60) and every name a
  screen uses to exist.
- **Measured, not judged by eye.** The gold of the design is 2.58 to 1
  against the paper, too faint to read or to carry meaning, so it is kept
  for decoration only; gold that is text or a sign is a darker gold (3.3 to
  1 as a shape, 5.7 to 1 as a link). The quiet text colour of the design was
  4.38 to 1 and was darkened to 5.75. The same checks as before run on all
  seven looks, with four new ones: the main button against the page and a
  panel, the stressed word of a title, and the mark on a black key.
- **The typefaces come with the app.** Three families, ten files, about a
  quarter of a megabyte, Latin and extended Latin only. The browser test
  loads each family and reads its state from the browser, checks that every
  request of the visit went to the app's own address, then cuts the
  connection, reloads, and finds all three still loaded and their licence
  texts still readable. A unit test forbids a web address in the font rules
  and a faked bold (the typewriter face has no bold of its own).
- **Records made before this look.** The earlier choice was stored under
  another name and named a look from a different set, and nothing could tell
  a look that was chosen from the one the app merely started in. So everyone
  opens in Folio once, and the choice made after that stays. The browser
  test rewrites a stored record into the old form, reopens the app, finds
  Folio, finds the session length untouched, chooses another look, reopens,
  and finds that one.
- **A shape beside every colour that means right or wrong.** A tick on the
  right answer and a cross on the one picked wrongly; the same sign opening
  the verdict; a dot on the key that was meant and a cross on the key that
  was played; a pointer under the note to play, as wide as the note's head;
  on a run's result a ring for a note far from the click, a square for a
  wrong note with a cross before its letter, a dashed empty box for a note
  left out; a tick beside the chosen look. The browser tests read each sign
  from the browser on four screens, find the pointer under the note and see
  it move on, and read the shapes of a result with two wrong notes and of
  one with five notes left out. The result text of "find the note" no longer
  says "shown in green".
- **The page of parts is called Roadmap.** Its old address still arrives,
  from a bookmark and from inside the open app, the address bar then shows
  the new one, and Back does not loop between the two.
- **Whose copy this is.** A visitor with no practice here is told on the
  first screen that this is a personal copy, with a link to how to have
  their own; once there is practice the line is gone. The About page says
  the same, links to the code, and to the licences. Search engines are asked
  to leave the page out.
- **A list of other people's work, made by the build.** Every package whose
  code ends up in the app is listed with its version and its licence text
  (14 packages). The browser test checks that everything the app asks for by
  name, and everything the service worker names itself as built from, is on
  the list under a licence that allows it.

**The three standing questions**

1. *Where does what it stores live, and how does it come back?* The choice
   of look is part of the practice record, so the record folder carries it:
   the browser test saves to a folder, empties the browser's storage, finds
   the starting look, restores, and finds the chosen look again. A copy of
   the choice is also kept under the app's own name in the page's quick
   storage, only so that the page can be drawn in the right look before the
   record has loaded. Nothing else here stores anything. One older item does
   not yet follow the rule: the free metronome's last tempo is kept in the
   page's quick storage and not in the record.
2. *How does the learner's own material get in, and get corrected?* Nothing
   here takes in material. That is the next piece of work.
3. *Does every colour come from the list, and does every state have a sign
   other than colour?* Yes for the first: the unit tests fail on a name no
   look defines. For the second, every use of the right, wrong and take-care
   colours was gone through: each now has a shape or words beside it (the
   list above; coloured labels all carry words). Notes already played are
   told from notes to come by their place before the pointer.

**Checked that the tests can fail**

Twenty-two faults were put in one at a time, and each was caught by the test
named for it: the mark on a black key drawn in the wrong colour; the
design's own, fainter quiet text put back; a tick removed; the dashed box
removed; a typeface fetched from another site; a faked bold allowed; a
colour of the dark sibling set too dark; the starting look changed; the old
quick copy left behind; the old choice read after all; the typefaces left
out of the files kept for use without a connection; the cross on a key
removed; the pointer not drawn; the verdict always a tick; the look not put
on before the app starts; the old address forgotten; the address bar left
on the old address; a package left off the list; the line for visitors
shown to everyone; the request to search engines removed; a wrong note
drawn round. A licence taken off the allowed list stops the build itself.

**Not proven here**

- Whether the look pleases is a matter of taste. Contrast is measured;
  colour-blind viewing was not simulated.
- The typefaces were drawn by Chromium on Linux only. How Windows, Android
  or Safari smooth them was not seen.
- Two signs are checked only by reading the stylesheet, because no test run
  produces them: the ring for a note far from the click, and the mark on a
  black key (no exercise that comes with the app marks a black key yet).
  The cross over a wrong note in the printed notes is drawn by code that no
  screen calls yet.
- The steps in the README for making one's own copy were written from
  GitHub's documentation. They were not run in a second account.
- Asking search engines to leave the page out does not remove a page they
  have already listed, and not every crawler honours the request.

## Reprise inside Obsidian (23 December 2026)

The same app as a plugin for Obsidian, opened by an icon in the strip on the
left, with the practice record kept as ordinary files in the vault. The web
page goes on as before and is built from the same code.

**Run**

| Check | Result |
| --- | --- |
| Type check | clean |
| Unit tests | 346 of 346 pass (32 new) |
| Browser tests of the web page | 56 of 56 pass (1 new) |
| Tests inside the real Obsidian 1.15.1, with the built plugin in a new vault | 18 of 18 pass (all new) |
| The same 18 in two older versions, 1.7.7 and 1.9.14 | 18 of 18 pass in each |

**What the tests inside Obsidian do**

They start the real program with an empty vault, press "Trust author and
enable plugins" as an owner would, and then click and type.

1. The icon is there, and until it is clicked none of the app has run: the
   engine itself is asked how many of the plugin's functions have been
   called (11 before the click, more than a thousand after), and there is no
   database, no folder and no typeface. The icon opens a tab, leaves a note
   that is open where it is, and brings the same tab back when it is clicked
   again.
2. A whole first session with a deliberate miss. Obsidian's own back and
   forward then lead through the app's screens.
3. Keys: with a drill open, words are typed into a note beside it, keys are
   pressed in the same note opened for reading, in the command palette and in
   Obsidian's settings. None counts as an answer and every letter reaches the
   note. The same key pressed in the app does count.
4. Styles: the computed styles of four parts of Obsidian are the same before
   and after the app opens. Then a deliberately loud theme is switched on
   (red, 40 pixel type, margins and rounded corners on everything) and the
   computed styles of four parts of the app stay the same.
5. The looks, their typefaces, and the chosen look on the next opening.
6. A window of its own: the app is drawn there, answers that window's keys
   and not the first one's, and taps made exactly on the beat are marked as
   on the beat although that window's clock began at another moment.
7. A tab moved into a window of its own while a drill is open goes on there.
8. A second tab says where the app is and can take it over.
9. The pretend microphone (261.63 Hz read as C4 within 10 cents), the
   pretend cable, and two bars played in time with the click.
10. Every screen and every link, with nothing wider than the tab, and the
    licences of everything that is built in.
11. Obsidian's phone layout: nothing wider than the screen, and the end of
    every screen clear of the bar that floats over the bottom.
12. An engine too old for the app is named as the reason, with what to do.
13. The record: in the vault a moment after practice; back from there after
    Obsidian's storage is emptied, before the first screen is drawn; saved
    also when Obsidian is closed straight after an answer; kept through the
    plugin being switched off, replaced and switched on; joined with what
    another device wrote; put aside, not deleted, by "erase" and "replace";
    a backup saved into the vault, and one from the web page merged in.

**What it costs** (`e2e-obsidian/measure.ts`, on the computer the tests ran on)

| | middle | from | to |
| --- | --- | --- | --- |
| Obsidian ready, plugin off (8 starts) | 525 ms | 482 | 695 |
| Obsidian ready, plugin on (8 starts) | 553 ms | 486 | 611 |
| The plugin's share, by Obsidian's own stopwatch | 32 ms | 24 | 93 |
| Icon clicked to first screen, first time (4) | 139 ms | 119 | 145 |
| Later in the same sitting (4) | 29 ms | 22 | 33 |
| First time, processor made six times slower (4) | 759 ms | 663 | 826 |

**Faults the new tests found**

- Moving an open tab into a window of its own broke the app at the next
  answer: parts drawn inside a closed-off box went on belonging to the first
  window. They now belong to none.
- Obsidian hands its first window a copy of every key pressed in its other
  windows, so a letter typed into the search box of its settings would have
  answered an open drill. Copies are now ignored.
- A try was written into the record when the learner pressed Next. Whoever
  closed the app while reading a miss had not made that try. It is now
  written as soon as its result is shown, on the web page too. The older test
  of rhythm tapping had the old behaviour written into it (five runs made,
  four in the log) and now expects all five.

**The three standing questions**

1. *Where does what it stores live, and how does it come back?* In the
   folder `Reprise` in the vault, with a working copy in Obsidian's storage
   under a name that carries the vault's own id, because all vaults on a
   computer share one storage. Tests 13 empty that storage and get everything
   back. Where the app opens (tab or window) is kept in the plugin's own
   settings file.
2. *How does the learner's own material get in, and get corrected?* Nothing
   new here. That is a later piece of work.
3. *Does every colour come from the list, and does every state have a sign
   other than colour?* The app uses the same stylesheet as before. New is the
   gold of the icon in the strip, a deeper one on a light strip; the icon's
   shape says what it is without it.

**Checked that the tests can fail**

Forty-six faults were put in one at a time, in copies of the code. Each was
caught by the test meant for it, for instance: the app run as Obsidian
starts; a new tab at every click; keys answered while another pane is in use;
taps timed by the wrong window's clock; the theme's type let in; a drill put
back at start-up; the record erased without being put aside; a damaged backup
moving the record; an emptied app greeting its owner as new; sound left
running after the plugin is switched off; another plugin's folder accepted by
the build. Two were not caught at first. One led to the second fault in the
list above, and the other showed that a piece of code was not needed, because
Obsidian already does that work, and it was removed.

**Not proven here**

- No real cable has been connected. Obsidian grants the permission for it
  without asking, and the pretend keyboard replaces everything after that.
- Everything ran on Linux. Windows, macOS and Android were not tried; the
  phone layout is Obsidian's own imitation of one, on a computer.
- "Another device" was imitated by changing the file from outside. No real
  sync program was involved.
- The figures above are one computer's. Obsidian shows anyone their own.

## The lessons, each taken apart from the ground up (23 December 2026)

The 28 "Why it works" lessons were short notes with one question each. They
are written afresh. A lesson now argues in four to six steps that rest on each
other, asks for a guess before the steps worth guessing at, has something to
hear or move where it matters, asks the learner to say it back in their own
words, and has three to five questions, of which each review asks another one:
133 steps, 44 demonstrations and 110 questions in all.

**Run**

| Check | Result |
| --- | --- |
| Type check | clean |
| Unit tests | all 403 pass |
| Browser tests of the web page | all 67 pass |
| Tests inside the real Obsidian (1.7.7, 1.9.14 and 1.15.1) | all 19 pass in each |

**What the new tests do**

1. *Shape* (`tests/lessons.test.ts`). Every lesson has its steps, its argument
   in short, its points to say back and at least three questions; every wrong
   answer of a question that has them carries the thought behind it; a lesson
   only builds on lessons that come before it; every demonstration and every
   place in the app that a text names exists.
2. *Numbers.* Every number a lesson quotes is worked out again in the test and
   then looked for in the text, so changing one without the other fails: the
   702 cents of a true fifth, why 12 is better than any number of steps up to
   28, frets, beats, swing, delays, the chance behind a sum of 2, and the days
   between reviews, which are asked of the app's own scheduler.
3. *Parts.* A session has room for a part of a lesson. No part is longer than
   110 seconds of reading, the parts add up to the whole, a lesson that was
   begun is finished before another is started, reviews are never interrupted
   by one, and its question is asked only at its end.
4. *Questions.* Never the one that was asked last; a miss comes back before a
   question not asked yet; answers change places from one asking to the next
   unless they have an order of their own, as numbers do. Over all lessons the
   right answer stands in each place about equally often.
5. *The small instruments behind the demonstrations* (`tests/analysis.test.ts`):
   the split by frequency against the slow way of doing it, the starts of
   notes in sounds made for the purpose, the key of four tunes in every
   transposition, the fitted verdict against one worked out by hand.
6. *Reading* (`e2e/lessons.spec.ts`). A browser reads all 28 lessons to the
   end. In each demonstration it moves every slider from end to end, presses
   every button, looks for figures without a proper number in them and for
   parts that spill out of their box, and listens at the speakers until it
   hears something. Then it says the lesson back, compares, answers, and finds
   all of it in the record. Further tests leave a lesson in the middle and go
   on with it, read on and stop inside a session, and check that starting one
   demonstration stops the one before.
7. *Width.* All 28 lessons, whole, at 360 pixels in both families of looks and
   at 1280 pixels.
8. *In Obsidian.* A lesson is read in the tab: each step comes to the top and
   has the focus, letters typed into the text box are not taken for piano
   keys, and what was written is in the vault.

**Faults found on the way**

- The lesson on spacing gave the days of the reviews (1, 3, 7, 14, 27, 49) as
  the waits between them and spoke of three months. The waits are 1, 2, 4, 7,
  13 and 22 days, seven weeks in all.
- The demonstration of finding starts missed the second, softer note. The
  height a peak has to reach was fixed; it now depends on what surrounds the
  peak. After that a quieter copy of the same sound still lost a start, so the
  sound is now measured against its own loudest moment.
- The demonstration of guessing by coin toss drew new songs at every move of
  its slider, so that its first view could show a lucky 85 percent. The songs
  now stay the same and only the number of facts about them changes.
- Steps just read folded themselves away while the next one was being read.
- While a question was open, a link beside it still showed the whole lesson.
- Letters of the computer's keyboard were printed on the piano keys (A on C, S
  on D), which a beginner reads as names of notes. They are off unless they are
  switched on in the settings, and never shown where the task is to find a key.
- A lesson that went wrong twice was looked into by asking about that same
  lesson.
- One unit test failed on Windows, on the ends of lines in a file. The
  repository now says how lines end, and the test no longer minds.

**The three standing questions**

1. *Where does what it stores live, and how does it come back?* In the same
   record as everything else, as two kinds of entry: how far a lesson was read,
   step by step, and what the learner said about it, with how many points they
   found in it. The tries at its questions also say which question it was. An
   older record opens unchanged: lessons opened before count as not read.
2. *How does the learner's own material get in, and get corrected?* Their own
   explanation is kept as written and shown beside the lesson the next time.
   Saying it again replaces it on the screen; the older ones stay in the
   record.
3. *Does every colour come from the list, and does every state have a sign
   other than colour?* Yes. In figures the marks of a second note are dashed as
   well as differently coloured, places where two notes meet have a ring and
   places where they rub a jagged line, a step that has been read has a filled
   dot, and the answers have the tick and the cross they had.

**Checked that the tests can fail**

Thirty-four faults were put in one at a time, in copies of the code.
Twenty-eight were caught at once. Five more needed a better test, among them a
silent demonstration: the first version of the listening test took the end of
one sound for the beginning of the next. The last one, a part of a lesson
treated like a finished drill, shows only after 25 minutes in one sitting, when
the app would suggest stopping after something that was never answered.

**Not proven here**

- Whether the lessons teach. The numbers are checked and the sources are
  named in each lesson, but nobody has yet learned from them.
- The reading times are an estimate (180 words a minute, and time for guesses
  and demonstrations), not measured on a reader.

## Settings, the record's folder, and light and dark (24 December 2026)

The settings page is new: forty-two settings in groups, each with a sentence
that says what it does, sliders that also take a typed number, an example that
moves with the setting, and a default of the learner's own. In Obsidian the
learner chooses the folder their record is kept in. The app is light or dark as
Obsidian, or the device, is, with a look of the learner's choice for each. The
outline of buttons is a step stronger while nothing points at them.

**Run**

| Check | Result |
| --- | --- |
| Type check | clean |
| Unit tests | all 457 pass |
| Browser tests of the web page | all 91 pass |
| Tests inside the real Obsidian (1.7.7, 1.9.14 and 1.15.1) | all 27 pass in each |

**What the new tests do**

1. *Every setting does what it says.* Two lists, one of checks without a page
   (`tests/settings.test.ts`, 20 settings) and one of checks in the browser
   (`e2e/settings.spec.ts`, 22), have to name every setting between them, or the
   code does not compile. Each check compares the app with the setting at two
   values, at the place where it matters: loudness, the click, the voice of the
   notes and the tuning are measured at the speakers, sizes on the page, the
   rest in what a session is made of, when things come back and how a run is
   judged.
2. *The page itself.* A slider shows what it would do while it is moved and
   keeps it when it is let go; typed numbers are brought into range; a group's
   ready-made choices; the default of the learner's own, saved, gone back to and
   undone; every control has a name and room for a finger, and nothing runs off
   a screen of 360 pixels in either family of looks; settings that make no sense
   are put right when the app opens.
3. *Moving the record* (`tests/move.test.ts`, and in Obsidian
   `e2e-obsidian/folder.spec.ts`). Everything arrives and nothing stays behind;
   the learner's own files in both folders are left alone; two records become
   one; when the new folder cannot be written to, or Obsidian cannot note the
   change, the record stays where it was and the page says so; a file that is
   not whole in the new folder is not taken out of the old one.
4. *Following the folder.* Renamed and moved in Obsidian's list of files, with
   the app open and before it is opened; moved by another program, with Obsidian
   running and closed; moved on another device and brought over by a sync
   program; a device that had not heard of the change and went on saving in the
   old folder. An older copy lying about is not taken for the record.
5. *Light and dark.* In Obsidian the first picture drawn already has the right
   look, and the app changes with Obsidian in a tab and in a window of its own,
   until one of the two is chosen for always.

**Faults found on the way**

- Opening the app's page in Obsidian's own settings would have made Obsidian
  stand still for good. An entry in those settings has a method called `then`,
  so the promise it was handed back through took it for another promise and
  waited for it for ever.
- Obsidian says nothing when a plugin's settings file cannot be written. The
  app reads the file again, and stops the move if the new folder is not in it.
  A settings file seen half written no longer counts as an empty one.
- A key that was missed again and again came round for the whole session: each
  miss asked for the same look underneath. It now happens once, and after that
  the key is left for another day.
- Two new passages in one session never came about, whatever the number said.
  With "no new notes", the second half of a pair that had been begun still came
  in; with lessons switched off, a lesson still did after two misses.
- Stopping a tune half way set the loudness back to full.
- "A clap counts as a tap" opened the microphone on the Time page and not in a
  drill, and two parts of the app asking for it at the same moment could have
  opened it twice.
- At the largest size of text, numbers ran off a narrow screen.
- The machine that publishes the app has wider letters than the one these tests
  were written on, and there a switch was cut off at the edge of a narrow phone.
  The test now sets wide letters itself, and a new one looks at a page of every
  kind on a screen of 360 pixels. It found more: the table on a song's page was
  cut off at any size of text, and with large letters so were the metronome, the
  table of measured delays and the drills with a staff. Tables with many columns
  now turn into blocks where there is no room for them.

**The three standing questions**

1. *Where does what it stores live, and how does it come back?* Settings are
   two entries in the record: the learner's, which travels with it, and one for
   each device. A record from an earlier version keeps every choice made in it.
   Which folder of the vault holds the record is in the plugin's own settings
   file, with the folders it was in before; if that file is lost, the app finds
   the record by looking for it.
2. *How does the learner's own material get in, and get corrected?* Numbers are
   typed or dragged. Every row can be put back to where it was, and the whole
   page to the learner's own default or to the original.
3. *Does every colour come from the list, and does every state have a sign
   other than colour?* Yes. The choice that is on has a filled mark, a setting
   kept for this device only has a small picture of one, and a folder that
   cannot be used is described in words.

**Checked that the tests can fail**

Twenty-seven faults were put in one at a time, in copies of the code. Six were
not noticed at first: files compared by length only, a file of the learner's own
beside the backups, an old copy of the record with a newer date, a half-written
settings file, and two settings with a second place that uses them. The tests
for these were sharpened, and all twenty-seven are caught.

**Not proven here**

- Moving a folder on Windows or on a phone, or with a sync program at work:
  the files were changed by the test in the way such a program would.

## The first page, light and dark in one press, and the drills on a phone (24 December 2026)

The first page is a board now: one card for each part of the app that has
something to say today, and three of the cards open as a sheet over it. Every
page has the same head, with a button at its right end that changes between
light and dark. The arrow on Start is drawn in the colour of the word beside it,
and is larger. In the timed drills and the note-by-note ones, what is pressed
stays at the bottom of a small screen and the notes come up above it.

**Run**

| Check | Result |
| --- | --- |
| Type check | clean |
| Unit tests | all 495 pass, in each of four time zones |
| Browser tests of the web page | all 103 pass |
| Tests inside the real Obsidian (1.7.7, 1.9.14 and 1.15.1) | all 27 pass in each |

**What the new tests do**

1. *The numbers on the board* (`e2e/board.spec.ts`, `tests/progress.test.ts`).
   A practice log of two weeks is written by hand, and what each card should say
   about it is worked out on paper first: 20 days remembered, one session of
   three this week and one full week before it, the song's one part of five and
   its freshness of four fifths, three things due, and how many things wait how
   long. The length of a bar is measured on the screen as well.
2. *The way through it.* Every card is pressed near its corner, not on its
   title. A sheet is closed by its button, by Escape, by the back button and by
   a press beside it; each time the board is where it was left, with the focus on
   the card the sheet came out of, and while a sheet is open nothing under it can
   be reached. In Obsidian the same goes for Obsidian's own back button.
3. *What Today promises.* The parts of the session are named before it starts,
   and what is named first is what then comes first.
4. *A new learner's board* shows the button that starts the first session
   without scrolling, on a phone of 360 by 640 and in a window of 1280 by 640,
   and looking around writes nothing into the record.
5. *Light and dark* (`e2e/look.spec.ts`). The button is found on fifteen pages,
   wide and narrow, at the right edge and with room for a finger. It changes the
   page at once, the choice is there after a reload, and once it brings the app
   back to what is around it the app follows that again. In Obsidian it changes
   the app and leaves Obsidian as it is.
6. *The arrow* is measured in a picture of the button, in the light and in the
   dark look: more than 7 to 1 against the button and at least 24 pixels wide.
   Before, it was 2.4 to 1 in the dark one.
7. *On a phone* (`e2e/phone.spec.ts`; two sizes, and the smaller one with the
   largest letters too). Each drill opens at its beginning with its button on the
   screen. While a beat runs, the page is watched frame by frame: the keys do not
   move by a pixel, the lights beside them do not shift, and the note to play is
   never out of sight for longer than a line takes to scroll. In Obsidian the
   same is above the bar that floats over the bottom of a phone.
8. *Days* (`tests/days.test.ts`). When something comes back is worked out for six
   time zones, for practice early and late in the day, and across the nights in
   which the clocks change. All unit tests now run in four time zones and the
   browser tests in one whose clocks change.

**Faults found on the way**

- *A review could come a day too late.* Due times were compared by the hour. In
  the night the clocks went forward a day has twenty-three hours, and a wait of
  twenty-one days came out as twenty-two. Someone who practised at ten in the
  morning after an evening session was told that nothing was due until the
  evening. Waits are now counted in days. The machines that build the app keep a
  clock that never changes, so no test there could have seen it; it was found
  when the tests were run on a computer whose clock does.
- *An answer given in the very moment Obsidian is closed* was missing from the
  vault, once, on a busy computer. The app was told of a result only after it had
  been drawn, and on leaving it did not wait for an answer that was still on its
  way into the device's own storage. Both are put right, and the test now
  arranges the worst case instead of hoping to meet it.
- On the smallest phone with the largest letters the keys shifted by the width of
  a finger as the beat began. What stood above them took four lines; it is one
  now.
- A page could open a little way down when the page before it had still been
  scrolling.
- On the machine that builds the app the beat lights moved sideways by a hair
  when "Count-in" became "Play": its letters are wider, and the room kept for the
  word was a guess. The word now stands in a box as wide as the longest of its
  words, whatever the letters. One of the three phones in the tests has wide
  letters since then.
- A failed save was reported at the foot of the first page. It is now said before
  anything else. (The first way of doing this lost the sentence that says why a
  record was refused; the test for that noticed.)

**The three standing questions**

1. *Where does what it stores live, and how does it come back?* The board stores
   nothing: it is worked out from the practice log each time. Whether the app is
   light, dark or follows is one more setting of the device, in the record like
   the others. An earlier version kept it with the learner's own settings; it is
   read from there and nothing is lost.
2. *How does the learner's own material get in, and get corrected?* Nothing new
   can be brought in yet. The Songs card leads to the page where that will be.
3. *Does every colour come from the list, and does every state have a sign other
   than colour?* Yes. The cards' colours are named values, measured in all seven
   looks like the rest. A day with a session has a tick and one with loose
   practice a dot, every bar has its number in words, and the button shows a sun
   or a moon.

**Checked that the tests can fail**

Forty faults were put in one at a time, in copies of the code. Six were not
noticed at first. Two of them made no difference, because what they changed was
not needed; those lines are gone. The tests for the other four were sharpened,
and all are caught.

**Not proven here**

- A real phone: its size, touch and bars are imitated, and so is the way
  Obsidian looks on one.

## Settings where Obsidian keeps them, colours of one's own, and two ways back (24 December 2026)

The app's page in Obsidian's settings now holds all of the settings and not a
button that leads to them, and inside the app a gear stands in the corner of
every page. Seventeen of a look's colours can be changed one at a time, on top
of the look. Every page has a house that leads straight to the first page and an
arrow that goes one step back. The cards on the first page say nothing any more
about how they open: pressing them is enough.

**Run**

| Check | Result |
| --- | --- |
| Type check | clean |
| Unit tests | all 569 pass, in each of four time zones |
| Browser tests of the web page | all 123 pass |
| Tests inside the real Obsidian (1.7.7, 1.9.14 and 1.15.1) | all 35 pass in each |

**What the new tests do**

1. *All of the settings, in Obsidian's own* (`e2e-obsidian/settings.spec.ts`).
   The list of settings the code goes by is compared with what stands on that
   page, group by group, and the links on it are counted. There are four: one to
   another group of the same page, and three to pages of the app that are not
   settings. A setting changed there changes the open app at once and the other
   way round, while Obsidian keeps its own colours. The same is done before the
   app was ever opened, with the folder of the record chosen there first. Every
   field is reached with the keyboard alone, letters typed into a field do not
   play notes, and Escape leaves. A sound started there ends when the page is
   left. The window is closed with its cross, and the plugin switched off and on
   while it is open.
2. *Colours* (`tests/colours.test.ts`, `e2e/colours.spec.ts`). The colours are
   worked out by rules, and the rules are held against the seven looks as they
   stand in the stylesheet: with nothing changed, nothing may differ. A colour is
   picked, typed as a code and copied with the pipette. Then colours nobody
   planned for are put on, and the words on the pages themselves are measured in
   the browser: whatever the app calls readable has to be so. Where it is not,
   the page says what is hard to read and where, and the shade it offers has to
   be the nearest one that works. The colours belong to one look, by day or by
   night, are there before the app itself has started, and travel with the
   record.
3. *The pipette* is used with a mouse the whole screen can feel. It is a small
   window of the browser's own and does not listen to the clicks other tests are
   made of. In all three versions of Obsidian the colour that was clicked is the
   colour that arrives, and Escape puts the pipette away without closing the
   settings.
4. *Ways back* (`tests/host.test.ts`, `e2e/ways.spec.ts`,
   `e2e-obsidian/ways.spec.ts`). A long walk through the app is walked back one
   step at a time, over pages that were visited twice too, and each page is where
   it was left. Home is one press from everywhere. In Obsidian the arrows of the
   tab and the arrow of the app are used in turn and stay in step, and a tab that
   Obsidian puts back after a restart still knows the way.
5. *On small phones* (`e2e/phone.spec.ts`, `e2e/look.spec.ts`). The buttons at the
   top of a page keep to one row, each large enough for a finger, whatever the
   page before is called. No page runs off the side of a screen 320 pixels wide
   with the largest letters.

**Faults found on the way**

- *One step back could skip a page.* A page visited a second time was looked up
  at its first place on the way, and everything after that was forgotten.
- *"Try it in Time" in Obsidian's settings opened the first page* when the app
  had been open before: it was ready before Obsidian had said which page was
  asked for.
- *The Tab key did not reach the settings* in older versions of Obsidian.
- *After a restart a tab could come back at an older page.* A new page in the
  same tab is no change of tabs for Obsidian, and it was written down only when
  something else happened soon after. Only one of several runs showed it. The
  test now waits until nothing else can help.
- *One test was hastier than any hand.* It followed a link and typed an address
  into the address bar before the page behind the link had been heard of, so the
  way back did not know that page. GitHub's machine showed it, twice in a row.
  The test now looks at the page first, as a person would.
- On a phone of 360 pixels with the largest letters the buttons at the top took
  two rows and pushed the keys off the screen. On one of 320 pixels three pages
  were wider than the screen.
- Switched off and on again quickly, the plugin could have taken away the
  typefaces of its new self along with those of the old one.

**The three standing questions**

1. *Where does what it stores live, and how does it come back?* Colours are one
   more setting, in the record like the others. Only what differs from the look
   is kept, under the look's name. Names a newer version may have added are left
   alone. The way back is not part of the record: it belongs to the tab, and goes
   when the tab is closed.
2. *How does the learner's own material get in, and get corrected?* Nothing new
   can be brought in yet.
3. *Does every colour come from the list, and does every state have a sign other
   than colour?* Every colour that can be changed is a named value of the list
   and is measured again with each change. A colour that has been changed is
   marked by a button that gives it back, and one that is hard to read by a
   sentence.

**Checked that the tests can fail**

Fifty-two faults were put in one at a time, in copies of the code. The tests for
those that went unnoticed at first were sharpened. Two made no difference: one of
those lines is gone, and the other, which leaves the Escape key to Obsidian while
something is typed in its settings, stays as a precaution. All others are caught.

**Not proven here**

- The pipette on Windows, or across two screens. Here it was used on Linux with
  one.


## Adding songs (24 December 2026)

One page asks "Which song?" and looks through a list of 3,616 free pieces that
comes with the app. It fetches the notes of the first that fit, shows and plays
them, and adds one with a press. Songs also come in from a file, in four formats,
and from paper by pressing the keys and tapping the shapes of the notes. Every
song can be corrected in an editor, and what was learned of the bars that stay
the same stays learned.

**Run**

| Check | Result |
| --- | --- |
| Type check | clean |
| Unit tests | all 856 pass, in each of four time zones |
| Browser tests of the web page | all 157 pass |
| Tests inside the real Obsidian (1.7.7, 1.9.14 and 1.15.1) | all 40 pass in each |

**Measured on music that others have written down**

The files of the libraries are not in this repository. They were read here once
more with the code as it is now.

| What was read | Result |
| --- | --- |
| All 1,964 MusicXML files of OpenScore Lieder and OpenEWLD, written as the app keeps a song and read again | every note is there, where it was and as long as it was |
| The 1,352 MuseScore files among them | the same |
| Those 1,352 beside their MusicXML twins | 1,335 are alike in all of their 1.3 million notes. In 16 MuseScore's own export is wrong, and one has a tremolo that is read in two ways |
| The 1,964 beside what another program (music21) makes of them | 1,721 alike. Every difference that was looked into is one that program makes |
| 60 of them as MIDI, exactly in time | 100.0 % of 29,008 notes begin where they should, 95.5 % are written as long as in print, 2,542 of 2,548 bar lines stand right |
| The same as a hand plays them, each note up to 2 % of a beat off | 99.5 % and 93.9 % |
| The same with 4 % | 97.1 % and 90.3 % |
| 784 pieces as MIDI without their key | the right number of sharps or flats in 90.3 % |
| 327,667 notes that MIDI gives as keys without names | 98.4 % get the name they have in print. Of the 38,209 that are not in the key 86.1 % do |
| 105 pieces of Mutopia, made into MIDI by LilyPond as that library does (110 files) | not one of 50,046 notes is lost on the way in |
| 2,788 pages, taken from all 1,964, drawn in the browser 330 and 760 pixels wide | all are drawn, and each of their 196,465 notes stands under the mark the editor would put on it |

A MIDI file knows neither where its bars begin nor, often, its key. So some are
guesses, the app says that they are, and the page has a button for each of the two
ways a bar line can be moved.

**What the new tests do**

1. *Reading* (`tests/files.test.ts`, `tests/midi.test.ts`,
   `tests/songfile.test.ts`). Nearly four hundred made-up pages with everything a
   page can have go into MusicXML and MuseScore files and out again, two hundred
   simpler ones into MIDI, and must be the same. Then what
   programs in the wild do: an instrument that is written higher than it sounds,
   lengths that are rounded, runs of eleven in the time of eight, a staff that
   counts twelve eighths beside four quarters, voices that are mixed, files that
   are broken off, damaged zips. A file that holds no notes is refused in a
   sentence that says what to do instead.
2. *Writing down and drawing* (`tests/sheet.test.ts`, `tests/spell.test.ts`,
   `tests/lines.test.ts`). A page that is written and read a second time is the
   same text to the letter. Lengths are cut where print cuts them.
3. *Changing* (`tests/edit.test.ts`, `tests/pen.test.ts`). Sixty sessions of forty
   changes each, in any order, leave every note that was not touched where it was
   and every bar as long as it was, and all of it can be taken back step by step.
4. *What stays learned* (`tests/changed.test.ts`, `e2e/paper.spec.ts`). A tune is
   learned, changed, and looked at again. A bar that was not touched keeps its
   history even when bars before it come and go. A changed part starts fresh, and
   its history is back when the old notes are.
5. *From paper* (`e2e/paper.spec.ts`, `e2e/phone.spec.ts`). Eight bars are
   copied by a hand that knows nothing but what stands on the screen: which key is
   lit, which picture is which, how full the bar is. It takes 52 presses for 25
   notes and rests, on a computer and on a phone. On four sizes of phone the
   staff, the shapes and the keys share the screen, none of them moves while
   something is pressed, and the staff follows the pen. A page that was left in the
   middle is there again: after the app was closed, and on a phone as soon as
   another app comes to the front.
6. *Finding* (`tests/pieces.test.ts`, `tests/libraries.test.ts`,
   `e2e/songs.spec.ts`). Words are found in any order, without their accents and
   with a slip of the finger in them. What the sites answer is made up, in the form
   their own pages describe. The tests count what is asked of whom: nothing before
   "Search" is pressed but the notes of the first three. A site that refuses, that
   keeps silent, or that has lost a piece is named, with what can be done instead.
7. *Inside Obsidian* (`e2e-obsidian/songs.spec.ts`). A small server on the test
   machine plays the part of all other sites. None of its answers allows a web page
   to read them, as is the case with some of the real ones, and the plugin reads
   them all the same. Links open in the browser and not in the tab, a dropped file
   leaves the vault alone, and in the note beside the editor the computer's keys
   type letters as ever.

**Faults found on the way**

- *A dropped connection in the middle of a page.* What was written in the last
  second and a half was lost when the app was closed, or when a phone put it away.
  It is kept at that moment now.
- *On small phones the notes were hidden behind the keys,* and on narrow ones a
  row of buttons ran off the side. Notes, shapes and keys now share the screen.
- *The staff stayed behind* when writing went on to the next line.
- *A rest inside a triplet moved the note after it* when the rest was as long as a
  bar and not printed. Two of 1,964 pieces have one.
- *The names of the instruments in ABC files were not read,* so the learner was
  asked to choose between "Part 1" and "Part 2". Two staves that a brace holds
  together were taken for two players, and a change in one song could draw a brace
  around staves that have none in print.
- *Chords for a folk tune were offered with the wrong one first.* A tune in D that
  has no sharps was offered the chords of A minor in their usual order.
- *Letters typed quickly were lost* where chords and words are put in, and so were
  the first ones typed in the very moment a page or a box appears. Of a chord the
  wrong note could be picked.
- *"Undo" on the keyboard went on working behind the last step,* where nobody could
  see what it undid.
- *A long page did not always go to the notes by itself* when the part above them
  was closed. The staff stays at the top while the page moves, and the app measured
  it where it was held instead of where it belongs.
- *One page of 2,788 could not be drawn.* It has a triplet that begins with a rest
  of more than a whole note, which is too much for the program that draws. Such a
  rest is written as several shorter ones now.
- *Obsidian took three seconds longer to close* once the app had been opened, in
  every version of the plugin so far. It waits that long as soon as a plugin asks
  it to wait at all, however little there is to save. Now the plugin asks only while
  something is still to be saved.
- *Everything in OpenEWLD is said to be free. It is not.* To be free in most
  of the world a song has to be older than 1931, and everyone who wrote it has to
  have died in 1955 or before. That is certain for 161 of 502, and only those are
  in the list. The reasons are in `scripts/libraries.mjs`.

**The three standing questions**

1. *Where does what it stores live, and how does it come back?* A song is part of
   the record: its text, where it came from, on what terms, and the text as it was
   first understood. A page that is not finished is kept in the same place. Songs
   that are taken out are laid aside and can be put back. The file itself is not
   kept, only what was read from it.
2. *How does the learner's own material get in, and get corrected?* That is what
   all of this is about: by name, from paper or from a file, and every note, sign,
   letter, word and bar line can be changed afterwards.
3. *Does every colour come from the list, and does every state have a sign other
   than colour?* The new pages take their colours from the list, and the tests that
   measure them now visit these pages too, in every look. The note that is being
   changed has a frame and a handle, a bar that does not add up is named in words,
   and the pen has the shape of a pen's mark.

**Checked that the tests can fail**

Small faults were put at random places of the code that reads, writes, draws and
changes music: a "less than" for a "not more than", a one left out, a number that is
one too high. Of 391 such faults 265 were noticed at once. Of the others, those that
somebody could have seen or heard got tests of their own. The 91 that had slipped
through in the last two of three rounds were then put in once more: 57 are noticed
now, and the other 34 move the threshold of a guess by a hair or change nothing.

Fifty more were thought up, 37 for the pages and 13 for the plugin. Of the first
thirty, 16 went unnoticed. The tests were sharpened until each fault that can change
anything was caught. Three of the slips above came to light this way.

**Not proven here**

- Which of the libraries let a web page read their files. The machine the tests run
  on reaches none of them. Each run on GitHub now asks them once and prints the
  answers.
- The MIDI files Mutopia has on its shelves. Here they were made anew from the same
  sources with a later version of the same program.
- Files from MuseScore 4 itself. Those of the library are from versions 2 and 3, and
  what version 4 does differently was written in by hand.

## Version 1, slice 4: singing (24 December 2026)

The app hears a voice through the microphone and draws how high it is while it
sounds. It finds the notes that are easy for a voice and moves every tune to lie
there. A few bars of a song are sung over the picture of their notes, each note is
marked, and one sentence says what lies behind the slips. Six exercises train what
singing is made of. The first recording of every part is kept beside the latest.

The plan's test for this slice: sing the first four bars and read your pitch line.

**Run**

| Check | Result |
| --- | --- |
| Type check | clean |
| Unit tests | all 1,017 pass, in each of four time zones |
| Browser tests of the web page | all 182 pass |
| Tests inside the real Obsidian (1.7.7, 1.9.14 and 1.15.1) | all 42 pass in each |

**Measured on a made-up singer**

The singer is a buzz with the strong and weak places of "ah", "ee" or "oo" in it,
breath noise, a pitch that wanders by itself, and slides from note to note. No
recording of anybody was used. So these numbers say how well the app does on a voice
of this kind, and not how well it does on yours. The tunes were made by chance, 8 to
15 notes each, at 70 to 120 beats a minute, and what every note was sung at is known.

| What was looked at | Result |
| --- | --- |
| 15,134 notes sung within a quarter of a semitone of the right height | 99.3 % are marked right |
| 2,412 notes sung nine tenths of a semitone to three semitones off | all are marked, not one passes for right |
| 645 notes left out | all are marked as not heard |
| How far the height the app names is from the true one | 4 cents in the middle case, under 16 for 95 of 100 notes (a semitone has 100) |
| 508 tunes sung in another key, two to five semitones away | recognised as the same tune in another key in 499, and never where it was not so, in 1,078 others |
| When a note began, after a breath | 5 ms too early in the middle case, 98 of 100 within 21 ms |
| When a note began that hangs on the one before, with a slide of 90 ms | 4 ms after the middle of the slide in the middle case, 98 of 100 within 40 ms |

Where a note of the same height follows without a breath, nothing in the sound shows
where it begins. The app then says nothing about its time.

**What the new tests do**

1. *Hearing* (`tests/voice.test.ts`). The voice is heard through breath, on three
   vowels, at two sampling rates, and over the hum of a fridge that begins before it
   or later. Hiss, rumble and silence are not taken for a voice. A creak at the end
   of a note does not make it an octave lower.
2. *Judging a passage* (`tests/sung.test.ts`, `tests/findings.test.ts`). Notes are
   sung too low, too high, too late, with slides, sinking, shaking, cut off or not at
   all, and all of a tune in another key. The marks and the sentence have to name
   what was done, the thing that explains most first, and never more than three.
3. *The exercises* (`tests/exercise.test.ts`, `tests/singing.test.ts`). For each of
   the six: what a good try is, each way it can go wrong and what is said about it,
   and when it is over.
4. *Where a tune lies* (`tests/fit.test.ts`, `tests/transpose.test.ts`). For every
   voice wide enough a place is found inside it. Whole octaves come first, since the
   notes keep their names. A moved page is the same music to the last sign.
5. *In the browser* (`e2e/voice.spec.ts`). The made-up singer stands in a pretend
   room: what the app plays reaches the microphone, softly or loudly, at once or
   late. The whole way is walked: allow the microphone, find the range, sing four
   bars, read the line, sing again. Then all that goes wrong: the microphone is
   refused or runs late, nobody sings, a tune sounds from the speakers while the app
   listens, a run is stopped in the middle. On a small phone the notes, the line and
   the button are in view together.
6. *Inside Obsidian* (`e2e-obsidian/voice.spec.ts`). The same way once more, and the
   recording is a file in the vault, which is still there when Obsidian's own storage
   has been emptied.

**Faults found on the way**

- *Stopping a tune silenced the app* until the moment the tune would have ended, and
  the microphone heard nothing for as long. Every version so far had this.
- *A note after a breath was given to the one before it* when the voice slid into it,
  and one that began more than half a beat late took the end of the one before with
  it.
- *Three notes with gaps between them got no answer at all,* a note found and let go
  too soon was explained wrongly, and a jump sung down instead of up was called too
  short.
- *Going past a note and coming back to it* was hardly counted in the exercise that
  practises just that.
- *Clearing one's throat before three joined notes* spoiled the try.
- *"All of it lay low" was said* when only the high notes did.
- *A deleted recording stayed on the page,* and after one had been deleted the
  question "for good?" stood open for the other.
- *"Skip singing" was forgotten* when the app was closed. It holds for two hours now,
  as it says.
- *With every other kind of practice switched off* singing could be left as the only
  one before anything had been sung, and sessions would have been empty.
- *"Choose another folder" did nothing* when it was clicked in the moment the record
  was being saved. This is older than the singing. It showed itself in 6 of 52 runs
  on a busy machine, and in none of 52 since it was mended.
- *On small phones with large letters* the picture was out of view while singing, a
  long word stuck out of its button, and "Skip singing" pushed another button off the
  screen.

**The three standing questions**

1. *Where does what it stores live, and how does it come back?* The range, the key a
   tune was moved to and every try are part of the record. The recordings are kept
   beside it, as files, wherever the record is kept in a folder, and come back with
   it. Nothing sung leaves the device.
2. *How does the learner's own material get in, and get corrected?* Every song in the
   app can be sung, those added by the learner included, with its words where it has
   some. The key can be moved by semitones, the range can be measured again, and
   recordings can be deleted or switched off.
3. *Does every colour come from the list, and does every state have a sign other than
   colour?* All colours do. A note on it has a tick, one too low or too high an arrow
   on that side, one not heard a ring and a broken frame.

**Checked that the tests can fail**

670 small faults were put at random places of the part that hears and judges. What
slipped through and had a meaning got tests of its own, 44 of them, and showed two of
the faults above. 87 more were thought up for the exercises and the pages, and each
was tried in a real browser. 48 were noticed at once. For the other 39 the exercises
were taken apart so that they can be tested without a browser, 55 tests were written,
and 16 in the browser are new or sharper. Put in once more, all are noticed but two:
one takes away a fade of a few hundredths of a second, the other changes nothing.

**Not proven here**

- A real voice. Real voices are rougher than the made-up one, and some will be read
  worse than these numbers say.
- A real microphone in a real room, and headphones. The pretend room has a delay and
  an echo of the app's own sound, and nothing else.
- Whether the exercises make anybody sing better. They follow what the lessons give
  the sources for, and only months of singing can show it.

## Version 1, slice 5: gaps and why (24 December 2026)

When something keeps going wrong the app looks for the reason: first for what the
wrong answers have in common, and where they have nothing in common, by asking about
what the thing rests on. It says what is missing and why it thinks so, shows it, lets
it be tried, and comes back to it until it has held on two later days. "What I know"
is a map of everything there is to learn, filled as high as the app is sure. Every
song is a mountain on it, with a flag at the top for playing all of it without
stopping. The waits between reviews begin to follow how fast this one learner forgets.

The plan's test for this slice: play one note wrong on purpose and watch it find the
pattern.

**Run**

| Check | Result |
| --- | --- |
| Type check | clean |
| Unit tests | all 1,266 pass, in each of four time zones |
| Browser tests of the web page | all 201 pass |
| Tests inside the real Obsidian (1.7.7, 1.9.14 and 1.15.1) | all 44 pass in each (in 1.7.7 one of them failed at first, and rightly so: see the sung line below) |

**Measured on made-up learners**

Eleven things that can be wrong were tried on sixty learners each: one key taken for
another, every key one to the right, the bass clef read as if it were the treble, and
so on. Each played the app's own sessions, one day after another.

| What was looked at | Result |
| --- | --- |
| 660 planted gaps | every one was found and named rightly, on average after 1.0 to 1.8 days and 0 to 1.9 questions, depending on the kind |
| Whether the gap was closed again, once the learner had understood it | in all 60 of each kind, within twelve days of practice |
| Learners with nothing missing who slip in 3 of 100 answers | 1 session in 49 named something that was not there |
| The same with 5 slips in 100 | 1 in 16 |
| The same with 10 slips in 100 | 1 in 4, mostly a passage that "needs more playing" |

How well the waits fit themselves, on learners who forget at a speed that is known:

| After 1,200 answers | What the app works out (middle case, and from lowest to highest of 15) |
| --- | --- |
| forgets 1.9 times as fast as most | 1.13 (0.86 to 1.41) times as fast |
| forgets like most | 0.95 (0.73 to 1.31) |
| forgets half as fast | 0.80 (0.70 to 0.95) |

So it goes the right way and stays careful, because nearly every answer is right
whatever the speed, and there is little to go by. Over 240 days a fast forgetter
remembered 86.9 instead of 84.6 of 100 things when they came back, for 9 more reviews
in 100. A slow one remembered nearly as much (93.7 instead of 94.3) with 14 fewer.

**What the new tests do**

1. *What wrong answers have in common* (`tests/patterns.test.ts`). For each of the 32
   rules: answers that follow it, answers that nearly do, and answers in which it is
   mixed with slips. Slips alone must not make a pattern.
2. *Asking underneath* (`tests/search.test.ts`, `tests/sitting.test.ts`). Whole
   sessions are played by learners who have one thing wrong. What is asked, what is
   said, what is tried afterwards and what is left for another day is compared line by
   line. No card may come twice running, and a session ends on something that goes well.
3. *The words* (`tests/gaps.test.ts`). For every kind of mistake the card says only
   what was seen: the numbers in it are counted again from the answers.
4. *The map* (`tests/map.test.ts`, `tests/known.test.ts`). Every skill has one place,
   no two lie on top of each other, each lies above what it rests on, and the arrow
   keys reach all of them.
5. *A whole song* (`tests/through.test.ts`). What counts as a stop is tried in every
   tune of the app: stops of all lengths in all places, long notes and rests that are
   none, wrong notes that must not count as one.
6. *The waits* (`tests/pace.test.ts`, `tests/learning.test.ts`). Learners with known
   speeds, few answers, many slips, all right, all wrong.
7. *In the browser* (`e2e/gaps.spec.ts`, `e2e/skills.spec.ts`). The plan's test: D is
   pressed as E throughout. The first miss gets a remark, the second a question about
   reading the note, and then the card says that the reading is right and where D lies,
   with both keys marked. It is tried at once, stands on the map as missing, is asked
   on the next two days, and is closed. Three notes of the bass clef named as in the
   treble are one mistake, shown with both clefs side by side. A passage in which only
   one bar goes wrong gets that bar by itself. A song is played through with two notes
   wrong and the flag goes up, once. A bar left out keeps it down.
8. *Inside Obsidian* (`e2e-obsidian/gaps.spec.ts`). The plan's test in a tab, with the
   gap written into the vault, and a whole song over the pretend cable, with the flag
   still up after a restart.

**Faults found on the way**

- *A song with flats was taught with the wrong notes on the page.* Its cards asked for
  A sharp where the song has B flat, drew it so, and wait mode and the picture of a run
  named keys the same way. The key to press was right, the place on the staff was not.
  Every version so far had this.
- *Wait mode, the picture of a run, the preview of a song and the singing page* called
  every black key by its sharp, in songs with flats too.
- *An old slip that fitted a rule by chance* hid that rule for days, because everything
  that was right since then spoke against it.
- *"That is enough for today" was said up to four times in one session.* Now what rests
  on the missing thing is left out as well, new notes of that kind included.
- *The same card came twice running* when what stood between the two had been left out.
- *The whole song without stopping stood last in line* behind every part to be sung, so
  a session would have offered it weeks late.
- *The map said that a skill had to wait* where the sessions would already have begun it.
- *In Obsidian no field of the map could be opened,* neither by the mouse nor by the
  keyboard. A link inside a drawing calls itself by a small letter, and the plugin
  looked for a big one. The web page was never affected, so only the test inside
  Obsidian could find it.
- *A sung line that began an octave too low stayed there until the next breath.* What
  repeats after one vibration repeats after two as well, and the line kept to where it
  was. So the highest note of a voice could be taken for one an octave lower when
  something else was still sounding as the note began. It came to light in one of the
  tests inside Obsidian, which failed on a busy computer. Repeated with the computer kept
  busy on purpose it failed 9 times in 16. Now the line leaves after a third of a second,
  and the same 16 pass. What is judged after singing was right before, since it is worked
  out with the whole line in view.
- *A song that had not been begun could not be opened on the map.* The mountain on its
  own page led to "There is nothing of that name on the map".
- *A note that is read did not say what rests on it,* which is the same note on the keys.
- *Closing a field led to the field before it,* though the button said "Close".
- *A field in which the last try had gone wrong said only "known".*
- *The first key pressed in a sheet could be lost* when it was pressed within the same
  moment that the sheet opened.
- *Misses from before a gap had closed could bring it up again,* so the app said that
  something was missing which had just been shown to be there.
- *Of all the wrong keys pressed for one note of a passage only the most frequent was
  kept,* and it stood for the others too. A card could have counted more of one mistake
  than there were.
- *"Nothing is missing here" was followed by the day on which it had been missing,* once
  long ago.

**The three standing questions**

1. *Where does what it stores live, and how does it come back?* Each try keeps which
   notes went wrong and what was played for them. A gap that was found is an entry of
   its own. Both are part of the record, and so come back with it. The map, the flags,
   the gaps that have closed and the learner's own waits are not stored: they are worked
   out from the record each time. Tries from earlier versions count as before.
2. *How does the learner's own material get in, and get corrected?* Songs the learner
   has added get a mountain, a way up and a flag like the others. When a note of a song
   is changed the flag comes down, since that song has not been played yet. When only a
   name or a chord letter is changed it stays. Any miss can be looked into by hand, and
   whoever does not want the waits fitted can switch that off.
3. *Does every colour come from the list, and does every state have a sign other than
   colour?* All colours do. On the map a field is filled from the bottom up, one that is
   missing has an exclamation mark, one that is due a round arrow. Right and wrong tries
   are a dot and a cross. The map can be read as a list.

**Checked that the tests can fail**

148 faults were thought up and put in one at a time: 77 in the part that looks for
the reason, 61 on the pages, each of those in a real browser, and 10 in what was
mended afterwards. 122 were noticed at once. For the others about 25 tests are new or
sharper, and put in once more all of them are noticed. 481 small faults more were put
at random places of the same parts. 356 were noticed at once. Many of the other 125
change nothing: the breadth of a drawing, a guess at how many seconds something takes,
a limit moved by one. The rest got tests of their own, about 40, and showed three of
the faults above. What still slips through has been looked at one by one. None of it
changes what the app asks, says or keeps.

**Not proven here**

- Whether real people make these mistakes in the way the made-up ones do. The rules come
  from what is known of reading and of keyboards, not from a count of real errors.
- Whether an explanation closes a gap for good. The made-up learners understood it at
  once, which is what a made-up learner does.
- The fitted waits on a real memory. It takes a hundred answers on later days before
  they begin to move, which is some weeks of practice.
- Guitar notes have no rules of their own yet.

## The taste lab: what a record sounds like, and what the liked ones share (24 December 2026)

The Listening lab can now listen along while a record plays. It takes out the crackle
and counts how fast the beat goes, how many notes begin in a second, how bright the
sound is, how far it goes from soft to loud, whether the notes between two beats are
swung, and which key it is most likely in: once for the first fifteen seconds and once
for the whole song. It can do that for a whole side by itself, or from a sound file. The
taste lab sets the liked songs beside the others in each of these things, holds every
difference against luck, and tries whether a small model can foretell a verdict on a
record it has not seen. The year in which a song came out can be asked of MusicBrainz.

What the plan asks for here: the likes follow the record far more than the singer, so a
finding must not be one odd record in disguise; the lazy guess "always liked" stands
beside every score; and fifteen seconds are tried against the whole song.

**Run**

| Check | Result |
| --- | --- |
| Type check | clean |
| Unit tests | all 1,355 pass, in each of four time zones |
| Browser tests of the web page | all 216 pass |
| Tests inside the real Obsidian (1.7.7, 1.9.14 and 1.15.1) | all 45 pass in each |

**Measured on made-up records**

480 records were thrown together from dice: tempo, key, drums, chords, a voice or none,
the hiss and the crackle of an old pressing, half of them through a room and a small
microphone. Everything about each of them is known. The app heard fifteen seconds.

| What was looked at | Result |
| --- | --- |
| Tempo | right in 376 of 480; counted at half or double the speed in 90; wrong in 14 |
| How exact the tempo is, where it is right | off by 0.01 beats in a hundred in the middle case, by 0.2 at worst |
| Key | right in 371 of 480; one step beside it in 104; wrong in 5 |
| Key, where the app says that it is sure (335 records) | right in 303 |
| Key, where it says "perhaps" (145 records) | right in 68 |
| Beginnings a second, set against the truth | goes with it closely (correlation 0.83), 4 in 100 too few in the middle case |
| Swung or straight | named in 246, right in 227 of them; where the tempo was right as well, in 168 of 171 |
| Crackle | counted 3.97 beginnings a second with it, 3.20 with it taken out, where 2.93 were true |
| Time it takes | about one second for a minute of sound |

**Measured on made-up listeners**

Shelves of 42 to 96 songs on 3 to 40 records, where songs of one record resemble each
other as they do on real ones, and somebody whose taste is known.

| What was looked at | Result |
| --- | --- |
| Somebody who throws a coin: how often one thing taken alone is called unusual at the level of 5 in 100 | 0 to 8 times in 100, also where whole records are liked or not |
| The same with a test that takes every song for a witness of its own | up to 65 times in 100. This is why the app does not do it so |
| Somebody with a real taste for one thing | found in 65 to 100 of 100, depending on the shelf |
| 450 coin-throwers: how often the model claims to beat the lazy guess | never. "It leans the right way" in 7 to 9 of 100 |
| Somebody who judges by the record alone, with single songs hidden from the model | the model puts 65 of 100 pairs in the right order, and has only recognised the record |
| The same, with whole records hidden | 47 of 100, which is what a coin does |

**What the new tests do**

1. *The ear* (`tests/sound.test.ts`). Records of which all is known; the same record
   louder, softer, in other pieces, at other rates, with crackle, with the rumble of a
   turntable; a metronome from 45 to 160; two tones whose balance point is known; noise
   and silence, of which nothing may be claimed.
2. *One song after another on a side* (`tests/side.test.ts`, `tests/tape.test.ts`). Six
   songs through hiss, crackle, slow endings, a pause in the middle of a song, a
   microphone that gives nothing when it is quiet, and the wrong number of songs.
3. *Luck, the comparison and the model* (`tests/taste.test.ts`). Against numbers that
   can be worked out by hand (the lady who tasted tea, coins, six cards), and against
   the made-up listeners.
4. *In the browser* (`e2e/listening.spec.ts`, `e2e/taste.spec.ts`). A side of three songs
   is heard, cut and measured. One song is judged with the app listening along, and none
   of its numbers can be seen before the verdict. A song is heard in real time through
   the air of a pretend room. A sound file is measured. Findings wait until the unheard
   songs of a list are judged. The years are asked for one at a time, never more than one
   question a second, with the title and the singer and nothing else.
5. *Inside Obsidian* (`e2e-obsidian/listening.spec.ts`). The verdict and the numbers lie
   in the vault. The sound does not, not even when its owner has asked for it to be kept.
6. *The lessons* (`tests/lessons.test.ts`). "What fifteen seconds can tell" and "How luck
   makes a pattern": every number in their words is worked out again.

**Faults found on the way**

- *With some microphones the app's clock ran slow,* by three seconds in twenty minutes.
  A second was cut into a hundred slices of a whole number of samples, and 44,100 cannot
  be. On a long side the songs would have been cut in the wrong places. It came to light
  when a made-up piece for a lesson at 96 beats a minute was counted as 96.2.
- *A slow metronome was counted twice as fast.* Where every other return of the beat is
  missing altogether, what was found is half of a beat, and is now passed over.
- *The rumble of a turntable counted as loudness,* so a record would have seemed more
  even than it is. Loudness is now added up from what lies above the rumble.
- *Songs of one record were taken for independent witnesses* in the first version of the
  comparison. With whole records liked or not it called two thirds of all findings
  unusual where there was nothing to find.
- *The song's page stood too close together:* questions touched the buttons above them.
- *In a test, not in the app:* the pretend record player started the record late on a busy
  machine, and the app heard the wait as silence at the beginning of the side. The player
  now holds the needle until the record is ready.
- *On GitHub's slower computer one test ran out of time.* It measures four whole songs in
  one go, and with four time zones tested at once it needed more than its 20 seconds.
  Nothing was published until it had been cut into four, and the four runs that share a
  computer may now take longer over each test.
- *MusicBrainz turned the check away* that asks every site once with each build, because
  the script did not say who was asking. It gives the name of the app now. Obsidian and
  every browser say who they are by themselves; for Obsidian a test makes sure of it.

**The three standing questions**

1. *Where does what it stores live, and how does it come back?* The measurements are part
   of each listening, and the years are entries of their own, so both are in the record
   and come back with it. The sound of an opening is kept only for somebody who asks for
   it, on that device alone: in no backup, in no folder, and gone with one press. What the
   taste lab finds is not stored. It is worked out each time from the verdicts.
2. *How does the learner's own material get in, and get corrected?* Songs come from a
   list or are typed in, with the name of their record. A song can be heard again, and
   the later measurement counts. The first verdict stands.
3. *Does every colour come from the list, and does every state have a sign other than
   colour?* All colours do. A liked song is a dot and one not liked a cross. What a
   finding is worth stands beside it as a word. Every picture can be read as a list.

**Checked that the tests can fail**

About 350 small faults were put at random places of the new code, one at a time. Most
were noticed at once. The others were looked at one by one: many change nothing, such as
a limit moved by one. For the rest about 20 tests are new or sharper, and the faults put
in once more are noticed now. Writing them brought two of the faults above to light.

**Not proven here**

- A real record. Everything above was heard from made-up ones, which are simpler than
  music: nobody drags the beat, and the chords come from one key.
- A real microphone in a real room, and how far a laptop's own noise reduction gets in
  the way.
- What MusicBrainz answers. The questions follow its documentation, and no test may ask
  the real site. Whether it lets a web page read its answer is asked with every build.
- Whether anybody's taste lies in these six things at all. The page says so when it finds
  nothing.


## Ear games (25 December 2026)

Eleven kinds of question for the ear: which note is higher, a step or a jump, how far
apart two notes are, major or minor, where a tune is at home, three or four in a bar, the
beat of music nobody has heard before, slower or faster than 100, straight or swung, which
sound is brighter, and where more is going on. Every sound is made on the spot, so the app
knows the right answer and does not have to measure it. The same questions can be asked
about one's own records. Nobody knows the answer there, so the app sets beside it what it
measured and marks nothing.

What the plan asks for here: generated sound, "which the app can mark with certainty", and
one's own record, "where the app compares the answer with its own measurement and says how
sure it is".

**Run**

| Check | Result |
| --- | --- |
| Type check | clean |
| Unit tests | all 1,438 pass, in each of four time zones |
| Browser tests of the web page | all 242 pass |
| Tests inside the real Obsidian (1.7.7, 1.9.14 and 1.15.1) | all 46 pass in each |

**What the new tests do**

1. *Whether a question can be answered at all* (`tests/ear-games.test.ts`). Sixty questions
   for every answer at every level of every game. The test never reads the answer from the
   game: it works it out from the notes, the way an ear would, and the two have to agree.
   So the higher note is the one with more vibrations, a jump leaves out a note of the
   scale, the beats of a waltz come back every third time, and the busier stretch has more
   beginnings. Nothing may be too loud, too low, too high or too long.
2. *Whether a round means anything.* Four thousand rounds played by somebody who guesses:
   between two answers they get through one in nine, as the sum says it should be. No answer
   comes four times running, and none comes more often than the others.
3. *Tunes that stop before their end.* Four hundred of them. The key finder of the Listening
   lab hears no more than their notes and names the key they were made in. (A tune for which
   it does not is thrown away when it is made, so this holds for every one that is played.)
   Each one stops on a note that lies next to home.
4. *In the browser* (`e2e/ear.spec.ts`). The test puts an ear between the page and the
   sound machine of the browser, hears every note, and plays from that alone. It wins every
   game, misses a question on purpose, and hears that what settles the miss is what it says
   it is. It taps along at the right speed, half of it, twice of it and a wrong one, goes on
   by itself when the music stops, claps, sings the home note into a pretend room, finds it
   through a pretend cable, answers with the keys only, holds a key down, answers too early,
   and leaves in the middle.
5. *One's own records* (`tests/ear-own.test.ts`, `e2e/ear.spec.ts`). A shelf of twelve
   measured songs. What is asked, what stands beside the answer, how sure the app says it
   is, and that none of it counts as a skill that was won or lost.
6. *In a session.* A lost round comes back before the end. The session asks for no more than
   music does. Where nobody can listen, the ear games are left out for two hours, and
   nothing is held against anybody.
7. *Sessions where something is switched off* (`tests/areas.test.ts`, `e2e/phone.spec.ts`).
   There are 126 ways of switching kinds of practice off that leave something to practise.
   Each of them has a first session. In 35 of them a made-up learner practises for three
   weeks, and a day is empty only where everything is known and rested.
8. *Inside Obsidian* (`e2e-obsidian/ear.spec.ts`). A round by mouse, one by keys, and the
   level is still there after Obsidian has been closed and opened again.

**Faults found on the way**

- *"Calm or busy" had questions that nobody could answer.* A stretch with few notes could
  have a silence in it that was longer than the pause between the two stretches, so an ear
  could not tell where the second one began. The browser test found it, because it had only
  its ears. The pause is now always clearly the longest silence.
- *"Three to two" was not three to two.* The second level of "Straight or swung" was said to
  be swung three to two and was 1.6 to 1. It is what it says now.
- *Claps could not count while music plays.* The app does not listen for claps while it
  makes a sound itself, since it could take its own notes for them. So whoever had asked for
  claps to count would have clapped along and been told that nobody had tapped. The page now
  says that claps do not count there, and at the level where the music stops they do.
- *Without songs or without keys, sessions ran empty after a few days.* Everything new
  waited for the first song to be learned: the ear games, further rhythms, and the notes of
  the next song. On a phone, where songs and keys may well be switched off, that day never
  came. The settings promise that a session can be made of whatever is left on, so it can
  now. The fault is older than the ear games. It came to light because a browser test about
  switching things off no longer fitted.
- *"Nothing is due" where something was only left out.* Whoever had said that they could not
  listen just then was told that everything was done. The page now says what is left out and
  until when, and has a button to bring it back.
- *Two notes of a tune at once.* At one level of "Tap the beat" a note that came early could
  fall on another one. The tune is a single voice now.
- *One's own songs were listed by their place on the shelf,* not with the one heard last
  first, as they were meant to be.
- *Twelve answers did not fit on a small phone.* They stand closer together now.

**The three standing questions**

1. *Where does what it stores live, and how does it come back?* A round is a try like any
   other, with its level, in the practice record. An answer about one's own record is an
   entry of its own in the same record. The kept openings stay on the one device. What the
   record shows about each game is worked out from the record each time.
2. *How does the learner's own material get in, and get corrected?* Through the Listening
   lab. A song that is heard again is asked about by its latest measurement, and the speed
   is always the learner's own taps.
3. *Does every colour come from the list, and does every state have a sign other than
   colour?* All colours do. A right answer has a tick and a missed one a cross, each on its
   bead as well as on its button. How far a game has been taken stands beside its marks in
   words.

**Checked that the tests can fail**

About 500 small faults were put into the new code and into the planning of sessions, one at
a time, most of them at random places and 58 thought up. Many of those that slipped through
change nothing that can be heard or seen. For the others there are new or sharper tests now,
and writing them brought three of the faults above to light. The planner of sessions was
tested less sharply than it should have been: that what is nearest to being forgotten comes
back first had no test of its own.

**Not proven here**

- Real ears. The steps from level to level were chosen by reasoning, and nobody has played
  them yet. A level may turn out too easy or too hard.
- Real loudspeakers. The brighter of two sounds differs from the darker one only in its high
  notes, and a small speaker takes some of them away from both.
- Real records, as in the Listening lab: how often the app is right was counted on made-up
  ones.
- A real microphone for claps and for the home note, and a real cable.

## Rap flow (25 December 2026)

A verse as rhythm. Its syllables are tapped along with a record that plays on another
device, or over the app's own drums, and written down on sixteen slots a bar. There they can
be put right, marked, given words, heard, and tapped back.

What the plan asks for here: "You tap each syllable as DOOM raps it, and the app snaps your
taps onto a grid of 16 slots per bar, so the flow appears as rhythm notation."

**Run**

| Check | Result |
| --- | --- |
| Type check | clean |
| Unit tests | all 1,500 pass, in each of four time zones |
| Browser tests of the web page | all 256 pass |
| Tests inside the real Obsidian (1.7.7, 1.9.14 and 1.15.1) | all 48 pass in each |

**What the new tests do**

1. *Hands made of numbers tap a verse* (`tests/flow.test.ts`). They are uneven, they drag for
   a while and catch up again, they are late on syllables, they leave a beat out and hit a
   key twice. What the app writes down has to be the verse that was tapped. It also has to
   know how well it knows: the beat lies where it says in nineteen cases of twenty, and a
   flow that it calls sure is right.
2. *A take, tap by tap* (`tests/flow-take.test.ts`). The beat first and then the syllables,
   an upbeat before the bar line, a slip long before the verse, another record put on, a
   verse without an end chosen, and four more beats where the first ones were too few.
3. *What the page says and plays* (`tests/flow-page.test.ts`, `tests/flow-drums.test.ts`).
   Every sentence about a flow is checked against flows made for it. The notes are read back
   by the reader that songs go through and have to be the slots again. The drums strike where
   they should, are as long as four beats, and are never too loud.
4. *In the browser* (`e2e/flow.spec.ts`). Taps at exact moments, by keys, by pads and through
   a pretend cable. Over the drums the test sets a delay of more than a whole slot and expects
   the same verse; along with a record it expects that the same delay changes nothing. The
   test's ear hears every tone and every bar of drums, at three speeds, in parts, and where
   the hand put them. A flow is tapped back well, badly, faster, and again.
5. *On phones.* The pads do not move while they are tapped, the words fit their slots, and
   the buttons for a syllable never lie over it, down to a screen 320 points wide with
   letters at 140 per cent.
6. *Inside Obsidian* (`e2e-obsidian/flow.spec.ts`). In a tab, in a narrow tab, and in a window
   of its own, which has another clock. The flow lies in the vault, is there after a restart,
   and is gone from the vault when it is deleted.

**How often it is right**

Sixty takes for each kind of hand. Of the flows that the app calls sure, 97 to 100 of 100
syllables are on their slots once eight beats were tapped. Where it asks for the beat again it
is 95 to 100 afterwards.

**Faults found on the way**

- *The beats of a pause were miscounted.* Eight taps before a long verse do not say exactly
  how many beats go by until the taps after it. The app rounded, and with a hand that
  dragged up to a quarter of the syllables came out wrong. It now tries every count that is
  possible, and the syllables decide.
- *The beat was asked for once more after nearly every take.* Now only where it matters.
- *"Sure" looked at one kind of doubt only,* that all of it may lie a slot too early or too
  late. A slightly different speed can fit as well, and is weighed now too.
- *With more than 26 different bars two of them were taken for the same rhythm.* The bars were
  given letters, and the alphabet ran out.
- *Fast keys lost their place in the grid.* An arrow key pressed right after another key could
  find that the next slot had not been given the focus yet.
- *On a phone the pads moved under the finger* as soon as there was more to read above them.
  They stay where they are, and each is as wide as the screen, for two thumbs.
- *A narrow layout that Obsidian would have ignored.* Its condition was written in a measure
  that the build for Obsidian translates, and a translated condition never holds. A test looks
  for that now.
- *The page for tapping back showed no notes,* because its drawing had been given no width.

**The three standing questions**

1. *Where does what it stores live, and how does it come back?* Each flow is a document of its
   own in the practice record, with the taps it was made from. It goes wherever the record
   goes: into the folder, into a backup, and to other devices.
2. *How does the learner's own material get in, and get corrected?* By tapping. Every slot can
   be changed by hand, every change can be undone, and the taps can be read anew in another
   way. The words are typed by the learner; the app brings none but those of its example.
3. *Does every colour come from the list, and does every state have a sign other than
   colour?* All colours do. A slot with a syllable is filled and has its word or a dot in it,
   a stress is a bar over it, a rhyme is a letter, the slot that is picked has a frame, and
   the one that sounds grows.

**Checked that the tests can fail**

About 330 small faults were put into the new code, one at a time, most of them at random
places and 33 thought up. Many of those that slipped through only move a limit by a hair or
change nothing at all. For the others there are new or sharper tests now.

**Not proven here**

- Real hands. The hands of these tests were made after what is known about tapping: how
  uneven it is, and that it runs late. How well anyone can tap the syllables of a fast verse
  is another question, and slowing the record down may be the answer to it.
- Real records. The app expects a steady beat. A record that speeds up or slows down will
  drift off its slots.
- How the drums and the tones sound from real loudspeakers.

## Chord patterns, and writing a score in (25 December 2026)

Two things that belong to getting songs into the app and understanding them. Chords are
counted from the home note, so that songs in different keys can be laid side by side. And a
page of music can be typed as text with the notes drawn while one types, or played in note
by note.

What the plan asks for here: "a text editor with live preview for ABC, and step entry (play
or click each note, choose its length)", and Hooktheory for "why songs work; find songs that
share a chord progression", built so that it works without an account of that site.

**Run**

| Check | Result |
| --- | --- |
| Type check | clean |
| Unit tests | all 1,549 pass, in each of four time zones |
| Browser tests of the web page | all 273 pass |
| Tests inside the real Obsidian (1.7.7, 1.9.14 and 1.15.1) | all 49 pass in each |

**What the new tests do**

1. *Chords as numbers* (`tests/chords.test.ts`). Every chord there can be, in thirty keys: its
   number is read back, its notes are spelled as a songbook would, and the way home from it
   is worked out a second time in another manner. The numbers that Hooktheory uses are held
   against the seven old scales they come from.
2. *Where a song is at home.* Songs are moved to other keys and the signs at the beginning
   are taken away. The numbers have to stay the same. For the list of free pieces the
   numbers are worked out by the app's own reader, so that a song says the same before and
   after it has been added.
3. *What the pages say* (`tests/chord-pages.test.ts`). Every sentence about a chord, the
   addresses that lead to a pattern, and the questions to Hooktheory: one at a time, never
   more than it allows, and a new sign-in when its hour is over.
4. *In the browser* (`e2e/chords.spec.ts`). A pattern is put together, and the test's ear
   hears every chord of it, in one key and moved to another. Everything the page counts is
   counted again by the test. Hooktheory is a made-up site that knows one password; after
   that the test looks through everything the browser has kept for the password and the
   pass, and finds neither.
5. *Text that is typed* (`tests/typed.test.ts`, `e2e/paper.spec.ts`). The drawing keeps up
   with the typing, the mark is at the note the cursor is at, what is wrong is said and
   leads to its place, and nothing moves under the hands.
6. *A whole page played in* (`e2e/paper.spec.ts`). Eight bars with a flat, repeated notes, a
   leap, a rest and dotted notes. Once through a pretend cable, each key still down when the
   next one is struck. Once through the microphone of a pretend room in which the speakers
   are on. Both times what is saved at the end is what was on the paper, note for note.
7. *Inside Obsidian* (`e2e-obsidian/chords.spec.ts`). Obsidian asks Hooktheory for the
   plugin. Afterwards every file of the vault and of Obsidian's own folder is searched for
   the password and the pass.

**Faults found on the way**

- *A note was written down before the microphone was sure of it.* A key that is struck hard
  sounds an octave too high for the first tenth of a second. The editor wrote that down as a
  note of its own. It waits now until a note has been held, as the drills do.
- *Chords crept up the keyboard and jumped back.* Each was put into the shape nearest to the
  one before, and at the upper end there was no near one left. Now the whole row is looked at
  first, and the way with the least travel is taken, in every key.
- *A second and a third key pressed quickly were lost.* The page was built anew for every
  chord that was added, and the button lost its focus with it. The page stays now.
- *The old drawing stayed when a page had been emptied* by a step back.
- *Bar lines moved the mark.* The library that reads the text counts the space behind a bar
  line to the note that follows it.
- *On the narrowest phones with large letters* three rows ran over the side.

**The three standing questions**

1. *Where does what it stores live, and how does it come back?* A pattern is stored nowhere.
   It is part of the address, so a bookmark or a link brings it back. A page that is written
   is kept as it goes, as before, and a song that is saved is a document of the practice
   record. The name and the password for Hooktheory are kept nowhere, and its pass only until
   the app is closed.
2. *How does the learner's own material get in, and get corrected?* That is what half of this
   is for: by playing, by clicking, or by typing. Chord letters that are put over a song make
   it one of the songs that are counted.
3. *Does every colour come from the list, and does every state have a sign other than
   colour?* All colours do. The chord that is looked at has a frame, the one that sounds is
   larger as well, and a remark about the text is a sentence.

**Checked that the tests can fail**

282 small faults were put into the new code, one at a time: 201 at random places and 81
thought up, most of these in the pages themselves. About one in five slipped through at
first. Some of those change nothing that anybody could notice. For the others there are new
or sharper tests now.

**Not proven here**

- What Hooktheory really answers. This was built from its published guide, and no test may
  ask the real site for its songs. The report that runs with every new version asks it one
  thing only: whether a web page may ask it at all. The link to a pattern's own page there
  follows an address that its members use, not the guide.
- A real keyboard at the cable and a real one before a real microphone.
- The counts stand on 159 old songs, 148 of them in major. They say what those songs do.

## Songs as long as real ones, and beats that rappers would know (25 December 2026)

Two complaints were behind this. The examples in the app are short, and nobody had shown that
songs of six minutes and more work in it. And what the rap flow lab played under a verse was
not a rap beat. Both were right.

So everything that handles a song was measured with songs of 6, 10 and 15 minutes: the pages,
playing, note by note, in time, cold, sung, the editor, a flow of a whole song, a sound file, the
record in the browser and in the vault. What was too slow or stopped too soon was built anew. And
the beats were made again, from published patterns and recorded drums.

**Run**

| Check | Result |
| --- | --- |
| Type check | clean |
| Unit tests | all 1,666 pass, in each of four time zones |
| Browser tests of the web page | all 297 pass |
| Tests inside the real Obsidian (1.7.7, 1.9.14 and 1.15.1) | all 50 pass in each |

**What was measured**

Chromium on a computer with four cores. The songs were thrown together by a die: verses,
choruses that come back, two hands, up to 450 bars and 1,353 notes in the tune.

| | 1 minute | 6 minutes | 10 minutes | 15 minutes |
| --- | --- | --- | --- | --- |
| The song's page opens in | 116 ms | 185 ms | 173 ms | 254 ms |
| All of its bars are drawn in | 10 ms | 204 ms | 222 ms | 372 ms |
| First page | 177 ms | 193 ms | 207 ms | 239 ms |
| The editor opens in | 68 ms | 82 ms | 101 ms | 116 ms |
| Note by note, in time, sung | 73, 46, 17 ms | 60, 27, 10 ms | 62, 29, 10 ms | 72, 39, 11 ms |
| All of it in one go | 36 ms | 126 ms | 122 ms | 168 ms |
| Six seconds of music take | 6.00 s | 6.01 s | 6.01 s | 6.01 s |
| The same before this version | 6.00 s | 5.35 s | 1.47 s | 0.68 s |

- *Played in real time*, through a pretend cable: six minutes, 540 notes, 533 right and exactly
  the 7 wrong that were played wrong. Ten minutes, 905 notes, 895 right and exactly the 10 that
  were played wrong. 99.9 of 100 pictures came within 16.8 ms, the longest took 217 ms, at the
  very end. The memory in use stayed between 13 and 25 MB.
- *Played cold*, to the last note: a key is answered in 9 to 10 ms in the six-minute song and in
  11 to 21 ms in the one of fifteen minutes.
- *Sung:* the longest part of a six-minute song, 12 bars and 35 notes in 34 seconds. Every mark
  was right, and the one low and the one missing note were found. Two recordings of each of its
  71 parts take 12.7 MB.
- *A sound file* of 6, 10, 15 and 25 minutes is measured in 8.7, 15.0, 21.9 and 35.9 seconds,
  two at a time. The tempo was 118.0 each time, as it should be.
- *Inside Obsidian*, with ten songs of six minutes, all parts sung twice (1,420 recordings) and a
  record of 20,000 answers: each page opens in 10 to 100 ms, and an answer is in the vault 0.8 to
  1.0 s after it was given. The first opening on a new computer took 8.1 s and takes 3.9 s now.
- *Learners made up for the test* who forget as people do had learned a song of 540 notes after
  88 days with five minutes a day, after 82 with ten, and after 41 with two sessions of fifteen.
- *Where a long song is cut:* 13 kinds of made-up songs, 60 of each. In 10 kinds every section was
  found in all 60, in the other three in 58 to 59. Of songs whose parts were thrown together
  without any plan 46 of 60 came out right, and 95 of 100 beginnings. 1,222 real pieces from two
  free libraries: 730 short ones are taught exactly as before. In the long ones there are 47,504
  small pieces to learn instead of 55,520, and no exercise has more than 64 notes, where one had
  1,624 before.
- *A whole song in the flow lab.* 576 made-up flows of 8 to 64 bars for each kind of hand:

| The hand scatters on beats and on syllables by | Called certain | Of them wrong | Lowest share of syllables in place |
| --- | --- | --- | --- |
| 14 and 20 ms | 552 | 0 | 99.8 % |
| 20 and 28 ms, the usual | 518 | 0 | 98.1 % |
| 30 and 36 ms | 354 | 0 | 94.2 % |
| 38 and 45 ms | 132 | 2 | 54.4 % |

  Six minutes, 135 bars: 99.8 of 100 syllables are in place, where the old way had 67.5. Six and
  a half minutes were also tapped in real time: 1,135 taps, and all 939 syllables on their slots.
- *Songs that change their speed.* From one verse to the next, with the beat tapped anew in the
  break: 340 songs, 319 called certain, 1 of them wrong. The music stands still for a moment and
  goes on as before: 344 songs, 282 called certain, 12 wrong. In the middle of a verse: 312 songs,
  in 309 the app names a place to listen, in 261 of these within four bars of the change. In 3 it
  says nothing, and is wrong.
- *The beats.* All five are equally loud, between −15.8 and −16.0 LUFS. Their patterns were held
  against 450 performances by drummers; how loud and how late strokes come was taken from 34
  hip-hop performances among them.

**What the new tests do**

1. *The form of a song* (`tests/form.test.ts`, `tests/sections.test.ts`). Songs whose form is known,
   because a die threw them together, have to come apart again where they were joined. What was
   learned before stays learned.
2. *A song of six minutes in the browser* (`e2e/long-song.spec.ts`). It is added, looked at, learned
   from the chorus on, sung and played cold to the last note, all as a learner would.
3. *Whole songs in the flow lab* (`tests/flow-long.test.ts`, `e2e/flow-long.spec.ts`). Made-up hands
   over music that wanders, stops and changes its speed. A flow may be wrong, but it must not be
   wrong and called certain.
4. *The beats* (`tests/beats.test.ts`, `e2e/beats.spec.ts`). Every stroke is found in the sound at
   the place where it is written, the bass plays the notes that are written, and the app's own ear
   finds the tempo. In the browser the test's ear hears what is left out and what comes back.
5. *Inside Obsidian* (`e2e-obsidian/long.spec.ts`). Long songs, a long flow and sixty recordings out
   of a vault that already holds them.

**Faults found on the way**

- *Long songs fell behind.* Every note of a song was handed to the sound card at once. With 6
  minutes it began to stumble, and with 15 it needed nine times as long as the music. Now it gets
  the next two seconds.
- *The drums were not rap beats.* The bare pattern was close to one. But three thin tones stood for
  the drums, every stroke was as loud as the next, nothing came late, and there was no bass.
- *A flow of a whole song drifted off its slots,* because one straight line cannot follow a band
  for six minutes. And it was called certain although it was wrong.
- *A long song was cut into even pieces,* in the middle of a verse, and the chorus was learned as
  often as it came.
- *A sound file of more than 20 minutes was refused.* Now the page asks whether it is one song.
- *On a new computer the first page waited for every recording.* Now it waits for twenty, and the
  others follow.
- *A change of speed was read wrongly and called certain,* in the break and in the verse. Now the
  one is followed and the other is said.
- *The report about the free libraries could not start* on GitHub's machine, because Node did not
  find a file by its short name.

**The three standing questions**

1. *Where does what it stores live, and how does it come back?* The sections of a song are kept
   with it, so that a later version of the app cuts it no other way. What is in doubt about a flow
   is kept with the flow. The beat somebody has chosen and the lines they have left out are among
   the settings. All of it is in the practice record, in the folder and in a backup, as before.
2. *How does the learner's own material get in, and get corrected?* A song that was added before
   is cut anew only when its owner says so, and the page says beforehand which parts would have to
   be learned again. Flows can be pushed from any bar on.
3. *Does every colour come from the list, and does every state have a sign other than colour?* All
   colours do. Sections have letters, and a mark where they are learned and where the learner is.
   Notes that are learned are drawn thicker. In the picture of a beat a loud stroke is higher and a
   late one further to the right.

**Checked that the tests can fail**

262 small faults were put into the new and changed code, one at a time: 245 at random places and
17 thought up, those in the pages. One in three slipped through at first. Most of these change
nothing that anybody could notice. For the others there are new or sharper tests now. Twenty were
in old parts of the sound engine and of what writes to the vault, which only the browser tests and
those inside Obsidian cover. They were not tried there again.

**Not proven here**

- How the beats sound to somebody who knows the music. Numbers cannot say that.
- A real hand over a real record, and a real six-minute song learned by a person.
- A song longer than a quarter of an hour. Nothing forbids one. A flow ends at 480 bars.
- How fast any of this is on a phone or an old laptop.

## Hits with their chords, and a band to play them with (25 December 2026)

What others have worked out already does not have to be worked out again. So before the app
learns to write down a recording by itself, it looks up what there is: the chords of 742 hits,
bar by bar, which a university gave away, and the words of a song, which a free library has.

**Run**

| Check | Result |
| --- | --- |
| Type check, now also for names that nothing uses | clean |
| Unit tests | all 1,734 pass, in each of four time zones |
| Browser tests of the web page | all 309 pass |
| Tests inside the real Obsidian (1.7.7, 1.9.14 and 1.15.1) | all 52 pass in each |

**What was measured**

- *The book.* 742 songs with up to 376 bars and up to 11 minutes 42 seconds. It opens in 23 ms
  and is looked through whole, chord by chord, in 0.28 s. On a processor made four times slower
  it takes 0.07 and 0.83 s. The page can be used meanwhile.
- *Every song of the book* goes through the same tests: each bar is as long as its beat says, the
  seconds never go backwards, each chord can be read, the band plays nothing but notes of the
  chord and never beyond a bar.
- *What three chords open.* With C, F and G 70 of the 742 can be played, with A minor 115, with
  D minor and E minor 199. Each of these songs was moved into the key that is named, made plain,
  and looked through for any other chord. There was none.
- *The light, picture by picture.* In nine seconds of a fast song, with two chords in some bars,
  every picture was held against the sound: the bar, the beat, the chord, the one after it and
  the four bars in front. But for the tenth of a second in which it moves on, all were right.
- *The longest one* begins at once, goes into another key and speed in the middle at once, and is
  heard to its last bar. Along with a record of nearly twelve minutes the light is still in the
  right bar at the end.
- *The band.* Five songs, recorded from the page: −17.3 to −19.1 LUFS, peaks at most −1.5 dB. In
  the one with the most chords the bass alone is at −22.9, the drums at −23.3, the piano at −21.1.
- *Words that were timed for another copy of the record.* The two copies differ by some seconds,
  because one has more silence at its beginning or is faded out later. For 707 hits texts were
  made up that begin where the chart says that somebody sings, and moved by 2 to 9 seconds. The
  app puts 84 to 94 of 100 back to within a second. A text that fits already stays where it is in
  96 of 100, and always when both copies are equally long. The first rule it had, which only looked
  at the lines, was right in 1 to 16 of 100.

**What the new tests do**

1. *The book and the band* (`tests/charts.test.ts`, `tests/chart-pages.test.ts`). Charts made up for
   the test, whose answers were worked out by hand, and then every hit there is.
2. *The words* (`tests/lyrics.test.ts`). Made-up texts only. No words of a real song are in this
   repository.
3. *The pages* (`e2e/hits.spec.ts`). The test hears what the page gives to the sound card, stroke by
   stroke, with the instrument and the height of each (`e2e/ear.ts`, `e2e/band.ts`), and compares
   that with the chart and with what is lit.
4. *Inside Obsidian* (`e2e-obsidian/hits.spec.ts`). The band plays there, the words are asked for
   through Obsidian, and the chords somebody knows are in the vault.

**Faults put in on purpose**

410 small ones by a die, in the parts that calculate, in three rounds with new tests in between:
of the first 148 the tests noticed 101. What is left does no harm, such as a list that is one
longer than it has to be, or is noticed only in the browser. 52 thought-up ones in the pages: 26
of the first 42 were noticed. The others showed that the tests did not hear the seam of a part
that goes round and round, and did not look at which of two chords in a bar is lit. Now they do.

**Faults found on the way**

- *A light that never started.* Along with a record it was asked where the record is before that
  was known.
- *The names of the chords could not be read* on their hills in four of the seven looks, and lay on
  each other on small phones with large letters.
- *What sounds now vanished for a moment* with every change of the key or the speed.
- *When the band's recordings could not be fetched,* nothing was said.
- *In a window of its own* in Obsidian the light would have stood still when the main window is
  hidden.

**The three standing questions**

1. *Where does what it stores live, and how does it come back?* The chords somebody can play are kept
   with the settings. Nothing else is stored: not the words, and not which hits were played.
2. *How does the learner's own material get in, and get corrected?* Not yet: a chord sheet of
   one's own comes with the next version. The chords of the book cannot be changed. Words can be
   moved and another text can be chosen.
3. *Does every colour come from the list, and does every state have a sign other than colour?* All
   colours do. Each kind of chord has its numeral beside its colour, what sounds has a frame, and
   what is borrowed from another key is striped.

**Not proven here**

LRCLIB's real answers inside the app (from GitHub's machine it answers, and lets a web page read
it), a real record followed by a real finger, and whether the band sounds good to a person.

## The chords of any other song: a page of chords is pasted (25 December 2026)

The book of hits ends in 1991, and whatever is not in it stands on some site as words with
chords over them. Such a page says which chords, in which order, and over which word each one
stands. It does not say how long any of them lasts. That is what the band needs, and it is what
this version works out: from when each line is sung, from the taps of somebody who hears the
record, or from the words alone.

**Run**

| Check | Result |
| --- | --- |
| Type check, also for names that nothing uses | clean |
| Unit tests | all 1,810 pass, in each of four time zones |
| Browser tests of the web page | all 317 pass; one of them, which hears a whole pretend side of a record in real time, only when it ran a second time by itself, because other work had taken the machine |
| Tests inside the real Obsidian (1.7.7, 1.9.14 and 1.15.1) | all 54 pass in each |

**What was measured**

No page of chords from any site is in this repository, or was read for it. So the pages were made
from what is known: 644 of the 742 hits, whose chords and seconds the book has, were written out
the way people write them, with made-up words, with chords that stand a little beside their
place, and with parts that are only named the second time. Then the app had to find out again
what had been left out.

- *Reading.* All 742 hits, written in three ways, come back chord by chord. A page opens in at
  most 70 ms, the longest song of the book included.
- *When each line is sung.* Of 18,807 sung lines 18,244 are found in the timed words of the same
  song (97 of 100), although these were broken into other lines and heard a little differently. For
  80 of 100 lines the second is right to within half a second.
- *The speed* that follows from it is right for 79 of 100 songs, twice as fast for 12, half as fast
  for 4. For these there is a button each.
- *How long everything lasts,* of 100 each:

  | What is known | Sung lines with the right number of bars | Played lines | Chords that begin on the right beat | within one beat of it | that last as long as they should |
  | --- | --- | --- | --- | --- | --- |
  | when each line is sung, and how long a bar is | 94 | 72 | 78 | 83 | 74 |
  | when each line is sung | 78 | 66 | 69 | 74 | 63 |
  | nothing but the page itself | 57 | 69 | 60 | 63 | 50 |

- *The key* is right for 592 of the 674 hits that stay in one (88 of 100), and among the three
  that are offered for 657. Where the app is sure, it is right for 476 of 492.
- *Words of another song.* The words of 452 songs that are free by now were compared with each
  other, on this machine only. Two different songs share 14 of 100 words, and 65 of 100 lines
  have a word in common, because every song has "the" and "you". So what counts is words in rows of
  three. By that rule 24 of 29,120 pairs would be taken for one song, all of them very short. The
  right song is still known when every fourth word was heard differently.
- *Pages that were spoiled.* 3,000 files with something broken in them: none of them stops the app.

**What the new tests do**

1. *Reading* (`tests/sheets.test.ts`). The ways in which people write such pages, each with a
   made-up example, and the 742 hits there and back.
2. *Working out* (`tests/own-sheets.test.ts`). Small cases whose answers were worked out by hand,
   and then the figures above, exactly: whatever changes one of the rules changes them.
3. *The pages* (`e2e/sheet.spec.ts`). A page is pasted, and then the test hears whether the band
   plays its chords. A song is tapped along with. A wrong line is put right, and with it all that
   are like it. LRCLIB does not have the song, or has another one, or does not answer.
4. *Inside Obsidian* (`e2e-obsidian/sheet.spec.ts`). The song is a file in the vault, and is still
   there after a restart.

**Faults put in on purpose**

Small ones by a die, in two rounds with new tests in between, in the parts that read and
calculate: of the first 60 in the reader the tests noticed 38, of the next 60 there 33, of 45 in
the search for the key 35, of 59 in the lengths and the matching of words 35. Every one that
slipped through was looked at. Where it changed an answer there is a test for it now. What is
left changes none, such as a list that is one longer than it has to be, or a number of three
digits where only two make sense.

43 thought-up ones in the pages: 34 were noticed. For the others the tests were made sharper, and
in doing so they found a real fault, that of the button for tapping below.

**Faults found on the way**

- *The words of another song were taken for the right ones.* See above: the first rule asked for
  shared words, and nearly all songs share some.
- *Two changes shortly after each other lost the first one.* Each had begun with what stood on the
  page. Now they wait for each other.
- *One step back after making a song* led into the empty page for pasting.
- *A pasted page was lost* when somebody looked at another page before making a song of it.
- *The button for tapping* moved by up to 136 pixels from line to line, away from the finger, and
  with large letters on a small phone it was below the edge of the screen. Now a thumb that stays
  where it is taps the whole song.
- *A long name of a part* ran off the screen of a phone.
- *A damaged file* in the vault could have stopped the pages. Now what is broken in it is left out.

**The three standing questions**

1. *Where does what it stores live, and how does it come back?* The text as it was pasted, and
   beside it only what somebody has put right, as one document for each song, in the folder of the
   record like everything else. The words looked up at LRCLIB are not kept, only the seconds at which the
   lines of the learner's own text are sung.
2. *How does the learner's own material get in, and get corrected?* This is that. The text can be
   changed at any time, and the speed, the beat, the key, the capo and the length of each chord.
3. *Does every colour come from the list, and does every state have a sign other than colour?* Yes,
   checked in all seven looks. Speed and key say in words whether they are known or guessed.

**Not proven here**

Real pages from real sites, LRCLIB's real answers inside the app, and a real person tapping along
with a real record.

## A recording into notes (25 December 2026)

What nobody has written down can still be on a record. This version listens to a recording of
the learner's own, or to the microphone, and makes a page of music from it that can be put right
in the editor. It asks first whether the song is there already, since people have written down
many songs better than any program does.

Whether a program hears rightly can only be said where the right notes are known. So the
recordings here are made up: printed songs that are free by now, and the app's own, played by
sampled instruments and by a hand that is uneven on purpose. The 90 on which everything was
measured are of six kinds, 15 of each: a piano with a tune and quiet chords, one voice by itself,
a guitar, a full piano piece, a song with a full piano beneath it, and a band.

**Run**

| Check | Result |
| --- | --- |
| Type check, also for names that nothing uses | clean |
| Unit tests | all 1,911 pass, in each of four time zones |
| Browser tests of the web page | all 351 pass |
| Tests inside the real Obsidian (1.7.7, 1.9.14 and 1.15.1) | all 57 pass in each |

**What was measured**

- *The network itself.* It is Basic Pitch by Spotify, but the program that does its sums was
  written anew, because the original brings the whole of TensorFlow with it. For the same sound its
  answers differ from those of the original by at most 0.0006, on a scale from 0 to 1. A second
  version of the sums, about five times as fast, differs from the plain one by at most
  0.0000005, and all 90 pages come out the same with either.
- *Notes.* Of 100 (what is missed and what is made up both count against it): 92 with a piano that
  plays a tune, 91 with one voice, 88 with a full piano, 85 with a guitar, 72 with a song and its
  piano, 59 with a band.
- *The tune among them.* 87, 92, 87 for piano, one voice and guitar, 71 for the band, 45 for the
  song with a full piano. A rule for where a tune ends took the last note from right in 35 of 71
  songs to 65.
- *The beat.* Right at once in 68 of 90. The first beat of the bar is right in 60, and in 75 after
  eight taps. What the learner says is used so (songs with the right beat, of 90):

  | What the learner does | The beats are searched again | The beats found are counted anew, as it is now |
  | --- | --- | --- |
  | taps eight beats | 87 | 87 |
  | taps every second beat, from the first | 52 | 86 |
  | taps every second beat, from the second | 40 | 84 |
  | taps twice as fast as the beat | 55 | 83 |
  | types how fast it is | 83 | 86 |

  Where nothing is wrong with them the beats lie 1.6 to 3.0 ms beside the true ones on average and
  never more than 8, although single notes were up to 12 ms early or late.
- *Chords.* Where the beats are right, 85 of 100 beats have the right root, and 81 are rightly
  major or minor. The app's own songs get the chords that are printed over them, bar by bar.
- *The page.* Printed notes that stand exactly where they belong, of 100: 83 for a piano with a
  tune, 62 band, 59 one voice, 55 guitar, 41 song, 34 full piano. Where the first beat of the bar
  has been put right: 87, 62, 77, 66, 44, 37. The app's own eight songs, by three uneven players
  each, are right note for note in all 24.
- *Its own opinion.* The page says how many of ten notes are probably right. That is off by half
  a note of ten on average. Where it speaks of a clear recording, 91 of 100 notes were right, where
  it speaks of a thick one, 60.
- *What is no music.* Silence, a hum, crackle, rushing of three kinds: no notes, or one. Hiss after
  the last note makes no note.
- *Whole songs,* from the file to the finished page, in Chromium with three helpers beside the page:

  | Length | Time | Most memory | Longest moment in which the page did not answer |
  | --- | --- | --- | --- |
  | 6 minutes | 7.2 s | 437 MB | 21 ms |
  | 10 minutes | 13.8 s | 614 MB | 32 ms |
  | 15 minutes | 19.9 s | 793 MB | 45 ms |
  | 25 minutes | 34.6 s | 1.3 GB | 64 ms |
  | 60 minutes | 84.3 s | 3.1 GB | 116 ms |

  The first part of the picture is there after half a second. Nearly all of the memory goes into
  unpacking the file, and that is why files may last half an hour and not a whole one.
- *Live.* A note is told 0.28 to 0.34 s after it began, and the notes are as right as when the whole
  is read afterwards. Each piece takes 59 to 92 ms of work.

**What the new tests do**

1. *The ear* (`tests/transcribe-ear.test.ts`, 27). The picture of a sound, the network against
   answers of the original, a recording that is out of tune, stretches that fit together without a
   seam, and the same sound live and as a whole.
2. *The music* (`tests/transcribe-music.test.ts`, 64). Made-up notes and whole played songs in, and
   out come the tune, the beats, the bars, the key, the chords and the page.
3. *The page* (`e2e/recording.spec.ts`, 34). Files are opened, and what is shown and heard is held
   against what was played: the notes, the clicks, the place, the page. The beat is tapped, the bars
   are moved, a note is touched. A song of six minutes goes all the way into the list of songs. A
   part of the app cannot be fetched, the microphone is pulled out, the browser has no helpers.
4. *Inside Obsidian* (`e2e-obsidian/recording.spec.ts`, 3). The helpers run there as well, also in
   a window of its own, and closing the tab ends the listening.

**Faults put in on purpose**

235 small ones by a die in everything that calculates. In the parts that make music out of notes the
tests noticed 109 of 189 at first, in the ear 30 of 46. Each one that slipped through was looked
at. 17 new tests came of it, which notice another 38. What is left changes no answer: a limit that is
off by one where nothing comes near it, or a number that was fitted and is off by a step.

55 thought-up ones in the page: 38 were noticed at once. For the others the tests were made sharper
or new ones were written. Six do no harm, such as a list of notes that holds some which lie
before the place and are never played.

**Faults found on the way**

- *The microphone could stay on.* Whoever left the page while the browser was still asking for it, or
  had a part of the app missing, was listened to by nobody, but the light was on. Now it is let go.
- *A second look that failed took the whole recording with it.* Now what was there stays, and the
  page says what went wrong.
- *A seventh was written where nobody plays one,* because chords on the fifth step often have one.
  Now it has to sound. In the same way a pause got a chord of its own; now the last one goes on.
- *A slow tune in half notes was read as 6/8 at half its speed.* Beats of three are now only believed
  where the thirds of a beat can be heard.
- *Tapping on every second beat* put the beats right for a moment, and then they slid back to the
  strong ones. Now the beats that were found stay, and only the counting changes.
- *A song in minor became one in major* when it was saved, since the editor guessed the key from the
  last note, as it has to for songs that are written in by hand.
- *A low song for two hands* was drawn on one staff in the bass.
- *An empty bar* stood at the end when the last note was held a little too long.
- *White rushing became notes.* Now there is one at most.
- *An hour of music as a file* needed 3 GB before the first note was heard. The length is asked
  first now, and half an hour is the most.

**The three standing questions**

1. *Where does what it stores live, and how does it come back?* The recording is not stored: it
   stays in the memory of the page until the app is closed, or another one is opened. What is kept is
   the page of music, as a draft and then as a song like all others, in the folder of the record.
2. *How does the learner's own material get in, and get corrected?* This is that. The beat, the bars
   and the page can be put right before it becomes a song, and every note in the editor.
3. *Does every colour come from the list, and does every state have a sign other than colour?* Yes,
   checked in all seven looks. The notes of the tune are also outlined, and what is unsure is said in
   words when a note is touched.

**Not proven here**

Any real recording, with a room, a voice, an audience and the wear of a record in it. A real
microphone. How a real person gets on with putting the beat right.

## The sound: a piano, the whole piece, and Debussy's own Clair de lune (25 December 2026)

Songs did not sound like themselves. Every note was right, which is what the tests had asked:
1.46 million notes of 1,964 songs were held against a second reading of the same files, and
99.99 of 100 agreed. But a note that is right is not yet a song that can be known again. Nobody had
listened to what comes out of the loudspeakers. Four things were wrong with it:

- *The tone.* Notes were played by three vibrations of a computer, not by an instrument.
- *Only the tune was played* where a song was heard before it was added. The piano under a singer,
  the left hand and the chords were left out.
- *The wrong piece of the same name.* Whoever looked for Clair de lune found Debussy's at a library
  that lets no web page read its files, and could hear only a song by Marie Jaëll called the same.
- *Rap flows went "beep" on every syllable,* over a bass that was a fifth of a semitone too high.

So the new tests listen: they record what the page plays, sample by sample, and hold it against
what is printed.

**Run**

| Check | Result |
| --- | --- |
| Type check, also for names that nothing uses | clean |
| Unit tests | all 1,955 pass. Before anything is published they run again in four time zones, and on Windows |
| Browser tests of the web page | all 361 pass |
| Tests inside the real Obsidian (1.7.7, 1.9.14 and 1.15.1) | all 57 pass in each |

**What was measured**

- *In tune.* Twenty-two keys from the lowest A but one to the highest B flat, recorded as they are
  played: the furthest is 6 hundredths of a semitone beside its place, which nobody hears.
- *As loud as each other.* The keys of the grand differed by up to 8 dB from one to the next, so
  that a tune stumbled. They were evened out along a smooth curve.
- *Clair de lune.* 70 seconds of what "Hear it" plays: all 225 keys that are struck in them stand out,
  with a median level of 0.048 against 0.001 of keys that are not struck. The loudest moment is at
  0.81 of what the loudspeakers can take.
- *Ready in time.* The recording of the piano (780 kB) is there 0.32 s after it is asked for: 40 ms
  to fetch, 67 to unpack, 211 to decode. The app asks for it a second after it has opened, and gives its 25 MB
  of memory back when the app is closed.
- *What it costs in Obsidian* (`e2e-obsidian/measure.ts`). The piano is a part of the one file that the plugin is, 2.3 MB of it now.
  Obsidian's own start takes 0.07 s longer with the plugin than without (0.03 s before), and the first click
  shows the app after 0.18 s (0.14 s before).
- *The pieces that come with the app.* LilyPond could make the notes of 1,232 of the 1,263 pieces of
  Mutopia that may be passed on by anyone. Each was opened with the app's own reader, and 1.36
  million notes were held against another reading of the same files: 99.6 of 100 are on the page,
  99.5 at the same sixteenth. What is left are grace notes and drums, which the page leaves out.
- *How fast.* 85 of the pieces name no speed, and LilyPond plays such a piece at 60 quarter notes a
  minute, a Turkish March at half its pace. Each has a usual speed for the word on its page now.
  Those that everybody
  knows were set one by one: Clair de lune has 44 of its long beats a minute, the Turkish March 126,
  the Canon in D 56.

**What the new tests do**

1. *Listening* (`e2e/piano.spec.ts`, 5, and `e2e/pieces.spec.ts`, 5). Every part of the keyboard is a struck
   string and in tune. A piece for two hands is heard whole: each key that is printed, when it is due, and
   no other. Clair de lune is looked for with a slip in its name, while its library refuses, and
   what sounds is Debussy's. Without the recordings the old tone steps in, and without the page's
   own copy of a piece its library is asked.
2. *How it is played* (`tests/playing.test.ts`, `tests/accompany.test.ts`, `tests/as-played.test.ts`, 35). The tune stands in
   front, the pedal is changed with the bass, the end slows down, chord letters become chords, and
   nothing that is printed is missing or comes twice.
3. *The pieces* (`tests/pack.test.ts`, 7). Each lies where it is looked for, may be passed on, and
   can be read.
4. *Names of files* (`tests/names.test.ts`, 1). See the first fault below.

**Faults put in on purpose**

Eighteen were thought up, each something that a listener would mind: strokes without their beginning,
keys that ring on after they are let go, a left hand that is missing, a tune no louder than what is
under it, a button that goes dark too soon. Eight of the first sixteen slipped through the tests that
listen, so those were made stricter: they hear how a stroke begins and how it is damped, what sounds while the piano
is still being fetched, how long the button says "Stop", that the editor plays without the pedal, and that
a singer is heard with the piano. Now every one is noticed.

Another 131 small ones were thrown by a die into the four new files, a number a little larger, a
condition the other way round. 111 were noticed. The other 20 were looked at one by one: they change nothing that
can be heard, or a number that was fitted and could as well have been its neighbour.

**Faults found on the way**

- *The last version could not be built on Windows.* Two pairs of files differed only in a capital
  letter (`words.ts` and `Words.tsx`), which are one and the same there. They have other names now, a test
  looks for such pairs, and every version is built and tested on a machine with Windows before it is
  published.
- *Two pieces with one number.* The library gives a few of its numbers to an arrangement as well, so
  Tárrega's guitar version of the Moonlight Sonata would have been Beethoven's.
- *The speed that a page sets after its first rest* was not taken, but the one its file begins with.
- *A silent song came first.* On the web page a piece that cannot be heard there stood before one that
  fits as well and can.
- *The script that measures the start of the plugin* no longer ran by itself. It does again.
- *A check that depended on the computer.* How loud the two notes for a right answer are was measured
  over everything that was recorded, so the result depended on how long a click takes. On GitHub's
  machine it came out seven times smaller than here, and the version was held back. Each note is now
  measured where it is strongest, and more is asked: twenty times as strong as without the setting,
  where five were asked before.

**The three standing questions**

1. *Where does what it stores live, and how does it come back?* Nothing new is stored.
2. *How does the learner's own material get in, and get corrected?* As before. A song that is written
   or pasted in is played whole as well, and in the editor just as it stands, without the pedal, so
   that a wrong note is not covered up.
3. *Does every colour come from the list, and does every state have a sign other than colour?* Nothing
   new is drawn.

**Not proven here**

730 pieces of the same library are not with the app, because their licence asks that whatever they
become a part of is passed on in the same way: Beethoven's own Moonlight Sonata and Chopin's nocturnes are among them. The plugin
fetches those from their library. The web page is not let in there, and says so.

Whether it sounds like music to somebody who knows the piece: that takes ears. Loud and soft are not
read from the page, nor changes of tempo within a piece, so a pianist will always play it better.
The loudspeakers of a real laptop or phone.

## What plays can be held, who plays in a piece, and a sound with nothing added (25 December 2026)

A day of use of the version before brought four things to light, and reading real files brought a fifth:

- *What plays could not be held.* A piece goes on when the search is cleared, which is as it should
  be. But then nothing on the page could pause it or end it.
- *Other instruments were hard to find.* A search for Mozart showed six pieces, all for piano, and
  only the first three had a button to hear them.
- *A haze.* Something like white noise stood before and after the notes.
- *The way to newer songs was not seen.* It stood at the very end of what a search finds.
- *Every file saved by MuseScore 4 was refused,* as "saved by a very old MuseScore". Until now the
  readers had only met files that the tests wrote themselves.

**Run**

| Check | Result |
| --- | --- |
| Type check, also for names that nothing uses | clean |
| Unit tests | all 1,977 pass. Before anything is published they run again in four time zones, and on Windows |
| Browser tests of the web page | 368 ran in one pass: 359 passed and 9 did not, for the reasons under "Faults found on the way". Those 9 pass now, and so does every test of a page that was touched since. Two more were written after that, which makes 370, and GitHub's machine runs them all before anything is published |
| Tests inside the real Obsidian (1.7.7, 1.9.14 and 1.15.1) | all 57 pass in each. In 1.9.14 one failed once, because the test read the record at the instant the app was writing it: the test's helper reads such a file again now |

**What was measured**

- *Real files.* MuseScore's own test scores and templates, which are under the GPL and are not in
  this repository: 1,038 files in its own format and 603 in MusicXML. Before the mend 233 of the
  1,038 opened, and 674 were turned away as "very old". Version 4 lists everything that lies in its
  packed file, its style sheet first, and the reader took the first name for the page. Now all
  1,177 files that hold notes open. The other 464 are turned away for a reason that holds: 421
  hold no notes that can be played (empty templates, drums alone), 42 are not scores, one has no
  bars.
- *Note for note.* Each of the 1,177 was held against a plain reading of the same file that knows
  nothing of the app. 1,120 are the same in every pitch. Of the other 57, 22 have octave lines,
  which the app plays where they sound, 20 are in a format that is not released yet, 4 have small
  cue notes, 3 unusual runs of fast notes, 2 hidden notes, 2 notes shorter than a sixty-fourth,
  and 4 are other things (2 notes longer than a breve, 2 files made to be wrong). Of the files
  with instruments that are written in another key than they sound, such as clarinet, horn and
  saxophone, 28 of 28 are right. The slowest file takes 16 ms.
- *The haze, found.* A piece went through a made-up room and a leveller. The room was built out of
  noise: for a note of a third of a second, half a second and more after its key is let go the
  note itself is over 170 dB down, and the room stood 47 to 50 dB under the note. The leveller
  turned everything quiet up again by what it took from the loud places, so the room and the
  ends of notes came forward exactly where a piece is quiet. Both are gone.
- *The piano itself is clean.* Before each stroke its recording lies 96 to 99 dB under the stroke,
  from the F sharp above middle C upwards. (The low strings begin slowly by themselves.) The
  hiss at the end of the recordings it was made from is 112 dB under the most a sound card takes.
- *The packing.* What packing the recording as MP3 changes lay 45 dB under the sound at the
  stroke and 38 dB under it where a note dies away, in the worst key 29. At the finest setting
  it is 55 and 47, in the worst key 35. The file has 1.35 MB now, where it had 0.78.
- *How loud whole pieces get,* before anything guards them. Clair de lune: its loudest moment is
  at 0.84 of what a sound card takes. The first movement of the Pathétique: 1.10, in one tenth of
  a second of 9,000. The first movement of Beethoven's third piano concerto, 26 parts and 12,295
  keys: 1.30, in 15 tenths of a second of 8,172. A movement of a string quartet: 1.03, in 2 of
  5,270. So the hand that holds a piece down acts in fewer than one moment in a hundred, and by
  3.8 dB at the most.
- *In a real browser* (`e2e/loudness.spec.ts`). A pure tone is fed in where everything the app
  plays goes in. From a fiftieth to four fifths of what a sound card takes it reaches the
  loudspeaker as it went in, to half a hundredth, and its overtones stay under a ten-thousandth of
  it. From there up to eight times too much it follows the bend to a hundredth, and never comes to
  what would be cut off. Fed in where a piece goes in, a quiet tone comes out as it went in but for
  the room that is left to spare, to a hundredth and a half: what a browser adds by itself to
  make up for its own hand is taken off exactly. A second and a half of air after a chord:
  less than a ten-thousandth of the chord.
- *What the finer piano costs.* A browser unpacks it in 0.22 to 0.31 s, the same as the coarser one:
  that time goes with the two minutes of sound in it, not with the size of the file.
- *What it costs in Obsidian* (`e2e-obsidian/measure.ts`, five starts of 1.15.1). The plugin is one
  file of 5.07 MB now, where it had 4.28: the finer piano is a part of it. Obsidian is ready after
  0.55 s with the plugin and after 0.43 s without, and by its own stopwatch the plugin takes 0.07 s
  of that, as in the version before. The first click on the icon shows the app after 0.18 s, as
  before, a later one after 0.03 s, and on a processor made six times slower the first one takes
  1.45 s.
- *Who plays.* Of the 3,616 pieces 842 are for a keyboard alone, 2,031 have singing in them, 426 a
  guitar, a lute or a harp, 234 a violin or one of its family, 103 winds or brass, and 112 are for
  an orchestra. A piece is in every kind that takes part in it. 88 are in none, 83 of them because
  their library does not say who plays.

**What the new tests do**

1. *The bar* (`e2e/nowplaying.spec.ts`, 4 of its 6, and a part of `e2e-obsidian/songs.spec.ts`). A
   made-up walk of 256 notes, two a second, in which every place is told by its pitch. It is held:
   the loudspeaker is silent and the clock stands. It is taken up: the next note is the one after
   the last that had begun. It is moved to its second minute: what sounds is what stands there. It
   is ended: silence, and nothing more is handed to the sound machine. And a piece plays on, and
   can still be ended, when the list it was found in is gone. On a phone, and on the narrowest
   phone with the largest letters, both buttons, the name, the slider and the clock lie inside the
   bar and the bar inside the screen, a thumb can hit the buttons, and nothing lies on anything.
2. *Taking a piece up in the middle* (`tests/resume.test.ts`, 8). What comes after is counted from
   there, a note that is held across the place is struck again softly, and one of which only the
   end is left is let go.
3. *Finding* (`e2e/nowplaying.spec.ts`, the other 2, and `tests/pieces.test.ts`, 5 more). A find far
   down the list fetches its notes when it is asked to play, and takes the place of what played.
   Each find says who plays in it. The list is narrowed to one kind of player and widened again,
   and what can be heard on this page stands before what cannot. The way to a newer song stands
   above what is found, follows the name in the box, and its third step takes a file.
4. *Nothing added* (`e2e/loudness.spec.ts`, 3, and `tests/loudness.test.ts`, 6). See "In a real
   browser" above.
5. *Files as people really save them* (`tests/files.test.ts`, 2 more, `tests/songfile.test.ts`, 1
   more and one more kind of file in the test of every kind). A made-up band of piano, two
   saxophones, a bass guitar with its tablature and a drum kit, once as MuseScore 4 saves it and
   once as MusicXML: each part sounds where it should, the tablature is not a second bass, and the
   drums are said to be left out. A packed file of MuseScore 4 with its style sheet named first. A
   zip that holds the same notes twice, as libraries make them for two sizes of paper, offers them
   once, and two songs that their own files call by different names stay two.

**Faults put in on purpose**

41, each alone: 15 in the parts that calculate, run against the unit tests, and 26 in the pages and
the sound, each built into the web page and run against the browser tests. Among them: a pause that
leaves the sound on, going on that begins anew, a slider that moves nothing, a clock that stands, a
stop that only holds, a list that ends what plays when it is cleared, a find far down that is not
fetched, what cannot be heard standing first, a list that is not narrowed, a narrowing that stays
when other words are typed, a library that refuses asked all the same, a piece that comes with the
app asked of its library, every find fetched unasked, the way to a newer song at the bottom, kinds
of files named on the first page, a flute taken for a lute, a tenor saxophone for a singer, the
first name in a packed file taken for its page, the same notes offered twice, what a browser adds
left in, no room to spare, a hand that comes down early, everything half as loud, the bend left
out, an echo after every piece, a recording that is too long unpacked before it is turned away, a
button that does not break on a narrow phone, a clock that does not go under the slider.

40 were noticed at once. One slipped through: a bend that begins at half of what a sound card takes
instead of four fifths. The test had looked at eight loudnesses, and the fault happened to be right
at every one of them. It looks at 800 now, and notices. Three of the 26 were first stopped by the
type check alone, because the fault left a name unused. They were put in again in a form that
passes it, and the browser tests noticed all three.

**Faults found on the way**

- *Every file of MuseScore 4 was refused.* See above. It had been so since the readers were written.
- *A library that is known to refuse was asked all the same,* and its two copies after it, at every
  search on the web page. Now such a piece says at once how it can be had, and nobody is asked.
- *On the narrowest phone the new card ran off the side* in two of the looks, with the largest
  letters. The tests of the looks found it before it was published.
- *The new card named kinds of files on the first page,* where since the first week no kind of file
  is named. The test of adding a song from paper, which reads that page as a newcomer would, found
  it. The card now names the one button to press at MuseScore.com, and nothing else.
- *On a phone the bar showed no clock, and on the narrowest one its buttons pushed it off the
  side.* Seen on pictures of the pages, which is why the bar has a test on phones now.
- *A saved file of the library that holds the same notes twice* would have asked which of the two
  is meant. Only what the app fetched by itself was looked through for twins.
- *Three older tests had to follow.* Two still expected a library to be asked that the web page no
  longer asks. One listened for any unpacking of sound, and heard the app unpack its own piano when
  that happened to come late: it listens for the learner's file alone now.
- *Two tests of tapping in time failed in the full pass and pass alone.* They measure fractions of a
  second, and stumble when other browsers run beside them on the same machine.
- *Found, and not mended yet.* A piece whose speed changes on the way is played at its first speed
  throughout. Notes shorter than a sixty-fourth and longer than a breve are left out without a
  word. A file of MuseScore or MusicXML that holds drums alone is told "There are no notes in this
  file", where a MIDI file is told that there are only drums in it.

**The three standing questions**

1. *Where does what it stores live, and how does it come back?* Nothing new is stored. What plays,
   where it was held and which kind of player was chosen are forgotten when the page is left.
2. *How does the learner's own material get in, and get corrected?* Files of MuseScore 4 open now.
   The way to songs that no free library may hold stands at the top of the page, in three steps.
   Every part with notes comes in. Drum parts are still left out, and the page says so.
3. *Does every colour come from the list, and does every state have a sign other than colour?* The
   bar's buttons are shapes with a name each. The chosen kind of player has a tick. A find that
   cannot be heard on the web page says so in words.

**Not proven here**

A file that somebody saves at MuseScore.com itself: the files that were read are MuseScore's own,
written by the same program. Whether the piano without a room pleases: that takes ears, and a room
can come back as a setting, built properly. The loudspeakers of a real laptop or phone. The bar in
Obsidian on Windows. Pieces whose speed changes on the way are still played wrongly, as said above.

## Three steps that were pressed together, and a check that looks for pressed words on every page (26 December 2026)

An hour after the version before went out, a picture of it came back from a wide screen in the
dark Folio look. Under the search box the three steps to a newer song stood in one row. The two
buttons had their full width, and the sentence between them, "Save its file there, the kind called
MuseScore.", stood in a column of about 55 px for letters of 18: twelve lines, broken in the
middle of its words.

**Why it happened, and why no test saw it**

- *The row gave its width away.* While something is looked for, the steps were three columns: as
  wide as the first button asks, what is left over, as wide as the second button asks. In the
  Folio looks buttons are set in capitals with wide spaces. In the picture the two of them took
  about 1,000 of 1,200 px, and nothing obliges a column of "what is left over" to be wide enough
  to read in.
- *The row asked the window.* The three columns were switched on where the window is 760 px wide
  or more. Everything else in the app asks the room of the part itself, because inside Obsidian a
  pane can be a third of a wide window. These were the only two rules in all the stylesheets that
  asked the window. Put back in for a moment, the fault made the sentence stand on 40 lines, one
  letter to a line, in a pane of 578 px in a window of 1,500.
- *The checks asked the wrong question.* The one check of how a page is laid out asked whether
  anything leaves the screen at the side, on phones. Pressed words leave nothing over the edge.
  And the pictures that were looked at before the release were of the narrowest phone, where the
  steps stand under one another, and of looks with narrow buttons.

**The mend**

The steps stand like words in a line. Each keeps the width it needs, and one that does not fit
goes to the next line, so there is no width at which the sentence gets what the buttons leave. A
step is only broken where it alone is wider than the card, and then it has a line to itself. A
name of more than forty letters is cut on the button at the end of a word. What is looked for
stays all of it. Nothing in the stylesheets asks the window's width any more.

**Run**

| Check | Result |
| --- | --- |
| Type check, also for names that nothing uses | clean |
| Unit tests | all 1,978 pass. Before anything is published they run again in four time zones, and on Windows |
| Browser tests of the web page | all 372 pass, in one pass: the 370 of the version before and the two new ones |
| Tests inside the real Obsidian (1.7.7, 1.9.14 and 1.15.1) | all 58 pass in each: the 57 of the version before and the new one |

**What the new tests do**

1. *Pressed words, on every kind of page* (`e2e/look.spec.ts`, 1 more; the measuring is `squeezed`
   in `e2e/helpers.ts`). It walks one page of every kind, 58 of them, in 17 settings: the dark
   Folio look at seven widths from 480 to 1,900 px, and with the largest letters at four, and its
   light sibling and two looks with narrow buttons at some of them. That is 986 pages in 54
   seconds. On each it measures every run of words where it really stands on the screen. It
   reports twenty letters or more that take four lines or more in a column under eight letters'
   height, and every word of two to twelve letters that is broken in two. (Words that are kept
   for screen readers alone, addresses and words with a hyphen are passed over.) The page for
   adding a song is walked with a short name and with one of 69 letters.
2. *The steps themselves* (`e2e/nowplaying.spec.ts`, 1 more; `stepsAmiss` in `e2e/helpers.ts`). In
   two looks with ordinary letters and two with the largest, with a short name, a long one, a
   single word of 58 letters and no name at all, at eight widths from 320 to 1,900 px, and then in
   a box of 280, 420 and 620 px inside a window of 1,600: 176 arrangements. In each, no step
   leaves its row, none comes before the one before it, none is broken into lines while it
   shares its line with another, no button leaves the row, and no words leave their button.
3. *Inside Obsidian* (`e2e-obsidian/plugin.spec.ts`, 1 more). The app in a pane beside a note: 578
   px of a window of 1,500, then 328 px of a window of 1,000. Both checks, on the page for adding
   a song with no name, a short one and a long one, and the first page, the songs and the roadmap.
4. *The name on the button* (`tests/libraries.test.ts`, 1 more). Forty letters stay whole, one more
   is cut at the end of a word, a single long word is cut where the room ends, a sign that is
   stored as two halves is never cut in two, and the address that is opened holds the whole name.

**Faults put in on purpose**

14, each alone. Five in the cutting of the name, against the unit tests: a long name that is not
cut, one cut in the middle of a word, one cut at a word that ends too early, a sign cut in two,
and a search that is cut along with the button. Eight in the stylesheets, each built into the web
page: the three columns of the version before (once against the walk over every page, once
against the check of the steps), steps that never go to a next line, a step that may be wider than
its card, a button whose name does not break, a name of any length on the button, a first page
whose name gives way to its buttons, and one whose motto is given a sliver. And the three columns
once more, built into the plugin and run in the real Obsidian.

13 were noticed at once. One slipped through: the button whose name does not break. The check of
the steps looked at each step's own box, and a button can stand out of its step. It looks at the
buttons against the row now, and notices.

**Faults found on the way**

- *The name of the app itself was broken in two on the first page.* The new walk found it at once:
  "Repri" and "se" in a window of 600 px, and with the largest letters in one of 760, in both Folio
  looks, with the motto beside it on four lines at five and a half letters' height. The same cause
  as above: the buttons in the corner took their full width and the name got what was left. It
  had been so since the first page was redrawn. Now the name is never given less than its own
  width, and where it and the buttons have no room side by side the buttons stand below it.
- *Found, and not mended yet: tight rows on the narrowest phones.* The walk above is run from 480
  px up. Below that it reports these, all older than this version:
  - *The kinds of a recording* (on the page that turns a recording into notes). The words of each
    kind stand beside the bar that says how many of its notes come out right. At 320 px, and with
    the largest letters up to 414 px, they get as little as one letter to a line.
  - *Two rows of the settings that end in a switch,* "End on something you know" and "Keep
    recordings of your singing". At 320 px a word is broken in two, and with the largest letters
    the words stand in a column under two letters' height, up to 414 px. The switch was meant to
    stay beside its words however narrow the page. That was the wrong rule for these widths.
  - *A line of the first card,* "It starts with bars 1 to 2.": five or six lines with the largest
    letters, at 320 to 390 px.
  - *Single words broken in two* with the largest letters: "more" in "24 more songs" on the page of
    hits, at 320 px, and "Guitar" and "Treble" on two buttons of the page for writing a tune, at
    320 and 360 px.
  - *The button "Choose the saved file"* of the card that was mended here stands on four lines at
    320 px with the largest letters in the dark Folio look. It is whole and inside the screen.
  With ordinary letters a phone of 390 px or wider shows none of these, and one of 360 px shows
  one broken word. (Looked for in two looks, at 320 to 440 px, with ordinary and with the largest
  letters: 912 pages.)
  They are next. Then the walk is run on phones as well.

**The three standing questions**

1. *Where does what it stores live, and how does it come back?* Nothing new is stored.
2. *How does the learner's own material get in, and get corrected?* As before. The three steps that
   lead to a newer song can be read at every width now.
3. *Does every colour come from the list, and does every state have a sign other than colour?*
   Nothing was added that carries a colour or a state.

**Not proven here**

A real Obsidian on Windows with a real pane dragged narrow: the pane here was made by opening a
note beside the app, in Obsidian for Linux. Letters of a typeface that is not the app's own, where
a device swaps one in: the walk uses the app's typefaces. And the rows on the narrowest phones
that are listed above are still tight.

## A lighter plugin: the piano is a file of its own. And the tight rows on phones (26 December 2026)

Two things were owed from the versions before. The plugin's one file of code had grown past what
Obsidian's own sync carries, and the walk that looks for pressed words had found tight rows on
the narrowest phones.

**Why the piano had to move**

Obsidian reads a plugin's code from one file, `main.js`. Since the recorded piano came, its
recordings travelled inside that file, written out as letters, and the file weighed 5.07 MB. On
its Standard plan [Obsidian's own Sync](https://obsidian.md/help/sync/plans) carries no file of
more than 5 MB. A vault that is kept alike on two devices by that plan would not have got the
plugin's code on the second one. Whether the vault this app is built for is kept that way is not
known. The limit is reason enough: a plugin should arrive wherever its vault arrives.

Written out as letters the recordings also weighed a third more than they are. Three bytes become
four letters, so 1.35 MB of sound took 1.77 MB of the file.

**How it is now**

- *Four files instead of three.* The build writes the recordings as `piano.mp3` beside `main.js`.
  `main.js` weighs 3.30 MB.
- *A limit that the build keeps.* The build of the plugin stops when `main.js` is more than
  4.5 MB, and says the weight, the limit and the way out (`build/budget.ts`). That is well under
  5 MB, so that the limit is seen coming, and under it whichever way a megabyte is counted there.
- *The code knows its file.* Where each key lies in the file is a list inside the code. A file
  that is not the very one the code was built with would play wrong notes. So the build writes
  the file's length and its fingerprint (SHA-256) into the code, and nothing is played from a
  file with another: not from one that lies beside the plugin (an older one, or one cut short),
  and not from what a site sends (`src/obsidian/pianofile.ts`).
- *Where the file is missing.* Whoever builds the plugin into a vault has the file. Obsidian's
  installer carries three files, and a sync may do the same. Then the file is fetched from the
  repository: first at the very state the plugin was built from, an address whose content never
  changes, then at the newest state. It is written beside the plugin and a line on the screen
  says so. Where it cannot be had, a line says that once in a sitting, and the app's own plain
  tones play.
- *Nobody is asked before a note is wanted.* The app asks no other site of its own accord.
  Opening it looks only beside the plugin. The repository is asked when a note is first wanted.
- *On the web page* the recordings are one file beside the page instead of letters inside the
  script. The browser keeps it with the rest of the app, so the piano is there without a
  connection, as it was.

**What it does to the start**

Measured in Obsidian 1.15.1 with `e2e-obsidian/measure.ts`: the plugin of the version before and
this one, in turn, in three rounds. The last round had twelve starts of each.

| | 1.6.3 | 1.6.4 |
| --- | --- | --- |
| `main.js` | 5.07 MB | 3.30 MB |
| The plugin's share of Obsidian's start, by Obsidian's own count: middle of 12 starts | 60 ms (55 to 146) | 50 ms (34 to 110) |
| The same in the two rounds of 5 starts before | 65 and 61 ms | 53 and 45 ms |
| The first click on the icon until the first screen: middle of 6 | 149 ms | 126 ms |
| The same in the two rounds before, 3 each | 147 and 149 ms | 147 and 130 ms |
| The same on a processor made six times slower: 6 times, and before 2 each | 977, and 915 and 941 ms | 864, and 1,063 and 1,018 ms |

What can be said: the plugin's share of the start is smaller by about a hundredth of a second, in
all three rounds. Obsidian reads the whole file and goes through it when it starts, although
nothing of the app runs before the icon is clicked, so a lighter file is a quicker start. The
first click is the same or a little quicker. On the slowed processor the rounds do not agree, and
nothing can be said.

**The tight rows on phones**

Eight places, all older than the version before, which had listed them:

- *The kinds of a recording.* The words of a kind stood beside the bars that say how many of its
  notes come out right, in columns of fixed width. Now the bars go below the words where the two
  have no room side by side.
- *The question above them and its button,* the same way.
- *Rows of the settings that end in a switch.* The switch was held beside its words however
  narrow the page. Now it goes below them, to the right.
- *The line of the first card beside its picture.* The picture goes below, and only where the
  line would otherwise stand in a sliver: with the largest letters on a phone.
- *The rows of the hits.* Every row breaks the same way, so the bars stay comparable.
- *The three buttons for the clef* are columns of equal width, as many as fit.
- *The tiles of the first page* in the two Folio looks kept their full margins however narrow
  the tile, and a line of words stood in what was left. Now the two side margins together are
  never more than a sixth of the tile.
- *The steps to a newer song* on the narrowest phone with the largest letters: the number of a
  step stands above it there, and a button gives some of its margin to its words, so that
  "MuseScore.com" stays in one piece.

**Run**

| Check | Result |
| --- | --- |
| Type check, also for names that nothing uses | clean |
| Unit tests | all 1,999 pass: the 1,978 of the version before and 21 new ones. Before anything is published they run again in four time zones, and on Windows |
| Browser tests of the web page | all 375 pass, in one pass: the 372 of the version before and three new ones |
| Tests inside the real Obsidian (1.7.7, 1.9.14 and 1.15.1) | all 62 pass in each: the 58 of the version before and four new ones |
| The file at its real address | fetched by hand from the repository, at the newest state and at the state of the version before: 1,347,408 bytes, and the fingerprint is the one in the code |

**What the new tests do**

1. *Pressed words on phones* (`e2e/look.spec.ts`, 1 more). The walk of the version before, on 16
   settings of a phone: the dark Folio look with ordinary letters at 320, 360, 390 and 440 px and
   with the largest at 320, 360, 390, 414 and 440, its light sibling with the largest at 320, and
   two looks with narrow buttons at six more. That is 928 pages in 55 seconds. Before the mends
   it reported 116 places. Now it reports none.
2. *The same inside Obsidian* (`e2e-obsidian/plugin.spec.ts`, two tests look at more). The pane
   beside a note also shows the page of a recording, the hits, the page for writing a tune and a
   page of the settings. And the test of Obsidian's phone form looks for pressed words on each of
   its pages.
3. *The address on the button* (`e2e/nowplaying.spec.ts`, in the test of the steps). On a phone
   of 320 px with the largest letters in the dark Folio look, "MuseScore.com" stands on one line.
4. *The clock while a piece is held* (`e2e/nowplaying.spec.ts`, 1 more). See the faults found on
   the way. The page's timers are in the test's hand, so it does not depend on luck.
5. *The piano's file on the web page* (`e2e/piano.spec.ts`, 1 more). The recordings come as one
   file from the page's own place, no other site is asked, and with the connection cut and the
   page loaded again a key is still a recording. The test that measures 22 keys now also says
   that each of them was a recording and not one of the app's own tones.
6. *The piano's file inside Obsidian* (`e2e-obsidian/piano.spec.ts`, 4 new). (a) As the build
   leaves it: `main.js` under 4.5 MB, four files, a key is a recording, no site was asked and
   nothing was said. (b) Where only three files arrived: nothing is asked for two and a half
   seconds after the app is opened; the first note asks one address, the one of the state the
   plugin was built from; the file is written beside the plugin; a line says so; and after the
   app is closed and opened again it is read from there and nobody is asked. (c) A file cut
   short, a page that wants a sign-in, and no answer at all: nothing is played from any of them,
   that is said once, and the first press after the right file can be had brings the piano.
   (d) A place that keeps another piano is asked once in a sitting, and again after the plugin is
   switched off and on.
7. *The parts by themselves* (`tests/piano-file.test.ts`, 14, and `tests/piano-fetch.test.ts`, 7).
   Which file passes for the piano: not a shorter one, not a longer one, not one of the same
   length with one byte changed. Who is asked, in which order, and what is kept. What is said,
   and how often. The addresses for a copy of the repository under another name, for one built
   without its history, and for one that is kept somewhere that hands out no single files. The
   limit of the build. And who asks when: once however many notes want it, only beside the app
   until a note is wanted, not again with every note where it cannot be had.

**Faults put in on purpose**

47, each alone.

*For the rows on phones, 12:* the kinds of a recording in fixed columns again; their words as
narrow as they come; the question beside its button; a switch that stays beside its words; the
card's line beside its picture; the hits in a fixed column; three clef buttons on one line; a
clef button narrower than its name; a tile's full margins; the number of a step beside it; a
button's full margins; and the clock of a held piece from the last look. Eleven were noticed by
the test that was written for them. The twelfth, the number beside its step, was not seen by the
walk, because the second rule of the same block covered for it. The check of the address on the
button saw it.

*For the piano's file, 35:* 22 against the unit tests, 5 built into the web page, 8 built into
the plugin and run in the real Obsidian. Among them: a file of the right length passes for the
piano; whatever a site sends is taken; other sites are asked before a note is wanted; what is
fetched is not kept; a file that is there is not read; the newest state is asked before the one
the plugin was built from; every note asks again; no note ever asks again; the build does not put
the file beside the plugin; the plugin looks in the wrong folder; nothing is said; the browser
does not keep the file for a time without a connection; and the recordings travel inside the code
again.

In the first round 28 were noticed by the tests and one by the build, as it was meant to be: with
the recordings inside the code again the build stops at 5.07 MB. Three were stopped only by the
type check, because the fault left a name that nothing used. They were put in another way until
the tests had to notice, and they did. Three slipped through:

- *Two showed checks that changed nothing.* The plugin looked at the answer's number before it
  looked at the fingerprint, and the web page looked at whether the answer called itself good
  before the sound was decoded. Take either check away and nothing behaves differently, because
  the fingerprint and the decoder judge what came anyway. Both were taken out.
- *One showed a test that could not see what it was written for.* With the web page's piano taken
  away, the test that measures 22 keys still passed: the app's own tones are in tune as well. It
  now says of every key that it was a recording.

**Faults found on the way**

- *With the piano out of reach, every note asked for it again.* The new test inside Obsidian
  showed it: a place that sent the wrong file was asked with each key that was pressed, two
  addresses each time, 1.35 MB each. Now a note that finds no piano asks again after twenty
  seconds at the earliest, whoever starts a piece asks at once, and a place that keeps another
  piano is not asked twice in a sitting.
- *After "Pause" the clock of the player could show the second before.* The bar showed where it
  had last looked and put that right a moment later. On a busy computer the moment was long
  enough for a test to read "0:01" where the piece stood at "0:02". The bar now reads the place
  from the player in the same drawing in which it says "Go on".
- *On the narrowest phone with the largest letters "MUSESCORE.COM" was broken in two* on its
  button. Seen in a picture, mended with the rows above, and kept by the check named above.

**The three standing questions**

1. *Where does what it stores live, and how does it come back?* One file more is kept, and it is
   not the learner's: `piano.mp3` in the plugin's own folder. It can be deleted at any time. The
   next note fetches it again. The practice record and the plugin's settings are not touched. On
   the web page the file lies in the browser's store of the app, where the script that held it
   before lay as well.
2. *How does the learner's own material get in, and get corrected?* As before.
3. *Does every colour come from the list, and does every state have a sign other than colour?*
   Nothing was added that carries a colour. That the piano was fetched, or could not be, is said
   in words.

**Not proven here**

Whether Obsidian's own Sync carries the fourth file or leaves it behind: its documentation does
not say, and no vault here is kept by it. The app is ready for both. The fetching itself ran
against a pretend repository in the tests. The real address was asked by hand and gave the very
file, but no real second device has fetched it yet. A phone: the fingerprint is taken by a part of
the browser that all three versions of Obsidian for computers have, and Obsidian for phones was
not tried. And the vault build on Windows writing four files is first seen when this version is
built into a real vault.

## The list of free pieces renews itself (26 December 2026)

A job (`.github/workflows/list.yml`) makes the list of free pieces anew on every day on which one
of the three libraries has changed, and puts it on a branch of its own, `lists`. The app looks
there once a day when "Add a song" is opened. It takes only a list whose length, fingerprint and
every line pass (`src/engine/songs/freshlist.ts`), and says under the search box what the device
has. "Look for new free pieces" in the settings switches the look off.

From this entry on the log is short, and the whole suite is run by GitHub on each push, which
publishes nothing if a test fails. Here only what touches the change is run.

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 2,147 passed in 99 files (148 on the list), the same in four time zones |
| Browser tests on the list, its switch and the pages it touches | 21 new ones passed |
| The full browser pass | stopped after 224 of 396, none failed |
| Inside Obsidian 1.15.1 | the 2 new tests and the 4 on adding songs passed |
| The job, each step by hand against a pretend GitHub, with the real libraries | works, also on a machine with nothing installed |
| Faults put in on purpose | 111, one at a time. 110 are noticed. The one left changes nothing on the screen |

A fetched list is a copy of what lies at GitHub, in a store of its own (`reprise-lists-v1`). It
is no part of the practice record, whose shape is unchanged. One setting was added, and a record
without it reads as switched on.

Not proven here: the job on GitHub itself (its first run comes once this version is on the main
branch), Obsidian on a phone, and a connection so slow that the list takes over twenty seconds.

GitHub's first pass of this version stopped at one browser test, and nothing was published. On
the song page the button said "Play it" until the first note sounded, so a second press in that
moment began the piece anew instead of stopping it, and the test pressed in that moment on
GitHub's machine. The button now turns to "Stop" at the press. The seven tests on it pass here,
and the four inside Obsidian.

## Each part on its own instrument, and every instrument under your own keys (26 December 2026)

Twenty-three instruments, each a few recorded notes in one small file (`borrowed/instruments/`,
made by `scripts/instruments.py` from three collections that were given away free of any
condition). A part of a piece is played by the instrument its file names
(`src/engine/score/players.ts`), and "Each part on its own instrument" in the settings gives every
part back to the piano. The page "Instruments" puts any of them under a keyboard at the cable, the
keys on the screen or the letters of a computer, and a note lasts while its key is down
(`src/features/instruments/`). No instrument travels with the app: a file is fetched when it is
first needed, and where it cannot be had the piano plays.

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 2,160 passed in 100 files |
| Browser tests: the new page (cable, pedal, screen keys, a cut connection), the setting, the lists that go through every page | passed, after two mends (below) |
| Inside Obsidian 1.15.1 | 5 passed: a trio fetches its three instruments once and checks each fingerprint, the page plays from the kept file, the piano as before |
| Two notes of each instrument, recorded where the sound leaves the page | pitch, start and loudness as the README says under "Measured" |
| A whole movement (Beethoven's fifth, the first, as Mutopia has it), its first 90 seconds | first sound 0.45 s after the press, 2,137 notes, none handed over late, memory from 59 to about 101 MB |
| Pictures of the new page, the offer and the song page, wide and on a narrow phone with large letters | looked at, nothing cut |

Found by going through real pieces part by part, and mended: parts called "Five" or "Ten, right
hand" now carry the name of their sound, a staff of a viola is no "hand", and a bass line that was
typed in with the violin's sound is played by the cello, because a violin has no such notes.

Found by the lists that go through every page, and mended: on a phone the name of the page before
("Instruments") was broken in two on the way-back button, and now ends in three dots where it has
no room. The computer's letters stood on the keys of the new page whether wanted or not, and now
follow the setting for them like every other keyboard in the app.

One setting was added, and a record without it reads as switched on. The shape of the practice
record is unchanged. A song keeps what its file said about its parts in a line of its own text, so
songs that were added before this version stay with the piano until they are added again.

Not proven here: how it sounds to ears (a held note of ten seconds, strings in place of singers),
Firefox and Safari decoding these files, Obsidian on a phone, a real keyboard at a cable with the
new page, a slow connection, and the last five minutes of that movement.

GitHub's first pass of this version stopped at one browser test, and nothing was published. An
older test listened for the sung line of a song on the piano. That line is played by a violin
now, which is what this version is for, and the test listens for that instead.

## The drums of a file: kept, played on a recorded kit, switched off, put right on a grid (26 December 2026)

Version 1.8.0. The drums of a MuseScore, MusicXML or MIDI file come in with its notes. A song
keeps them in one line of its text, and a kit of 45 recorded sounds plays them. Every part and
the drums have a switch on the song's page, the song's own drums keep the beat in timed practice
in place of the click, and a grid of sixteen steps changes them or gives a song drums.

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 2,174 passed in 101 files |
| Browser tests: the main path (a file with drums is added, heard, each part switched off, a bar changed on the grid and kept), the two new settings, the older tests that listen to pieces, the lists that go through every page | passed |
| Inside Obsidian 1.15.1 | 2 passed: without a connection a song plays without its drums and says so, with one the kit is fetched once and kept |
| A made-up song of six minutes with drums, played to its end | first stroke 0.6 s after the press, 2,340 strokes and 900 notes, none handed over late, the last stroke where it belongs, memory from 19 to 49 MB |
| A plain groove against a plain phrase of the piano, by the broadcasters' measure of loudness | about 3 units under the piano, the guard at the loudspeaker idle |
| Pictures of the grid, the switches and the offer, wide, in a narrow pane, on a phone and on the narrowest phone with large letters | looked at; the grid was built again after the first look (below) |

Found by its own tests, and mended: a last stroke that falls on the first beat after everything
else got no bar in a MIDI file. The rimshot was packed and no drum played it. A strength outside
what MIDI allows was kept as it came.

Found by looking at the pictures, and mended: on a wide screen twelve of the sixteen steps of a
bar were in sight, and on the narrowest phone one. The steps now share the room that the names
leave, the names take two lines and small letters where room is short, and a phone shows ten
steps with the rest a push of the thumb away. The plugin told of missing drums that the piano
would play instead, which it cannot.

Found by the checks of the style sheets, and mended: the grid asked the width of its box in a
measure that means Obsidian's page inside Obsidian.

Two settings were added, and who rests in each song is kept beside them. A record without them
reads as before, and the shape of the practice record is unchanged. A song's drums are a comment
line in its own text, so an older version of the app plays such a song without them.

Not proven here: how the kit sounds to ears, files with drums from MuseScore itself (only made-up
ones in its format were read), Firefox and Safari decoding the kit's file, Obsidian on a phone,
and drums beside a real microphone.

## The guitar: a tuner, eight chords, changes against the clock, strumming, the first frets (26 December 2026)

Version 1.9.0. The page "Guitar" hears a six-string guitar through the microphone: a tuner, the
first eight chords with diagrams of our own, one-minute changes between two chords, strumming
against the metronome, and the notes of the first frets, found by playing or by tapping. How it
hears, and every figure measured, is in the README under "Guitar".

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 2,186 passed in 102 files |
| Browser tests: the guitar's own five (the tuner and the tuning exercise, a chord from memory, one-minute changes in a real minute, strumming and "find it", a chord that is due in a session and "Skip guitar"), the five that walk every kind of page, and the older ones that the guitar's arrival touches (home page, skill map, settings, sessions of one kind of practice) | 33 passed |
| Inside Obsidian 1.15.1 | 2 passed: every screen opens in a tab and nothing is wider than the tab, and the looks work |
| The ear on made-up guitars | through a microphone that gives everything, a tenth and a thirtieth: every strum found, every change counted. 88 squeaks of fingers, none read as a strum. The metronome's click, at nine tenths of all a microphone can take, never taken for a strum |
| Pictures of the Guitar page and its five exercises, wide in the dark look and on the narrowest phone with large letters | looked at; mended as below |

Found by its own tests, and mended: the fretboard ran twelve points off the side of the narrowest
phone, and the word "open" under it broke in two (the column is now named 0, as tablature names
it). A chord that had been tried never came back in a session, because the guitar's pages did not
note that the microphone works. The page fetched the guitar's recordings when it was merely
opened, which inside Obsidian it must not: they now come with the first sound asked for. And a
session of guitar alone was offered before the guitar had ever been tried.

Found by reading the ear once more before the release, and mended: a strum had to reach a fixed
loudness, and so had a string in the tuner. The app asks the microphone for its sound unlevelled,
so a faint microphone would never have reached either, and both would have been deaf on it. Both
are now held against the quietest moment that the room has given. A squeak of fingers between two
chords was read as a strum. And the tuner named the neighbour of a string that is far off its
note, with advice that then points the wrong way: it now says that it may be the string beside it.

One setting was added: until when "Skip guitar" holds. A record without it reads as before, and
the shape of the practice record is unchanged. The guitar's skills were in the catalogue from the
start, so no name of a skill has changed.

Not proven here: a real guitar, a real microphone and a real room. Everything above was heard on
plucked strings that a computer made up. A film or talk beside the guitar is heard as well and can
be taken for strumming. A very light up-stroke over a chord that rings is missed (8 of 52 found
where it had under a quarter of the down-stroke's strength). Firefox and Safari, and Obsidian on a
phone, have not run it.

## Beats: four recorded ones to rap over, and any sound file of your own as one (26 December 2026)

Version 1.10.0. "Rap flow" plays a recorded beat under your words: one of four that come with the
app, or a sound file of your own, whose speed and bars the app finds by listening. The page
"Beats" is their shelf, and "Add a song" leads to it. How the listening works, and every figure
measured, is in the README under "Beats".

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 2,214 passed in 104 files |
| Browser tests: the two new ones (a verse rapped over a recorded beat and heard again over the same bars; a sound file of one's own found, put right, kept with the record and removed), the 19 of the flow lab and the drum patterns, the long flows, the four that walk every kind of page, and four older ones that the change touches | all passed |
| Inside Obsidian 1.15.1 | 5 passed: the flow lab, the instruments, and a beat that is fetched once, when it is first heard, and kept beside the plugin |
| The ear for beats on sound files | the five drum patterns at three speeds, the four beats as whole pieces, six minutes at 91.3 beats a minute: the speed right every time, to a few parts in 100,000 |
| A six-minute file of 7.2 MB as a beat | added in 2.3 seconds, plays after 1 second, sample for sample; the browser holds 500 MB more while it plays |
| Pictures of the shelf, the page of a beat and the page for rapping over one, wide in the dark look and on the narrowest phone with large letters | looked at; mended as below |

Found by its own tests and measurements, and mended. A recording that goes round is made anew by
the browser, every sample from its two neighbours, unless it begins on a whole sample and its
round is a whole number of samples long: both are now so. The five drum patterns had the same
fault since they were built, which dulled their hi-hats a little from the second round on: they
too go round untouched now, and a test holds every beat to it. A six-minute file lost its last
bar, because its first bar line is heard four thousandths of a second late. A flow kept its speed
as a rounded figure and so drifted away from a recorded beat. A verse rapped over the second half
of a beat was heard again over its first. And on a phone the page of a beat did not show the
beat's name.

Nothing in the stored record has changed its shape. A flow may now name a recorded beat and the
bar of it that the verse began on, one setting remembers the beat chosen last, and an own beat is
a new kind of stored item with its sound file beside the recordings. A backup made without
recordings leaves that sound file behind, and the beat then says that its file is missing.

Not proven here: no instrumental from outside has been tried, only the app's own beats and
made-up ones. Music in three beats to a bar is counted as if it had four. An own file is not
faded where it goes round. Tapping the count right is tested in its sums, not in a browser.
Firefox and Safari, a phone, and a whole song as a beat on a phone have not run it. Not built
yet: a search for free beats, the drums of a song with notes as a beat, a beat under singing.

## A search for beats that their makers share (26 December 2026)

Version 1.11.0. "Find a free one" on the page "Beats" asks Openverse, a catalogue of openly
shared works, for what is typed. A find is heard from the site it lies on and kept as a beat of
one's own, with who made it and what its maker allows. A link leads to Tidal's search for the
instrumental of a song that is sold. The README says the rest under "Beats".

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 2,220 passed in 105 files |
| Browser tests: the new one (nothing is asked before the button is pressed, a find is heard and falls silent when a beat of the shelf begins, a site that keeps its file back, a find kept with its source, the same words asked only once, nothing found, the day's answers used up), the two of the recorded beats, the Roadmap, and the four that walk every kind of page | 8 passed |
| Inside Obsidian 1.15.1 | 2 passed: a beat is found, heard from its site and kept, and its sound file lies in the vault; every screen opens in a tab |
| Pictures of the search with finds and with its answers used up, wide in the dark look and on the narrowest phone with large letters | looked at |

Found by its own tests, and mended: two files of the new part differed in their names only by a
capital letter, which a Windows disk does not tell apart.

One thing changed for every page: the app now tells no other site where it lies, whatever is
fetched or played from there (a line in the page's head). Until now that held for everything the
app fetched itself, but a sound that the browser plays from another site would have carried the
address of the page's site along.

Nothing in the stored record has changed its shape: a kept beat may now say where it was found.

Not proven here: the real Openverse has not been asked from this computer, which cannot reach
it. The search was built from Openverse's published code and is tested against answers made up
in that shape. The report on the libraries, which runs with every release, now asks it once and
fetches the first sound file it names. Whether the sites behind it let a web page copy their
files is not known, so on the web copy a find may be heard and still not be kept. Tidal's search
was not opened from here either.

## Both hands (26 December 2026)

Version 1.12.0. Seven rhythms for two fingers on the page "Time", songs on two staves that
are first waited for place by place and then played in time, and an ear that follows both
hands through the microphone where there is no cable. It was written on 25 December on top of
version 1.6.0 and is brought onto the present version here, with the recorded piano, the
instruments, the drums and the guitar. The README says the rest under "Both hands".

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 2,276 passed in 107 files |
| Browser tests: the eight of both hands (two fingers, the app waits, the cable, the microphone with the metronome coming back through the room, a hand that is left out, a small phone), and the 65 of the pages it shares with other parts: a recording into notes, time, the home page, phones | 73 passed |
| Inside Obsidian 1.15.1 | 2 passed: without a cable the app hears both hands and waits for them, and in a window of its own both hands are heard in time |
| Pictures of the rhythms, the two pads, both ways through a song with the microphone on, a run and what is said after it, the song's page and the lesson, wide in the dark look and on the narrowest phone with large letters | looked at |

Found while bringing it over, and mended: the test that counts the lessons (there are
thirty-five now), and the first two-hand piece still said that it needs the cable.

How well the ear follows two hands was measured on 25 December on 30 made-up recordings of a
piano, as they are, as a laptop's microphone hears them beside a metronome, and from across a
loud room. The figures are in the README and on the page "About". They were not measured
again: the ear's code is the same.

Nothing in the stored record has changed its shape. There is one new setting, whether the
microphone may listen for keys, and it is off until it is chosen.

Not proven here: a real piano, a real microphone or a real cable. Where both hands play the
same note an octave apart, the upper one cannot be told for certain, and an organ sound
cannot be followed at all.

## Who plays a free piece, and 709 more of them (26 December 2026)

Version 1.13.0. "Für Elise" for two guitars was played by a piano, because its file says so and
the app believed the file. Now the library's own word beside the title decides.

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 2,287 passed in 109 files |
| Browser tests that listen to pieces, instruments and drums, and those about finding and adding songs | 93 passed |
| Inside Obsidian 1.15.1: the songs | 4 passed |
| All 1,951 packed pieces read by the app, before and after | no error; 397 changed who plays, 146 of them also sound an octave lower; kettledrums in 18 |
| A phone's screen, a line of 1.5 megabits a second, a machine four times slower | the duo began after 3.8 s, all by the guitar; Beethoven's "Fidelio" overture (26 parts, 12 instruments) after 35 s, all by its own instruments |

Found on the way, and mended: 88 pieces with a first and a second ending go back in between (30
do not, because only one of their staves says so, and LilyPond would send that one back alone).
The piano stood in for an instrument that came late without a word. It does so only after 15
seconds in which nothing came, and the page names whom it stands in for.

Not proven here: a real phone on a real line.

## One player, words on the beat, and less of everything (26 December 2026)

Version 1.14.0. What plays is held in one bar on every page, with a switch and a strip for each
instrument. The four beats are songs whose instruments are recordings of their own. Words, sung
or spoken, light up on the beat. The rap pages, the drum patterns, the search for free beats and
the report on libraries are gone, and so are the tests that repeated others.

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 1,828 passed in 104 files |
| Those that count days, in four time zones | 179 passed in each, in 5 seconds instead of 300 |
| Browser tests of beats, words, songs, the editor, settings, looks, instruments and long songs | 262 passed before the cut (six of them after a repair), and the nine that were shortened again after it |
| Inside Obsidian 1.15.1: the plugin, songs, instruments and beats, settings | 25 passed |
| The four beats in Chromium, whole round and join, against the mix they were cut from | every instrument begins on the same sample; what differs is 47 to 51 dB under the music below 200 Hz and 17 to 23 dB under it above 4 kHz |
| Pictures of each new page, on a phone 320 pixels wide with the largest letters and on a wide screen | nothing broken or cut off |

Lines of code before and after: the app 106,544 and 100,818, its tests 69,229 and 55,898.

Found on the way, and mended: on a busy device the instruments of a beat could begin up to an
eighth of a second apart. In the search preview the words did not light up. A learner who
removed their own copy of the example verse would have lost the example as well.

Not proven here: a real phone, Firefox and Safari, and a sound file from outside as a beat.

## Loud and soft, and notes that grow (26 December 2026)

Version 1.15.0. The letters and wedges of a page are read from MusicXML and MuseScore files, worked
out from the strokes of MIDI files, drawn, played, and changed by hand. A held key on the page
"Instruments" grows by itself or under a finger. One more lesson explains it.

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 1,842 passed in 105 files |
| Browser tests of drawing, the editor, songs, the player, the piano, settings, instruments and lessons, with letters as GitHub's machine draws them | 143 passed |
| Inside Obsidian 1.15.1: the plugin, songs, instruments, settings | 25 passed, one of them after its list of links was brought in step |
| Every piece of the two libraries, from its file to what is handed to the sound card | 4,022 read, none fails; 2,222 of them have signs |
| The loudest 20 seconds of four large pieces, with the signs against without | 0.5 dB softer to 2.5 dB louder; what holds a piece down at its loudest came down by 1.7 dB at most |
| Pictures of the signs, of the editor, of the page "Instruments" and of the lesson, on a phone 320 pixels wide with the largest letters and on a wide screen | nothing broken or cut off |

Found on the way, and mended: 240 songs had signs at rests that are not printed, and there the
drawing library drops them. A wedge under a single note was drawn without any width. A long note
pulsed every two seconds with the stretch that carries it on.

Not proven here: nobody has heard any of it yet. In pieces that were played by hand the letters
are a reckoning, not what an editor would write.

## A song in separate sound files (26 December 2026)

Version 1.16.0. Sound files that belong together, one for each instrument, are chosen at once,
play side by side a few seconds at a time, and have a switch each. A click among them tells the bars.

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 1,848 passed in 106 files |
| Browser tests of the new page, beats, the player, songs, adding songs, recordings, the record, instruments and phones | 97 passed; the walk through every kind of page in 18 settings of width, letters and look, with letters as GitHub's machine draws them: 3 passed |
| MP3 files of 2:15 in six kinds (constant and variable, with and without LAME's first frame, 48,000 and 22,050 samples a second, 320 kbit/s), taken apart in Chromium at 44,100 and 48,000 | at the file's own rate the pieces are the whole file, bit for bit; elsewhere they join to within 6 in 100 million |
| The loudspeaker, recorded in the real app, against the sum of the files | 13 instruments: -117 dB of difference, across three joins; WAV, FLAC, M4A and Ogg: no shift |
| 14 files of 2:15 (76 MB), and of 6:12 (199 MB) | taken in after 3.4 and 14 seconds, 8.5 and 29 with the browser slowed six times; first sound after 0.2 to 0.6; 56 to 76 MB held |
| Inside Obsidian 1.15.1: 14 files, with a restart | taken in after 4.1 seconds, kept in the vault's folder, there after the restart, gone when removed |

Found on the way, and mended: the recorder of these tests sometimes gave two blocks of sound the
same number, which looked like a gap. In the vault's folder FLAC and some M4A files were kept with
the ending "bin".

Not proven here: a set that somebody bought (its names and its click are known from descriptions
only), a real phone, Firefox and Safari.

## Freestyle (26 December 2026)

Version 1.17.0. Somebody plays their own part into a song, a beat, a hit or a set of sound files:
over it while it steps back, or in a gap that opens at a bar line. It comes round, and every time
round is a take, which can be heard again in its place, kept, and written down as notes.

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 1,858 passed in 107 files |
| Browser tests: two new ones, and those of beats, sets of files, songs, loudness, instruments, the player, recordings, hits, the piano, settings, chord patterns and both hands | 113 passed |
| Browser tests of layout, colours, phones, the first page and the ways back, with letters as GitHub's machine draws them | 44 passed |
| Inside Obsidian 1.15.1: a note on the saxophone, kept in the vault, heard again after a restart | passed |
| The loudspeaker, recorded in the real app: a beat with a silent gap of two bars, against the beat without one | -129 dB of difference before the gap, -93 after it; silent for exactly two bars |
| A song of written notes with a gap, against the song without one | after the gap -60 dB of difference, ringing notes included |
| 14 sound files of 6:12 with a gap | cut at the bar line, and to within -110 dB the files themselves after it |
| Notes from the cable, heard again | within 1 to 2 thousandths of a second of where they were heard |
| The ten largest pieces that come with the app (up to 23,133 notes, 31 minutes) | ready after 0.25 seconds at most; the key found for each is right |

Found on the way, and mended: sound files that were begun ahead of time came in up to two seconds
early after a cut. Wherever a piece was taken up again, after a pause as well, notes that were
still ringing were struck again, up to ten of them at once; now they ring on from where they would
be. While the record was read anew, what was played was not written down.

Not proven here: the saxophone's sway and its joined notes by anybody's ear, the delay from key to
sound on a real computer (30 thousandths of a second on this one, without a loudspeaker), a real
keyboard at the cable.

## A line as if you told it to somebody (26 December 2026)

Version 1.18.0. One line of a song in five ways: said, sung on one breath, with the band, alone,
and early or late. Two lessons with something to hear, one slow song written for it, and the ways
to it from the page of every song with words, the page "Voice" and the sessions.

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 1,871 passed in 108 files |
| Browser tests: four new ones, with a made-up singer in a pretend room | passed |
| Lines found in 464 lead sheets with words | 5,696, nine in ten of them between 2.4 and 9.3 seconds; no syllable is left out but where the song goes back to the same words and notes |
| Syllables found in recordings of people, against where a listener had put them | 287 spoken: 83 % right, 5 % wrong, 11 % not heard; 60 sung: 79, 13 and 8 %; very fast talk: 60, 17 and 23 % |
| The same recordings, bent in time as a singer does who takes liberties | sung 76, 15 and 9 %; spoken 79, 9 and 12 % |
| The new song against 502 older ones | no melody shared: at most eight notes in a row, in another rhythm |
| The band behind a line of the largest pieces that come with the app (up to 23,133 notes) | ready after 0.14 seconds at most |

Found on the way, and mended: where a song goes back and ends in another way the second time, a
line ran from the first ending into the second, in 101 of 206 songs that go back. In the picture of
the words a pickup of half a beat was counted as a fifth beat.

Not proven here: anybody's real singing with the band in real headphones, and a real record with
taps. The finder of syllables is the only part that has heard people.

## What to hear next (26 December 2026)

Version 1.19.0. Five songs at a time by the people who wrote what somebody likes, judged before the
app says what it expected; how good such guesses are; and old favourites out of lists of what is
played most.

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 1,882 passed in 109 files |
| Browser tests: three new ones, and those of the listening and taste labs, the first page, the ways back, the look and the colours, with letters as GitHub's machine draws them | 44 passed |
| Inside Obsidian 1.15.1: the private file is taken in, five songs come, one gets its verdict, and all is there after a restart | passed |
| Invented listeners who go by the writer: what is put forward with whole records hidden | more than three in four liked, against about one in two of all |
| Forty invented listeners whose verdicts have nothing to do with the songs | the trial calls it more than luck no more often than luck does |
| The questions to Wikidata, on a small made-up catalogue in its shape and with a strict query machine | understood; the right songs come back |
| 2,500 songs to choose from, about a hundred judged | chosen in 0.2 seconds, tried on hidden records in 0.12 |

Found on the way, and mended: beside a record of which nothing is liked any guess looks good, so
such records are left out of the comparison.

Not proven here: Wikidata itself, which this machine cannot reach. Until the page has been used once
with the real one, nobody knows how many songs it finds or how long it takes. The search addresses
of the streaming services were not tried either.

## Persian singing, and a choir (27 December 2026)

Version 1.20.0. A recording of somebody who sings alone, cut at the breaths, heard slowly, and sung
back phrase by phrase; and a choir for the sung parts of songs.

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 1,892 passed in 110 files |
| Browser tests: three new ones, those that sing, play or look through every page, on the smallest phone with letters as GitHub's machine draws them | 76 passed |
| Inside Obsidian 1.15.1: a recording lies in the vault with where it was moved to, and all is there after Obsidian has lost its own storage; a flute and a singer fetch the choir | passed |
| 384 made-up flips of 25 to 80 thousandths of a second | 377 found, the other ear finds 186 |
| Half a minute of a real singer, whose line had been corrected by hand | 96.2 % of the moments right, none an octave off |
| 40 made-up answers: right, an octave lower, somewhere else, out of tune, the piano's note instead, something left out | all told apart |
| The voice of two people, slowed and moved | its colour changes by 1.5 and 1.6 dB, with Rubber Band by 1.5 and 2.0 |
| Ten minutes as WAV, ten as FLAC, twenty as MP3 | ready after 8, 13 and 19 seconds; phrase 100 begins a tenth of a second after the press |
| The choir: every key from 36 to 85 | within one hundredth of a half step, and 2 dB of its neighbours |
| The questions of "What to hear next", put to the real Wikidata once, from GitHub's machine | 20 of 20 songs known with their writers, each answer in under a second, and a web page may read it |

Found on the way, and mended: a phrase that was moved lost up to half of its flips; the app took
the echo of its own playing for a breath of the singer; and in a card, on the smallest phone with
the largest letters, the button for the microphone was narrower than its words. In the player the
line over the notes ran ahead of what lights up, by as much as the device's sound comes late: both
go by what is heard now, tried with a sound that comes 0.3 seconds late. Among the songs of a writer
Wikidata also gives the films they wrote music for, a version with new words brought in a stranger,
and a song by ten people counted for the one whose tune they had borrowed.

Not proven here: anybody who really sings avaz. Nobody has listened to the choir inside the app yet.
MusicBrainz was too busy to answer in that trial, and so ListenBrainz could not be asked.

## The first click in Obsidian, buttons that can be read, and strings that ring (27 December 2026)

Version 1.21.0. The app opens at the first click however busy Obsidian is, in one tab; whatever can
be pressed can be read in every look; a guitar's bass rings on under its tune, and the horns,
trumpets and double basses of 51 pieces are the right ones.

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 1,900 passed in 111 files |
| Browser tests of what was touched: the look and the colours, the first page, songs found and played, instruments and drums, the piano, loudness, the editor, the settings, Freestyle, recordings, solos, the guitar, with letters as GitHub's machine draws them | 136 passed |
| Inside Obsidian 1.15.1: opening, the record, the folder, the settings, the piano and the instruments | 39 passed |
| Ten clicks on the icon while another plugin reads 3,000 notes from a slow disk | before: nothing for 26 seconds, then ten tabs; now one tab and the first page within the two seconds that the clicks take |
| Everything that can be pressed on 80 kinds of page, in seven looks, at rest, under the pointer, pressed, with the keyboard on it: words, pictures, letters on keys | before: contrasts down to 1.0; now none under 4.5 to 1 (3 to 1 for large words, pictures and what is switched off) |
| The same while a song plays, after an answer, and among Obsidian's own settings, light and dark | none under it either |
| All 209 pieces for guitar or lute: how long their notes sound, against the file | more than a tenth missing in 112 before, in 2 now |

Found on the way: everything a plugin reads through Obsidian waits in one queue behind what others
have asked for, its own settings too. The rule for a button under the pointer took away the colour
that its words were chosen for, and only the plainest seven buttons had been looked at.

Not proven here: what filled the queue on the computer where this was noticed. On a phone the app's
own files still wait in it.

## An orchestra in a hall, and pieces as they are written (27 December 2026)

Version 1.22.0. An orchestra sounds like many players in a hall and no longer like one of each; a
piece follows its changes of speed and has its little notes; and all free pieces that come with the
app were made anew from their sources, because in 87 of them something was missing, out of step or
in the wrong octave.

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 1,935 passed in 114 files, and the dates in four time zones |
| Browser tests of what was touched: songs found, played and recorded, practice on the sheet, lines and hands, loudness, drums, the settings, Freestyle and Instruments, the look and the colours on wide and narrow screens, the piano, the phone, with letters as GitHub's machine draws them | 230 passed |
| Inside Obsidian 1.15.1: instruments, Freestyle, settings | 7 passed |
| Every note of the 1,991 packed pieces against its file, 2,537,797 of them | 1,571 not heard; most of these are strokes of a drum on top of another |
| Every piece as it is found against the same once it is added | the same notes and players, none lost; the length within 2.2 % |
| The bar lines of all 2,709 pages against those that LilyPond passed | 2,595 pages the same; on nearly all others the source has longer bars than its time says |
| How long each line of a score is, and whether it fits the harmony of the others better a bar earlier or later | two scores with lines out of step, one pedal line played as notes; mended |
| What LilyPond complains about in the sources | 114 sources are left with complaints, read one by one |
| The height of every key of the 19 files of the orchestra, as the app plays them | long notes: half of them within 2.3 cents, the worst 9 cents off (the tuba's lowest 29); short strokes: nine of ten within 3.2 |
| Mozart's Symphony 25 as the app plays it against the sample that was chosen | every part within 2 dB of it |
| The fullest half minute of Beethoven's Fifth | 28 % of one core; 197 MB with all recordings, where 119 are the app's own |

Found on the way, and worse than what was looked for: LilyPond writes a file of notes whatever it
thinks of a source. A word that it no longer knows becomes a beat of silence, and what the word
stood for is missing; it says so in its log, and the log had not been read. Other things have only
changed their meaning, and it says nothing at all: `\relative` without a note, the octave behind
two voices, two players who share a staff in a source that also uses tags. Its own converter
breaks off in six sources over a slip of its own. And whole bars of rest can be gone without a
word: then only the length of the lines gives it away. Comparing the app with its files, note by
note, had shown none of that. The files have to be compared with their sources.

Pictures of the pages showed what no count had: a hyphen behind every word of some songs, held
chords as chains of tied notes, the last bar of a repeated part counted from its end. A piece in 6/4
was counted in three slow beats once it was added, and crawled at a third of its speed.

Not proven here: how the orchestra and its hall sound on a phone's loudspeaker. Which of two ways of
reading is meant where a source cannot be read without complaints (114 sources). Where the first
full bar begins stays a guess for files that do not come with the app.

## What an audit of the whole app found, the first part (27 December 2026)

Version 1.22.1. Somebody who had not built the app went through all of it. The faults that stood in
the way of practising are mended here: a song could get stuck for good, the notes were out of sight
while they played, the line above a question gave its answer away, slow pieces were asked for too
fast, the piano's pedal played through every rest, and pieces were wrong in their notes, their
players or their octaves.

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 1,946 of 1,946, and the ones that count days in four time zones |
| Browser tests of what was touched, most of them with letters as GitHub's machine draws them | 292 of 292 |
| Inside Obsidian 1.15.1: songs, instruments, gaps, piano, sheet, hands, voice, next, ways, hits, long | 20 of 20 |
| 120 made-up learners, four months each, with 6 and 15 slips in a hundred | all came through all four songs; before, 5 of 36 stood still for good |
| Every page of the packed pieces, 2,694 of them, before and after each change of the reader | no note lost, ten that were missing are there |
| 600 drawings of 200 pages at three widths | nothing beyond the edge of the picture; before, letters, bar lines and the numbers of endings were cut off |
| 734 pages of piano, 27 hours of music | of 2,209 seconds in which both hands rest 2,174 are silent; before, 1,320 |
| 1,462 songs of OpenScore, notes that one voice holds and another begins | 1,469 of 1,593 are struck once |
| Every packed page as version 1.22.0 had stored it, looked for in its piece as it is read now | 2,680 of 2,709 are found |

Found on the way. Of organ stops that a typist had imitated by doubling the notes an octave away the
audit named three pieces; there are 99. A test had asked whether an octave is right with a rule that
took an octave for right. Adding a piece again was said to bring its better reading and did nothing
where the tune was the same, which no test had tried: they had only ever added a piece once, or the
very same one twice.

Three pieces for orchestra sounded wrong to the first listener who went through them. One of them,
the Masonic Funeral Music, was played by harps, because LilyPond's name for "orchestral strings" is a
harp in a file, and its basset horn stood an octave too low. Both are mended. The balance between the
players of an orchestra has never been measured in whole pieces and is the next thing to do.

Not proven here: nobody has heard the pedal at the rests yet, or the click that counts parts of a
beat. The letters for loud and soft on the packed pages are still worked out from how hard each note
is struck, and about one in ten was never typed.

## Avaz in Farsi (27 December 2026)

Version 1.22.2. The pages for Persian singing are now called آواز سنتی, traditional avaz, and they
and their two lessons are written in Farsi, from right to left, with the English under every line.
Titles and poems stand in Nastaliq, everything else in Zar. The openings of all twelve dastgah and
avaz are opened by touching their names.

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 1,950 of 1,950, and the ones that count days in four time zones |
| Browser tests of what was touched, the look, the colours, the phone and the lessons with letters as GitHub's machine draws them | 208 of 208 |
| Inside Obsidian 1.15.1: avaz, voice, the plugin itself, settings | 21 of 21 |
| The typefaces, cut down to the letters of Farsi, against the whole ones in 60,000 made-up words | every word drawn the same; 206 KB instead of 420 |
| Every number in the Farsi of the lessons against its English | the same |
| All pages and both lessons, read in five looks and sizes, down to 320 pixels with letters of 140 % | nothing cut off, no word broken, nothing wider than the page |
| The twelve recordings, asked for from the published page | all answer |

Found on the way: the lesson about the notes a piano lacks counted shur from the note under its home,
as the table it was taken from does. Whoever grew up with shur would have heard that at once. It is
counted from the home now, 137 hundredths of a half step to the second step and 288 to the third.
Tahrir was called "a tahrir", as if it were one thing that can be counted. It is the name of the art.

One test inside Obsidian failed at GitHub, and a song dropped on the page had nothing to do with it:
the test looked at the vault before the app had made its own folder there. Here it failed in 2 of 4
tries, and with 1.22.1 in 2 of 6. It waits for the folder now, and passed twelve times in a row.

Not proven here: nobody has sung avaz into the app yet. The five places in the Golha programmes in
which Shajarian sings alone were found in pictures of the sound and not by ear. The Farsi of the
lessons has not been read by somebody who grew up with it, only a sample of the pages has.

## Avaz, after its first reader (27 December 2026)

Version 1.22.3. Somebody who grew up with Farsi has now read the pages of 1.22.2. Much of the wording
was English in Farsi letters, words of the craft stood there before anything explained them, the
numbers had no unit, and the Nastaliq looked heavy. Every button and message and both lessons are
written anew, for somebody who knows the language and has never studied the music.

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 1,949 of 1,949, and the ones that count days in four time zones |
| Browser tests of what was touched, the look, the colours, the phone, the lessons and the voice, with letters as GitHub's machine draws them | 67 of 67 |
| Inside Obsidian 1.15.1: avaz, voice, the plugin itself | 18 of 18 |
| The two halves of each line of verse at 1280, 390 and 320 pixels | equally wide |
| The Nastaliq with thinner strokes and smaller dots, against the whole one in 20,000 made-up words | every letter stands where it stood |

Not proven here: the new wording has not been read by anybody but its writer yet, and nobody has sung
avaz into the app.

## Avaz for somebody who begins (27 December 2026)

Version 1.22.4. For whoever knows Farsi and is new to this music it was not clear what to do on the
pages. The first page has one button now, right at the top: it fetches the opening of Mahur and plays
its first phrase. On the page of a phrase there is one thing to do at a time, listen, sing, see how it
went. Four words are explained with something to hear beside each, and all the rest is folded away.
All of the Farsi, about 530 lines with the two lessons, is written the way it is spoken.

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 1,954 of 1,954, and the ones that count days in four time zones |
| Browser tests of what was touched, the look, the colours, the phone, the lessons and the voice, with letters as GitHub's machine draws them | 61 of 61 |
| Inside Obsidian 1.15.1: avaz, voice, the plugin itself | 18 of 18 |
| The real opening of Mahur, cut at 8 seconds | 18 phrases of 3.5 to 7.8 seconds; at the breaths alone 15, the longest 12 seconds |
| 144 made-up beginners who sing these phrases rightly, faster and slower | all of them are told that it was right |
| 288 who hum one single note instead, as long as the singer or longer | none is told that it was the same tune, and none that they stopped too early |
| 68 who really stop before the end | 44 are told so, and 12 that it was too little to be judged |
| The pages at 1280, 390, 360 and 320 pixels, light and dark, with letters of 140 % | nothing cut off, no word broken, nothing wider than the page; on a phone the button is there without scrolling |

Found on the way, partly by the audit: the button lay below the first screen. After the last phrase
the page came back scrolled down. A single hummed note was called the same tune in another place,
and whoever hummed on was told that they had stopped. A phrase was said to have tahrir where the
voice only leapt once here and there.

Not proven here: nobody has sung avaz into the app. The made-up beginners sing a plain tone.

## Room under the titles, and the button on a low phone (27 December 2026)

Version 1.22.5. The audit went through 1.22.4 on six screens. On a phone the lowest dots of four
titles in Nastaliq stood on the small line below them. Now only the title of the first page, from
which nothing hangs, has that line so near. And where a phone is too low for the poem and the
button, the poem stands below the card one begins with.

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 1,954 of 1,954 |
| Browser tests of what was touched, the look, the phone and the lessons, with letters as GitHub's machine draws them | 33 of 33 |
| Inside Obsidian 1.15.1: avaz, the plugin itself | 17 of 17 |
| The ink of 27 titles against the ink of the line below, at 390, 360 and 320 pixels | 3 to 42 pixels apart |
| The button at 390 by 664, 375 by 553, 360 by 640 and 320 by 568 pixels | seen without scrolling |

## Whoever has the tune, and plain names (28 December 2026)

Version 1.22.6. The picture in the search followed one part, also while that part had nothing but
rests. It shows whoever has the tune now, a few bars at a time, with the player's name above the staff.
In the art songs of OpenScore the singer's line was played by an oboe, because the app read only the
number for the sound card and not the line beside it that says "voice": it is sung now. Everybody has
one plain name, the same one everywhere.

Found on the way, in pictures: "Look closer" glides to the line that sounds, and every note began the
gliding anew. Quick notes ran away from it, and the line that was played stood cut off at the top.

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 1,967 of 1,967, and the ones that count days in four time zones |
| Browser tests of the search, the songs, the player, the settings, the looks and the phone, with letters as GitHub's machine draws them | 173 of 173 |
| Inside Obsidian 1.15.1: songs, piano, instruments, settings, what to hear next | 14 of 14 |
| Who has the tune, against scholars' notes on 2,890 bars of eleven symphony movements | right in 80 of 100 bars, first violins alone 64; as calm as the picture is, 77 of 100 |
| The part a piece begins with, on 4,658 pages, held against the version before | 146 changed: sopranos for tenors in part songs, the right hand for the feet at the organ, violins for a flute that rests |
| The names in the list of parts against those in the player, all pieces | no difference left (59 before) |

Not proven here: who has the tune was only held against symphonies. In music for one keyboard the
picture stays with the staff that looks most like a tune. The choir sings also where one person should.

## The singer holds the notes, and the mark on time (28 December 2026)

Version 1.22.7, after somebody had used the Persian pages. The ladder of an avaz played its notes and
the keys beside it with one tone made by the app. Now a rung is a note that the singer held, cut from
the recording and brought to exactly its height, and the keys are the recorded piano. Where only the
notes were kept, a cello plays them. What explains the ladder no longer goes away when it is touched.
Every part of the app that is folded away stays the way it was left until the app is closed. The small
hamza over ه is gone from all Farsi.

The mark that goes through the picture of a phrase came late. Two loops followed the sound, one after
the other, and nothing allowed for the time until a screen shows what was drawn. There is one loop now,
and it draws the mark where the voice will be when it is seen.

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 1,969 of 1,969, and the ones that count days in four time zones |
| Browser tests of avaz, and all that open a part that is folded away | 29 of 29 |
| Inside Obsidian 1.15.1: avaz | 1 of 1 |
| The mark against the pitch that comes out, three phrases at each of four speeds, before | 13 to 17 ms behind when drawn, and seen one or two pictures later still |
| The same now | drawn 33 to 35 ms ahead, which is two pictures of the screen, at every speed and for five kinds of files |
| The drawn line against the changes of note in the sound | -1.4 to +2.8 ms |

Not proven here: a real screen, and headphones that do not tell the browser how late they are.

## What on earth was that? (28 December 2026)

Version 1.22.8, after somebody had looked at the Persian pages and found their recordings low-key. The
twelve openings are study recordings: good to learn from, and nobody stops for them. The page of
traditional avaz now begins with eight moments of famous singers, each played from its second by
YouTube's own player. For Homeyra, Iraj and Hayedeh it leads to the minutes of the Golha programmes
in which they sing avaz itself, and no longer only a song.

No program and nobody who has not listened can say which moments are astonishing. So each one was
taken because of what others wrote or did, and the page says what: seconds that listeners wrote
down under a film, the part of a film that is played again most, the words of the radio station
that filmed it, of the archive or of a singing teacher. A summit in the curve of what is played
again was only believed where the curve climbs to it over several points.

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 1,971 of 1,971, and the ones that count days in four time zones |
| Browser tests of avaz, the looks, the colours and every page, with letters as GitHub's machine draws them | 37 of 37 |
| Inside Obsidian 1.15.1: avaz, the plugin itself | 18 of 18 |
| The eight films in the frame that the page makes, on the web page that is live, in a real browser and over a real line | all eight show their first picture and no error |
| Before the press | no other site is asked for anything |
| The two halves of the three verses, at 1280 and 390 pixels | equally wide to within a pixel |

Found by the tests: small letters under the pointer were too faint on the names of the singers, two
files had names that Windows takes for the same, and on most phones the first button stood below the
edge of the screen. There the verse now comes after it.

Not proven here: how any of it sounds. Inside Obsidian the film comes by way of a page of Obsidian's
own that answers only Obsidian, and that page could not be reached from here. Its address was
compared with the one in Obsidian's own code.

## Every piece like the two that were approved (28 December 2026)

Version 1.23.0. Two files had been made with much care and little code: the first movement of
"Spring" with three birds that can be told apart, and a duet from "The Magic Flute" with one real
person for each singer. They were listened to and approved. Now the app plays every piece like them.
Slurs, dots, trills, letters, words, repeats, holds and rolled chords are taken as they were typed,
and no longer worked out from how hard a note is struck. Whoever sings is one person, two, or a
choir, as the piece wants it. Speeds were held against the page and against recordings. The
instruments, the singers and the piano are FLAC now. All sound files lie in a folder of their own,
and one button fetches every one of them.

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 2,041 of 2,041, and the ones that count days in four time zones |
| Browser tests of what was touched: instruments, songs, pieces, the settings, long songs, what plays now, the piano, drums, guitar, chords, the phone, looks and colours, and the lessons below | 203 of 203 |
| Inside Obsidian 1.15.1: instruments with their old files, songs, the piano, the lessons, the plugin itself | 28 of 28 |
| The first movement of "Spring" as the app plays it, against the approved file, bar by bar | each of the 83 bars within 1 dB, but for seven over one held bass note: the tool that made the file had played it twice |
| The duet against its file | as loud as a whole; both singers and the violins within 3 dB, note for note |
| Left against right, by ear, in all 77 pieces with an orchestra, 287 stretches of 24 seconds | half of them within 0.3 dB, nine out of ten within 0.9, the worst at 2.3 |
| 226 recorded long notes against their keys | nine out of ten within 3 hundredths of a half step |
| Songs that were added with versions before | 2,654 of 2,694 pages and all 1,462 art songs find their page again |
| The plugin's main file | 4.46 MB; it may have 4.5 |

Found on the way, and mended: 15 pieces played everything twice, because the typist had written the
repeat into the file and under the page as well. In eleven art songs a hidden number of the program
that typed them won over the speed that is printed. In 216 of them two versions of the same line
sounded at once. A harp that stands for plucked strings sat at the very edge, and two pieces leaned
to the left by 4 to 5 dB. The birds of "Spring" sang as softly as the echo before them, because no letter
on such a page says that an echo is over: "Solo" and "Tutti" say it now.

Not proven here: nobody has listened to all of it. The sounds have not been tried on a phone or in
Safari. "Da capo" and "Dal segno" are printed and not taken.

## How a piece works: three subjects on real pieces (28 December 2026)

Version 1.23.0. The lessons said what music is made of and nothing about what a piece does with it.
A new part begins to close that gap: several tunes at once, on the birdsong of Vivaldi's "Spring";
musical sentences, on the "Ode to Joy"; and what comes back, on the whole first movement of "Spring".
Three pages of five steps each, the ear game "Which line?", five lessons, and eight things to try by
ear. What a page counts is found in the notes when it is opened, and the tests hold it against the
files of the pieces.

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | as above |
| Browser tests of what was touched: the part, the lessons, the ear games, the map of skills, the ways back | 42 of 42 |
| Inside Obsidian 1.15.1: the part, the plugin itself | 17 of 17 |
| The pages at 320 pixels with letters of 140 % | nothing wider than the page, no button under 44 pixels |

Found on the way: the switches of a step showed who had played in the step before; a piano played the
tune of the "Ode to Joy" alone, because a page of one voice cannot know that it is one of a choir;
several sentences said more than their sources do. All mended.

Not proven here: nobody has heard any of it. Whether the levels of the game are too easy or too hard,
and whether the things to try let one hear what the lessons say listeners heard, is for an ear to say.

## Nastaliq with a clean edge (28 December 2026)

Version 1.23.1, after somebody had looked at the titles and verses on the Persian pages: Nastaliq is
cut by a reed, and here it looked soft at its edges, with its dots pulled apart. 1.22.3 had thinned
the strokes and moved the dots, because the letters looked heavy. That was the wrong end of it: the
typeface is as it was drawn again, and the words that the app itself writes in it are shapes now.

| Measured | Before | Now |
| --- | --- | --- |
| Smooth joints of the outlines that had become kinks of more than 6 degrees | 2,379 of 22,838 | none: no outline is changed |
| Light letters on the dark page, on a screenshot from Windows, against their true area | 19 % fatter, with a blue and an orange edge | filled exactly, no colour at the edge |
| Size of the first verse on a computer | 30 pixels | 43 pixels |
| The plugin's main file | 4.461 MB | 4.483 MB of the 4.5 that it may have |

The verse that stands in two lines on a phone has more room between them: a dot of the first line
touched a stroke of the second. The section with the famous singers is called "Unforgettable
moments" now.

Not proven here: the screen it was seen on. What Windows does to letters was imitated after that
screenshot, and a shape is no letter to it.

## Bars of one size, and the words in plain English (28 December 2026)

Version 1.23.2. Whoever followed a piece while it played saw its bars and notes grow and shrink from
one line to the next. Tried on 196 pieces of the free ones, at the width of a phone, with the words
that 1.23.0 had put over the notes and without them: the words had a part in it, but the cause was an
older one. Each line of bars was stretched to the edge of the page by itself, and a crowded one drawn
smaller. Now the whole piece decides once how wide a beat is. And every word over the notes has its
meaning on the same page: 3,743 different ones were counted on the pages of the free pieces, and
looked through.

| Measured | Before | Now |
| --- | --- | --- |
| Pieces of 196 whose notes change size by more than 2 % while they play, on a phone | 78 (58 without the words) | none |
| Pieces of 196 with a bar that is wider than a phone; the page then moves sideways with the music | 0: it was squeezed | 10 |
| Pieces with repeats in which the picture loses its place once a part comes again | 749 of 751 | none |
| Words over the notes that are explained or are English | none | 21,606 of 21,914 |

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 2,048, all pass |
| 189 of the browser tests, all that draw or play notes | all pass, two of them with new expectations: a piece may be drawn up to a fifth smaller where that brings another bar onto each line |
| A word pressed inside Obsidian 1.15.1 | says what it means beside itself |
| The plugin's main file | 4.445 MB of the 4.5 that it may have |

The drawing library's own way of spacing by time knows no bars, so the app has its own now
(`src/engine/score/room.ts`, `src/ui/grid.ts`), and the half of that library that the app never used is left out.

Not proven here: a real phone. The meanings are written by the app's makers after the usual music
dictionaries' sense, and nobody who teaches music has read them through.

## Ten lessons on avaz, with real voices (28 December 2026)

Version 1.24.0. The page of traditional avaz had two lessons whose sounds the app made itself, and four
words explained with the same sounds. Now ten lessons lead from one breath to a whole avaz. All of them
are built on studio recordings of one singer, which the app fetches to the learner's device: a passage
is heard first, its line is drawn while it sounds, and only then is it explained. The four words are
sung by the same singer. Each of the eight famous moments has a question to listen with, and leads to
the lesson that answers it. Every recording gets a map of its breaths, a file of one's own too, and
that has a card of its own on the page now.

| Measured | |
| --- | --- |
| Lessons, and how long they take to read | 10, of 5 to 9 minutes |
| What the lessons say of the recordings | measured in them by the app's own ear. In Mahur, for one: 15 breaths, 11 of which end on the home note |
| A file of ten minutes, opened as one's own | its 104 phrases and the map of its 50 breaths are there after 8 seconds |
| The texts of all 53 lessons in the plugin | packed now, and unpacked in 9 ms |
| The plugin's main file | 4.372 MB of the 4.5 that it may have, 0.073 MB less than before |

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 2,059, all pass |
| 77 of the browser tests, all that touch these pages | all pass. In the lessons a made-up singer stands in for the real one, and no test asks the archive |

Not proven here: nobody has sung into the lessons yet. The lines and numbers are the app's own
measurements, and no musician has listened to the passages with the texts beside them. A recording
with much echo misleads the ear: in ten minutes of one the drawn line fell far below the voice 156
times, for about 70 thousandths of a second each. That is mended next.

## The page goes along with the music, and lets go (28 December 2026)

Version 1.24.1. Whoever scrolled while a piece played was pulled back by the next note, and the line
that sounded wandered down to the edge of the page before the page jumped after it. Now that line
stands at the top, a hand on the page takes over for good, and a button leads back. Mended with it:
"Look closer" stopped the music, the notes left the page half empty, nobody could choose whose notes
to see, many a button looked like a link, and "Add a song" opened without the cursor in its box.

| Tried with the first movement of Vivaldi's "Spring", 82 bars, in windows 1,038 and 390 pixels wide | |
| --- | --- |
| Played on a song's page, in the sheet and on a phone, and scrolled with wheel, keys, scroll bar and finger | the line that sounds is always seen; once the page is scrolled nothing moves by itself; the button brings the line back within a second |
| "Look closer" opened while it plays, and closed seven seconds later | the music plays on, lit in the sheet and in the list |
| Width of the notes in a find | 794 of 800 pixels; 302 of 306 on the phone |
| Empty room under them | none, on every page of the piece |
| All 82 bars shown at once in the sheet | after 0.2 seconds |

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 2,069, all pass |
| Browser tests | all 344 pass. They found one fault of this version, now mended: while it played, the editor turned its page once and then no more |
| Inside Obsidian 1.15.1 | all 64 tests pass. The note beside the record is a Markdown file there now, and the text file of old goes if nobody has written in it |
| The plugin's main file | 4.380 MB of the 4.5 that it may have |

Not proven here: a real phone, and a touch screen under a real finger.

## Pieces go back where they say, and everybody waits at a fermata (28 December 2026)

Version 1.24.2. A check of everything had found faults that were mended for most pieces and not for all of
them. Five are finished here, in every kind of piece: the free ones, the art songs, the old popular songs and
files of one's own. "D.C.", "D.S.", "Fine" and "Coda" were printed and not followed, so that a minuet stopped
after its trio. Everybody waits at a fermata now, over a rest too. Two notes with strokes between them are
struck in turn. Turns and trills in files of MuseScore 4 are read. And the last free pieces that were not what
their sources say are made anew.

| Measured on all 4,321 pages | |
| --- | --- |
| Pages with words or signs that send whoever plays back | 259, each looked at. 168 of them go back now, and that is 3 hours and 11 minutes of music that nobody heard before. In the others all of it is written out, or the words lead to another page |
| Bars with a fermata | 3,842, and everybody waits in each |
| Two notes in turn | 2,419 pairs in 95 art songs, up to now two long notes |
| Turns and trills of MuseScore 4 against the same songs in MusicXML | 715 of 717 the same |
| Free pieces made anew | 274, the other 1,716 are the same as before to the last byte |
| Notes that ended too early, against the free pieces' own note files | 16,559 of 2.5 million, before 28,979 |

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 2,081, all pass |
| 85 of the browser tests, all that show or play notes | all pass. One of them, keys struck at once through a cable, failed while four ran side by side, and passed three times alone |
| The plugin's main file | 4.399 MB of the 4.5 that it may have |

Left as they are, each for a reason. Eight pieces send whoever plays to another page of a book, or to another
piece in it (Mutopia's 408, 409, 462, 518, 520, 1422, 1507 and 2224), and the app plays page by page. On two pages
(1855 and 1860) no end is printed. In one concerto (1635) nobody ever typed the solo clarinet, and the app says so. The text
in which songs are kept has no sign for two notes in turn, so each stroke stands on the page as a note of its
own. A song with three verses or more on one tune is still sung with its first.

Not proven here: nobody has listened to it.

## Every part of the app has a door, and music of your own has a place (28 December 2026)

Version 1.25.0. The first page looked good and hid half of the app. Whole parts could be reached only through
other parts, several lay far down the page, and what a card would open had to be guessed. Every part has a door
on the first page now, with a plain name and one line that says what is behind it. The same doors stand in a
menu, beside every page on a computer and behind one button on a phone, with a search box over them. A song
that was found opens at once. A recording or notes of your own are opened in one place, or dropped anywhere on
the app, and the app asks what to do with them.

| From the first page, as presses and screens to scroll | Phone (390 by 844), before | now | Laptop (1085 by 640), before | now |
| --- | --- | --- | --- | --- |
| A recording of your own, cut into phrases | 4, 11.1 | 2, 0.7 | 4, 8.5 | 2, 0.3 |
| Persian singing | 2, 4.5 | 1, 0.7 | 2, 2.4 | 1, 0.2 |
| A well-known piece, heard | 5, 3.7 | 3, 0 | 5, 1.9 | 3, 0 |
| A recording turned into notes | 3, 4.3 | 2, 0 | 3, 2.3 | 2, 0 |
| Guitar | 1, 2.5 | 1, 0.3 | 1, 0.9 | 1, 0 |

The map, the lessons and the chord patterns lie a little lower on the laptop than before: 0.5 to 0.8 of a screen
down, before 0.2 to 0.3. The menu has them at one press from every other page.

A test reads the list of doors and refuses a page without one, a name that is used twice, a line that is too
long, and a count of pieces that is not the real one. Writing on the coloured cards stands out at 7.3 to 1 or
more, and the quiet lines at 4.8 to 1 or more, in every look.

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 2,087, all pass |
| Browser tests | all 354 pass, run in groups, 104 of them once more on top of version 1.24.2, and those that look at the pages also with the widest letters that a device may bring |
| Inside Obsidian 1.15.1 | the 33 of 64 that go through the changed pages, all pass |
| The plugin's main file | 4.42 MB of the 4.5 that it may have |

Faults of this version that the tests found, now mended: the quiet lines on a card were too faint under the
pointer; on a phone 320 points wide with large letters the menu button made the head of the page so high that
the keys of the piano left the screen; and on small phones with wide letters of their own the names
"Instruments" and "Understand" were broken in two.

Not proven here: a real phone, and somebody who opens the app for the first time.

## The signs are taught, and the lessons begin with the app itself (28 December 2026)

Version 1.26.0. Seven lessons on the signs around the notes, each with something to try, a page with 27 signs and
practice for them, which the sessions and the songs bring in. The first lesson says what happens when Start is
pressed, and the sessions begin with it. The chapters in the list of lessons fold and stay folded.

What the lessons say about the player was measured with the player itself, from the moments and strengths that it
hands to the sound machine (`tests/signs.test.ts`):

| Sign | What the player does |
| --- | --- |
| none, dot, line, dot and line | 94, 50, 100 and 75 percent of the note's time |
| >, hat, sfz | 2.5, 3.5 and 3 decibels harder than without |
| slur, on a violin | one beginning for all its notes, the last of them at 0.84 of its strength |
| fermata | half as long again, at least 0.3 and at most 1.2 seconds |
| comma | up to a quarter of a second taken from the note before |
| little note | 0.07 seconds, taken from the note before, at every speed |

Two faults of the player were found on the way and mended: a line over a note held it for 94 percent of its time
like any other note, and the last of the dotted notes under a slur was shorter than the others.

Five weeks planned for somebody made up, five minutes a day with one answer in twenty wrong: nothing comes back on
the first day, 70 percent of the time goes to what comes back after the second week, and the longest session takes
353 seconds.

Found by these tests and mended: the plugin carried the new lessons twice and grew past its limit; on a phone 320
points wide with large letters the name of a chapter was pressed into a column; on such a phone the last bar of a
long page to walk through was too narrow to press.

Not proven here: whether anybody learns a sign faster in this way, and how any of it sounds. Nobody has listened.

## A voice to look into, and a place for a recording of one's own (28 December 2026)

Version 1.26.0. In the drawn line of a singer there were gaps, and somebody who looked at them heard something there
all the same. They were right: the singer says an "sh" or a "p" there, which is only air and has no height that could
be drawn. Nothing in the app had said so, and nobody could stop in the middle and listen again. Now the first of
eleven lessons on avaz is about which sounds carry a note, with a hand on one's own throat and with the microphone. An
upright band stands where such a sound is, a key under every picture says what is what in it, and every voice with a
picture can be paused, gone on with, and heard from any place in it.

Mohammad Motamedi sings in six of the dastgahs and in three of the lessons, and one chooses on the page whose voice
one hears. A recording of one's own, or a stretch of it, can be put in a dastgah and is one more voice there. And
play, pause and stop are signs without words, in some 35 parts of the app.

The app was at fault too. In some gaps the singer was singing and the ear had lost the voice, and where a room rings
on after a note it missed most of the quick leaps. Version 1.24.0 had counted 14 leaps in the breath with which the
lessons begin. There are 24.

| Measured | Before | Now |
| --- | --- | --- |
| Quick leaps found, of 288 made-up ones | 276 | 285 |
| The same in a made-up room that rings on for two seconds | 66 | 188 |
| How long the line runs on there after the voice has ended | 0.795 seconds | 0.015 seconds |
| A recording of ten minutes, opened as one's own: until its phrases and its map are there | 8 seconds | 18 seconds |

The better ear is slower, as the last line says. Lines that were kept from an earlier version are made anew, once, when
their recording is opened.

Can the notes alone tell in which dastgah somebody sings? How long the voice stays at each height was held against
known recordings, and at best 7 of 11 came out right, for the branches of Shur lie close to each other. So the app does
not guess: it asks.

Found by these tests and mended: whoever left a lesson as soon as a step was read saw one step too few in the new list
with chapters, until the list was opened again.

Not proven here: nobody has held a hand to their throat with these pages yet, and no real voice has spoken into the
lesson. A made-up one was heard as a note of 196 vibrations a second, and a made-up hiss as air. In a room with a long
echo a third of the quickest leaps are still lost. In which dastgah each of the six pieces is sung was read, and not
heard. And nobody has listened to any of it here.

## Fingers, chords and signs on the page, and notes that are held (28 December 2026)

Version 1.26.0. Of the faults that had been mended for most pieces and not for all, 1.24.2 finished five. These are
the other four. The numbers of the fingers stand at their notes, and chord names wherever the source has them.
Triplet brackets, trills, letters and wedges make room for each other. A broken chord that is held on, or a little
note that stays down, is not struck a second time in files of one's own, and files of MuseScore 4.80, which writes
ties, slurs and wedges in a new way, are read like older ones. And no key of the harp, the plucked bass, the
marimba, the vibraphone and the glockenspiel jumps out beside its neighbour.

| Measured | Before | Now |
| --- | --- | --- |
| Finger numbers on the pages of the free pieces | 0 | 46,989, on 346 pages |
| Pages on which signs lie on each other, of 4,321, on a computer | 304 | 44 |
| Held notes struck again, in 1,623 songs read as files of one's own | 1,133 | 357 at most |
| Two neighbouring keys, the largest difference in loudness | 19 phon (vibraphone) | 5 phon (marimba) |

| Run here, for all of version 1.26.0 | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 2,122, all pass, those that count days in four time zones |
| Browser tests | all 363 pass |
| Inside Obsidian 1.15.1 | all 64 pass |
| The plugin's main file | 4.465 MB of the 4.5 that it may have |

Left as they are, each for a reason. Ten guitar pieces have no chord names in their source (Mutopia's 1656, 1657,
1664, 1665, 1667, 1670, 1671, 1672, 1674 and 1675). On the 44 pages the bracket of a triplet mostly comes near a
beam or a dot (377, 422, 2002). A note that is held from one voice into another is still struck again where neither
voice has room for it, and so are broken chords of which only some notes stay down.

Not proven here: nobody has listened to the instruments.

## The plugin in parts, and small things put right (28 December 2026)

Version 1.27.0. Obsidian goes through the whole of a plugin's code whenever it starts, whether the app is opened or
not. So what is not code has moved out of `main.js` into 21 files beside it: the texts of the lessons, the lists of
free pieces, hits and words, the sounds of the small band, the net that hears notes, the typefaces. None of them is
looked for before the icon is clicked. One that a sync has left behind is fetched when it is wanted, and is only taken
if its length and its fingerprint are right.

The space bar ended whatever played, and the place was lost with it. Now it holds what sounds, wherever in the app
that is, and goes on from the same spot. Typing a space and pressing a button that has the focus work as before.

Notes that one looked at more closely caught the wheel, and whoever wanted the buttons under them had to get past the
whole piece. Now a page shows a few lines, which go along with the music, and a window shows all of them. It keeps its
size, the notes scroll in a box of their own, and the button that closes it, the player and what else there is to do
stay in sight. It is the same window for a find, a song, a verse and an exercise. The longest page among the free
pieces, a piano part of 780 bars, is drawn whole in a second.

Where some bars of a longer piece were shown, the last of them had no line at its end, as if the piece broke off there:
it has one now. And the lesson on bars has one more step, about the short note before the first bar line and what
becomes of the lines after it.

The arrow of every list stood nearer to the edge than its text, and the arrows of the buttons beside it were tiny. The
drawn line of a voice is called a graph, and lines that only told what one had just done oneself are gone.

| Measured | Before | Now |
| --- | --- | --- |
| The plugin's main file | 4.465 MB | 3.033 MB, and 2.5 MB in 21 files beside it |
| What it adds to Obsidian's own start, the middle of 6 | 56 ms | 39 ms |
| From the first click on the icon to the first page | 190 ms | 172 ms |

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 2,126, all pass |
| Browser tests, those that the change touches | 285 of 366, all pass |
| Inside Obsidian 1.15.1, those that the change touches | 46 of 65, all pass |
| The space bar on every button that plays something, on every page | about 150, held and gone on with |

Found by these tests and mended: Chrome puts a part of the sound to sleep that nothing goes through, and what had been
held there stayed silent when it went on. Under the window the page grew shorter, and came back at another place. Once
a button was gone that had been pressed last, no key scrolled the notes or closed the window. On a phone held sideways
the window was cut off.

Not proven here: whether Obsidian's own Sync brings the folder `parts` to a second device. If it does not, the files
are fetched there. And nobody has listened to the tune in the lesson, or to how a sound is held.

## The stage, seen from above (29 December 2026)

Version 1.28.0. In the window with all of the notes "The stage" takes their place: everybody who plays, in their seat,
and whoever sounds lights up. A player who is dragged to another seat is heard from there at once, that is kept with
the song, and one button puts everybody back.

Nobody can listen here, so it was measured. Seven pieces, three with an orchestra, a choir with drums, a singer with a
piano, a quartet and a violin with chords, were played by version 1.27.0 and by this one and recorded at the loudspeaker.

| Measured | Result |
| --- | --- |
| Nobody has been moved: the largest difference between the two versions | 132 decibels under the loudest note, which is none |
| Moved from the middle most of the way to a side: that ear against the other | 7 to 7.7 decibels more (cellos 4.8) |
| How loud they are there on the whole, against before | within 0.7 decibels |
| Moved to the back | 5 to 7.3 decibels softer, with more of the hall |
| Moved in the middle of a note, or dragged about | no click |
| The stage of all 1,002 pages of the free pieces that have more than one player, in windows of four sizes | no chair and no name lies on another |
| Who sits where in a find and in the song that is made of it, 109 pieces | the same, to half a hundredth of the stage |

Two faults of 1.27.0 are mended. In Obsidian the notes could stop following the music, and "Back to the music" came up
by itself: a tab is not told when something in it has scrolled, and what the app had moved was taken for the reader's
doing. And where many words stand over the notes of a song, their meanings left room for one line of them in the window:
they stand beside the notes now.

The stage showed a third one. Dvořák's Seventh had a violin in front of its orchestra that plays alone, and that symphony
has none. Its violas play high and low, were taken for the two hands of a piano, and so there was one part for strings too
many. Parts for strings stay whole now where several play. Of all 2,698 pages of the free pieces 11 are other than before,
all of them for this reason.

| Run here | Result |
| --- | --- |
| Type check, formatting | clean |
| Unit tests | 2,132, all pass |
| Browser tests, those that the change touches | 87 of 367, all pass |
| Inside Obsidian 1.15.1, those that the change touches | 9 of 66, all pass |

Found by these tests and mended: no key of the computer reached the players on the stage. And a wheel turned over the
stage would have kept the notes behind it from following the music.

GitHub's first run was stopped by the new test inside Obsidian. Its two players rest for half of every bar of half a
second, and it looked once a second: on a quick machine every look fell into a rest, and it saw nobody play. Now it waits
until somebody does. Another test opened the page anew before a folded chapter had been kept, and passed the second time.
It waits for that as well.

Not proven here: nobody has listened to a player who was moved.
