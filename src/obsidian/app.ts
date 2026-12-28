// The app, started inside Obsidian: in a tab, and its settings by themselves
// among Obsidian's own. Nothing in this file, or in anything it brings in, is
// run before the learner opens one of the two.

import { normalizePath, Notice, Platform, requestUrl } from 'obsidian';
import captureCode from '../../public/worklets/capture.js?raw';
import { APP_NAME } from '../app/brand';
import { asRequest, configureHost, followKeys, type RecordPlace } from '../app/host';
import { DRUMS_FILE } from '../engine/drums/kit';
import { beatOfFile } from '../engine/beats/beats';
import { CALLED, isManner, type Instrument } from '../engine/score/players';
import { isHis } from '../engine/solo/his';
import { BACKUPS_DIR, RECORD_FILE } from '../store/names';
import baseCss from '../styles/base.css?inline';
import boardCss from '../styles/board.css?inline';
import boxCss from '../styles/box.css?inline';
import earCss from '../styles/ear.css?inline';
import farsiCss from '../styles/farsi.css?inline';
import chartsCss from '../styles/charts.css?inline';
import handsCss from '../styles/hands.css?inline';
import recordingCss from '../styles/recording.css?inline';
import chordsCss from '../styles/chords.css?inline';
import fontsCss from '../styles/fonts.css?inline';
import guitarCss from '../styles/guitar.css?inline';
import freestyleCss from '../styles/freestyle.css?inline';
import hostCss from '../styles/host.css?inline';
import menuCss from '../styles/menu.css?inline';
import skillsCss from '../styles/skills.css?inline';
import songsCss from '../styles/songs.css?inline';
import voiceCss from '../styles/voice.css?inline';
import worksCss from '../styles/works.css?inline';
import tasteCss from '../styles/taste.css?inline';
import { fitToBox } from './css';
import { folderInVault } from './folder';
import type ReprisePlugin from './main';
import { asSpelled, foldersWithRecord, tidyPath, whyNot } from './paths';
import { readOwn, readOwnText } from './ownfiles';
import { bringOver, oldFileOf } from './oldfiles';
import { openParts, part, tidyParts, type PartFacts, type PartsPlace } from './parts';
import { pianoFrom, type FileFrom, type PianoFacts, type Shelf } from './pianofile';
import { RepriseView, VIEW_TYPE } from './view';

/** The app while it is open in a view. */
export interface OpenApp {
  /** The pages gone through to the screen the app was opened at. */
  trail: readonly string[];
  /** Shows a screen that Obsidian's back or forward button asks for, with the trail kept with it. Returns the trail. */
  show(path: string, trail: unknown): readonly string[];
  close(): void;
}

/** The steps a tab of Obsidian has gone through, as far as they are looked at here. */
interface TabHistory {
  backHistory?: { state?: { type?: string; state?: { path?: string } } }[];
  back?: () => void;
}

/** What the build knows of the piano's file (build/piano.ts), of the other instruments' (build/instruments.ts), and of everything else that is not code (build/parts.ts). */
declare const __PIANO__: PianoFacts;
declare const __INSTRUMENTS__: Record<string, PianoFacts>;
declare const __PARTS__: Record<string, PartFacts>;

const FONTS_ID = 'reprise-typefaces';
/** A typeface as its stylesheet has it here, with the name of its file where the address belongs. */
const FACE = /@font-face\s*\{[^{}]*part:\/\/([\w-]+)[^{}]*\}/g;
/** The files that were read, by name, each written as an address: Obsidian lets a page take typefaces from nowhere else. */
const faces = new Map<string, string>();

const asAddress = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

