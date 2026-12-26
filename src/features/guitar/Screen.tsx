// The guitar's own page: the tuner, the first chords, the changes against
// the clock, strumming, and the notes of the first frets.

import { useState } from 'preact/hooks';
import { href } from '../../app/router';
import { CHORD_SHAPES } from '../../engine/guitar/chords';
import { midiAt, type Place } from '../../engine/guitar/strings';
import { swingsOf } from '../../engine/guitar/strum';
import { noteName } from '../../engine/music/notes';
import {
  GUITAR_CHANGES,
  GUITAR_CHORDS,
  GUITAR_FIRST_POSITION,
  STRUM_PATTERNS,
} from '../../engine/skills/catalog';
import { PageTop } from '../../ui/PageTop';
import { CHANGE_GOAL, CHANGE_MARK } from './Change';
import { strumTempo } from './Strum';
import { Tuner } from './Tune';
import {
  bestOf,
  ChordBox,
  Fretboard,
  GuitarGate,
  ordinal,
  soundChord,
  soundString,
  StrumChart,
} from './parts';

export function GuitarScreen() {
  const [isTuning, setIsTuning] = useState(false);
  const [heard, setHeard] = useState<Place | null>(null);

  return (
    <main class="page" data-testid="guitar">
      <PageTop title="Guitar" label="Play" tone="rust" />
      <p class="lede">
        Your guitar, heard through the microphone. Tune it, learn the first eight chords, change
        between them against the clock, strum in time, and find the notes of the first frets.
      </p>

      <section class="card" data-testid="guitar-tune">
        <h2>Tune it</h2>
        {isTuning ? (
          <GuitarGate>
            <Tuner />
          </GuitarGate>
        ) : (
          <>
            <p>
              Pluck a string and a needle shows how far it is from its note. Nylon strings stretch,
              new ones for days: tune before every session.
            </p>
            <div class="row">
              <button
                type="button"
                class="primary"
                onClick={() => setIsTuning(true)}
                data-testid="open-tuner"
              >
                Open the tuner
              </button>
              <a class="button" href={href('practise/guitar.tune')} data-testid="practise-tune">
                Tune all six, as practice
              </a>
              <a class="button" href={href('why/tuning')}>
                Why E A D G B E
              </a>
            </div>
          </>
        )}
      </section>

      <section class="card" data-testid="guitar-chords">
        <h2>The first eight chords</h2>
        <p>
          Each picture is the neck seen from the front: the thickest string on the left, the nut on
          top. A dot is a fingertip with the number of its finger, a ring an open string, a cross a
          string that is left out. In practice you strum the chord once, and the app says whether
          every note of it came.
        </p>
        <div class="chord-grid">
          {GUITAR_CHORDS.map((name) => (
            <div class="chord-tile" data-testid={`chord-${name}`}>
              <ChordBox name={name} small />
              <strong>{name}</strong>
              <span class="small muted">{CHORD_SHAPES[name]!.spoken}</span>
              <span class="row">
                <button
                  type="button"
                  class="small"
                  onClick={() => soundChord(name)}
                  data-testid={`hear-${name}`}
                >
                  Hear
                </button>
                <a
                  class="button small"
                  href={href(`practise/guitar.chord.${name}`)}
                  data-testid={`practise-chord-${name}`}
                >
                  Practise
                </a>
              </span>
            </div>
          ))}
        </div>
        <a class="button" href={href('why/chord')}>
          What a chord is
        </a>
      </section>

      <section class="card" data-testid="guitar-changes">
        <h2>One-minute changes</h2>
        <p>
          Knowing a chord is one thing, getting to it in time is another. Take two chords, strum
          each once in turn, and count how often you reach the other one in a minute. The app counts
          by ear. {CHANGE_MARK} a minute is the mark for going on to the next pair, {CHANGE_GOAL}{' '}
          the goal. The exercise and both marks are those of JustinGuitar’s lessons.
        </p>
        <div class="tiles guitar-tiles">
          {GUITAR_CHANGES.map(([a, b]) => {
            const best = bestOf(`guitar.change.${a}-${b}`);
            return (
              <a
                class="tile"
                href={href(`practise/guitar.change.${a}-${b}`)}
                data-testid={`change-${a}-${b}`}
              >
                <strong>
                  {a} and {b}
                </strong>
                <span class="small muted">
                  {best > 0 ? `Best so far: ${best} in a minute` : 'Not tried yet'}
                </span>
              </a>
            );
          })}
        </div>
      </section>

      <section class="card" data-testid="guitar-strums">
        <h2>Strumming</h2>
        <p>
          The hand swings down on the count and up on the “and”, without ever stopping. A pattern
          only says which swings touch the strings. Four bars against the metronome, and every strum
          is held against its place.
        </p>
        <div class="tiles guitar-tiles">
          {STRUM_PATTERNS.map((pattern) => (
            <a
              class="tile"
              href={href(`practise/guitar.strum.${pattern.id}`)}
              data-testid={`strum-${pattern.id}`}
            >
              <strong>{pattern.title}</strong>
              <StrumChart swings={swingsOf(pattern.slots)} />
              <span class="small muted">{strumTempo(pattern.slots)} beats a minute</span>
            </a>
          ))}
        </div>
        <p>
          <a class="button" href={href('why/strum')}>
            Why the hand never stops
          </a>
        </p>
      </section>

      <section class="card" data-testid="guitar-fretboard">
        <h2>The first frets</h2>
        <p>
          Each fret raises a string by one semitone. Tap a place to hear it. The first string, the
          thinnest, is on top, as in tablature. Left of the nut, under the 0, is the open string.
        </p>
        <Fretboard
          marked={heard ? [heard] : []}
          labels
          onPick={(place) => {
            setHeard(place);
            soundString(midiAt(place));
          }}
        />
        <p data-testid="place-says" aria-live="polite">
          {heard
            ? `${capital(ordinal(heard.string))} string, ${heard.fret === 0 ? 'open' : `fret ${heard.fret}`}: ${noteName(midiAt(heard))}.`
            : 'Nothing tapped yet.'}
        </p>
        <p class="small">Find a note from its place on the staff:</p>
        <div class="row">
          {GUITAR_FIRST_POSITION.map((midi) => (
            <a
              class="chip"
              href={href(`practise/guitar.note.${midi}`)}
              data-testid={`find-${midi}`}
            >
              {noteName(midi)}
            </a>
          ))}
        </div>
        <p>
          <a class="button" href={href('why/string')}>
            Why the frets crowd together
          </a>
        </p>
      </section>

      <p class="small muted" data-testid="guitar-unproven">
        How far to trust the ear: it has been tried on plucked strings made up by a computer, and on
        no real guitar yet. Where it mishears yours, the fault is its own. A strum tells the chord,
        not every string: a muted string whose note another string also gives is not noticed, so
        pluck the strings one by one now and then and listen yourself.
      </p>
    </main>
  );
}

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
