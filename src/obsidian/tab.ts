// The plugin's page in Obsidian's own settings. The app's settings are inside
// the app, where their effect can be seen; this page is the way there from
// the place where a plugin's settings are looked for first.

import { PluginSettingTab, Setting } from 'obsidian';
import { APP_NAME } from '../app/brand';
import type ReprisePlugin from './main';
import { VIEW_TYPE } from './view';

/** Obsidian's window of settings. It is not part of the documented interface, so nothing depends on it being there. */
interface WithSettings {
  setting?: { close?(): void };
}

export class AppSettingsTab extends PluginSettingTab {
  override icon = VIEW_TYPE;

  constructor(private readonly plugin: ReprisePlugin) {
    super(plugin.app, plugin);
  }

  override display(): void {
    this.containerEl.empty();
    const at = (path: string) => () => {
      (this.app as unknown as WithSettings).setting?.close?.();
      void this.plugin.open(undefined, path);
    };
    new Setting(this.containerEl)
      .setName(`${APP_NAME}’s settings`)
      .setDesc(
        'They are inside the app: sessions, reviews, timing, sound, the look, and the folder your record is kept in.',
      )
      .addButton((button) => button.setButtonText('Open them').setCta().onClick(at('settings')));
    const record = new Setting(this.containerEl).setName('Your practice record');
    // The setting must not be handed back from here: Obsidian's settings have a
    // method called `then`, so a promise would take one for another promise,
    // wait for it, be handed the same setting, and never come to an end.
    void this.plugin.remembered().then(({ folder }) => {
      record
        .setDesc(`Kept in this vault, in the folder “${folder}”.`)
        .addButton((button) =>
          button.setButtonText('Choose another folder').onClick(at('settings/record')),
        );
    });
  }
}
