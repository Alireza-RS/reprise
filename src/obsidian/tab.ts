// The plugin's page in Obsidian's own settings. It holds the app's settings
// themselves, the same ones that are behind the gear inside the app.

import { PluginSettingTab } from 'obsidian';
import { APP_NAME } from '../app/brand';
import type ReprisePlugin from './main';
import { VIEW_TYPE } from './view';

/** Obsidian's window of settings. It is not part of the documented interface, so nothing depends on it being there. */
interface WithSettings {
  setting?: { close?(): void };
}

export class AppSettingsTab extends PluginSettingTab {
  override icon = VIEW_TYPE;
  /** Takes the settings out again. Null while they are not there. */
  private takeOut: (() => void) | null = null;
  /** Counts the times the page was shown or left, so that settings which arrive too late are not put into it. */
  private turn = 0;

  constructor(private readonly plugin: ReprisePlugin) {
    super(plugin.app, plugin);
  }

  override display(): void {
    this.clear();
    void this.fill(this.turn);
  }

  override hide(): void {
    this.clear();
    super.hide();
  }

  private clear(): void {
    this.turn += 1;
    this.takeOut?.();
    this.takeOut = null;
    this.containerEl.empty();
  }

  private async fill(turn: number): Promise<void> {
    const { app, containerEl, plugin } = this;
    try {
      // The app's own code is run here, and not before.
      const { openSettings, endApp } = await import('./app');
      plugin.endApp = endApp;
      if (turn !== this.turn) return;
      const takeOut = await openSettings(plugin, containerEl, (path) => {
        // The link leads into the app, which is behind these settings.
        (app as unknown as WithSettings).setting?.close?.();
        void plugin.open(undefined, path);
      });
      if (turn === this.turn) this.takeOut = takeOut;
      else takeOut();
    } catch (error) {
      console.error(error);
      containerEl.createEl('p', {
        text: `The settings of ${APP_NAME} could not be shown: ${String(error)}`,
      });
    }
  }
}
