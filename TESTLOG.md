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
