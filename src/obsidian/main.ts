// The Obsidian plugin's front door. Obsidian runs this file every time it
// starts, so it does next to nothing: it puts an icon in the strip on the left
// and says what to do when the icon is clicked. The app itself is further down
// in the same file on disk, and is not run until it is opened (view.ts).

import { addIcon, Notice, Platform, Plugin } from 'obsidian';
import { APP_NAME } from '../app/brand';
import type { OpensIn } from '../app/host';
import { RIBBON_ICON } from './icon';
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
  /** The view that shows the app now. There is one app, so one view at a time. */
  showing: RepriseView | null = null;
  /** Ends the app for good, once it has been started. */
  endApp: (() => Promise<void>) | null = null;
  /** Told when the record's folder has another name or place. Set once the app has been started. */
  onFolder: ((folder: string) => void) | null = null;
  /** Renames are followed one after the other, however quickly they come. */
  private following: Promise<void> = Promise.resolve();

  override onload(): void {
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

  /** What is remembered about this vault. Read when it is first needed, not when Obsidian starts. */
  remembered(): Promise<Saved> {
    this.saved ??= this.loadData().then(asSaved);
    return this.saved;
  }

  private async remember(patch: Partial<Saved>): Promise<void> {
    const next = { ...(await this.remembered()), ...patch };
    await this.saveData(next);
    // Obsidian says nothing when the file could not be written, so it is read again.
    const kept = asSaved(await this.loadData());
    if (kept.folder !== next.folder || kept.opensIn !== next.opensIn)
      throw new Error('Obsidian could not write the file with the plugin’s settings (data.json).');
    this.saved = Promise.resolve(next);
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
    this.saved = Promise.resolve(saved);
    if (saved.folder !== before.folder) this.onFolder?.(saved.folder);
  }

  /** Shows the app: the tab it is in already, or a new one. With a path: at that screen. */
  async open(where?: OpensIn, path?: string): Promise<void> {
    const { workspace } = this.app;
    try {
      const at = path === undefined ? {} : { state: { path, now: true } };
      const found = this.showing?.leaf ?? workspace.getLeavesOfType(VIEW_TYPE)[0];
      if (found) {
        if (path !== undefined) await found.setViewState({ type: VIEW_TYPE, active: true, ...at });
        await workspace.revealLeaf(found);
        return;
      }
      const inWindow =
        Platform.isDesktop && (where ?? (await this.remembered()).opensIn) === 'window';
      const recent = workspace.getMostRecentLeaf();
      const leaf = inWindow
        ? workspace.openPopoutLeaf({ size: { width: 1040, height: 860 } })
        : // An empty tab is there to be filled. A tab with a note in it is left alone.
          recent && recent.view.getViewType() === 'empty'
          ? recent
          : workspace.getLeaf('tab');
      await leaf.setViewState({ type: VIEW_TYPE, active: true, ...at });
      await workspace.revealLeaf(leaf);
    } catch (error) {
      console.error(error);
      new Notice(`${APP_NAME} could not be opened: ${String(error)}`);
    }
  }
}
