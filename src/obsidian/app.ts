// The app, started inside a tab of Obsidian. Nothing in this file, or in
// anything it brings in, is run before the learner opens the app.

import { Platform } from 'obsidian';
import captureCode from '../../public/worklets/capture.js?raw';
import { configureHost, followKeys, type RecordPlace } from '../app/host';
import { BACKUPS_DIR, RECORD_FILE } from '../store/names';
import baseCss from '../styles/base.css?inline';
import boardCss from '../styles/board.css?inline';
import boxCss from '../styles/box.css?inline';
import fontsCss from '../styles/fonts.css?inline';
import { fitToBox } from './css';
import { folderInVault } from './folder';
import type ReprisePlugin from './main';
import { asSpelled, foldersWithRecord, tidyPath, whyNot } from './paths';
import { RepriseView, VIEW_TYPE } from './view';

/** The app while it is open in a view. */
export interface OpenApp {
  /** Shows a screen that Obsidian's back or forward button asks for. */
  show(path: string): void;
  close(): void;
}

const FONTS_ID = 'reprise-typefaces';

/**
 * Every window has a list of the element names its pages have invented, and an
 * element belongs to such a list, as does whatever Preact later builds inside
 * it. Obsidian can move this tab to a window of its own, and there an element
 * that still belongs to the first window's list cannot be built upon. The app
 * invents no elements, so its own belong to no list at all.
 */
const NO_REGISTRY = { customElementRegistry: null };

/**
 * Adds the typefaces of the Folio looks to Obsidian's page: a shadow root
 * cannot have typefaces of its own. Obsidian copies the styles of this page
 * into every other window it opens.
 */
function addTypefaces(): void {
  if (document.getElementById(FONTS_ID)) return;
  const style = document.createElement('style');
  style.id = FONTS_ID;
  style.textContent = fontsCss;
  document.head.append(style);
}

/** What the app needs from the engine Obsidian runs on. An old installer brings an old engine, even with a new Obsidian. */
function engineTooOld(): boolean {
  return !(
    CSS.supports('selector(&)') &&
    CSS.supports('width', '1cqw') &&
    CSS.supports('color', 'color-mix(in srgb, red, blue)')
  );
}

/** The record's place in this vault: which folder it is in, and which others there are. */
function placeIn(plugin: ReprisePlugin, inUse: string): RecordPlace {
  const { vault } = plugin.app;
  let current = inUse;
  plugin.onFolder = (folder) => {
    current = folder;
    // Says so on the screen, and reads in what the folder holds if it is another one.
    void import('../app/start').then(({ saveSoon }) => saveSoon());
  };
  const at = (path: string) => folderInVault(vault.adapter, () => path);
  const all = () =>
    vault
      .getAllFolders()
      .map((folder) => folder.path)
      .sort((a, b) => a.localeCompare(b));
  return {
    folder: folderInVault(vault.adapter, () => current),
    all,
    at,
    check(typed) {
      const folders = all();
      const path = asSpelled(tidyPath(typed), folders);
      const isThere = folders.includes(path);
      const problem = whyNot(path, { present: current, hidden: vault.configDir, isThere });
      return {
        path,
        problem:
          problem ??
          (!isThere && vault.getAbstractFileByPath(path) ? 'That is a file, not a folder.' : null),
      };
    },
    async use(path) {
      await plugin.setFolder(path);
      current = path;
    },
    former: async () => (await plugin.remembered()).formerly.map(at),
    withRecord: () =>
      foldersWithRecord(
        vault
          .getFiles()
          .filter((file) => file.name === RECORD_FILE)
          .map((file) => ({ path: file.path, written: file.stat.mtime })),
      ).map(at),
  };
}

let place: RecordPlace | null = null;
let captureUrl = '';
/** Tells the host's folder watcher and "quit" about the app, once. */
let wired = false;

export async function openApp(
  plugin: ReprisePlugin,
  view: RepriseView,
  into: HTMLElement,
  path: string,
): Promise<OpenApp> {
  if (engineTooOld())
    throw new Error(
      'this copy of Obsidian runs on an engine that is too old. Download the newest installer from obsidian.md and run it over the old one. Your notes and settings stay as they are.',
    );
  const { app } = plugin;
  const { opensIn, folder } = await plugin.remembered();
  let opens = opensIn;
  const record = (place ??= placeIn(plugin, folder));

  const frame = into.createDiv();
  frame.style.height = '100%';
  const shadow = frame.attachShadow({ mode: 'open', ...NO_REGISTRY });
  const style = document.createElement('style', NO_REGISTRY);
  style.textContent = fitToBox(`${boxCss}\n${baseCss}\n${boardCss}`);
  const box = document.createElement('div', NO_REGISTRY);
  box.className = 'reprise-box';
  const root = document.createElement('div', NO_REGISTRY);
  root.className = 'reprise-app';
  root.dataset.testid = 'reprise-app';
  box.append(root);
  shadow.append(style, box);
  addTypefaces();

  captureUrl ||= URL.createObjectURL(new Blob([captureCode], { type: 'text/javascript' }));
  configureHost({
    root,
    // Every vault on this device shares one storage area, so the database carries the vault's own id.
    database: `reprise-practice-v1-${(app as unknown as { appId?: string }).appId ?? app.vault.getName()}`,
    place: record,
    captureWorklet: () => captureUrl,
    hasTheKeys: () => app.workspace.getActiveViewOfType(RepriseView) === view,
    isDark: () => document.body.classList.contains('theme-dark'),
    onNavigate: (to) =>
      void view.leaf.setViewState({ type: VIEW_TYPE, active: true, state: { path: to } }),
    goBack() {
      const { history } = view.leaf as unknown as { history?: { back?: () => void } };
      if (!history?.back) return false;
      history.back();
      return true;
    },
    saveText: async (name, text) => {
      const at = `${BACKUPS_DIR}/${name}`;
      await record.folder.write(at, text);
      return `${record.folder.name}/${at} in your vault`;
    },
    opening: Platform.isDesktop
      ? {
          get: () => opens,
          set: async (value) => {
            opens = value;
            await plugin.setOpensIn(value);
          },
        }
      : null,
  });

  // From here on the app's own modules are read; they find the host already set up.
  const { mountApp, saveSoon, flushFolder, lastLook, lookAround, show } =
    await import('../app/start');
  await import('./licences');
  root.dataset.theme = lastLook();
  show(path);
  const unmount = mountApp(root);

  // The tab was moved to a window of its own, or back from there.
  view.register(view.containerEl.onWindowMigrated(followKeys));
  if (!wired) {
    wired = true;
    // A sync program, or the same vault on another device, has written the record: read it in.
    // A record that has turned up anywhere else may be this one, moved there by hand: that is looked into.
    const onWritten = (file: { path: string }) => {
      if (file.path === RECORD_FILE || file.path.endsWith(`/${RECORD_FILE}`)) saveSoon();
    };
    plugin.registerEvent(app.vault.on('modify', onWritten));
    plugin.registerEvent(app.vault.on('create', onWritten));
    plugin.registerEvent(app.workspace.on('quit', (tasks) => tasks.addPromise(flushFolder())));
    // Obsidian went from light to dark or back, or took on another theme.
    plugin.registerEvent(app.workspace.on('css-change', lookAround));
  }
  return {
    show,
    close() {
      unmount();
      frame.remove();
    },
  };
}

/** The plugin is being switched off or replaced by a newer one. */
export async function endApp(): Promise<void> {
  const { endApp: end } = await import('../app/start');
  await end();
  URL.revokeObjectURL(captureUrl);
  document.getElementById(FONTS_ID)?.remove();
}
