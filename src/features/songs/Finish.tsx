// The last step of writing or changing a tune: its name, what does not add up,
// and what saving it does to what has been learned.

import { useMemo, useState } from 'preact/hooks';
import { go } from '../../app/router';
import { changeSong, chooseSong, keepSong, learner } from '../../app/state';
import { plural } from '../../app/format';
import { readAbc, writeSheet } from '../../engine/score/abc';
import { chunkLabel } from '../../engine/score/chunks';
import { finished, keyByLastNote, unevenBars, type Pen } from '../../engine/score/pen';
import { barNumber, sameKey, type SheetKey } from '../../engine/score/sheet';
import { cutsAfter, partsOf } from '../../engine/songs/changed';
import { loadSong, type Song } from '../../engine/songs/library';
import { noteName, type SpelledNote } from '../../engine/music/notes';
import { Sheet as Over } from '../../ui/Sheet';
import { keyName, twoKeys } from './Head';

/** "one beat", "half a beat", "2 beats". */
function beats(n: number): string {
  if (Math.abs(n - 0.5) < 0.01) return 'half a beat';
  if (Math.abs(n - 1) < 0.01) return 'one beat';
  return `${Number(n.toFixed(2))} beats`;
}

const isHome = ({ tonic }: SheetKey, note: SpelledNote) =>
  tonic.letter === note.letter && tonic.alter === note.alter;

/** The parts of a song that have been practised and whose notes are other ones now, by their bars. */
function startFresh(before: Song, after: Song): string[] {
  const model = learner();
  const now = new Set(partsOf(after).values());
  return before.plan.chunks
    .filter((chunk) => chunk.level === 0)
    .filter((chunk) => {
      const part = `notes.${chunk.id}`;
      const sign = partsOf(before).get(part);
      return model.introduced(`song.${before.id}.${part}`) && sign !== undefined && !now.has(sign);
    })
    .map((chunk) => chunkLabel(chunk));
}

