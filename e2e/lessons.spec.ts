// The lessons as they are read: every one from its first guess to its
// question, every demonstration with every control it has, and what the record
// keeps of it. The sound is real: it is measured on its way to the speakers.

import { expect, test, type Page } from '@playwright/test';
import { CHAPTERS, LESSONS, lessonById } from '../src/content/lessons';
import { nextPart } from '../src/content/lessons/parts';
import {
  installClock,
  openFresh,
  playSession,
  readLesson,
  storedEvents,
  travelDays,
  wear,
} from './helpers';

/** Puts an ear at the speakers. Call before the page loads. */
async function installEar(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect as (this: AudioNode, ...a: unknown[]) => unknown;
    let ear: AnalyserNode | null = null;
    /** The app's own way to the speakers, and everything that has been put into it. */
    const ways = new Set<unknown>();
    let sounds: AudioNode[] = [];
    (AudioNode.prototype as unknown as { connect: unknown }).connect = function (
      this: AudioNode,
      ...args: unknown[]
    ) {
      const target = args[0];
      if (target instanceof AudioDestinationNode) {
        ways.add(this);
        ear ??= new AnalyserNode(target.context, { fftSize: 2048 });
        connect.call(this, ear);
      } else if (ways.has(target)) sounds.push(this);
      return connect.apply(this, args);
    };
    /** Cuts off everything that is sounding, so that only what comes next is heard. */
    (window as unknown as { __hush: () => void }).__hush = () => {
      sounds.forEach((node) => node.disconnect());
      sounds = [];
    };
    /** How loud the last twentieth of a second was, as the highest swing of the wave. */
    (window as unknown as { __loud: () => number }).__loud = () => {
      if (!ear) return 0;
      const samples = new Float32Array(ear.fftSize);
      ear.getFloatTimeDomainData(samples);
      return samples.reduce((top, x) => Math.max(top, Math.abs(x)), 0);
    };
  });
}

/**
 * Uses everything a demonstration has: each slider from end to end, each
 * button once, and the button that makes its sound, listening for it. Returns
 * what was wrong: a figure or a sentence with no proper number in it, a
 * button that does nothing to be heard, a part drawn outside its box.
 */
