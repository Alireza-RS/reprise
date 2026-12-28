import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pluginDirFrom, refusal } from '../build/vaultdir';
import { fitToBox } from '../src/obsidian/css';
import { folderInVault, type Files } from '../src/obsidian/folder';
import { RECORD_FILE, isOurNote } from '../src/store/vault';
import { rem } from '../src/ui/rem';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

/** Obsidian's file access, as strict as the real one: no file without its folder, no reading of what is not there. */
class PretendVault implements Files {
  readonly files = new Map<string, string | ArrayBuffer>();
  readonly folders = new Set<string>();
  /** Called just before a folder is made: another program may be quicker. */
  beforeMkdir: (path: string) => void = () => undefined;

  private parent(path: string): string {
    return path.split('/').slice(0, -1).join('/');
  }
  private put(path: string, data: string | ArrayBuffer): void {
    const parent = this.parent(path);
    if (parent && !this.folders.has(parent)) throw new Error(`ENOENT: no such folder '${parent}'`);
    this.files.set(path, data);
  }
  private get(path: string): string | ArrayBuffer {
    const data = this.files.get(path);
    if (data === undefined) throw new Error(`ENOENT: no such file '${path}'`);
    return data;
  }
  async exists(path: string): Promise<boolean> {
    return this.files.has(path) || this.folders.has(path);
  }
  async read(path: string): Promise<string> {
    return this.get(path) as string;
  }
  async readBinary(path: string): Promise<ArrayBuffer> {
    const data = this.get(path);
    return typeof data === 'string' ? (new TextEncoder().encode(data).buffer as ArrayBuffer) : data;
  }
  async write(path: string, data: string): Promise<void> {
    this.put(path, data);
  }
  async writeBinary(path: string, data: ArrayBuffer): Promise<void> {
    this.put(path, data);
  }
  async list(path: string): Promise<{ files: string[]; folders: string[] }> {
    if (!this.folders.has(path)) throw new Error(`ENOENT: no such folder '${path}'`);
    return {
      files: [...this.files.keys()].filter((f) => this.parent(f) === path).reverse(),
      folders: [...this.folders].filter((f) => this.parent(f) === path),
    };
  }
  async mkdir(path: string): Promise<void> {
    this.beforeMkdir(path);
    if (this.folders.has(path)) throw new Error(`EEXIST: '${path}'`);
    this.folders.add(path);
  }
  async remove(path: string): Promise<void> {
    if (!this.files.delete(path)) throw new Error(`ENOENT: no such file '${path}'`);
  }
  /** Like the real one, it refuses any folder unless it may take along what is in it. */
  async rmdir(path: string, recursive: boolean): Promise<void> {
    if (!this.folders.has(path)) throw new Error(`ENOENT: no such folder '${path}'`);
    if (!recursive) throw new Error(`EPERM: '${path}'`);
    const under = (name: string) => name === path || name.startsWith(`${path}/`);
    for (const name of [...this.files.keys()].filter(under)) this.files.delete(name);
    for (const name of [...this.folders].filter(under)) this.folders.delete(name);
  }
}

