// The folder of the vault that the practice record is kept in: choosing it,
// moving it in all the ways a folder can be moved, and finding it again. What
// matters in every one of these is that no practice is lost or left behind.

import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { expect, RECORD, test, VAULT_DATABASE, type Obsidian, type VaultRecord } from './obsidian';
import { storedEvents } from '../e2e/helpers';

const DATA = '.obsidian/plugins/reprise/data.json';

/** What the plugin remembers about the vault. Nothing, while Obsidian is just writing it. */
function remembered(obsidian: Obsidian): { folder?: string; formerly?: string[] } {
  try {
    return JSON.parse(obsidian.read(DATA) ?? '{}') as ReturnType<typeof remembered>;
  } catch {
    return {};
  }
}

/** The record of a folder, as another device would have written it: with practice this one has not seen. */
function writeTheirs(
  obsidian: Obsidian,
  into: string,
  skill: string,
  { alone = false, from = 'Reprise' } = {},
): void {
  const record = obsidian.record(from)!;
  const example = record.events.find((event) => event.type === 'attempt')!;
  const theirs: VaultRecord['events'][number] = {
    ...example,
    id: `from-the-phone-${skill}`,
    deviceId: 'phone',
    t: example.t + 1000,
    data: { ...example.data, skill },
  };
  obsidian.write(
    `${into}/reprise-record.json`,
    JSON.stringify({ ...record, events: alone ? [theirs] : [...record.events, theirs] }),
  );
}

/** Types a folder on the settings page and waits until the app has said of what kind it is, in these words. */
async function typeFolder(
  obsidian: Obsidian,
  path: string,
  kind: string,
  words = '',
): Promise<void> {
  const { page } = obsidian;
  await page.getByTestId('folder-path').fill(path);
  const look = page.getByTestId('folder-look');
  await expect(look).toHaveAttribute('data-kind', kind);
  await expect(look).toContainText(words);
}

/** Chooses a folder on the settings page, as its owner would. */
async function moveTo(obsidian: Obsidian, path: string, kind: string): Promise<string> {
  const { page } = obsidian;
  await obsidian.show('settings/record');
  await page.getByTestId('folder-choose-other').click();
  await typeFolder(obsidian, path, kind);
  await page.getByTestId('folder-move').click();
  await expect(page.getByTestId('folder-chooser')).toHaveCount(0);
  return (await page.getByTestId('folder-message').textContent())!;
}

/** Renames or moves a folder in Obsidian's own list of files. */
async function renameInside(obsidian: Obsidian, from: string, to: string): Promise<void> {
  await obsidian.page.evaluate(
    async ([before, after]) => {
      const { app } = window as unknown as {
        app: {
          vault: { getAbstractFileByPath(path: string): unknown };
          fileManager: { renameFile(file: unknown, to: string): Promise<void> };
        };
      };
      await app.fileManager.renameFile(app.vault.getAbstractFileByPath(before!), after!);
    },
    [from, to],
  );
}

