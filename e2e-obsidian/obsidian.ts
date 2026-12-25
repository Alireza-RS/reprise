// Starts the real Obsidian with a new, empty vault that has the plugin in it,
// and lets a test press what a learner would press.
//
// Obsidian is a desktop program built on the same engine as Chrome, so
// Playwright can take hold of its window the way it takes hold of a page.
// Every test gets a vault, a home folder and a screen of its own, none of
// which has anything to do with an Obsidian installed on this computer.
//
// REPRISE_OBSIDIAN names the folder that Obsidian's Linux download was
// unpacked into (see README.md). The screen is a pretend one (Xvfb).

import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  chromium,
  expect,
  test as base,
  type Browser,
  type Locator,
  type Page,
} from '@playwright/test';
import { answerDrill } from '../e2e/helpers';
import type { Prefs } from '../src/app/prefs';
import { Web } from './web';

/** Obsidian gives every vault an id of its own on each computer. */
const VAULT_ID = 'a1b2c3d4e5f60718';
/** The database the plugin keeps its working copy of the record in, for this vault. */
export const VAULT_DATABASE = `reprise-practice-v1-${VAULT_ID}`;
/** The record's file, in the folder it is kept in until its owner chooses another. */
export const RECORD = 'Reprise/reprise-record.json';

/** What the tests read of the record's file. */
export interface VaultRecord {
  events: {
    id: string;
    deviceId: string;
    t: number;
    type: string;
    data: Record<string, unknown>;
  }[];
  docs: { id: string; kind: string; data: Record<string, unknown> }[];
}

const PLUGIN = 'dist-obsidian';

function program(): string {
  const folder = process.env.REPRISE_OBSIDIAN;
  if (!folder) throw new Error('Set REPRISE_OBSIDIAN to the folder Obsidian was unpacked into.');
  return join(folder, 'obsidian');
}

/** Obsidian's settings, opened at the app's page. */
export interface SettingsPage {
  /** The window they are in. */
  page: Page;
  /** What the app has put there. */
  box: Locator;
  /** Closes them with the keyboard or from outside. */
  close(): Promise<void>;
  /** Closes them with the cross in their corner. */
  closeByCross(): Promise<void>;
}

export class Obsidian {
  /** Everything of this Obsidian: its settings and storage (home) and the learner's notes (vault). */
  private readonly base = mkdtempSync(join(tmpdir(), 'reprise-obsidian-'));
  readonly home = join(this.base, 'home');
  readonly vault = join(this.base, 'My vault');
  /** Errors the window reported, from any code in it. */
  readonly errors: string[] = [];
  /** Every other site, as this Obsidian has them. */
  readonly web = new Web();
  private child: ChildProcess | null = null;
  private browser: Browser | null = null;
  private window: Page | null = null;

  /** The number of the pretend screen it is shown on. */
  private readonly screen: number;
  /** The key that lets other programs draw and click on that screen. */
  private readonly screenKey = join(this.base, 'screen-key');
  /** Stands in for the program that opens an address in the browser. It writes the address down. */
  private readonly programs = join(this.base, 'programs');
  private readonly openedList = join(this.base, 'opened');

  constructor(screen: number) {
    this.screen = screen;
    mkdirSync(this.settings, { recursive: true });
    mkdirSync(join(this.vault, '.obsidian', 'plugins'), { recursive: true });
    mkdirSync(this.programs);
    writeFileSync(
      join(this.programs, 'xdg-open'),
      `#!/bin/sh\nprintf '%s\\n' "$1" >> '${this.openedList}'\n`,
      { mode: 0o755 },
    );
    writeFileSync(
      join(this.settings, 'obsidian.json'),
      JSON.stringify({
        vaults: { [VAULT_ID]: { path: this.vault, ts: Date.now(), open: true } },
        updateDisabled: true,
      }),
    );
    this.write('A note.md', '# A note\n\nSome words of my own.\n');
    this.installPlugin();
    this.write('.obsidian/community-plugins.json', '["reprise"]');
  }

  /** Obsidian's own folder of settings and storage, outside every vault. */
  get settings(): string {
    return join(this.home, '.config', 'obsidian');
  }

  get page(): Page {
    if (!this.window) throw new Error('Obsidian is not running');
    return this.window;
  }

  /** A picture of the window, for a test that failed. Null when there is no window. */
  async picture(): Promise<Buffer | null> {
    // An Obsidian that stands still cannot be drawn. That must not keep it from being ended.
    return (await this.window?.screenshot({ timeout: 5000 }).catch(() => null)) ?? null;
  }

  /** The addresses that were handed to the browser. */
  opened(): string[] {
    if (!existsSync(this.openedList)) return [];
    return readFileSync(this.openedList, 'utf8').trim().split('\n');
  }