describe('a folder of the vault', () => {
  it('makes its folders when something is first written, and not before', async () => {
    const vault = new PretendVault();
    const folder = folderInVault(vault, () => 'Reprise');
    expect(await folder.readText(RECORD_FILE)).toBeNull();
    expect(await folder.readBlob('recordings/a.webm')).toBeNull();
    expect(await folder.list('history')).toEqual([]);
    await folder.remove('history/none.json');
    expect([...vault.folders]).toEqual([]);

    await folder.write('set-aside/2026/history/a.json', '{}');
    expect([...vault.folders]).toEqual([
      'Reprise',
      'Reprise/set-aside',
      'Reprise/set-aside/2026',
      'Reprise/set-aside/2026/history',
    ]);
    expect(vault.files.get('Reprise/set-aside/2026/history/a.json')).toBe('{}');
  });

  it('keeps text and recordings exactly, and lists names without their folder', async () => {
    const vault = new PretendVault();
    const folder = folderInVault(vault, () => 'Reprise');
    await folder.write('b.json', 'mélodie ♪');
    await folder.write('recordings/two.webm', new Blob([new Uint8Array([0, 255, 128, 10])]));
    await folder.write('recordings/one.webm', new Blob([new Uint8Array([7])]));
    expect(await folder.readText('b.json')).toBe('mélodie ♪');
    const back = await folder.readBlob('recordings/two.webm');
    expect([...new Uint8Array(await back!.arrayBuffer())]).toEqual([0, 255, 128, 10]);
    expect(await folder.list('recordings')).toEqual(['one.webm', 'two.webm']);
    await folder.remove('recordings/one.webm');
    expect(await folder.list('recordings')).toEqual(['two.webm']);
    // Nothing outside its own folder is touched.
    expect([...vault.files.keys()].every((path) => path.startsWith('Reprise/'))).toBe(true);
  });

  it('is content when another program makes the same folder first, and says so when it cannot be made', async () => {
    const vault = new PretendVault();
    const folder = folderInVault(vault, () => 'Reprise');
    vault.beforeMkdir = (path) => void vault.folders.add(path);
    await folder.write('a.json', '1');
    expect(vault.files.get('Reprise/a.json')).toBe('1');

    const full = new PretendVault();
    full.beforeMkdir = () => {
      throw new Error('ENOSPC: no space left');
    };
    await expect(folderInVault(full, () => 'Reprise').write('a.json', '1')).rejects.toThrow(
      'ENOSPC',
    );
  });

  it('goes on under its new name when the folder is renamed while the app is using it', async () => {
    const vault = new PretendVault();
    let name = 'Reprise';
    const folder = folderInVault(vault, () => name);
    await folder.write('a.json', '1');
    name = 'Music/Practice';
    expect(folder.name).toBe('Music/Practice');
    expect(await folder.readText('a.json')).toBeNull();
    await folder.write('a.json', '2');
    expect(Object.fromEntries(vault.files)).toEqual({
      'Reprise/a.json': '1',
      'Music/Practice/a.json': '2',
    });
  });

  it('can be looked through, and is removed only when it is empty', async () => {
    const vault = new PretendVault();
    const folder = folderInVault(vault, () => 'Reprise');
    expect(await folder.has('')).toBe(false);
    expect(await folder.folders('')).toEqual([]);
    // What is not there does not have to be removed.
    expect(await folder.removeIfEmpty('')).toBe(true);
    await folder.write('set-aside/2026/a.json', '1');
    expect(await folder.has('')).toBe(true);
    expect(await folder.has('set-aside/2026/a.json')).toBe(true);
    expect(await folder.has('set-aside/2026/b.json')).toBe(false);
    expect(await folder.folders('')).toEqual(['set-aside']);
    expect(await folder.folders('set-aside')).toEqual(['2026']);

    // A file anywhere inside keeps every folder above it.
    expect(await folder.removeIfEmpty('set-aside/2026')).toBe(false);
    expect(await folder.removeIfEmpty('set-aside')).toBe(false);
    expect(vault.files.size).toBe(1);
    await folder.remove('set-aside/2026/a.json');
    expect(await folder.removeIfEmpty('')).toBe(false);
    expect(await folder.removeIfEmpty('set-aside/2026')).toBe(true);
    expect(await folder.removeIfEmpty('set-aside')).toBe(true);
    expect(await folder.removeIfEmpty('')).toBe(true);
    expect([...vault.folders]).toEqual([]);
  });

  it('has a note for whoever finds it that names every kind of file in it', () => {
    const { note } = folderInVault(new PretendVault(), () => 'Reprise');
    for (const name of [RECORD_FILE, 'history', 'recordings', 'set-aside', 'backups'])
      expect(note).toContain(`\n- \`${name}\`: `);
    // It is written beside the record under its own name, so it does not list itself.
    expect(note).not.toContain('READ ME');
    expect(isOurNote(note!)).toBe(true);
  });

  it('writes that note as Obsidian shows it: headings, one list, and no line broken in the middle', () => {
    const { note } = folderInVault(new PretendVault(), () => 'Reprise');
    const lines = note!.trimEnd().split('\n');
    for (const [i, line] of lines.entries()) {
      const isItem = line.startsWith('- ');
      if (line && !isItem) expect([undefined, ''], line).toContain(lines[i + 1]);
      if (line) expect(line).toMatch(/^(?:## [A-Z][^.]*|(?:- `[a-z.-]+`: )?.*\.)$/);
    }
  });
});

describe('the app’s stylesheet, fitted to a tab', () => {
  it('measures type and room by the app’s own box', () => {
    expect(fitToBox('a{margin:1.5rem 0 -.25rem;height:calc(100dvh - 2rem);width:90vw}')).toBe(
      'a{margin:calc(1.5 * var(--rem)) 0 calc(-.25 * var(--rem));height:calc(100cqh - calc(2 * var(--rem)));width:90cqw}',
    );
    expect(fitToBox('b{min-height:50vh;max-width:min(40rem,100dvw)}')).toBe(
      'b{min-height:50cqh;max-width:min(calc(40 * var(--rem)),100cqw)}',
    );
  });

  it('leaves names, colours and other lengths alone', () => {
    const same = ".a1rem{color:#1a1208;margin:3px 1em 2%}.b-2vh{width:4ch;content:'✓'}";
    expect(fitToBox(same)).toBe(same);
  });

  it('leaves no measure of the page behind in the real stylesheets', () => {
    const sheets = [
      'base',
      'board',
      'songs',
      'voice',
      'skills',
      'taste',
      'ear',
      'chords',
      'charts',
      'recording',
      'guitar',
      'freestyle',
      'hands',
      'farsi',
      'works',
      'menu',
    ].map((name) => read(`../src/styles/${name}.css`));
    const css = fitToBox(sheets.join('\n')).replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).toContain('calc(');
    expect(css.match(/[\d.]+(rem|d?vh|d?vw|vmin|vmax)\b/g)).toBeNull();
    // What a rule asks of the room around it is a plain size: with a name in it, it would never hold.
    expect(css).toContain('@container');
    expect(css.match(/@(container|media)[^{]*var\(/g)).toBeNull();
    // Rules for the page itself would find nothing to act on inside the box.
    expect(css.match(/(^|[\s,}])(html|body|:root)\b[^{}]*\{/g)).toBeNull();
  });
});

describe('sizes written on an element', () => {
  it('never use the page’s measures, which inside Obsidian are Obsidian’s', () => {
    const src = new URL('../src/', import.meta.url);
    const found = readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter((path) => path.endsWith('.tsx'))
      .flatMap((path) =>
        [...read(`../src/${path}`).matchAll(/['"`\s(]-?[\d.]+(rem|d?vh|d?vw)\b/g)].map(
          (match) => `${path}: ${match[0]}`,
        ),
      );
    expect(found).toEqual([]);
    expect(rem(0.8)).toBe('calc(0.8 * var(--rem))');
    // The name is there in both places the app is shown.
    for (const around of ['page', 'box'])
      expect(read(`../src/styles/${around}.css`)).toMatch(/--rem:\s*\S+;/);
  });
});

describe('where the plugin is built into', () => {
  const plugins = 'C:\\Notes\\My vault\\.obsidian\\plugins';

  it('is read from the environment first, then from the first line of the file', () => {
    expect(pluginDirFrom(undefined, null)).toBeNull();
    expect(pluginDirFrom('', '\n')).toBeNull();
    expect(pluginDirFrom(undefined, `\uFEFF"${plugins}\\reprise" \r\nanything else\r\n`)).toBe(
      `${plugins}\\reprise`,
    );
    expect(pluginDirFrom(' /a/reprise ', '/b/reprise')).toBe('/a/reprise');
  });

  it('is accepted when it is the plugin’s own folder, new or already in use', () => {
    expect(refusal(`${plugins}\\reprise`, 'reprise', null)).toBeNull();
    expect(refusal(`${plugins}\\reprise\\`, 'reprise', '{"id":"reprise"}')).toBeNull();
    expect(refusal('/home/me/vault/.obsidian/plugins/reprise', 'reprise', null)).toBeNull();
  });

  it('is refused when it would replace another plugin, or is not a plugin’s own folder', () => {
    expect(refusal(null, 'reprise', null)).toContain('.vault-plugin-dir');
    expect(refusal(`${plugins}\\another`, 'reprise', '{"id":"another"}')).toContain(
      'belongs to another plugin (another)',
    );
    expect(refusal(`${plugins}\\reprise`, 'reprise', '{"id":"another"}')).toContain('another');
    expect(refusal(`${plugins}\\reprise`, 'reprise', 'not json')).toContain('cannot be read');
    expect(refusal(plugins, 'reprise', null)).toContain('ends in plugins');
  });
});

describe('the plugin’s manifest', () => {
  const manifest = JSON.parse(read('../manifest.json')) as Record<string, unknown>;
  const pkg = JSON.parse(read('../package.json')) as Record<string, unknown>;

  it('carries the same version and description as the app', () => {
    expect(manifest.version).toBe(pkg.version);
    expect(manifest.description).toBe(pkg.description);
  });

  it('follows what Obsidian asks of a manifest', () => {
    expect(manifest.id).toMatch(/^[a-z][a-z-]*$/);
    expect(String(manifest.id)).not.toContain('obsidian');
    expect(manifest.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(manifest.minAppVersion).toMatch(/^\d+\.\d+\.\d+$/);
    expect(String(manifest.description).length).toBeLessThanOrEqual(250);
    expect(String(manifest.description)).toMatch(/\.$/);
  });

  it('comes with build files that name nobody’s vault: the path stays out of git', () => {
    expect(read('../.gitignore').split(/\r?\n/)).toContain('.vault-plugin-dir');
    for (const file of ['../vite.obsidian.config.ts', '../build/vaultdir.ts', '../package.json'])
      expect(read(file)).not.toMatch(/\b[A-Za-z]:[\\/]{1,2}\w/);
  });
});
