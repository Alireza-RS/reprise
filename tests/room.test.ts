import { describe, expect, it } from 'vitest';
import { readAbc } from '../src/engine/score/abc';
import {
  linesIn,
  needOf,
  needsOf,
  settingOf,
  textsIn,
  widthOf,
  type Need,
} from '../src/engine/score/room';
import { someBars } from '../src/engine/score/sheet';
import { TICKS_PER_WHOLE } from '../src/engine/score/ticks';

// The bars and the notes of a piece keep one size from its first page to its
// last. (Ali, 28 December 2026: "That's supposed to remain the same size.")

const QUICK = 'cdefgabc'.repeat(2).split('').join('/4');
const sheet = readAbc(
  `X:1\nM:4/4\nL:1/4\nK:C\nC4 | C2 E2 | C D E F | G4 | ${QUICK}/4 | C4 | C2 E2 | G4 |]\n`,
);
const PHONE = 283;
const DESK = 666;

describe('the room that a piece takes', () => {
  it('is worked out from all of it, so that every page is set alike', () => {
    const need = needOf(sheet);
    const pages = [someBars(sheet, 0, 3), someBars(sheet, 4, 7)];
    for (const length of [PHONE, DESK]) {
      const setting = settingOf(need, length);
      for (const page of pages) {
        const bars = needsOf(page);
        const wide = (bars[0]!.ticks / TICKS_PER_WHOLE) * setting.perWhole;
        for (const { ticks, close } of bars) {
          expect(ticks).toBe(TICKS_PER_WHOLE);
          // Quick notes or a single long one: the bars are equally wide.
          expect(widthOf(wide, close, setting.room - setting.lead)).toBeCloseTo(wide);
        }
      }
    }
    // By itself a page of long notes would be set in larger steps.
    expect(settingOf(needOf(pages[0]!), DESK).bars).toBeGreaterThan(settingOf(need, DESK).bars);
  });

  it('puts fewer bars on the line of a phone, and does not squeeze them', () => {
    const need = needOf(sheet);
    const [phone, desk] = [settingOf(need, PHONE), settingOf(need, DESK)];
    expect(phone.bars).toBeLessThan(desk.bars);
    expect(phone.smaller).toBeLessThanOrEqual(1.45);
    expect(linesIn(needsOf(sheet), phone).length).toBeGreaterThan(
      linesIn(needsOf(sheet), desk).length,
    );
  });

  it('gives a bar that is far more crowded than all others twice the width, or three times', () => {
    expect(widthOf(100, 90, 600)).toBe(100);
    expect(widthOf(100, 150, 600)).toBe(200);
    expect(widthOf(100, 250, 600)).toBe(300);
    // At the most a line.
    expect(widthOf(100, 550, 580)).toBe(580);
  });

  it('lets the short bar at the beginning stand on a line of its own only where it has to', () => {
    const need: Need = { lead: 50, bar: 4, longest: 4, pickup: 1, close: 60, wide: 100 };
    const whole = (perWhole: number, ticks: number) => (perWhole * ticks) / TICKS_PER_WHOLE;
    const { perWhole, room, lead } = settingOf(need, 600);
    expect(whole(perWhole, 4 * 4 + 1)).toBeCloseTo(room - lead);
  });
});

describe('the words over the notes', () => {
  it('are cut where they are wider than a line, and the speed is written smaller first', () => {
    const says = 'very slowly and with all the feeling that there is in the world of song';
    const long = { ...sheet, mood: 'Allegro moderato con molto sentimento e grazia' };
    long.bars = long.bars.map((bar, b) =>
      b ? bar : { ...bar, voices: [bar.voices[0]!.map((event) => ({ ...event, says }))] },
    );
    const { sheet: narrow, speed } = textsIn(long, PHONE);
    expect(speed).toBeLessThan(20);
    expect(narrow.mood).toMatch(/^Allegro moderato.* …$/);
    expect(narrow.bars[0]!.voices[0]![0]!.says).toMatch(/^very slowly.* …$/);
    expect(textsIn(sheet, PHONE).sheet.bars).toEqual(sheet.bars);
  });
});
