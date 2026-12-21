# Reprise

A practice coach with a memory. Reprise listens while you play and sing, works
out what has really stuck, and brings each skill back just before you would
forget it.

It is a web app that installs like a program and works offline. There is no
server and no account: practice records, imported songs and recordings stay on
the device that made them.

**Status:** under construction, and published as it grows. Parts that are
planned and not built yet are marked "Not built yet" on the app's Roadmap
page. `TESTLOG.md` records what has been tested so far, and how.

The copy at <https://alireza-rs.github.io/reprise/> is a personal one. It
shows the latest build that passed every test, and it may move or be switched
off without notice. To use Reprise, make a copy of your own: it takes a free
GitHub account and a few minutes, and the next section says how.

## Your own copy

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
- Step 3 has to come before step 4. A run in a repository that has no site
  switched on stops at its "configure pages" step, after the tests.

## Run it yourself

```sh
npm ci
npm run dev        # development server
npm run check      # type-check, unit tests, production build, end-to-end tests
```

Node 24 or later is required. The end-to-end tests drive Chromium through
Playwright (`npx playwright install chromium` once, or set `REPRISE_CHROME` to
an installed Chrome).

## Where the practice record is kept

The working copy lives in the browser's own storage for the site (IndexedDB).
A browser can empty that storage, for instance when "cookies and site data"
are cleared, so in Chrome and Edge the app can also keep the record in a
folder the learner chooses once:

- `reprise-record.json`, the whole record, rewritten a moment after every
  piece of practice;
- `history/`, one copy a day of the record as it stood before that day's
  first save, fourteen kept;
- `recordings/`, one file per recording and a list of them.

What the folder holds is always read and merged in before anything is
written, so an app whose storage was emptied cannot replace a full record
with an empty one: choosing the same folder again brings everything back. A
record file that cannot be read is copied aside before a new one is written,
and the newest readable daily copy is used in its place. Firefox and Safari
cannot write to a folder; there the record leaves the browser only as a
backup file saved by hand. The code is in `src/store/vault.ts` (the rules)
and `src/app/vault.ts` (the browser side).

## How it is published

Every push to `main` is type-checked, unit-tested, built, and tested in a
browser against that build. Only if all of that passes are those same files
published. A last check then opens the published address in a real browser,
makes sure it serves the commit that was just tested, and reopens the app
with the network switched off. The address is whatever GitHub gives the
repository the workflow runs in, so a fork publishes and checks its own.

The list under Deployments is tidied after each publish by
`scripts/tidy-deployments.ts`. Until Version 1 is released the list holds one
entry, the build that is live. From Version 1 on it holds one entry for each
released version, plus the build in progress when there is one. The version in
`package.json` decides which case applies: 1.0.0 or later with nothing after
the three numbers is a released version, so nothing has to be switched over.

## The look

Seven looks come with the app, chosen in Settings. They form two families.
Folio, the one the app starts with, and Nocturne, its dark sibling, are set
like a printed page: cream paper, ink and gold, square corners, and three
typefaces. Charcoal, Ember, Midnight, Paper and Daylight use the device's own
typeface and rounded shapes.

A look is a block of named values in `src/styles/base.css`: its colours in a
block of its own, its typefaces and shapes in a block shared with its family.
Screens never name a colour or a typeface, only the job it does, so a new
look is a new block and a line in `src/app/looks.ts`. `tests/themes.test.ts`
reads the stylesheet and measures every look: ordinary text reaches 7 to 1
against each background it lies on, quiet text, links and the right, wrong
and take-care colours 4.5 to 1, and shapes that carry meaning 3 to 1. A
colour changed by hand cannot quietly make text hard to read.

Colour is never the only sign. A right answer carries a tick and a wrong one
a cross, a key shown as right carries a dot, the note to play has a pointer
under it, and a run's result draws a late note as a ring, a wrong note as a
square and a note left out as a dashed box.

The choice of look is kept in the practice record, so it comes back with it.

## Other people's work

The typefaces of the Folio looks come with the app, so no other site is asked
for them: Cormorant Garamond, Playfair Display and DM Mono, each under the
SIL Open Font License 1.1. Their licence texts are in `public/licences/`.

Every build also writes `licences/third-party.txt`, which lists each package
whose code ends up in the app with its version and the full text of its
licence. The list is read from the finished bundle, so a package added later
cannot be left out, and the build stops if a package is under a licence
other than MIT, ISC, BSD, Apache 2.0 or 0BSD, or comes with no licence text.
The app's About page links to all of these.

## What is deliberately not in this repository

Songs from printed books, personal lists and practice data are private to
whoever uses the app. They are loaded from files on the user's own device and
are never committed here. The app itself ships only music that is in the
public domain or was written for it.
