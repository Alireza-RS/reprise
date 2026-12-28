// How fast a piece goes whose page does not say it in numbers: by the word that
// it has for its speed, or else by its bars alone.
//
// The numbers behind the words are the middle of what several hundred art songs
// have that name a word and a number of somebody's own choice, a little on the
// slow side: singers on records take these songs slower than those who typed them.

import type { Meter } from './sheet';
import { beatTicksFor, TICKS_PER_QUARTER } from './ticks';

/** Beats a minute for each word, where a quarter note is the beat. The first that fits counts. */
const WORDS: readonly [RegExp, number][] = [
  [/valse lente/, 108],
  [
    /nicht (zu|allzu) langsam|(pas|non|not) (trop|troppo|too) (lent|lento|slow)|sans lent|senza lent/,
    72,
  ],
  [
    /nicht (zu |allzu )?(schnell|geschwind|rasch|bewegt|eilen)|pas (trop )?vite|gemächlich|comm?odo/,
    88,
  ],
  [/(sehr|très|very|molto|assai) (langsam|lent|slow|ruhig|adagio)|adagio (molto|assai)/, 48],
  [/(etwas|ziemlich|m(ä|ae)(ß|ss)ig|assez|un peu|poco|rather) (langsam|lent|adagio|slow)/, 65],
  [/larghetto/, 60],
  [/larg|grave|schwer/, 50],
  [/andantino/, 76],
  [/andante (con|un poco|più|poco) mo/, 76],
  [/andant/, 68],
  [/allegretto/, 96],
  [/allegro (moderato|ma non|non)|moderato (quasi )?allegro/, 104],
  [/prestissimo/, 168],
  [/presto|(sehr|très|very) (schnell|geschwind|rasch|vite|vif|fast|quick)/, 144],
  [/vivace|vivo/, 126],
  [
    /(etwas|ziemlich|m(ä|ae)(ß|ss)ig|assez|un peu|poco|rather) (geschwind|schnell|rasch|lebhaft|vif|vite|anim|quick|fast)/,
    104,
  ],
  [/allegr/, 116],
  [/langsam|\blent|adagi|\bslow/, 54],
  [/(sehr|molto|très) m(ä|ae)(ß|ss)ig|(molto|très) mod(e|é)r/, 72],
  [/m(ä|ae)(ß|ss)ig|mod(e|é)r/, 80],
  [/schnell|lebhaft|geschwind|rasch|\bvif|\bvite|anim(é|ato)|\blively|\bquick|\bfast\b/, 116],
  [/ruhig|tranquil|\bcalm|innig|zart|leise|sosten|einfach|semplice|\bdoux|cantabile/, 72],
  [/bewegt|con moto|mosso/, 96],
];

/** Where another note than the quarter is the beat, there are more or fewer of them in a minute. */
const byBeat = (meter: Meter): number => {
  const beat = beatTicksFor(meter) / TICKS_PER_QUARTER;
  // (A bar of three eighths is one beat here, and in most slow songs it is three.)
  if (meter.num === 3 && meter.den === 8) return 1 / 2;
  return beat > 1 ? 2 / 3 : beat === 1 ? 1 : 1 / beat;
};

/** Beats a minute for the words that a page has for its speed. Undefined where they say nothing of it. */
export function tempoFor(words: string, meter: Meter): number | undefined {
  // (One typist has a capital I for the l of "langsam".)
  const plain = words.toLowerCase().replace(/\s+/g, ' ').replace('iangsam', 'langsam');
  const found = WORDS.find(([word]) => word.test(plain));
  return found && Math.round(found[1] * byBeat(meter));
}

/** Beats a minute for a page that does not say at all how fast it goes. */
export function usualTempo(meter: Meter): number {
  const beat = beatTicksFor(meter) / TICKS_PER_QUARTER;
  if (beat <= 1) return 96;
  return beat > 1.5 || meter.num === 3 ? 60 : 72;
}
