// Where a chord sheet is pasted. The page says all the time what it makes of
// the text: its parts, its chords, and every sign it could not read. So a sheet
// can be put right before anything is kept.

import { useMemo, useState } from 'preact/hooks';
import { listed, plural } from '../../app/format';
import { go, goBackTo, href } from '../../app/router';
import { now } from '../../app/state';
import { playChord } from '../../audio/engine';
import { barsOf } from '../../engine/charts/chart';
import { keyMoved } from '../../engine/charts/keys';
import { openSheet, type Opened, type OwnSheet } from '../../engine/charts/own';
import { prettyChord } from '../../engine/music/chords';
import { PageTop } from '../../ui/PageTop';
import { nameOfKey } from '../chords/words';
import { chordSites } from '../songs/libraries';
import { keysOf } from './ChordKeys';
import { SKY, songHills } from './hills';
import { toneOf } from './Landscape';
import { keepSheet, newSheetId, useSheet, type Kept } from './own';
import { chordText, partName } from './words';

/** Its address: "new" and the words of a search, or the name of a sheet that is to be changed. */
export function SheetScreen({ args: [id = 'new', words = ''] }: { args: string[] }) {
  const kept = useSheet(id);
  if (id !== 'new' && kept === undefined)
    return (
      <main class="page" data-testid="loading">
        <PageTop title="…" label="Chords" tone="slate" above="hits" />
      </main>
    );
  return <Paste kept={kept ?? null} words={words} key={id} />;
}

/** An example in the habits of most sites, with words that mean nothing. */
const EXAMPLE = `[Verse 1]
G            C          G
La la the river, la la
D              G
la la the sea`;

interface Typed {
  text: string;
  /** Null as long as it is what the text says. */
  title: string | null;
  by: string | null;
}
const NOTHING: Typed = { text: '', title: null, by: null };
/** What was pasted and not made a song of. It is still there for whoever comes back to the page. */
let left = NOTHING;

function Paste({ kept, words }: { kept: Kept | null; words: string }) {
  const [typed, setTyped] = useState<Typed>(kept ? kept.own : left);
  const { text, title, by } = typed;
  const type = (change: Partial<Typed>) => {
    const next = { text, title, by, ...change };
    if (!kept) left = next;
    setTyped(next);
  };
  const own = useMemo(
    (): OwnSheet => ({
      title: '',
      by: '',
      lines: [],
      added: now().toISOString().slice(0, 10),
      ...kept?.own,
      text,
    }),
    [kept, text],
  );
  const opened = useMemo(() => openSheet('own-new', own), [own]);
  const { sheet, chart } = opened;
  const called = title ?? (sheet.title || words);
  const whose = by ?? sheet.by;
  const bars = barsOf(chart).length;
  const hasChords = barsOf(chart).some(({ spans }) => spans.some(({ symbol }) => symbol !== null));

  const keep = async () => {
    const id = kept?.id ?? newSheetId();
    await keepSheet(id, {
      ...own,
      title: called.trim() || 'A song',
      by: whose.trim(),
    });
    // A sheet that was changed leads back to its page, and a new one on to it.
    if (kept) return goBackTo(`chart/${id}`);
    left = NOTHING;
    go(`chart/${id}`);
  };

  return (
    <main class="page" data-testid="sheet" data-bars={bars}>
      <PageTop
        title={kept ? 'Change the text' : 'Chords you found'}
        label="Chords"
        tone="slate"
        above="hits"
      />
      {!kept && (
        <p>
          Paste a page of chords from any site, just as it is: the words with the chords over them,
          or between them in brackets. The app makes a song of it that the band can play.
        </p>
      )}
      {!kept && words && (
        <div class="row left">
          {chordSites(words).map(({ site, url }) => (
            <a class="button" href={url} target="_blank" rel="noreferrer">
              Look for “{words}” at {site}
            </a>
          ))}
        </div>
      )}
      <label class="stacked">
        <span class="small muted">The chords, and the words if you want them</span>
        <textarea
          class="sheet-text"
          rows={16}
          value={text}
          spellcheck={false}
          wrap="off"
          placeholder={EXAMPLE}
          onInput={(event) => type({ text: (event.target as HTMLTextAreaElement).value })}
          data-testid="sheet-text"
        />
      </label>
      {text.trim() !== '' && (
        <section class="card" aria-live="polite" data-testid="sheet-says">
          {hasChords ? <Understood opened={opened} /> : <Nothing />}
        </section>
      )}
      {hasChords && (
        <>
          <div class="sheet-names">
            <label class="stacked">
              <span class="small muted">Its name</span>
              <input
                type="text"
                value={called}
                onInput={(event) => type({ title: (event.target as HTMLInputElement).value })}
                data-testid="sheet-title"
              />
            </label>
            <label class="stacked">
              <span class="small muted">Who sings it on your record</span>
              <input
                type="text"
                value={whose}
                onInput={(event) => type({ by: (event.target as HTMLInputElement).value })}
                data-testid="sheet-by"
              />
            </label>
          </div>
          <button
            type="button"
            class="primary"
            onClick={() => void keep()}
            data-testid="keep-sheet"
          >
            {kept ? 'Keep the changes' : 'Make a song of it'}
          </button>
        </>
      )}
      <p class="small muted">
        It stays with you: what you paste is kept in your own record and goes nowhere else.{' '}
        <a href={href('hits')}>Or look among the 742 hits</a> whose chords are here already.
      </p>
    </main>
  );
}

