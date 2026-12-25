// The chords of one song as numbers in its key, from its beginning to its end.

import { plural } from '../../app/format';
import { href } from '../../app/router';
import { catalog } from '../../app/state';
import { prettyChord } from '../../engine/music/chords';
import { numeral, type Degree } from '../../engine/music/degrees';
import { degreeAt, lettersOf, mostRepeated, placesOf } from '../../engine/songs/walks';
import { PageTop } from '../../ui/PageTop';
import { addressOf, patternIn } from './address';
import { nameOfKey, patternName } from './words';
import { walkOfSong, type OwnWalk } from './walks';

/** How many chords are looked for when one of them is tapped: itself and what follows. */
const FROM_HERE = 4;

export function WalkScreen({ args: [id = '', numerals] }: { args: string[] }) {
  const song = catalog.value.song(id);
  const own = song && walkOfSong(song);
  return (
    <main class="page" data-testid="walk">
      <PageTop
        title={song ? song.title : 'Not here'}
        label="Its chords"
        tone="rust"
        above={song ? `song/${id}` : 'songs'}
      />
      {own ? (
        <Walked own={own} marked={numerals ? patternIn(numerals, own.key.mode) : []} />
      ) : song ? (
        <p>
          Over this song there are no chord letters, or only one. You can put them in on the page
          where you <a href={href(`edit/${id}`)}>change its notes</a>, under Chords.
        </p>
      ) : (
        <p>This song is not in your library.</p>
      )}
    </main>
  );
}

function Walked({ own, marked }: { own: OwnWalk; marked: readonly Degree[] }) {
  const { song, key, steps, walk } = own;
  const written = song.score.key;
  const isElsewhere = nameOfKey(written) !== nameOfKey(key);
  const main = [0, 5, 7];
  const three = steps.filter((step) => main.includes(step.at)).length;
  const often = mostRepeated(walk.letters);
  const pattern = often ? [...often.pattern].map(degreeAt) : [];
  const inPattern = new Set(
    placesOf(walk.letters, lettersOf(marked)).flatMap((from) => marked.map((_, i) => from + i)),
  );
  return (
    <>
      <section class="card">
        <p>
          Its chords are at home in <strong>{nameOfKey(key)}</strong>
          {isElsewhere
            ? `: they begin there and end there. The signs at the beginning of the page say ${nameOfKey(written)}.`
            : '.'}{' '}
          {three === steps.length ? `All of its ${three}` : `${three} of its ${steps.length}`} steps
          are chords on the first, the fourth or the fifth note. Between them, those three chords
          hold every note of the key.
        </p>
        {often && (
          <p>
            What it does most is{' '}
            <a href={href(addressOf({ key, pattern }))} data-testid="most-repeated">
              {patternName(pattern, key.mode)}
            </a>
            , {often.times} times.
          </p>
        )}
        {marked.length > 0 && (
          <p
            data-testid="walk-marked"
            data-places={placesOf(walk.letters, lettersOf(marked)).length}
          >
            {inPattern.size > 0
              ? `Framed: where it goes ${patternName(marked, key.mode)}.`
              : `It does not go ${patternName(marked, key.mode)}.`}
          </p>
        )}
        <p class="small muted">
          Tap a chord to look for songs that go on from it as this one does. The small figure is the
          bar.
        </p>
        <ol class="walk" data-testid="walk-steps" data-steps={steps.length}>
          {steps.map((step, i) => (
            <li>
              <a
                class={`chord ${inPattern.has(i) ? 'picked' : ''}`}
                href={href(addressOf({ key, pattern: steps.slice(i, i + FROM_HERE) }))}
                aria-label={`Bar ${step.bar}: ${numeral(step, key.mode)}, ${prettyChord(step.symbol)}`}
              >
                <span class="walk-bar">{step.bar}</span>
                <b>{numeral(step, key.mode)}</b>
                <span class="chord-letters">{prettyChord(step.symbol)}</span>
              </a>
            </li>
          ))}
        </ol>
      </section>
      <p class="small">
        {plural(new Set(walk.letters).size, 'different chord')}. The letters are those of the page,
        with everything that is put on top of a chord. The numbers leave that out.
      </p>
    </>
  );
}
