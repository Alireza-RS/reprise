// A pretend folder on disk for the browser tests.
//
// A test cannot click through the system's "choose a folder" window, so the
// window is replaced: it hands the app a folder in the browser's private
// file system instead. That folder behaves like the real thing (the same
// handles, the same file calls), and, like a real folder, it is still there
// after the app's own storage has been emptied.

import type { Page } from '@playwright/test';

export const FOLDER = 'Reprise';

/**
 * Installs the pretend folder window. What it does can be steered through
 * localStorage, so that a setting survives a reload:
 *  - test.picker = "cancel": the learner closes the window without choosing.
 *  - test.folderPermission = "prompt": on this visit the browser wants to be asked again.
 *  - test.folderAnswer = "denied": the learner says no when asked.
 */
export async function installFolder(page: Page, name = FOLDER): Promise<void> {
  await page.addInitScript((folderName) => {
    const w = window as unknown as Record<string, unknown>;
    w.showDirectoryPicker = async () => {
      if (localStorage.getItem('test.picker') === 'cancel')
        throw new DOMException('The user aborted a request.', 'AbortError');
      const root = await navigator.storage.getDirectory();
      localStorage.setItem('test.folderPermission', 'granted');
      return root.getDirectoryHandle(folderName, { create: true });
    };
    const handles = (
      window as unknown as {
        FileSystemHandle: { prototype: Record<string, unknown> };
      }
    ).FileSystemHandle.prototype;
    handles.queryPermission = async () =>
      localStorage.getItem('test.folderPermission') ?? 'granted';
    handles.requestPermission = async () => {
      const answer = localStorage.getItem('test.folderAnswer') ?? 'granted';
      if (answer === 'granted') localStorage.setItem('test.folderPermission', 'granted');
      return answer;
    };
  }, name);
}

/** A browser that has no folder window at all, like Firefox and Safari. */
export async function removeFolderSupport(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'showDirectoryPicker', { value: undefined, configurable: true });
  });
}

/** The text of a file in the pretend folder, or null when it is not there. */
export function folderText(page: Page, path: string, name = FOLDER): Promise<string | null> {
  return page.evaluate(
    async ({ folder, filePath }) => {
      try {
        let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(folder);
        const parts = filePath.split('/');
        const file = parts.pop()!;
        for (const part of parts) dir = await dir.getDirectoryHandle(part);
        return await (await (await dir.getFileHandle(file)).getFile()).text();
      } catch {
        return null;
      }
    },
    { folder: name, filePath: path },
  );
}

/** Names directly inside a sub-folder of the pretend folder ("" for the folder itself), sorted. */
export function folderList(page: Page, dir = '', name = FOLDER): Promise<string[]> {
  return page.evaluate(
    async ({ folder, dirPath }) => {
      try {
        let at = await (await navigator.storage.getDirectory()).getDirectoryHandle(folder);
        for (const part of dirPath.split('/').filter(Boolean))
          at = await at.getDirectoryHandle(part);
        const names: string[] = [];
        for await (const key of (at as unknown as { keys(): AsyncIterable<string> }).keys())
          names.push(key);
        return names.sort();
      } catch {
        return [];
      }
    },
    { folder: name, dirPath: dir },
  );
}

/** Writes a file into the pretend folder from outside the app, as another program would. */
export function folderWrite(page: Page, path: string, text: string, name = FOLDER): Promise<void> {
  return page.evaluate(
    async ({ folder, filePath, content }) => {
      let dir = await (
        await navigator.storage.getDirectory()
      ).getDirectoryHandle(folder, { create: true });
      const parts = filePath.split('/');
      const file = parts.pop()!;
      for (const part of parts) dir = await dir.getDirectoryHandle(part, { create: true });
      const out = await (await dir.getFileHandle(file, { create: true })).createWritable();
      await out.write(content);
      await out.close();
    },
    { folder: name, filePath: path, content: text },
  );
}

/** Deletes the pretend folder with everything in it, as if it had been moved away or its drive unplugged. */
export function folderVanish(page: Page, name = FOLDER): Promise<void> {
  return page.evaluate(async (folder) => {
    await (await navigator.storage.getDirectory()).removeEntry(folder, { recursive: true });
  }, name);
}

export interface RecordOnDisk {
  version: number;
  deviceId: string;
  events: { id: string; t: number; type: string; data: Record<string, unknown> }[];
  docs: { key: string; kind: string; id: string; updatedAt: number; data: unknown }[];
}

/** The record file in the pretend folder, parsed, or null when there is none. */
export async function folderRecord(page: Page, name = FOLDER): Promise<RecordOnDisk | null> {
  const text = await folderText(page, 'reprise-record.json', name);
  return text ? (JSON.parse(text) as RecordOnDisk) : null;
}

/**
 * Empties the app's own storage the way "clear cookies and site data" does:
 * the database, the small settings store, the offline copy of the app. The
 * pretend folder stands for a folder on disk, so it is left alone.
 */
export async function emptyBrowserStorage(page: Page): Promise<void> {
  const client = await page.context().newCDPSession(page);
  await client.send('Storage.clearDataForOrigin', {
    origin: new URL(page.url()).origin,
    storageTypes: 'indexeddb,local_storage,service_workers,cache_storage',
  });
  await client.detach();
}
