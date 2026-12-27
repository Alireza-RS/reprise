// The Obsidian plugin's front door. Obsidian runs this file every time it
// starts, so it does next to nothing: it puts an icon in the strip on the left,
// says what to do when the icon is clicked, and asks for the few words it keeps
// about this vault. The app itself is further down in the same file on disk,
// and is not run until it is opened (view.ts).

import { addIcon, Notice, Platform, Plugin } from 'obsidian';
import { APP_NAME } from '../app/brand';
import type { OpensIn } from '../app/host';
import { RIBBON_ICON } from './icon';
import { readOwnText } from './ownfiles';
import { FIRST_FOLDER, pathAfterRename } from './paths';
import { AppSettingsTab } from './tab';
import { RepriseView, VIEW_TYPE } from './view';

/** What the plugin remembers about this vault. Obsidian keeps it in the plugin's own folder, as data.json. */
interface Saved {
  /** Where the icon opens the app. */
  opensIn: OpensIn;
  /** The folder the practice record is kept in. */
  folder: string;
  /** Folders it was in before. A device that has not heard of the change may still write there. */
  formerly: string[];
}

/** How many earlier folders are remembered. */
const FORMER_FOLDERS = 8;

/** Reads what was saved, by this version or another. What is missing or makes no sense is as at the start. */
function asSaved(data: Partial<Saved> | null | undefined): Saved {
  return {
    opensIn: data?.opensIn === 'window' ? 'window' : 'tab',
    folder: typeof data?.folder === 'string' && data.folder ? data.folder : FIRST_FOLDER,
    formerly: Array.isArray(data?.formerly)
      ? data.formerly.filter((path): path is string => typeof path === 'string')
      : [],
  };
}

export default class ReprisePlugin extends Plugin {
  private saved: Promise<Saved> | null = null;
  /** The same, from the moment on at which it has been read. */
  private known: Saved | null = null;
  /** The tab or window that is being opened at this moment. */
  private opening: Promise<void> | null = null;
  /** The view that shows the app now. There is one app, so one view at a time. */
  showing: RepriseView | null = null;
  /** Ends the app for good, once it has been started. */
  endApp: (() => Promise<void>) | null = null;
  /** Told when the record's folder has another name or place. Set once the app has been started. */
  onFolder: ((folder: string) => void) | null = null;
  /** Renames are followed one after the other, however quickly they come. */
  private following: Promise<void> = Promise.resolve();

  override onload(): void {
    // Whoever clicks the icon should not have to wait for it.
    void this.remembered();
    addIcon(VIEW_TYPE, RIBBON_ICON);
    this.registerView(VIEW_TYPE, (leaf) => new RepriseView(leaf, this));
    this.addRibbonIcon(VIEW_TYPE, `Open ${APP_NAME}`, () => void this.open());
    this.addCommand({ id: 'open', name: 'Open', callback: () => void this.open() });
    if (Platform.isDesktop)
      this.addCommand({
        id: 'open-window',
        name: 'Open in a window of its own',
        callback: () => void this.open('window'),
      });
    this.addSettingTab(new AppSettingsTab(this));
    // The learner renames or moves the record's folder like any other: the app follows.
    this.registerEvent(
      this.app.vault.on('rename', (file, from) => {
        const to = file.path;
        this.following = this.following
          .then(() => this.followRename(from, to))
          .catch((error) => console.error(error));
      }),
    );
  }

  override onunload(): void {
    void this.endApp?.();
  }

  /** What is remembered about this vault. */
  remembered(): Promise<Saved> {
    this.saved ??= this.readSaved().then((saved) => (this.known = saved));
    return this.saved;
  }

  private async readSaved(): Promise<Saved> {
    try {
      const path = `${this.manifest.dir ?? ''}/data.json`;
      const text = await readOwnText(this.app.vault.adapter, path);
      // Obsidian tells of a change from outside only once it has read the file in its own way as well.
      if (text !== null) void this.loadData();
      return asSaved(text === null ? null : (JSON.parse(text) as Partial<Saved>));
    } catch {
      return asSaved(await this.loadData());
    }
  }

  private keep(saved: Saved): void {
    this.known = saved;
    this.saved = Promise.resolve(saved);
  }

  private async remember(patch: Partial<Saved>): Promise<void> {
    const next = { ...(await this.remembered()), ...patch };
    await this.saveData(next);
    // Obsidian says nothing when the file could not be written, so it is read again.
    const kept = asSaved(await this.loadData());
    if (kept.folder !== next.folder || kept.opensIn !== next.opensIn)
      throw new Error('Obsidian could not write the file with the plugin’s settings (data.json).');
    this.keep(next);
  }

  setOpensIn(value: OpensIn): Promise<void> {
    return this.remember({ opensIn: value });
  }

  /** The record is kept in another folder from now on. */
  async setFolder(folder: string): Promise<void> {
    const { folder: before, formerly } = await this.remembered();
    if (folder === before) return;
    await this.remember({
      folder,
      formerly: [before, ...formerly.filter((path) => path !== before && path !== folder)].slice(
        0,
        FORMER_FOLDERS,
      ),
    });
    this.onFolder?.(folder);
  }

  private async followRename(from: string, to: string): Promise<void> {
    const moved = pathAfterRename((await this.remembered()).folder, from, to);
    if (moved) await this.setFolder(moved);
  }

  /** The file with what is remembered was changed from outside: by a sync program, or by hand. */
  override async onExternalSettingsChange(): Promise<void> {
    const before = await this.remembered();
    const data = (await this.loadData()) as Partial<Saved> | null | undefined;
    // Seen half written, or taken away for a moment: what was known holds until there is something to read.
    if (!data) return;
    const saved = asSaved(data);
    this.keep(saved);
    if (saved.folder !== before.folder) this.onFolder?.(saved.folder);
  }

  /** Shows the app: the tab it is in already, or a new one. With a path: at that screen. */
  async open(where?: OpensIn, path?: string): Promise<void> {
    const { workspace } = this.app;
    try {
      // Clicked again while it opens: there is one tab, and that one comes to the front.
      if (this.opening) await this.opening.catch(() => undefined);
      const at = path === undefined ? {} : { state: { path, now: true } };
      const found = this.showing?.leaf ?? workspace.getLeavesOfType(VIEW_TYPE)[0];
      if (found) {
        if (path !== undefined) await found.setViewState({ type: VIEW_TYPE, active: true, ...at });
        await workspace.revealLeaf(found);
        return;
      }
      this.opening = this.openNew(where, at);
      try {
        await this.opening;
      } finally {
        this.opening = null;
      }
    } catch (error) {
      console.error(error);
      new Notice(`${APP_NAME} could not be opened: ${String(error)}`);
    }
  }

  /**
   * Opens a tab or a window for the app. A click is answered at once: nothing is waited for before
   * there is a tab to be seen, which then says that the app is opening (view.ts).
   */
  private async openNew(
    where: OpensIn | undefined,
    at: { state?: Record<string, unknown> },
  ): Promise<void> {
    const { workspace } = this.app;
    const inWindow = Platform.isDesktop && (where ?? this.known?.opensIn) === 'window';
    const recent = workspace.getMostRecentLeaf();
    const leaf = inWindow
      ? workspace.openPopoutLeaf({ size: { width: 1040, height: 860 } })
      : // An empty tab is there to be filled. A tab with a note in it is left alone.
        recent && recent.view.getViewType() === 'empty'
        ? recent
        : workspace.getLeaf('tab');
    await leaf.setViewState({ type: VIEW_TYPE, active: true, ...at });
    await workspace.revealLeaf(leaf);
  }
}