test('the record goes to the folder its owner chooses, with all that belongs to it, and stays there', async ({
  obsidian,
}) => {
  test.setTimeout(120_000);
  const { page } = obsidian;
  obsidian.write('Music/Songs I like.md', 'My own list.');
  await obsidian.openApp();
  await obsidian.practise('reading.treble.60');
  await expect.poll(() => obsidian.attempts().length).toBe(1);
  await obsidian.practise('keys.treble.62');
  await expect.poll(() => obsidian.attempts().length).toBe(2);
  obsidian.write('Reprise/Thoughts.md', 'My own thoughts.');

  // The home page says where the record is, and leads to where that is chosen.
  await obsidian.show('');
  await page.getByTestId('folder-home-link').click();
  await expect(page.getByTestId('folder-name')).toHaveText('Reprise');
  await page.getByTestId('export').click();
  await expect(page.getByTestId('backup-message')).toContainText('Reprise/backups/');
  const [backup] = obsidian.list('Reprise/backups');
  const [day] = obsidian.list('Reprise/history');
  const earlier = obsidian.read(`Reprise/history/${day}`);

  await page.getByTestId('folder-choose-other').click();
  await expect(page.getByTestId('folder-path')).toBeFocused();
  await expect(page.getByTestId('folder-offer')).toHaveText(['Music']);
  // What cannot be is said at once, and nothing can be pressed then.
  await typeFolder(obsidian, '.obsidian/plugins', 'problem', 'hides folders');
  await typeFolder(obsidian, 'A note.md', 'problem', 'a file, not a folder');
  await typeFolder(obsidian, 'Reprise/history', 'problem', 'its own copies');
  await expect(page.getByTestId('folder-move')).toBeDisabled();
  await typeFolder(obsidian, 'Reprise', 'here', 'kept there now');
  await expect(page.getByTestId('folder-move')).toBeDisabled();
  // A folder with things of one's own in it: the app offers one inside that, for itself.
  await page.getByTestId('folder-path').fill('');
  await page.getByTestId('folder-offer').click();
  await expect(page.getByTestId('folder-look')).toHaveAttribute('data-kind', 'mixed');
  await expect(page.getByTestId('folder-look')).toContainText('1 other thing');
  await page.getByTestId('folder-apart').click();
  await expect(page.getByTestId('folder-path')).toHaveValue('Music/Reprise');
  await expect(page.getByTestId('folder-look')).toHaveAttribute('data-kind', 'new');
  // Looking has not made anything.
  expect(obsidian.list('Music')).toEqual(['Songs I like.md']);
  await page.getByTestId('folder-move').click();
  await expect(page.getByTestId('folder-message')).toHaveText(
    'Your record is now kept in “Music/Reprise”. “Reprise” still holds 1 other thing, which was left alone.',
  );
  await expect(page.getByTestId('folder-name')).toHaveText('Music/Reprise');
  await expect(page.getByTestId('folder-status')).toContainText('Up to date');

  expect(obsidian.attempts('Music/Reprise')).toEqual(['reading.treble.60', 'keys.treble.62']);
  expect(obsidian.list('Music/Reprise')).toEqual([
    'READ ME.txt',
    'backups',
    'history',
    'reprise-record.json',
  ]);
  expect(obsidian.list('Music/Reprise/backups')).toEqual([backup]);
  expect(obsidian.read(`Music/Reprise/history/${day}`)).toBe(earlier);
  expect(obsidian.list('Reprise')).toEqual(['Thoughts.md']);
  expect(obsidian.read('Reprise/Thoughts.md')).toBe('My own thoughts.');
  expect(remembered(obsidian)).toMatchObject({ folder: 'Music/Reprise', formerly: ['Reprise'] });

  // From now on it is written there, also after Obsidian was closed and its own storage emptied.
  await obsidian.practise('reading.treble.64');
  await expect.poll(() => obsidian.attempts('Music/Reprise').length).toBe(3);
  await obsidian.quit();
  rmSync(join(obsidian.settings, 'IndexedDB'), { recursive: true });
  await obsidian.start();
  await expect(obsidian.page.locator('main[data-testid]')).toBeVisible();
  await obsidian.show('');
  await expect(obsidian.page.getByTestId('folder-home')).toContainText('“Music/Reprise”');
  await obsidian.practise('keys.treble.64');
  await expect
    .poll(() => obsidian.attempts('Music/Reprise'))
    .toEqual(['reading.treble.60', 'keys.treble.62', 'reading.treble.64', 'keys.treble.64']);
  expect(obsidian.list('Reprise')).toEqual(['Thoughts.md']);

  // And back again: the folder it came from takes it in, the owner's own file beside it.
  expect(await moveTo(obsidian, 'Reprise', 'mixed')).toBe(
    'Your record is now kept in “Reprise”. “Music/Reprise” was empty after that and has been removed.',
  );
  expect(obsidian.attempts().length).toBe(4);
  expect(obsidian.list('Music')).toEqual(['Songs I like.md']);
  expect(remembered(obsidian)).toMatchObject({ folder: 'Reprise', formerly: ['Music/Reprise'] });
});

