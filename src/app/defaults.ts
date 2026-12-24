// "Your default": the settings as the learner once saved them, to come back to
// after trying others. Like the settings themselves it is in two halves, one
// that goes with the record and one that stays with the device.

import { partOf, type Prefs } from './prefs';
import { settingsOf } from './settings';
import { docsVersion, now, prefs, store } from './state';

/** The kind the device's half is stored under. Not "device": those are the settings in use. */
const DEVICE_KIND = 'device-default';

/** The saved settings, or null when none were saved here. */
export async function savedDefault(): Promise<Partial<Prefs> | null> {
  const shared = await store.getDoc<Partial<Prefs>>('settings', 'default');
  const device = await store.getDoc<Partial<Prefs>>(DEVICE_KIND, store.deviceId);
  return shared || device ? { ...shared, ...device } : null;
}

/** Saves the settings as they are now. */
export async function saveDefault(): Promise<void> {
  const all = settingsOf(prefs.value);
  const at = now().getTime();
  await store.putDoc('settings', 'default', partOf(all, false), at);
  await store.putDoc(DEVICE_KIND, store.deviceId, partOf(all, true), at);
  docsVersion.value += 1;
}