function exercise(page: Page): Promise<string[]> {
  return page
    .getByTestId('demo')
    .last()
    .evaluate(async (demo: HTMLElement) => {
      const name = demo.dataset.demo;
      const problems: string[] = [];
      const { __loud: loud, __hush: hush } = window as unknown as {
        __loud: () => number;
        __hush: () => void;
      };
      const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
      const drawn = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
      const check = (after: string) => {
        const labels = [...demo.querySelectorAll('[aria-label]')].map((e) =>
          e.getAttribute('aria-label'),
        );
        const words = [demo.innerText, ...labels].join(' ');
        if (/NaN|undefined|Infinity|\[object/.test(words))
          problems.push(`${name} after ${after} says: ${words.slice(0, 200)}`);
        for (const part of demo.querySelectorAll('svg *'))
          for (const { name: key, value } of part.attributes)
            if (/NaN|undefined|Infinity/.test(value))
              problems.push(`${name} after ${after} draws ${part.tagName} ${key}=${value}`);
        const box = demo.getBoundingClientRect();
        for (const part of demo.querySelectorAll('button, p, svg, input')) {
          const r = part.getBoundingClientRect();
          if (r.width > 0 && (r.right > box.right + 1 || r.left < box.left - 1))
            problems.push(`${name} after ${after} spills out: ${part.tagName}`);
        }
      };
      check('opening');
      for (const slider of demo.querySelectorAll<HTMLInputElement>('input[type=range]')) {
        const began = slider.value;
        for (const value of [slider.min, slider.max, began]) {
          slider.value = value;
          slider.dispatchEvent(new Event('input', { bubbles: true }));
          await drawn();
          check(`moving a slider to ${value}`);
        }
      }
      const plays = demo.querySelector<HTMLButtonElement>('[data-testid=demo-play]');
      if (plays) {
        // What the demonstration before was playing must not be taken for this one's sound.
        hush();
        for (let t = 0; t < 40 && loud() > 0.0005; t += 1) await wait(10);
        plays.click();
        let heard = 0;
        for (let t = 0; t < 40 && heard < 0.005; t += 1) {
          await wait(25);
          heard = Math.max(heard, loud());
        }
        if (heard < 0.005) problems.push(`${name} makes no sound (${heard})`);
        check('playing');
        // Some build something up with every press, such as a stack of twelve fifths.
        for (let i = 2; i <= 13 && !plays.disabled; i += 1) {
          plays.click();
          await drawn();
          check(`playing ${i} times`);
        }
      }
      const buttons = () => [...demo.querySelectorAll<HTMLButtonElement>('button')];
      for (let i = 0; i < buttons().length; i += 1) {
        const button = buttons()[i]!;
        const label = button.innerText || button.getAttribute('aria-label');
        if (button.disabled) continue;
        button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
        button.click();
        await drawn();
        check(`pressing “${label}”`);
      }
      return problems;
    });
}

for (const chapter of CHAPTERS) {
  test(`${chapter.title}: every lesson reads to its end, and all its demonstrations work`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await installEar(page);
    for (const lesson of chapter.lessons) {
      await page.goto(`./#/why/${lesson.id}`);
      await expect(page.getByTestId('lesson')).toHaveAttribute('data-lesson', lesson.id);
      for (const [i, step] of lesson.steps.entries()) {
        await expect(page.getByTestId('lesson-place')).toHaveText(
          `Step ${i + 1} of ${lesson.steps.length}`,
        );
        const here = page.getByTestId(`step-${i + 1}`);
        if (step.guess) {
          // The heading would give the answer away, so it waits with the text.
          await expect(here).not.toContainText(step.title);
          await expect(here).not.toContainText(step.text[0]!.replace(/\*/g, ''));
          await expect(page.getByTestId('go-on')).toHaveCount(0);
          await page.getByTestId(`guess-${step.guess.answer}`).click();
          await expect(here.getByTestId('guess-result')).toContainText('That is how it is.');
        }
        await expect(here).toContainText(step.title);
        for (const text of [...step.text, ...(step.after ?? [])])
          await expect(here).toContainText(text.replace(/\*/g, ''));
        if (step.demo) {
          await expect(here.getByTestId('demo')).toHaveAttribute('data-demo', step.demo);
          expect(await exercise(page), `${lesson.id}, step ${i + 1}`).toEqual([]);
        }
        await page.getByTestId('go-on').click();
      }
      await expect(page.getByTestId('say-it-back')).toContainText(lesson.say.prompt);
      await page.getByTestId('say-done').click();
      for (const point of lesson.say.points)
        await expect(page.getByTestId('lesson-end')).toContainText(point.replace(/\*/g, ''));
      await expect(page.getByTestId('chain').locator('li')).toHaveCount(lesson.chain.length);
      await page.getByTestId('try-it').click();
      await expect(page.getByTestId('question')).toHaveAttribute('data-number', '0');
      // The lesson is off the screen while it is asked about.
      await expect(page.getByTestId('lesson')).toHaveCount(0);
      const options = page.locator('[data-testid^=option-]');
      await expect(options).toHaveCount(lesson.questions[0]!.options.length);
      await page.locator('[data-testid^=option-][data-right=yes]').click();
      await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'yes');
      await page.getByTestId('next').click();
      await expect(page.getByTestId('lesson-answered')).toBeVisible();
    }
    expect(errors).toEqual([]);

    const events = await storedEvents(page);
    const read = events.filter((e) => e.type === 'lesson').map((e) => e.data);
    expect(read).toEqual(
      chapter.lessons.flatMap((l) => l.steps.map((_, i) => ({ lesson: l.id, step: i + 1 }))),
    );
    const tries = events.filter((e) => e.type === 'attempt').map((e) => e.data);
    expect(tries.map((t) => [t.skill, t.correct, t.item])).toEqual(
      chapter.lessons.map((l) => [`theory.${l.id}`, true, 0]),
    );
    await page.goto('./#/why');
    const list = page.getByTestId(`chapter-${chapter.id}`);
    await expect(list.locator('.tile')).toHaveCount(chapter.lessons.length);
    await expect(list).toContainText('1 question answered');
  });
}

