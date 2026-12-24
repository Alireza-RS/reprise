// A tab (or a window) of Obsidian with the app in it.

import { ItemView, type ViewStateResult, type WorkspaceLeaf } from 'obsidian';
import { APP_NAME } from '../app/brand';
import type { OpenApp } from './app';
import type ReprisePlugin from './main';

export const VIEW_TYPE = 'reprise';

/** Screens that start something by themselves. Obsidian puts old tabs back when it starts; these are not put back. */
const NOT_REOPENED = ['session', 'look', 'practise', 'listen', 'time'];

export class RepriseView extends ItemView {
  /** Lets Obsidian's back and forward buttons, and a phone's back gesture, move through the app's screens. */
  override navigation = true;
  override icon = VIEW_TYPE;
  /** The screen shown, as a path: "" for the first one, "song/twinkle". */
  private screen = '';
  /** The pages gone through on the way to it. The app says which; they are kept here with every step of the tab's history. */
  private trail: unknown = [];
  // Named apart from Obsidian's own open() and close(), which a view also has.
  private appHere: OpenApp | null = null;
  private gone = false;

  constructor(
    leaf: WorkspaceLeaf,
    private readonly plugin: ReprisePlugin,
  ) {
    super(leaf);
  }

  override getViewType(): string {
    return VIEW_TYPE;
  }

  override getDisplayText(): string {
    return APP_NAME;
  }

  override getState(): Record<string, unknown> {
    return { ...super.getState(), path: this.screen, trail: this.trail };
  }

  override async setState(state: unknown, result: ViewStateResult): Promise<void> {
    const asked = (state ?? {}) as { path?: unknown; trail?: unknown; now?: unknown };
    let path = typeof asked.path === 'string' ? asked.path : '';
    // Before the app is on the screen this is an old tab being put back, unless it was asked for just now.
    if (!this.appHere && !asked.now && NOT_REOPENED.includes(path.split('/')[0]!)) path = '';
    if (path !== this.screen) {
      // Obsidian then remembers where we were, for its back button.
      if (this.appHere) result.history = true;
      this.screen = path;
      this.trail = this.appHere ? this.appHere.show(path, asked.trail) : (asked.trail ?? []);
      // A new page in the same tab is not a change of tabs, and Obsidian would not write it down by itself.
      this.app.workspace.requestSaveLayout();
    }
    await super.setState(state, result);
  }

  protected override async onOpen(): Promise<void> {
    this.contentEl.addClass('reprise-view');
    // A tab that was open when Obsidian was closed is opened again as Obsidian
    // starts. The app then waits until Obsidian has finished, and never holds it up.
    this.app.workspace.onLayoutReady(() => void this.fill());
  }

  protected override async onClose(): Promise<void> {
    this.gone = true;
    if (this.plugin.showing === this) this.plugin.showing = null;
    this.appHere?.close();
    this.appHere = null;
  }

  /** Puts the app into this view, unless another view has it. */
  private async fill(): Promise<void> {
    if (this.gone) return;
    const { contentEl, plugin } = this;
    contentEl.empty();
    if (plugin.showing && plugin.showing !== this) {
      this.pointTo(plugin.showing);
      return;
    }
    plugin.showing = this;
    try {
      // The app's own code is run here, and not before.
      const { openApp, endApp } = await import('./app');
      plugin.endApp = endApp;
      const { screen: path, trail } = this;
      const open = await openApp(plugin, this, contentEl, { path, trail });
      // Closed again while it was opening.
      if (this.gone) {
        open.close();
        return;
      }
      this.appHere = open;
      // Where the app's code has been read already, this is quicker than Obsidian is to say which screen it is to be.
      this.trail = this.screen === path ? open.trail : open.show(this.screen, this.trail);
    } catch (error) {
      console.error(error);
      if (plugin.showing === this) plugin.showing = null;
      contentEl.empty();
      contentEl
        .createDiv({ cls: 'reprise-elsewhere' })
        .createEl('p', { text: `${APP_NAME} could not start: ${String(error)}` });
    }
  }

  /** For a second tab, such as the one "Split right" makes: says where the app is, and offers to move it. */
  private pointTo(other: RepriseView): void {
    const note = this.contentEl.createDiv({ cls: 'reprise-elsewhere' });
    note.createEl('p', { text: `${APP_NAME} is already open in another tab.` });
    note.createEl('button', { text: 'Go to it' }).addEventListener('click', () => {
      void this.app.workspace.revealLeaf(other.leaf);
      this.leaf.detach();
    });
    note.createEl('button', { text: 'Open it here instead' }).addEventListener('click', () => {
      other.leaf.detach();
      void this.fill();
    });
  }
}
