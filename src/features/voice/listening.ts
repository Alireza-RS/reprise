// What is kept of a line from its count-in to its last note: the sound itself,
// so that it can be heard again, what the mouth did in it, and when the app's
// own clicks came back in. All of its times are in ms on the sound card's clock.

import { toneLevel } from '../../engine/dsp/biquad';
import { loopback } from '../../engine/time/calibrate';
import { CLICK_ACCENT_HZ, CLICK_HZ } from '../../engine/time/clicksound';
import { OnsetDetector } from '../../engine/time/onsets';
import { SyllableEar, type Openness } from '../../engine/voice/syllables';

export class Listening {
  private readonly mouth: SyllableEar;
  private readonly finder: OnsetDetector;
  private readonly clicked: number[] = [];
  private readonly blocks: Float32Array[] = [];
  private endsAt = 0;

  constructor(readonly sampleRate: number) {
    this.mouth = new SyllableEar(sampleRate);
    this.finder = new OnsetDetector(sampleRate, {
      level: (slice) =>
        Math.max(
          toneLevel(slice, CLICK_HZ, sampleRate),
          toneLevel(slice, CLICK_ACCENT_HZ, sampleRate),
        ),
      floor: 0.004,
      refractoryMs: 150,
    });
  }

  /** The next samples, which ended at `endMs`. `isOwn`: it is most likely the app that sounds, and not the learner. */
  hear(samples: Float32Array, endMs: number, isOwn: boolean): void {
    this.mouth.hear(isOwn ? new Float32Array(samples.length) : samples, endMs);
    for (const { t } of this.finder.push(samples, endMs)) this.clicked.push(t);
    this.blocks.push(samples);
    this.endsAt = endMs;
  }

  get openness(): readonly Openness[] {
    return this.mouth.heard;
  }

  /** How long clicks that were played at these moments took to come back in. Null where they did not, as with headphones on. */
  delayOf(clicks: readonly number[]): { delay: number; spread: number; n: number } | null {
    const found = loopback(clicks, this.clicked);
    return found.ok ? found : null;
  }

  /** All that was heard, in one piece, and when it began. */
  sound(): { samples: Float32Array; from: number } {
    const length = this.blocks.reduce((sum, block) => sum + block.length, 0);
    const samples = new Float32Array(length);
    let at = 0;
    for (const block of this.blocks) {
      samples.set(block, at);
      at += block.length;
    }
    return { samples, from: this.endsAt - (1000 * length) / this.sampleRate };
  }
}