const Nothing = () => (
  <>
    <h2>No chords yet</h2>
    <p>
      There is nothing in this text that looks like a row of chords. Copy the part of the page that
      has names like G, Am or C7 over the words.
    </p>
  </>
);

/** What the app has made of the text, so that somebody sees at once whether that is what they meant. */
function Understood({ opened }: { opened: Opened }) {
  const { sheet, chart, capo, homes } = opened;
  const parts = useMemo(() => songHills(chart), [chart]);
  const last = parts.at(-1)!;
  // (By their names in the text: these are what somebody looks for there.)
  const chords = [
    ...new Set(
      sheet.parts.flatMap(({ lines }) =>
        lines.flatMap((line) => line.chords.flatMap(({ symbol }) => symbol ?? [])),
      ),
    ),
  ];
  const lines = sheet.parts.reduce((sum, part) => sum + part.lines.length, 0);
  const isGuess = homes[0] !== undefined && homes[0].sure < 0.6;
  return (
    <>
      <h2>So it reads this</h2>
      <svg
        class="hit-strip sheet-strip"
        viewBox={`0 0 ${last.from + last.long} ${SKY}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`The song as a line of hills, in ${plural(parts.length, 'part')}`}
      >
        {parts.map(({ letter, from, long, hills }) => (
          <g class={toneOf(letter)} transform={`translate(${from} 0)`}>
            <rect width={long} height={SKY} />
            <path d={hills} />
          </g>
        ))}
      </svg>
      <p data-testid="sheet-parts">
        {plural(chart.parts.length, 'part')}: {listed(chart.parts.map((part) => partName(part)))}.{' '}
        {plural(lines, 'line')} in all.
      </p>
      <div class="row left sheet-chords" data-testid="sheet-chords">
        {chords.map((symbol) => (
          <button
            type="button"
            class="chord"
            onClick={() => playChord(keysOf(symbol), { dur: 1.2 })}
            aria-label={`Hear ${chordText(symbol)}`}
          >
            {chordText(symbol)}
          </button>
        ))}
      </div>
      <p class="small muted">
        Tap a chord to hear it. The song seems to be at home on{' '}
        {nameOfKey(keyMoved(chart.key, -capo))}
        {isGuess && ', which is only a guess and can be changed later'}.
        {capo > 0 &&
          ` With the capo at fret ${capo} that your text asks for it sounds in ${nameOfKey(chart.key)}.`}
      </p>
      {sheet.unread.length > 0 && (
        <div class="note-box warn" data-testid="sheet-unread">
          <p>
            {sheet.unread.length === 1 ? 'This is' : 'These are'} not read as chords. Change{' '}
            {sheet.unread.length === 1 ? 'it' : 'them'} in the text if you like, or leave{' '}
            {sheet.unread.length === 1 ? 'it' : 'them'} out:
          </p>
          <ul>
            {sheet.unread.slice(0, 6).map(({ row, text }) => (
              <li>
                “{prettyChord(text)}” in row {row}
              </li>
            ))}
          </ul>
          {sheet.unread.length > 6 && <p>And {sheet.unread.length - 6} more.</p>}
        </div>
      )}
    </>
  );
}
