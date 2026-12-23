// The Obsidian plugin's front door. Obsidian runs this file every time it
// starts, so it does next to nothing: it puts an icon in the strip on the left
// and says what to do when the icon is clicked. The app itself is further down
// in the same file on disk, and is not run until it is opened (view.ts).

import { addIcon, Notice, Platform, Plugin } from 'obsidian';
import { APP_NAME } from '../app/brand';
import type { OpensIn } from '../app/host';
import { RIBBON_ICON } from './icon';
import { RepriseView, VIEW_TYPE } from './view';

interface Saved {
  /** Where the icon opens the app. */
  opensIn: OpensIn;
}

export default class ReprisePlugin extends Plugin {
  private saved: Promise<Saved> | null = null;
  /** The view that shows the app now. There is one app, so one view at a time. */
  showing: RepriseView | null = null;
  /** Ends the app for good, once it has been started. */
  endApp: (() => Promise<void>) | null = null;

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
  }

  override onunload(): void {
    void this.endApp?.();
  }

  /** What is remembered about this installation. Read when it is first needed, not when Obsidian starts. */
  remembered(): Promise<Saved> {
    this.saved ??= this.loadData().then((data: Partial<Saved> | null) => ({
      opensIn: data?.opensIn === 'window' ? 'window' : 'tab',
    }));
    return this.saved;
  }

  async setOpensIn(value: OpensIn): Promise<void> {
    const next = { ...(await this.remembered()), opensIn: value };
    this.saved = Promise.resolve(next);
    await this.saveData(next);
  }

  /** Shows the app: the tab it is in already, or a new one. */
  async open(where?: OpensIn): Promise<void> {
    const { workspace } = this.app;
    try {
      const found = this.showing?.leaf ?? workspace.getLeavesOfType(VIEW_TYPE)[0];
      if (found) {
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
      await leaf.setViewState({ type: VIEW_TYPE, active: true });
      await workspace.revealLeaf(leaf);
    } catch (error) {
      console.error(error);
      new Notice(`${APP_NAME} could not be opened: ${String(error)}`);
    }
  }
}