/** Reads the typefaces. */
async function readTypefaces(): Promise<void> {
  const names = Array.from(fontsCss.matchAll(FACE), ([, name]) => name!);
  await Promise.allSettled(
    names.map(async (name) => {
      faces.set(name, await asAddress(new Blob([await part(name)], { type: 'font/woff2' })));
    }),
  );
}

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
  // (One that could not be had is left out: the device has something like it.)
  style.textContent = fontsCss.replace(FACE, (face, name: string) =>
    faces.has(name) ? face.replace(`part://${name}`, faces.get(name)!) : '',
  );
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
  const withRecord = () =>
    foldersWithRecord(
      vault
        .getFiles()
        .filter((file) => file.name === RECORD_FILE)
        .map((file) => ({ path: file.path, written: file.stat.mtime })),
    );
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
    withRecord: () => withRecord().map(at),
    async hasRecord() {
      const holds = withRecord().map(async (folder) => {
        try {
          const text = await readOwnText(vault.adapter, `${folder}/${RECORD_FILE}`);
          const { events, docs } = JSON.parse(text ?? '{}') as {
            events?: unknown[];
            docs?: unknown[];
          };
          return (events?.length ?? 0) + (docs?.length ?? 0) > 0;
        } catch {
          // It is being written at this moment, or it is broken: that is looked into with all due care.
          return true;
        }
      });
      return (await Promise.all(holds)).includes(true);
    },
  };
}

/** The folders of the recordings and of everything else that is not code, inside the plugin's own. */
const SOUNDS = 'sounds';
const PARTS = 'parts';
/** What the file of the piano is called beside those of the other instruments. */
const PIANO = 'piano';

/** Tells what came of fetching parts. A device that got the code alone fetches many at once: they are told in one notice. */
function tellerOfParts(isOpen: () => boolean): PartsPlace['say'] {
  const news = new Set<'fetched' | 'missing'>();
  let soon = 0;
  return (what) => {
    news.add(what);
    window.clearTimeout(soon);
    soon = window.setTimeout(() => {
      if (news.has('fetched'))
        new Notice(
          `${APP_NAME} has fetched what this device was missing of it, and keeps it beside the plugin.`,
          8000,
        );
      // (Where the app could not open for want of it, its tab says so.)
      if (news.has('missing') && isOpen())
        new Notice(
          `${APP_NAME} could not fetch a part of itself. Some of its pages are not whole until there is a connection.`,
          8000,
        );
      news.clear();
    }, 1200);
  };
}

type Start = typeof import('../app/start');

let captureUrl = '';
let ready: Promise<Start> | null = null;

/**
 * Tells the app about this Obsidian and this vault, reads the app's own
 * modules, and has it told what happens in the vault. Done once, whichever is
 * opened first: the app itself, or its settings among Obsidian's own.
 */
function prepare(plugin: ReprisePlugin): Promise<Start> {
  ready ??= start(plugin).catch((error) => {
    // Tried again when it is opened again.
    ready = null;
    throw error;
  });
  return ready;
}