test('a lesson can be left and gone on with; own words and ticks are kept; the next question is another one', async ({
  page,
}) => {
  const octave = lessonById('octave')!;
  const count = octave.steps.length;
  await page.goto('./#/why/octave');
  await page.getByTestId('go-on').click();

  // A wrong guess is put right and costs nothing. "Just show me" is as good.
  const guess = octave.steps[1]!.guess!;
  const wrong = guess.options.findIndex((_, i) => i !== guess.answer);
  await page.getByTestId(`guess-${wrong}`).click();
  await expect(page.getByTestId('guess-result')).toContainText(
    `You guessed: ${guess.options[wrong]}. It turns out differently: ${guess.options[guess.answer]}.`,
  );
  // The step before is still there to look back at, not folded away.
  await expect(page.getByTestId('step-1')).toBeVisible();
  await expect(page.getByTestId('so-far')).toHaveCount(0);
  await page.getByTestId('go-on').click();
  await expect(page.getByTestId('lesson-place')).toHaveText(`Step 3 of ${count}`);

  // Gone away in the middle: the list shows how far it is, and it goes on from there.
  await page.goto('./#/why');
  await expect(page.getByTestId('lesson-octave')).not.toContainText('answered');
  await expect(page.getByTestId('lesson-octave').locator('.step-dots .read')).toHaveCount(2);
  await page.getByTestId('lesson-octave').click();
  await expect(page.getByTestId('lesson-place')).toHaveText(`Step 3 of ${count}`);
  await expect(page.getByTestId('so-far')).toBeVisible();
  await expect(page.getByTestId('step-1')).toHaveCount(0);

  for (let i = 3; i <= count; i += 1) {
    const skip = page.getByTestId('guess-skip');
    if (await skip.isVisible()) await skip.click();
    await page.getByTestId('go-on').click();
  }
  await page.getByTestId('say-text').fill('Twice as fast fits inside itself.');
  await page.getByTestId('say-done').click();
  await expect(page.getByTestId('own-words')).toContainText('Twice as fast fits inside itself.');
  const explained = async () => (await storedEvents(page)).filter((e) => e.type === 'explain');
  // Written down at once, before anything is ticked.
  await expect.poll(async () => (await explained()).length).toBe(1);
  await page.getByTestId('point-0').check();
  await page.getByTestId('point-1').check();
  await page.getByTestId('point-1').uncheck();
  await page.getByTestId('try-it').click();
  await expect
    .poll(async () => (await explained()).at(-1)?.data)
    .toEqual({
      lesson: 'octave',
      text: 'Twice as fast fits inside itself.',
      points: 1,
      of: octave.say.points.length,
    });

  // A wrong answer: the thought behind it is taken up, and the argument is at hand.
  const question = octave.questions[0]!;
  const miss = question.options.findIndex((_, i) => i !== question.answer);
  await page.getByTestId(`option-${miss}`).click();
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'no');
  await expect(page.getByTestId('because')).toHaveText(question.because![miss]!.replace(/\*/g, ''));
  await expect(page.getByTestId('outcome')).toContainText(question.explain.replace(/\*/g, ''));
  await page.getByTestId('go-over').locator('summary').first().click();
  await expect(page.getByTestId('chain')).toBeVisible();
  await page.getByTestId('next').click();

  // Asked again at once: another question, and it does not count towards the schedule.
  await page.getByTestId('another-question').click();
  await expect(page.getByTestId('question')).toHaveAttribute('data-number', '1');
  await page.locator('[data-testid^=option-][data-right=yes]').click();
  await page.getByTestId('next').click();
  // The one that went wrong comes back before the ones not asked yet.
  await page.getByTestId('another-question').click();
  await expect(page.getByTestId('question')).toHaveAttribute('data-number', '0');
  await page.locator('[data-testid^=option-][data-right=yes]').click();
  const tries = async () =>
    (await storedEvents(page)).filter((e) => e.type === 'attempt').map((e) => e.data);
  await expect
    .poll(async () => (await tries()).map((t) => [t.item, t.correct, t.practice ?? false]))
    .toEqual([
      [0, false, false],
      [1, true, true],
      [0, true, true],
    ]);
  expect((await tries())[0]).toMatchObject({
    skill: 'theory.octave',
    expected: question.options[question.answer],
    got: question.options[miss],
  });

  // Next time it opens whole, with what was said about it.
  await page.goto('./#/why');
  await page.getByTestId('lesson-octave').click();
  await expect(page.getByTestId('lesson')).toHaveAttribute('data-view', 'whole');
  await expect(page.getByTestId('own-words')).toContainText('Twice as fast fits inside itself.');
  for (const step of octave.steps)
    await expect(page.getByTestId('lesson')).toContainText(step.title);
  await expect(page.getByTestId('demo')).toHaveCount(octave.steps.filter((s) => s.demo).length);
});