  /** Puts the freshly built plugin into the vault, as a download or an update would. */
  installPlugin(): void {
    cpSync(PLUGIN, join(this.vault, '.obsidian', 'plugins', 'reprise'), { recursive: true });
  }

  write(path: string, text: string): void {
    mkdirSync(join(this.vault, path, '..'), { recursive: true });
    writeFileSync(join(this.vault, path), text);
  }

  read(path: string): string | null {
    const full = join(this.vault, path);
    return existsSync(full) ? readFileSync(full, 'utf8') : null;
  }

  list(path: string): string[] {
    const full = join(this.vault, path);
    return existsSync(full) ? readdirSync(full).sort() : [];
  }

  /** Moves a file or a folder of the vault the way another program would, Obsidian running or not. */
  moveOutside(from: string, to: string): void {
    mkdirSync(join(this.vault, to, '..'), { recursive: true });
    renameSync(join(this.vault, from), join(this.vault, to));
  }

  /** The practice record as it stands in a folder of the vault. */
  record(folder = 'Reprise'): VaultRecord | null {
    // The app may be writing it at this very moment: a file that is seen half written is read
    // again. One that stays unreadable is broken, and that is said.
    for (let tries = 1; ; tries += 1) {
      const text = this.read(`${folder}/reprise-record.json`);
      if (text === null) return null;
      try {
        return JSON.parse(text) as VaultRecord;
      } catch (error) {
        if (tries === 6) throw error;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60);
      }
    }
  }

  /** The settings as the record in a folder has them. */
  kept(folder = 'Reprise'): Partial<Prefs> {
    const docs = (this.record(folder)?.docs ?? []).filter(
      ({ kind, id }) => kind === 'device' || (kind === 'settings' && id === 'prefs'),
    );
    return Object.assign({}, ...docs.map((doc) => doc.data)) as Partial<Prefs>;
  }

  /** The skills that were practised, in the order in which the record in a folder has them. */
  attempts(folder = 'Reprise'): unknown[] {
    return (this.record(folder)?.events ?? [])
      .filter((event) => event.type === 'attempt')
      .map((event) => event.data.skill);
  }

  /** Answers one drill of a skill and leaves it. */
  async practise(skill: string, wrong = false): Promise<void> {
    const { page } = this;
    await this.show(`practise/${skill}`);
    const drill = page.getByTestId('drill');
    await expect(drill).toHaveAttribute('data-skill', skill);
    await answerDrill(page, skill, (await drill.getAttribute('data-drill'))!, wrong);
    await page.getByTestId('next').click();
    await expect(page.getByTestId('practise-result')).toBeVisible();
  }

  async start(): Promise<Page> {
    await this.web.open();
    const child = spawn(
      'xvfb-run',
      [
        `--server-num=${this.screen}`,
        `--auth-file=${this.screenKey}`,
        '--server-args=-screen 0 1400x900x24',
        program(),
        '--no-sandbox',
        '--disable-gpu',
        '--remote-debugging-port=0',
        ...this.web.arguments,
      ],
      {
        env: {
          ...process.env,
          HOME: this.home,
          XDG_CONFIG_HOME: join(this.home, '.config'),
          PATH: `${this.programs}:${process.env.PATH}`,
        },
        detached: true, // a group of its own, so that all of it can be ended together
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    this.child = child;
    const address = await new Promise<string>((resolve, reject) => {
      let said = '';
      const listen = (data: Buffer) => {
        said += data.toString();
        const found = /DevTools listening on (ws:\/\/\S+)/.exec(said);
        if (found) resolve(found[1]!);
      };
      child.stdout!.on('data', listen);
      child.stderr!.on('data', listen);
      child.on('exit', (code) => reject(new Error(`Obsidian ended (${code}):\n${said}`)));
      setTimeout(() => reject(new Error(`Obsidian did not start:\n${said}`)), 30_000).unref();
    });
    this.browser = await chromium.connectOverCDP(address);
    const context = this.browser.contexts()[0]!;
    const isObsidian = (page: Page) => page.url().startsWith('app://obsidian.md/');
    this.window =
      context.pages().find(isObsidian) ??
      (await context.waitForEvent('page', { predicate: isObsidian }));
    // (Shorter than a test may take, so that it says what it was waiting for.)
    this.window.setDefaultTimeout(20_000);
    this.watch(this.window);
    context.on('page', (page) => this.watch(page));
    await this.ready();
    return this.window;
  }

  private watch(page: Page): void {
    page.on('pageerror', (error) => this.errors.push(String(error)));
    page.on('console', (message) => {
      if (message.type() !== 'error') return;
      // Shown again in a hurry, Obsidian can meet a file of its own settings half written, and says so.
      if (/^failed to read JSON \.obsidian\/[\w-]+\.json /.test(message.text())) return;
      this.errors.push(message.text());
    });
  }

  /** Waits until Obsidian has drawn its window and put its tabs back. */
  async ready(): Promise<void> {
    await this.page.waitForFunction(() => {
      const { app } = window as unknown as { app?: { workspace?: { layoutReady?: boolean } } };
      return app?.workspace?.layoutReady;
    });
  }

  /** Obsidian runs no plugin of a vault it has not seen before until its owner says that they trust it. */
  async trust(): Promise<void> {
    // It then opens its list of plugins, in case the owner wants to look.
    const settings = await this.settingsAfter(() =>
      this.page.getByRole('button', { name: /^Trust author/ }).click(),
    );
    await expect(settings.page.getByText('A practice coach with a memory')).toBeVisible();
    await settings.close();
    await expect(this.icon).toBeVisible();
  }

  /** Obsidian's settings: a window of their own since version 1.13 or so, and a box over the first window before that. */
  async settingsAfter(open: () => Promise<void>): Promise<{ page: Page; close(): Promise<void> }> {
    const box = this.page.locator('.modal.mod-settings');
    const known = new Set(this.page.context().pages());
    await open();
    for (;;) {
      const own = this.page
        .context()
        .pages()
        .find((page) => !known.has(page));
      if (own) return { page: own, close: () => own.close() };
      if (await box.isVisible())
        return {
          page: this.page,
          close: async () => {
            await this.page.keyboard.press('Escape');
            await expect(box).toHaveCount(0);
          },
        };
      await this.page.waitForTimeout(50);
    }
  }

  /** Opens Obsidian's settings at the app's page, as a click on its name in the list there does. */
  async openSettings(): Promise<SettingsPage> {
    const settings = await this.settingsAfter(() => this.command('app:open-settings'));
    await settings.page
      .locator('.vertical-tab-nav-item:visible', { hasText: /^\s*Reprise$/ })
      .click();
    const { page } = settings;
    const box = page.getByTestId('reprise-settings');
    await expect(box.getByTestId('settings')).toBeVisible();
    return {
      ...settings,
      box,
      closeByCross: async () => {
        if (page === this.page) {
          await page.locator('.modal-close-button:visible').click();
          await expect(page.locator('.modal.mod-settings')).toHaveCount(0);
        } else {
          const closed = page.waitForEvent('close');
          // (What the cross of a window does.)
          await page.evaluate(() => window.close()).catch(() => undefined);
          await closed;
        }
      },
    };
  }

  /**
   * A click of the mouse itself, at the middle of something in a window. Unlike
   * a test's other clicks it is not given to the page but made on the screen,
   * for whatever lies there. Needs xdotool.
   */
  async clickOnScreen(target: Locator): Promise<void> {
    const at = await target.evaluate((el) => {
      const box = el.getBoundingClientRect();
      const view = el.ownerDocument.defaultView!;
      return {
        x: Math.round(view.screenX + box.left + box.width / 2),
        y: Math.round(
          view.screenY + view.outerHeight - view.innerHeight + box.top + box.height / 2,
        ),
      };
    });
    this.byHand('mousemove', String(at.x), String(at.y));
    // What follows the mouse is given a moment to follow it.
    await new Promise((resolve) => setTimeout(resolve, 300));
    this.byHand('click', '1');
  }

  /** A key pressed on the keyboard itself, for whatever has the keyboard on the screen. */
  pressOnScreen(key: string): void {
    this.byHand('key', key);
  }

  /** How many windows there are on the screen, also those that no page knows of. */
  windowsOnScreen(): number {
    return this.byHand('search', '--onlyvisible', '--name', '').split('\n').length;
  }

  private byHand(...what: string[]): string {
    const env = { ...process.env, DISPLAY: `:${this.screen}`, XAUTHORITY: this.screenKey };
    return execFileSync('xdotool', what, { env, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  }

  /** The app's icon in the strip on the left. */
  get icon() {
    return this.page.locator('.side-dock-ribbon-action[aria-label="Open Reprise"]');
  }

  /** The tabs that hold the app. */
  get tabs() {
    return this.page.locator('.workspace-leaf-content[data-type="reprise"]');
  }

  /** Opens the app with its icon and waits for its first screen. */
  async openApp(): Promise<void> {
    await this.icon.click();
    await expect(this.page.getByTestId('home')).toBeVisible();
  }

  /** Switches the plugin on or off, as the switch in Obsidian's list of plugins does. */
  async switchPlugin(to: 'on' | 'off'): Promise<void> {
    await this.page.evaluate(
      (what) =>
        (
          window as unknown as {
            app: { plugins: Record<string, (id: string) => Promise<unknown>> };
          }
        ).app.plugins[what]!('reprise').then(() => undefined),
      to === 'on' ? 'enablePlugin' : 'disablePlugin',
    );
    await expect(this.icon).toHaveCount(to === 'on' ? 1 : 0);
  }

  /** Closes every tab that holds the app. */
  async closeTabs(): Promise<void> {
    await this.page.evaluate(() =>
      (
        window as unknown as { app: { workspace: { detachLeavesOfType(type: string): void } } }
      ).app.workspace.detachLeavesOfType('reprise'),
    );
    await expect(this.tabs).toHaveCount(0);
  }

  /** Shows a screen of the app, as a click on a link to it would. */
  async show(path: string): Promise<void> {
    await this.page.evaluate(
      (to) =>
        (
          window as unknown as {
            app: {
              workspace: {
                getLeavesOfType(type: string): { setViewState(state: object): Promise<void> }[];
              };
            };
          }
        ).app.workspace
          .getLeavesOfType('reprise')[0]!
          .setViewState({ type: 'reprise', active: true, state: { path: to } }),
      path,
    );
  }

  /** Opens a note of the vault in the tab in use, or in a pane beside it. */
  async openNote(path: string, where: 'here' | 'beside' = 'here'): Promise<void> {
    await this.page.evaluate(
      async ({ name, beside }) => {
        const { app } = window as unknown as {
          app: {
            vault: { getAbstractFileByPath(path: string): unknown };
            workspace: {
              getLeaf(how: false | 'split'): { openFile(file: unknown): Promise<void> };
            };
          };
        };
        await app.workspace
          .getLeaf(beside ? 'split' : false)
          .openFile(app.vault.getAbstractFileByPath(name));
      },
      { name: path, beside: where === 'beside' },
    );
    await expect(this.page.locator('.cm-content').first()).toBeVisible();
  }

  /** Makes Obsidian itself light or dark, as its settings do. */
  async turn(scheme: 'light' | 'dark'): Promise<void> {
    await this.page.evaluate(
      (name) =>
        (window as unknown as { app: { changeTheme(name: string): void } }).app.changeTheme(name),
      scheme === 'dark' ? 'obsidian' : 'moonstone',
    );
    await expect(this.page.locator(`body.theme-${scheme}`)).toHaveCount(1);
  }

  /** Runs one of Obsidian's commands, as the command palette would. */
  async command(id: string): Promise<void> {
    const known = await this.page.evaluate(
      (name) =>
        (
          window as unknown as { app: { commands: { executeCommandById(id: string): boolean } } }
        ).app.commands.executeCommandById(name),
      id,
    );
    expect([id, known]).toEqual([id, true]);
  }

  /** Closes Obsidian the way its owner does: the window goes, and it finishes what it was saving. */
  async quit(close = () => this.page.evaluate(() => window.close())): Promise<void> {
    const child = this.child;
    if (!child) return;
    const ended = new Promise<void>((resolve) => child.once('exit', () => resolve()));
    await close().catch(() => undefined);
    const timer = setTimeout(() => this.signal('SIGKILL'), 10_000);
    await ended;
    clearTimeout(timer);
    // The pretend screen goes a moment later. Its number is free again after that.
    await this.gone();
    await this.browser?.close().catch(() => undefined);
    this.child = this.browser = this.window = null;
  }

  /** Sends a signal to everything this Obsidian started. False when nothing of it is left. */
  private signal(signal: NodeJS.Signals | 0): boolean {
    try {
      return this.child?.pid ? process.kill(-this.child.pid, signal) : false;
    } catch {
      return false;
    }
  }

  /** Waits, for three seconds at most, until nothing that this Obsidian started is left. */
  private async gone(): Promise<void> {
    for (let i = 0; i < 60 && this.signal(0); i += 1)
      await new Promise((resolve) => setTimeout(resolve, 50));
  }

  /** Ends everything and removes the vault. */
  async destroy(): Promise<void> {
    // Asked nicely first, so that the pretend screen clears up after itself.
    this.signal('SIGTERM');
    await this.gone();
    this.signal('SIGKILL');
    await this.browser?.close().catch(() => undefined);
    this.web.close();
    rmSync(this.base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

/** A test with an Obsidian of its own, started, with the plugin switched on. The test fails if anything reports an error. */
export const test = base.extend<{ obsidian: Obsidian }>({
  // Playwright reads the first argument to learn what a fixture needs, so it has to be written this way.
  // eslint-disable-next-line no-empty-pattern
  obsidian: async ({}, use, info) => {
    // Two runs at the same time on one computer need screens with numbers of their own.
    const obsidian = new Obsidian(Number(process.env.REPRISE_SCREEN ?? 120) + info.parallelIndex);
    try {
      await obsidian.start();
      await obsidian.trust();
      await use(obsidian);
      expect(obsidian.errors).toEqual([]);
    } finally {
      if (info.status !== info.expectedStatus) {
        const picture = await obsidian.picture();
        if (picture) await info.attach('window', { body: picture, contentType: 'image/png' });
      }
      await obsidian.destroy();
    }
  },
});

export { expect };