async function start(plugin: ReprisePlugin): Promise<Start> {
  if (engineTooOld())
    throw new Error(
      'this copy of Obsidian runs on an engine that is too old. Download the newest installer from obsidian.md and run it over the old one. Your notes and settings stay as they are.',
    );
  const { app } = plugin;
  const { adapter } = app.vault;
  const beside = plugin.manifest.dir ?? `${app.vault.configDir}/plugins/${plugin.manifest.id}`;
  /** Makes a folder of the plugin's own where there is none. One question after the other: of two that come at once the second would find it made. */
  let making = Promise.resolve();
  const folderMade = (path: string) =>
    (making = making
      .catch(() => undefined)
      .then(async () => {
        if (!(await adapter.exists(path))) await adapter.mkdir(path);
      }));
  const files: Shelf = {
    readBinary: (path) => readOwn(adapter, path),
    writeBinary: async (path, data) => {
      await folderMade(path.slice(0, path.lastIndexOf('/')));
      await adapter.writeBinary(path, data);
    },
    remove: async (path) => {
      if (await adapter.exists(path)) await adapter.remove(path);
    },
  };
  const ask = async (url: string) => (await requestUrl({ url, throw: false })).arrayBuffer;
  let isOpen = false;
  const partsFolder = normalizePath(`${beside}/${PARTS}`);
  const parts: PartsPlace = {
    folder: partsFolder,
    facts: __PARTS__,
    files,
    list: async () =>
      (await adapter.list(partsFolder)).files.map((path) => path.split('/').at(-1)!),
    ask,
    say: tellerOfParts(() => isOpen),
  };
  const [{ opensIn, folder }] = await Promise.all([
    plugin.remembered(),
    openParts(parts).catch(() => {
      throw new Error(
        'a part of it is not on this device yet and could not be fetched. Connect this device to the internet and open it again.',
      );
    }),
    readTypefaces(),
  ]);
  let opens = opensIn;
  const place = placeIn(plugin, folder);
  captureUrl ||= URL.createObjectURL(new Blob([captureCode], { type: 'text/javascript' }));
  const sounds = normalizePath(`${beside}/${SOUNDS}`);
  /** Each instrument's file is looked for beside the plugin and fetched there once, as the piano's is. */
  const instruments = new Map<string, FileFrom>();
  /** (The beats and what is sung are packed as MP3, everything else without loss.) */
  const fileOf = (name: string) =>
    normalizePath(`${sounds}/${name}.${beatOfFile(name) || isHis(name) ? 'mp3' : 'flac'}`);
  const olderOf = (name: string) => normalizePath(`${beside}/${oldFileOf(name)}`);
  /** A quartet fetches three at once: they are told in one notice, not in three. */
  const told = { fetched: [] as string[], missing: [] as string[], soon: 0 };
  const listed = (names: readonly string[]) =>
    names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
  const tell = (what: 'fetched' | 'missing', name: string) => {
    // (The same players once more, for what is soft or loud, are no news. Without that file they play as ever.
    // And the page on which somebody sings says itself how far his voice has come.)
    if (isManner(name) || isHis(name)) return;
    told[what].push(name);
    window.clearTimeout(told.soon);
    told.soon = window.setTimeout(() => {
      for (const kind of ['fetched', 'missing'] as const) {
        const files = told[kind].splice(0);
        // Every instrument of a beat is a file of its own. The beat is named once, and nothing can stand in for it.
        const beats = [...new Set(files.flatMap((one) => beatOfFile(one)?.title ?? []))];
        if (beats.length > 0) {
          const those = listed(beats.map((title) => `the beat “${title}”`));
          new Notice(
            kind === 'fetched'
              ? `${APP_NAME} has fetched ${those} and keeps ${beats.length > 1 ? 'them' : 'it'} beside the plugin.`
              : `${APP_NAME} could not fetch ${those}. ${beats.length > 1 ? 'They play' : 'It plays'} once there is a connection.`,
            8000,
          );
        }
        const names = files
          .filter((one) => !beatOfFile(one))
          .map((one) => `the ${CALLED[one as Instrument] ?? one}`);
        if (names.length === 0) continue;
        const list = listed(names);
        // Nothing can stand in for the drums: without their recordings a song plays without them.
        const noDrums = names.includes(`the ${DRUMS_FILE}`);
        const meanwhile = !noDrums
          ? 'The piano plays instead'
          : names.length === 1
            ? 'A song plays without them'
            : 'The piano plays instead, and a song plays without its drums,';
        new Notice(
          kind === 'fetched'
            ? `${APP_NAME} has fetched the recordings of ${list} and keeps them beside the plugin.`
            : `${APP_NAME} could not fetch the recordings of ${list}. ${meanwhile} until there is a connection.`,
          8000,
        );
      }
    }, 1200);
  };
  const instrument = (name: string, ...how: Parameters<FileFrom>): Promise<ArrayBuffer> => {
    const facts = __INSTRUMENTS__[name];
    if (!facts) return Promise.reject(new Error(`There are no recordings of the ${name}`));
    let from = instruments.get(name);
    if (!from) {
      from = pianoFrom({
        files,
        path: fileOf(name),
        older: olderOf(name),
        facts,
        ask,
        say: (what) => tell(what, name),
      });
      instruments.set(name, from);
    }
    return from(...how);
  };
  const piano = pianoFrom({
    files,
    path: fileOf(PIANO),
    older: olderOf(PIANO),
    facts: __PIANO__,
    ask,
    say: (what) =>
      new Notice(
        what === 'fetched'
          ? `${APP_NAME} has fetched the recordings of its piano and keeps them beside the plugin.`
          : `${APP_NAME} could not fetch the recordings of its piano. Its own plain tones play until there is a connection.`,
        8000,
      ),
  });
  const facts = { [PIANO]: __PIANO__, ...__INSTRUMENTS__ };
  const all = Object.entries(facts).map(([name, { bytes }]) => ({ name, bytes }));
  // What an older version left beside the code. Nobody waits for that.
  void folderMade(sounds)
    .then(() => bringOver(adapter, beside, facts, fileOf))
    .catch(() => undefined);
  configureHost({
    // Every vault on this device shares one storage area, so the database carries the vault's own id.
    database: `reprise-practice-v1-${(app as unknown as { appId?: string }).appId ?? app.vault.getName()}`,
    place,
    captureWorklet: () => captureUrl,
    isDark: () => document.body.classList.contains('theme-dark'),
    // Until the app has a tab of its own.
    hasTheKeys: () => false,
    saveText: async (name, text) => {
      const at = `${BACKUPS_DIR}/${name}`;
      await place.folder.write(at, text);
      return `${place.folder.name}/${at} in your vault`;
    },
    // Obsidian fetches for its plugins what a web page would not be let read.
    fetch: async (url, sent = {}) => {
      const answer = await requestUrl({ url, throw: false, ...asRequest(sent) });
      return { status: answer.status, data: answer.arrayBuffer };
    },
    instrument,
    piano,
    sounds: {
      all,
      // (Its length tells a file well enough here. Before it is played its fingerprint is looked at too.)
      missing: async () => {
        const there = await Promise.all(
          all.map(({ name }) => adapter.stat(fileOf(name)).catch(() => null)),
        );
        return all.filter(({ bytes }, i) => there[i]?.size !== bytes);
      },
      keep: async (name) => {
        await (name === PIANO ? piano(true, true) : instrument(name, true, true));
      },
    },
    // YouTube shows a film only to a page that says where it lies, and one that lies inside a
    // program cannot. For the films in notes Obsidian has a page of its own on the web, which can,
    // and which answers whoever says that it is Obsidian. (Anywhere else it is as on the web.)
    ...(/obsidian/i.test(navigator.userAgent) && {
      film: (name: string, from: number) =>
        `https://releases.obsidian.md/youtube?v=${name}&start=${from}`,
    }),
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
  const code = await import('../app/start');
  await import('./licences');
  const { saveSoon, flushFolder, lookAround } = code;
  // A sync program, or the same vault on another device, has written the record: read it in.
  // A record that has turned up anywhere else may be this one, moved there by hand: that is looked into.
  const onWritten = (file: { path: string }) => {
    if (file.path === RECORD_FILE || file.path.endsWith(`/${RECORD_FILE}`)) saveSoon();
  };
  plugin.registerEvent(app.vault.on('modify', onWritten));
  plugin.registerEvent(app.vault.on('create', onWritten));
  plugin.registerEvent(
    app.workspace.on('quit', (tasks) => {
      // Asked to wait at all, Obsidian takes three seconds to close, however little there is to save.
      const saving = flushFolder();
      if (saving) tasks.addPromise(saving);
    }),
  );
  // Obsidian went from light to dark or back, or took on another theme.
  plugin.registerEvent(app.workspace.on('css-change', lookAround));
  isOpen = true;
  // Nobody waits for the rest of the parts, or for what an older version had of them.
  void tidyParts(parts).catch(() => undefined);
  return code;
}

/** A box with styles of its own, into which nothing of Obsidian's reaches and out of which nothing of ours does. */
function boxIn(
  into: HTMLElement,
  css: string,
  kind = '',
): { frame: HTMLElement; root: HTMLElement } {
  const frame = into.createDiv();
  const shadow = frame.attachShadow({ mode: 'open', ...NO_REGISTRY });
  const style = document.createElement('style', NO_REGISTRY);
  style.textContent = fitToBox(css);
  const box = document.createElement('div', NO_REGISTRY);
  box.className = `reprise-box ${kind}`.trim();
  const root = document.createElement('div', NO_REGISTRY);
  root.className = 'reprise-app';
  box.append(root);
  shadow.append(style, box);
  addTypefaces();
  return { frame, root };
}

/** Whether something of Obsidian's lies over the app and has the keyboard to itself: a dialog, or its settings. */
const isCovered = (root: HTMLElement) =>
  root.ownerDocument.querySelector('.modal-container') !== null;

export async function openApp(
  plugin: ReprisePlugin,
  view: RepriseView,
  into: HTMLElement,
  at: { path: string; trail: unknown },
): Promise<OpenApp> {
  const { mountApp, show, wearLastLook } = await prepare(plugin);
  const { workspace } = plugin.app;
  into.empty();
  const { frame, root } = boxIn(
    into,
    `${boxCss}\n${baseCss}\n${boardCss}\n${songsCss}\n${voiceCss}\n${skillsCss}\n${tasteCss}\n${earCss}\n${chordsCss}\n${chartsCss}\n${recordingCss}\n${guitarCss}\n${freestyleCss}\n${handsCss}\n${farsiCss}\n${worksCss}\n${menuCss}`,
  );
  frame.style.height = '100%';
  root.dataset.testid = 'reprise-app';
  configureHost({
    root,
    hasTheKeys: () => workspace.getActiveViewOfType(RepriseView) === view && !isCovered(root),
    onNavigate: (path, trail) =>
      void view.leaf.setViewState({ type: VIEW_TYPE, active: true, state: { path, trail } }),
    goBack(path) {
      // Obsidian's plugin interface says nothing about a tab's history, so nothing is taken for granted.
      const { history } = view.leaf as unknown as { history?: TabHistory };
      const before = history?.backHistory?.at(-1)?.state;
      if (!history?.back || before?.type !== VIEW_TYPE || (before.state?.path ?? '') !== path)
        return false;
      history.back();
      return true;
    },
  });
  wearLastLook(root);
  const trail = show(at.path, at.trail);
  const unmount = mountApp(root);
  // The tab was moved to a window of its own, or back from there.
  view.register(view.containerEl.onWindowMigrated(followKeys));
  return {
    trail,
    show,
    close() {
      unmount();
      frame.remove();
    },
  };
}

/** Puts the app's settings into a page of Obsidian's own settings. Returns the function that takes them out again. */
export async function openSettings(
  plugin: ReprisePlugin,
  into: HTMLElement,
  onLink: (path: string) => void,
): Promise<() => void> {
  const { mountSettings } = await prepare(plugin);
  const css = `${boxCss}\n${baseCss}\n${boardCss}\n${hostCss}`;
  const { frame, root } = boxIn(into, css, 'among-settings');
  // To a newer Obsidian all of it is one setting: that is what its Tab key steps to. In an older one
  // the Tab key is the engine's own, which passes over whatever is in a box that it may not stop at.
  frame.className = 'setting-item reprise-settings';
  frame.tabIndex = 0;
  frame.addEventListener('keydown', (event) => {
    // It then goes from one setting to the next with letters and arrows, and would take them from
    // whoever is typing or moving a slider in here. Escape and shortcuts are still its own.
    const inHere = event.composedPath()[0] !== frame;
    if (event.ctrlKey || event.metaKey || (inHere ? event.key === 'Escape' : event.key !== 'Tab'))
      return;
    event.stopPropagation();
  });
  root.dataset.theme = 'host';
  root.dataset.testid = 'reprise-settings';
  const unmount = mountSettings(root, onLink);
  return () => {
    unmount();
    frame.remove();
  };
}

/** The plugin is being switched off or replaced by a newer one. */
export async function endApp(): Promise<void> {
  // At once, and not when the last of the record is written: the newer one may have its own there by then.
  document.getElementById(FONTS_ID)?.remove();
  const { endApp: end } = await import('../app/start');
  await end();
  URL.revokeObjectURL(captureUrl);
}
