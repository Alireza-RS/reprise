// A tab (or a window) of Obsidian with the app in it.

import { ItemView, type ViewStateResult, type WorkspaceLeaf } from 'obsidian';
import { APP_NAME } from '../app/brand';
import type { OpenApp } from './app';
import type ReprisePlugin from './main';

export const VIEW_TYPE = 'reprise';

/** Screens that start something by themselves. Obsidian puts old tabs back when it starts; these are not put back. */
const NOT_REOPENED = ['session', 'look', 'practise', 'listen', 'time'];

/** Until the window has been drawn once more. One that is covered is not drawn: then it goes on all the same. */
const drawn = (win: Window) =>
  new Promise<void>((resolve) => {
    win.requestAnimationFrame(() => win.setTimeout(resolve));
    win.setTimeout(resolve, 120);
  });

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
    this.say(`Opening ${APP_NAME}…`);
    // A tab that was open when Obsidian was closed is opened again as Obsidian
    // starts. The app then waits until Obsidian has finished, and never holds it up.
    const { workspace } = this.app;
    const isPutBack = !workspace.layoutReady;
    workspace.onLayoutReady(() => void this.fill(isPutBack));
  }

  /** A line in place of the app. */
  private say(text: string): void {
    this.contentEl.empty();
    this.contentEl.createDiv({ cls: 'reprise-says' }).createEl('p', { text });
  }

  protected override async onClose(): Promise<void> {
    this.gone = true;
    if (this.plugin.showing === this) this.plugin.showing = null;
    this.appHere?.close();
    this.appHere = null;
  }

  /** Puts the app into this view. */
  private async fill(isPutBack: boolean): Promise<void> {
    if (this.gone) return;
    const { contentEl, plugin } = this;
    const other = plugin.showing;
    if (other && other !== this) {
      // There is one app, so there is one tab. A second one, such as "Split right" makes, closes
      // itself again and brings the first to the front. (Not while Obsidian is still opening it.)
      window.setTimeout(() => {
        this.leaf.detach();
        if (!isPutBack) void this.app.workspace.revealLeaf(other.leaf);
      });
      return;
    }
    plugin.showing = this;
    try {
      // Reading the app's code keeps the window busy for a moment. What the tab says is on the screen before that.
      await drawn(contentEl.win);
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
      this.say(`${APP_NAME} could not start: ${String(error)}`);
    }
  }
}
