// The sounds of Farsi, to be tried one by one with a hand on the throat. Each is
// pressed after it was said, and then shows whether it has a note.

import { useState } from 'preact/hooks';
import type { Both } from '../../app/farsi';
import { Lines } from '../../ui/farsi';

type Kind = 'open' | 'hum' | 'buzz' | 'hiss' | 'shut';

const SAYS: Record<Kind, Both> = {
  open: [
    'نت داره، و دهن بازه. خواننده روی همین صداها می‌مونه.',
    'It has a note, and the mouth is open. These are the sounds on which a singer stays.',
  ],
  hum: [
    'نت داره: می‌شه باهاش یه آهنگ رو زمزمه کرد. ولی راه دهن بسته یا تنگه، برای همین صداش ضعیف‌تره.',
    'It has a note: you can hum a tune on it. But the way through the mouth is shut or narrow, so it is weaker.',
  ],
  buzz: [
    'هم هیس می‌کنه هم گلو می‌لرزه. پس نت داره.',
    'It hisses, and the throat buzzes as well. So it has a note.',
  ],
  hiss: [
    'فقط هواست که هیس می‌کنه. گلو نمی‌لرزه، پس نت نداره.',
    'Only air, hissing. The throat does not buzz, so it has no note.',
  ],
  shut: [
    'راه هوا بسته می‌شه و یهو باز می‌شه. گلو نمی‌لرزه، پس نت نداره.',
    'The air is shut off, and let go all at once. The throat does not buzz, so it has no note.',
  ],
};

/** As they are to be tried: those next to each other that differ in nothing but the throat. */
const ALL: readonly [string, Kind][] = [
  ['س', 'hiss'],
  ['ز', 'buzz'],
  ['ش', 'hiss'],
  ['ژ', 'buzz'],
  ['آ', 'open'],
  ['خ', 'hiss'],
  ['م', 'hum'],
  ['پ', 'shut'],
  ['ن', 'hum'],
  ['ت', 'shut'],
  ['او', 'open'],
  ['ف', 'hiss'],
  ['و', 'buzz'],
  ['ل', 'hum'],
  ['ک', 'shut'],
  ['ای', 'open'],
];
const hasNote = (kind: Kind) => kind !== 'hiss' && kind !== 'shut';

export function Letters() {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [last, setLast] = useState<string | null>(null);
  const kind = ALL.find(([letter]) => letter === last)?.[1];
  return (
    <div class="letters-demo" data-testid="letters">
      <div class="letters" dir="rtl" lang="fa">
        {ALL.map(([letter, own]) => {
          const isOpen = open.has(letter);
          return (
            <button
              key={letter}
              type="button"
              class={`letter${isOpen ? (hasNote(own) ? ' note' : ' air') : ''}${letter === last ? ' on' : ''}`}
              aria-pressed={letter === last}
              onClick={() => {
                setOpen(new Set([...open, letter]));
                setLast(letter);
              }}
              data-testid={`letter-${letter}`}
            >
              {letter}
            </button>
          );
        })}
      </div>
      <div class="letter-says" role="status">
        {kind ? (
          <Lines of={[`«${last}»: ${SAYS[kind][0]}`, SAYS[kind][1]]} />
        ) : (
          <Lines
            of={[
              'خط زیر حرف یعنی نت داره، نوار پشتش یعنی نداره.',
              'A line under a letter means that it has a note, and a band behind it means that it has none.',
            ]}
          />
        )}
      </div>
    </div>
  );
}
