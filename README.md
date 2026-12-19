# Reprise

A practice coach with a memory. Reprise listens while you play and sing, works
out what has really stuck, and brings each skill back just before you would
forget it.

It is a web app that installs like a program and works offline. There is no
server and no account: practice records, imported songs and recordings stay in
the browser's own storage on the device that made them.

**Status:** under construction, and published as it grows. The public link,
<https://alireza-rs.github.io/reprise/>, shows the latest build that passed
every test. Parts that are planned and not built yet are marked "Not built
yet" inside the app. `TESTLOG.md` records what has been tested so far, and
how.

## Run it yourself

```sh
npm ci
npm run dev        # development server
npm run check      # type-check, unit tests, production build, end-to-end tests
```

Node 24 or later is required. The end-to-end tests drive Chromium through
Playwright (`npx playwright install chromium` once, or set `REPRISE_CHROME` to
an installed Chrome).

## How it is published

Every push to `main` is type-checked, unit-tested, built, and tested in a
browser against that build. Only if all of that passes are those same files
published. A last check then opens the public link in a real browser, makes
sure it serves the commit that was just tested, and reopens the app with the
network switched off. Older entries under Deployments are removed after each
publish, so the list shows the current one only.

## What is deliberately not in this repository

Songs from printed books, personal lists and practice data are private to
whoever uses the app. They are loaded from files on the user's own device and
are never committed here. The app itself ships only music that is in the
public domain or was written for it.