export function Finish(props: {
  pen: Pen;
  song: Song | null;
  onClose: () => void;
  /** Goes to a bar, by its place in the sheet. */
  onBar: (bar: number) => void;
  /** Called before the page is left for good. */
  onSaved: () => Promise<void>;
}) {
  const { pen, song } = props;
  const isNew = song === null;
  const page = useMemo(() => finished(pen.sheet), [pen]);
  const [title, setTitle] = useState(page.title);
  const [composer, setComposer] = useState(page.composer);
  const guessed = useMemo(() => (isNew ? keyByLastNote(page) : page.key), [page]);
  const [key, setKey] = useState<SheetKey>(guessed);
  const [problem, setProblem] = useState('');
  const uneven = unevenBars(page);
  const last = page.bars.flatMap((bar) => bar.voices[0]!).findLast((e) => e.pitches.length > 0);
  const end = last && noteName(last.pitches.at(-1)!, { octave: false });
  const sheet = { ...page, title: title.trim(), composer: composer.trim(), key };
  const abc = writeSheet(sheet).abc;

  // (Other voices may still have notes. What is learned is the first one.)
  const isGone = !last;

  /** The changed song as it would be. */
  const changed = useMemo(() => {
    if (!song || isGone) return null;
    const cuts = cutsAfter(readAbc(song.abc), song.plan, page);
    // (The usual pieces are not written down, so that a song nobody has learned yet is cut as ever.)
    const plain = loadSong({ ...song, abc, cuts: [] });
    const isUsual = plain.plan.chunks
      .filter((c) => c.level === 0 && c.fromBar > 1)
      .every((c, i) => c.fromBar === cuts[i]);
    return { cuts: isUsual ? undefined : cuts, after: loadSong({ ...song, abc, cuts }) };
  }, [song, abc, page, isGone]);
  const fresh = song && changed ? startFresh(song, changed.after).join(', ') : '';

  const save = async (then: 'practise' | 'wait') => {
    if (isGone)
      return setProblem(
        'The tune itself, the line at the top, has no notes any more. Go on writing, and take that back or put new ones in.',
      );
    if (!title.trim()) return setProblem('It needs a name, so that you find it again.');
    if (song && changed) {
      await changeSong(song.id, {
        title: title.trim(),
        abc,
        ...(changed.cuts ? { cuts: changed.cuts } : { cuts: undefined as never }),
      });
      await props.onSaved();
      return go(`song/${song.id}`);
    }
    const { id } = await keepSong({
      title: title.trim(),
      abc,
      source: 'Written in by you',
      ...(then === 'wait' ? { waits: true } : {}),
    });
    if (then === 'practise') await chooseSong(id);
    await props.onSaved();
    go(`song/${id}`);
  };

  return (
    <Over
      id="finish"
      tone="rust"
      label={isNew ? 'From paper' : 'Change the notes'}
      title={isNew ? 'All on the page?' : 'Save the changes'}
      closing="Go on writing"
      onClose={props.onClose}
    >
      <div class="finish">
        {uneven.length > 0 && (
          <div class="note-box warn" data-testid="finish-uneven">
            <p>
              {plural(uneven.length, 'bar does', 'bars do')} not add up. In most tunes that means a
              note or a dot is missing, so look at the paper again. If it is printed like that,
              leave it.
            </p>
            <ul class="uneven">
              {uneven.slice(0, 6).map(({ bar, by }) => (
                <li>
                  <button
                    type="button"
                    class="quiet"
                    onClick={() =>
                      props.onBar(page.bars.findIndex((_, b) => barNumber(page, b) === bar))
                    }
                    data-testid={`uneven-${bar}`}
                  >
                    Bar {bar}
                  </button>{' '}
                  {by > 0 ? `has ${beats(by)} too many` : `is ${beats(-by)} short`}
                </li>
              ))}
            </ul>
          </div>
        )}
        <label class="stacked">
          <span class="head-name">What is it called?</span>
          <input
            type="text"
            value={title}
            onInput={(e) => {
              setTitle((e.target as HTMLInputElement).value);
              setProblem('');
            }}
            data-testid="finish-title"
          />
        </label>
        <label class="stacked">
          <span class="head-name">Who wrote it? (If you like.)</span>
          <input
            type="text"
            value={composer}
            onInput={(e) => setComposer((e.target as HTMLInputElement).value)}
            data-testid="finish-composer"
          />
        </label>
        {isNew && last && (
          <div>
            <p class="head-name">Which key is it in?</p>
            <p class="small muted">
              Two keys share these sharps or flats, a major and a minor one. What tells them apart
              is the note that feels like home, and most tunes end on it. This one ends on {end}
              {twoKeys(guessed).some((one) => isHome(one, last.pitches.at(-1)!))
                ? `, the home of ${keyName(guessed)}.`
                : `, which is the home of neither. Major is the more common of the two.`}
            </p>
            <div class="row" role="radiogroup" aria-label="Key">
              {twoKeys(guessed).map((one) => (
                <button
                  type="button"
                  role="radio"
                  aria-checked={sameKey(one, key)}
                  class={sameKey(one, key) ? 'on' : ''}
                  onClick={() => setKey(one)}
                  data-testid={`finish-${one.mode}`}
                >
                  {keyName(one)}
                </button>
              ))}
            </div>
          </div>
        )}
        {fresh && (
          <p class="note-box" data-testid="finish-fresh">
            {fresh.charAt(0).toUpperCase() + fresh.slice(1)}: these notes are other ones now, so
            what you learned there starts fresh. Everything else keeps its history. If you put the
            old notes back, what you had learned of them comes back too.
          </p>
        )}
        {problem && (
          <p class="note-box bad" role="alert" data-testid="finish-problem">
            {problem}
          </p>
        )}
        <div class="row">
          {isNew ? (
            <>
              <button
                type="button"
                class="primary"
                onClick={() => void save('practise')}
                data-testid="save-practise"
              >
                Add it and practise it
              </button>
              <button type="button" onClick={() => void save('wait')} data-testid="save-wait">
                Keep it for later
              </button>
            </>
          ) : (
            <button
              type="button"
              class="primary"
              onClick={() => void save('practise')}
              data-testid="save-changes"
            >
              Save the changes
            </button>
          )}
        </div>
      </div>
    </Over>
  );
}