test('a folder that holds a record already is joined with this one, and nothing of either is lost', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  await obsidian.openApp();
  await obsidian.practise('reading.treble.60');
  await expect.poll(() => obsidian.attempts().length).toBe(1);
  writeTheirs(obsidian, 'Shared/Practice', 'keys.treble.65', { alone: true });

  await obsidian.show('settings/record');
  await page.getByTestId('folder-choose-other').click();
  await typeFolder(obsidian, 'Shared/Practice', 'record', 'with 1 log entry');
  await expect(page.getByTestId('folder-move')).toHaveText('Join them there');
  await page.getByTestId('folder-move').click();
  await expect(page.getByTestId('folder-message')).toContainText(
    'The record that was there already is part of it: 1 log entry',
  );
  expect(obsidian.attempts('Shared/Practice').sort()).toEqual([
    'keys.treble.65',
    'reading.treble.60',
  ]);
  expect(obsidian.list('')).not.toContain('Reprise');
  // What was joined is in the app as well, not only in the file.
  const skills = (await storedEvents(page, VAULT_DATABASE))
    .filter((event) => event.type === 'attempt')
    .map((event) => event.data.skill);
  expect(skills.sort()).toEqual(['keys.treble.65', 'reading.treble.60']);
});

test('a move that cannot be finished leaves the record where it was, and says so', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  await obsidian.openApp();
  await obsidian.practise('reading.treble.60');
  await expect.poll(() => obsidian.attempts().length).toBe(1);
  await obsidian.practise('keys.treble.62');
  await expect.poll(() => obsidian.attempts().length).toBe(2);
  const before = obsidian.list('Reprise');
  // A file has the name that the folder of daily copies needs.
  obsidian.write('Taken/history', 'not a folder');

  await obsidian.show('settings/record');
  await page.getByTestId('folder-choose-other').click();
  await typeFolder(obsidian, 'Taken', 'mixed');
  await page.getByTestId('folder-move').click();
  const message = page.getByTestId('folder-message');
  await expect(message).toContainText('Nothing was moved, and your record is still in “Reprise”.');
  await expect(message).toHaveClass(/bad/);
  // The question stays open, so that another folder can be tried.
  await expect(page.getByTestId('folder-chooser')).toBeVisible();
  expect(obsidian.list('Reprise')).toEqual(before);
  expect(remembered(obsidian).folder ?? 'Reprise').toBe('Reprise');
  await obsidian.practise('reading.treble.64');
  await expect.poll(() => obsidian.attempts().length).toBe(3);

  // The files could be moved, but not the note of where they are: Obsidian itself keeps quiet about that.
  rmSync(join(obsidian.vault, DATA), { force: true });
  obsidian.write(`${DATA}/in the way`, '');
  await obsidian.show('settings/record');
  await page.getByTestId('folder-choose-other').click();
  await typeFolder(obsidian, 'Elsewhere', 'new');
  await page.getByTestId('folder-move').click();
  await expect(message).toContainText('Nothing was moved, and your record is still in “Reprise”.');
  await expect(message).toContainText('data.json');
  expect(obsidian.list('Reprise')).toEqual(before);
  expect(obsidian.attempts().length).toBe(3);
  await page.getByTestId('folder-cancel').click();
  await expect(page.getByTestId('folder-name')).toHaveText('Reprise');
  expect(obsidian.errors.splice(0).join()).toContain('failed to read JSON');
});