test('starting one demonstration stops the one before, and leaving the lesson stops the last', async ({
  page,
}) => {
  await installEar(page);
  await page.goto('./#/why/sound');
  await page.getByTestId('show-whole').click();
  // Both look at every frame that is drawn. The clicks come three times a second, and each is over
  // sooner than a look now and then would find it. Between two of them it is silent, but not for long.
  const heard = () =>
    page.waitForFunction(() => (window as unknown as { __loud: () => number }).__loud() > 0.02);
  const silent = () =>
    page.evaluate(
      () =>
        new Promise<void>((done) => {
          const { __loud: loud } = window as unknown as { __loud: () => number };
          let since = performance.now();
          const look = () => {
            if (loud() >= 0.001) since = performance.now();
            if (performance.now() - since > 700) done();
            else requestAnimationFrame(look);
          };
          look();
        }),
    );
  const held = page.locator('[data-demo=wave]').getByTestId('demo-play');
  const clicks = page.locator('[data-demo=click-train]').getByTestId('demo-play');
  await held.click();
  await expect(held).toHaveText('Stop the tone');
  await heard();
  // Two and a half seconds of clicks. After them there is silence: the held tone is really gone.
  await clicks.click();
  await expect(held).toHaveText('Sound the tone');
  await heard();
  await silent();
  await clicks.click();
  await heard();
  await held.click();
  await expect(held).toHaveText('Stop the tone');
  await page.goto('./#/why');
  await expect(page.getByTestId('why-list')).toBeVisible();
  await silent();
});

