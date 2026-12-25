// Measures what the plugin costs: how much later Obsidian is ready when the
// plugin is switched on, and how long the app takes to appear once its icon is
// clicked. Obsidian keeps a stopwatch of its own (Settings, General, the timer
// button beside the line about slow start-ups), and that is what is read here,
// so anyone can compare these numbers with the ones on their own computer.
//
//   npm run build:obsidian
//   REPRISE_OBSIDIAN=<folder> node --experimental-transform-types --import ./scripts/as-ts.mjs e2e-obsidian/measure.ts
//
// A number behind it says how many starts to take, 8 if there is none.

import { Obsidian } from './obsidian.ts';

const RUNS = Number(process.argv[2] ?? 8);

const middle = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half]! : (sorted[half - 1]! + sorted[half]!) / 2;
};
const say = (label: string, values: number[]) =>
  console.log(
    `${label.padEnd(58)} middle ${middle(values).toFixed(0).padStart(5)} ms   from ${Math.min(...values).toFixed(0)} to ${Math.max(...values).toFixed(0)}   (${values.length} times)`,
  );

/** Obsidian's own stopwatch: the whole start, and the plugin's share of it. */
async function stopwatch(obsidian: Obsidian): Promise<{ total: number; plugin: number | null }> {
  const { page } = obsidian;
  const opened = page.context().waitForEvent('page');
  await obsidian.command('app:open-settings');
  const settings = await opened;
  settings.setDefaultTimeout(5000);
  await settings.locator('.vertical-tab-nav-item:visible', { hasText: /^General$/ }).click();
  await settings.getByLabel('Check now').click();
  // The list opens over the settings or in a window of its own, as this version of Obsidian likes it.
  let list = settings;
  for (let i = 0; i < 100; i += 1) {
    const pages = page.context().pages();
    const has = await Promise.all(pages.map((p) => p.locator('.startup-timing-list').count()));
    const found = has.findIndex((count) => count > 0);
    if (found >= 0) {
      list = pages[found]!;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const text = await list.locator('.startup-timing-list').innerText();
  const tree = list.locator('.startup-timing-tree');
  const row = tree.locator('.tree-item-self', { hasText: /Reprise/ });
  const group = tree.locator('.tree-item-self', { hasText: /Community plugins/i });
  if ((await row.count()) === 0 && (await group.count()) > 0) await group.first().click();
  const plugin = (await row.count()) > 0 ? await row.first().innerText() : null;
  await settings.close();
  const ms = (from: string) => Number(/([\d,]+)\s*ms/.exec(from)![1]!.replaceAll(',', ''));
  return { total: ms(text), plugin: plugin === null ? null : ms(plugin) };
}

/** From the click on the icon to the first screen being drawn, timed inside the window. */
function clickToHome(obsidian: Obsidian): Promise<number> {
  return obsidian.icon.evaluate(
    (icon) =>
      new Promise<number>((resolve) => {
        const start = performance.now();
        (icon as HTMLElement).click();
        const look = () => {
          const box = document.querySelector('.reprise-view > div')?.shadowRoot;
          if (!box?.querySelector('[data-testid=home]')) requestAnimationFrame(look);
          // The frame after the one it was put into is the one it can be seen in.
          else requestAnimationFrame(() => resolve(performance.now() - start));
        };
        look();
      }),
  );
}

const obsidian = new Obsidian(118);
const without: number[] = [];
const withPlugin: number[] = [];
const own: number[] = [];
const first: number[] = [];
const again: number[] = [];
const slow: number[] = [];
try {
  await obsidian.start();
  await obsidian.trust();
  await obsidian.quit();
  // Turn and turn about, so that a computer growing slower or quicker favours neither.
  for (let i = 0; i < RUNS; i += 1) {
    obsidian.write('.obsidian/community-plugins.json', '[]');
    await obsidian.start();
    without.push((await stopwatch(obsidian)).total);
    await obsidian.quit();

    obsidian.write('.obsidian/community-plugins.json', '["reprise"]');
    const page = await obsidian.start();
    const found = await stopwatch(obsidian);
    withPlugin.push(found.total);
    // A share under two milliseconds is not listed at all.
    own.push(found.plugin ?? 1);
    if (i % 2 === 1) {
      const throttle = await page.context().newCDPSession(page);
      await throttle.send('Emulation.setCPUThrottlingRate', { rate: 6 });
      slow.push(await clickToHome(obsidian));
      await throttle.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    } else {
      first.push(await clickToHome(obsidian));
      await obsidian.closeTabs();
      again.push(await clickToHome(obsidian));
    }
    await obsidian.closeTabs();
    await obsidian.quit();
  }
} finally {
  await obsidian.destroy();
}
say('Obsidian ready, plugin switched off', without);
say('Obsidian ready, plugin switched on', withPlugin);
say('of which the plugin, by Obsidian’s own count', own);
say('icon clicked to first screen, first time', first);
say('icon clicked to first screen, later in the same sitting', again);
say('first time, on a processor made six times slower', slow);
if (obsidian.errors.length > 0) console.log('Errors reported:', obsidian.errors);
