import { signal } from '@preact/signals';
import { registerSW } from 'virtual:pwa-register';

/** True when a newer version has been downloaded and is waiting to take over. */
export const updateReady = signal(false);
/** True once every file is stored on the device, so the app opens with no internet. */
export const offlineReady = signal(false);

let applyUpdateFn: ((reloadPage?: boolean) => Promise<void>) | undefined;

/**
 * Registers the service worker. A new version never interrupts a session: it
 * waits until the learner accepts it, or until the app is next opened.
 */
export function initPwa(): void {
  if (!('serviceWorker' in navigator)) return;
  applyUpdateFn = registerSW({
    immediate: true,
    onNeedRefresh() {
      updateReady.value = true;
    },
    onOfflineReady() {
      offlineReady.value = true;
    },
  });
}

export async function applyUpdate(): Promise<void> {
  await applyUpdateFn?.(true);
}
