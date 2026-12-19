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