test('while a slow disk is still saving, another folder can be chosen, and the move waits for its turn', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  await obsidian.openApp();
  await obsidian.practise('reading.treble.60');
  await expect.poll(() => obsidian.attempts().length).toBe(1);
  await obsidian.show('settings/record');
  const status = page.getByTestId('folder-status');
  await expect(status).not.toContainText('Saving…');
  // From now on every file takes as long to write as the test says.
  await page.evaluate(() => {
    const { app } = window as unknown as {
      app: { vault: { adapter: { write(...args: unknown[]): Promise<void> } } };
    };
    const { adapter } = app.vault;
    const write = adapter.write.bind(adapter);
    const held: (() => void)[] = [];
    adapter.write = async (...args) => {
      await new Promise<void>((goOn) => held.push(goOn));
      return write(...args);
    };
    Object.assign(window, {
      goOnWriting: () => {
        adapter.write = write;
        for (const goOn of held.splice(0)) goOn();
      },
    });
  });
  await page.getByTestId('historyDays').fill('20');
  await page.getByTestId('historyDays').blur();
  await expect(status).toContainText('Saving…');
  await page.getByTestId('folder-choose-other').click();
  await typeFolder(obsidian, 'Music', 'new');
  await expect(status).toContainText('Saving…');
  await page.getByTestId('folder-move').click();
  await page.waitForTimeout(500);
  expect(obsidian.list('')).not.toContain('Music');
  await page.evaluate(() => (window as unknown as { goOnWriting(): void }).goOnWriting());
  await expect(page.getByTestId('folder-name')).toHaveText('Music');
  await expect.poll(() => obsidian.attempts('Music')).toEqual(['reading.treble.60']);
  expect(obsidian.kept('Music').historyDays).toBe(20);
  await expect.poll(() => obsidian.list('')).not.toContain('Reprise');
});

test('a folder renamed or moved in Obsidian’s list of files is followed, with the app open and before it is opened', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  await obsidian.openApp();
  await obsidian.practise('reading.treble.60');
  await expect.poll(() => obsidian.attempts().length).toBe(1);

  await renameInside(obsidian, 'Reprise', 'Piano practice');
  await expect.poll(() => remembered(obsidian).folder).toBe('Piano practice');
  await obsidian.show('');
  await expect(page.getByTestId('folder-home')).toContainText('“Piano practice”');
  await obsidian.practise('keys.treble.62');
  await expect
    .poll(() => obsidian.attempts('Piano practice'))
    .toEqual(['reading.treble.60', 'keys.treble.62']);
  expect(obsidian.list('')).not.toContain('Reprise');

  // Into another folder, and then that one gets another name: two renames at once.
  obsidian.write('Music/Songs I like.md', 'My own list.');
  await expect
    .poll(() =>
      page.evaluate(() =>
        Boolean(
          (
            window as unknown as {
              app: { vault: { getAbstractFileByPath(path: string): unknown } };
            }
          ).app.vault.getAbstractFileByPath('Music'),
        ),
      ),
    )
    .toBe(true);
  await renameInside(obsidian, 'Piano practice', 'Music/Piano practice');
  await renameInside(obsidian, 'Music', 'All my music');
  await expect.poll(() => remembered(obsidian).folder).toBe('All my music/Piano practice');

  // Obsidian is started again, and the folder renamed before the app is opened.
  await obsidian.closeTabs();
  await obsidian.quit();
  await obsidian.start();
  await expect(obsidian.icon).toBeVisible();
  await renameInside(obsidian, 'All my music/Piano practice', 'Practice');
  await expect.poll(() => remembered(obsidian).folder).toBe('Practice');
  await obsidian.openApp();
  await expect(obsidian.page.getByTestId('folder-home')).toContainText('“Practice”');
  await obsidian.practise('reading.treble.64');
  await expect
    .poll(() => obsidian.attempts('Practice'))
    .toEqual(['reading.treble.60', 'keys.treble.62', 'reading.treble.64']);
  expect(obsidian.list('').filter((name) => !name.startsWith('.'))).toEqual([
    'A note.md',
    'All my music',
    'Practice',
  ]);
});