test('in a session a lesson comes in parts, can be read on or left, and goes on from there next time', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const staff = lessonById('staff')!;
  const first = nextPart(staff, 0);
  await installClock(page);
  await openFresh(page);
  await page.getByTestId('start-session').click();
  await playSession(page, { maxDrills: 1, stopAfter: true });
  await expect(page.getByTestId('drill')).toHaveAttribute('data-skill', 'theory.staff');
  // At the end of the part there is a choice. Going on takes the rest of it.
  for (let i = 1; i < first.to; i += 1) {
    if (await page.getByTestId('guess-skip').isVisible())
      await page.getByTestId('guess-skip').click();
    await page.getByTestId('go-on').click();
  }
  if (await page.getByTestId('guess-skip').isVisible())
    await page.getByTestId('guess-skip').click();
  await expect(page.getByTestId('part-done')).toBeVisible();
  await page.getByTestId('read-on').click();
  await expect(page.getByTestId('lesson-place')).toHaveText(
    `Step ${first.to + 1} of ${staff.steps.length}`,
  );
  // And it can be left at any point. The step on the screen has not been read then.
  await page.getByTestId('enough').click();
  await expect(page.getByTestId('drill')).not.toHaveAttribute('data-skill', 'theory.staff');
  await playSession(page, { maxDrills: 1, stopAfter: true });
  await page.getByTestId('stop-session').click();
  await expect(page.getByTestId('summary-read')).toContainText(
    `${staff.title}, ${first.to} of its ${staff.steps.length} steps`,
  );
  await page.getByTestId('summary-home').click();

  // The day after, the session goes on with it: what was read is folded, the next step is open.
  await travelDays(page, 1);
  await page.getByTestId('start-session').click();
  for (let guard = 0; ; guard += 1) {
    expect(guard).toBeLessThan(20);
    await expect(page.getByTestId('drill')).toBeVisible();
    if ((await page.getByTestId('drill').getAttribute('data-skill')) === 'theory.staff') break;
    await playSession(page, { maxDrills: 1, stopAfter: true });
  }
  await expect(page.getByTestId('lesson-place')).toHaveText(
    `Step ${first.to + 1} of ${staff.steps.length}`,
  );
  await expect(page.getByTestId('so-far')).toContainText(staff.steps[0]!.title);
});

test('"Why?" beside a drill gives the argument in short and leaves the drill as it was', async ({
  page,
}) => {
  await page.goto('./#/practise/reading.treble.64');
  await page.getByTestId('try-it').click();
  await page.getByTestId('why-toggle').click();
  const short = page.getByTestId('lesson');
  await expect(short).toHaveAttribute('data-view', 'short');
  const staff = lessonById('staff')!;
  await expect(short.getByTestId('chain').locator('li')).toHaveCount(staff.chain.length);
  // Nothing counts as read that was only looked up.
  expect((await storedEvents(page)).filter((e) => e.type === 'lesson')).toEqual([]);
  await page.getByTestId('answer-E').click();
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'yes');
});

test('no lesson is wider than the screen, on a phone and on a computer, in both families of looks', async ({
  page,
}) => {
  test.setTimeout(120_000);
  for (const [look, width] of [
    ['folio', 360],
    ['charcoal', 360],
    ['folio', 1280],
  ] as const) {
    await page.setViewportSize({ width, height: 800 });
    await wear(page, look);
    for (const lesson of LESSONS) {
      await page.goto(`./#/why/${lesson.id}`);
      await page.getByTestId('show-whole').click();
      await expect(page.getByTestId('lesson')).toHaveAttribute('data-view', 'whole');
      const wide = await page.evaluate(() => {
        const edge = document.documentElement.clientWidth;
        const over = [...document.querySelectorAll('main *')].filter((e) => {
          const r = e.getBoundingClientRect();
          // Notation may scroll inside its own box.
          return r.width > 0 && r.right > edge + 1 && !e.closest('.notation');
        });
        return over.slice(0, 3).map((e) => `${e.tagName}.${e.getAttribute('class') ?? ''}`);
      });
      expect(wide, `${lesson.id} at ${width} in ${look}`).toEqual([]);
    }
  }
});

test('reading a whole lesson in a session ends with its question', async ({ page }) => {
  // The length of a session decides how long a part is; this reads to the very end by hand.
  await page.goto('./#/practise/theory.beat');
  expect(await readLesson(page)).toBe(true);
  await page.locator('[data-testid^=option-][data-right=yes]').click();
  await page.getByTestId('next').click();
  await expect(page.getByTestId('practise-result')).toBeVisible();
  const beat = lessonById('beat')!;
  const events = await storedEvents(page);
  expect(events.filter((e) => e.type === 'lesson').at(-1)!.data).toEqual({
    lesson: 'beat',
    step: beat.steps.length,
  });
});
