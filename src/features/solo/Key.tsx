// What is what in the picture of a phrase. It stands under every one of them, so
// that nobody has to guess: a sample of each thing, and its name. Pressed, the
// thing lights up in the picture, and a sentence says what it is.

import type { Both } from '../../app/farsi';
import { Lines, Named, useSpoken } from '../../ui/farsi';

export type Drawn = 'line' | 'gap' | 'breath' | 'held' | 'home' | 'rung' | 'you';

/** Two swings of a voice. */
const SWINGS = 'q2.2-7 4.4 0t4.4 0';
/** A line that is broken in the middle. */
const BROKEN = `M1 9${SWINGS}M20.2 9${SWINGS}`;
/** A small copy of each, 30 wide and 16 high, made of the very things that the picture is made of. */
const SAMPLES: Record<Drawn, readonly (readonly [look: string, shape: string])[]> = {
  line: [['sg-line', `M1.8 9${SWINGS}${SWINGS}${SWINGS}`]],
  gap: [
    ['sg-gap', 'M11 0h8v16h-8z'],
    ['sg-line', BROKEN],
  ],
  breath: [['sg-line', BROKEN]],
  held: [
    ['sg-held', 'M5 2h20a6 6 0 0 1 0 12h-20a6 6 0 0 1 0-12z'],
    ['sg-line', 'M5 8q1.7-2.6 3.4 0t3.4 0t3.4 0t3.4 0t3.4 0t3 0'],
  ],
  home: [['sg-home', 'M1 8h28']],
  rung: [['sg-rung', 'M1 8h28']],
  you: [['vg-voice', `M1.8 9${SWINGS}${SWINGS}${SWINGS}`]],
};

const ABOUT: Record<Drawn, { name: Both; says: Both }> = {
  line: {
    name: ['صدای خواننده', 'The singer'],
    says: [
      'این خط صدای خواننده‌ست: هر چی بالاتر می‌ره، صدا هم بالاتر می‌ره. موج‌های ریز لرزش صداست. جایی که یهو می‌افته و زود برمی‌گرده، معمولا دهن برای حرفی مثل «ب» یا «د» بسته شده.',
      'This line is the singer’s voice: the higher it goes, the higher the voice. The small waves are the trembling of the voice. Where it drops all at once and is soon back, the mouth has usually shut for a sound like “b” or “d”.',
    ],
  },
  gap: {
    name: ['حرف بدون نت', 'A sound without a note'],
    says: [
      'توی این نوار عمودی خطی نیست: خواننده داره حرفی مثل «ش» یا «پ» می‌گه. می‌شنویش، ولی نت نداره، فقط صدای هواست.',
      'In this upright band there is no line: the singer is saying a sound like “sh” or “p”. You do hear it, but it has no note, it is only the sound of air.',
    ],
  },
  breath: {
    name: ['نفس', 'A breath'],
    says: [
      'اینجا هیچی نیست، نه خط، نه نوار: خواننده نفس می‌گیره، یا یه لحظه ساکته.',
      'Here there is nothing, neither line nor band: the singer takes a breath, or is silent for a moment.',
    ],
  },
  held: {
    name: ['نت کشیده', 'A held note'],
    says: [
      'هر جا این نوار افقی هست، صدا روی یه نت مونده. هر چی نوار درازتر، موندنش هم طولانی‌تر.',
      'Wherever this level band is, the voice stays on one note. The longer the band, the longer it stays.',
    ],
  },
  home: {
    name: ['نت اصلی', 'The home note'],
    says: [
      'خط‌چین نتیه که آواز بهش برمی‌گرده تا تموم بشه.',
      'The dashed line is the note to which the voice comes back to end.',
    ],
  },
  rung: {
    name: ['نت‌های دیگه', 'The other notes'],
    says: [
      'خط‌های نازک نت‌های دیگه همین آوازه: خواننده روی این‌ها هم می‌مونه. نت‌های یه پیانو نیستن.',
      'The thin lines are the other notes of this very recording: the singer stays on these too. They are not the notes of a piano.',
    ],
  },
  you: {
    name: ['تو', 'You'],
    says: ['این صدای توئه، روی صدای خواننده.', 'This is your own voice, laid over the singer’s.'],
  },
};

export function PictureKey(props: {
  /** What there is in the picture, in the order in which it is to be named. */
  of: readonly Drawn[];
  lit: Drawn | null;
  onPick: (one: Drawn | null) => void;
}) {
  const { of, lit, onPick } = props;
  const spoken = useSpoken();
  return (
    <div class="picture-key" data-testid="picture-key">
      <div class="row" role="group" aria-label={spoken(['چی به چیه', 'What is what'])}>
        {of.map((one) => (
          <button
            key={one}
            type="button"
            class={`quiet${one === lit ? ' on' : ''}`}
            aria-pressed={one === lit}
            onClick={() => onPick(one === lit ? null : one)}
            data-testid={`key-${one}`}
          >
            <svg viewBox="0 0 30 16" aria-hidden="true">
              {SAMPLES[one].map(([look, shape]) => (
                <path key={look} class={look} d={shape} />
              ))}
            </svg>
            <Named of={ABOUT[one].name} />
          </button>
        ))}
      </div>
      {lit && of.includes(lit) && (
        <div data-testid="key-says">
          <Lines of={ABOUT[lit].says} />
        </div>
      )}
    </div>
  );
}