test('a folder moved by another program is found again, and an old copy of it is not taken for it', async ({
  obsidian,
}) => {
  await obsidian.openApp();
  await obsidian.practise('reading.treble.60');
  await expect.poll(() => obsidian.attempts().length).toBe(1);
  // A copy from an earlier day, brought back from somewhere only now: older in what it holds, the newer file.
  const earlier = obsidian.read(RECORD)!;
  await obsidian.practise('keys.treble.62');
  await expect.poll(() => obsidian.attempts().length).toBe(2);
  await obsidian.page.waitForTimeout(1000);
  obsidian.write('Copies/reprise-record.json', earlier);

  // While the app is open.
  obsidian.moveOutside('Reprise', 'Moved by hand');
  await expect.poll(() => remembered(obsidian).folder).toBe('Moved by hand');
  await obsidian.practise('reading.treble.64');
  await expect.poll(() => obsidian.attempts('Moved by hand').length).toBe(3);

  // While Obsidian is closed.
  await obsidian.closeTabs();
  await obsidian.quit();
  obsidian.moveOutside('Moved by hand', 'Archive/Practice');
  await obsidian.start();
  await obsidian.openApp();
  await expect(obsidian.page.getByTestId('folder-home')).toContainText('“Archive/Practice”');
  await obsidian.practise('keys.treble.64');
  await expect.poll(() => obsidian.attempts('Archive/Practice').length).toBe(4);
  expect(obsidian.list('').filter((name) => !name.startsWith('.'))).toEqual([
    'A note.md',
    'Archive',
    'Copies',
  ]);
  expect(obsidian.attempts('Copies').length).toBe(1);
});

test('two devices with one vault agree on the folder, and practice from the one that had not heard is brought over', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  await obsidian.openApp();
  await obsidian.practise('reading.treble.60');
  await expect.poll(() => obsidian.attempts().length).toBe(1);

  // The other device has moved the record, and a sync program brings all that over while the app is open here.
  writeTheirs(obsidian, 'Music/Practice', 'keys.treble.65');
  obsidian.write(DATA, JSON.stringify({ folder: 'Music/Practice', formerly: ['Reprise'] }));
  rmSync(join(obsidian.vault, 'Reprise'), { recursive: true });
  await obsidian.show('');
  await expect(page.getByTestId('folder-home')).toContainText('“Music/Practice”');
  await obsidian.practise('reading.treble.64');
  await expect
    .poll(() => obsidian.attempts('Music/Practice').sort())
    .toEqual(['keys.treble.65', 'reading.treble.60', 'reading.treble.64']);
  expect(obsidian.list('')).not.toContain('Reprise');

  // The sync program is caught half way through writing what the plugin remembers: that says nothing about the folder.
  const whole = obsidian.read(DATA)!;
  obsidian.write(DATA, whole.slice(0, whole.length / 2));
  await expect.poll(() => obsidian.errors.splice(0).join()).toContain('failed to read JSON');
  await obsidian.practise('keys.treble.62');
  await expect.poll(() => obsidian.attempts('Music/Practice').length).toBe(4);
  expect(obsidian.list('')).not.toContain('Reprise');
  obsidian.write(DATA, whole);

  // The other way round: the phone had not heard of the change and went on saving in the former folder.
  await obsidian.closeTabs();
  await obsidian.quit();
  writeTheirs(obsidian, 'Reprise', 'keys.treble.67', { alone: true, from: 'Music/Practice' });
  await obsidian.start();
  await obsidian.openApp();
  await expect
    .poll(() => obsidian.attempts('Music/Practice').sort())
    .toEqual([
      'keys.treble.62',
      'keys.treble.65',
      'keys.treble.67',
      'reading.treble.60',
      'reading.treble.64',
    ]);
  await expect.poll(() => obsidian.list('')).not.toContain('Reprise');
});
