import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { thirdPartyText } from '../build/notices';

// What may be built into the app. Notes that are shared alike may lie in the one folder
// that says so, and nowhere else.

const room = mkdtempSync(join(tmpdir(), 'reprise-notices-'));
afterAll(() => rmSync(room, { recursive: true }));

function made(folder: string, license: string): string {
  const at = join(room, folder);
  mkdirSync(at, { recursive: true });
  writeFileSync(join(at, 'package.json'), JSON.stringify({ name: folder, version: '1', license }));
  writeFileSync(join(at, 'LICENSE'), 'Its terms.');
  return at;
}

describe('the licences of what comes with the app', () => {
  it('may ask for a name, for recordings and notes', () => {
    const text = thirdPartyText([made('borrowed/bells', 'CC0-1.0 AND CC-BY-4.0')]);
    expect(text).toContain('Licence: CC0-1.0 AND CC-BY-4.0');
    expect(() => thirdPartyText([made('node_modules/bells', 'CC-BY-4.0')])).toThrow(/not one of/);
  });

  it('may ask that a changed version is shared alike in one folder only', () => {
    const alike = 'CC-BY-SA-4.0 AND CC-BY-SA-3.0 AND CC-BY-SA-2.5';
    expect(thirdPartyText([made('borrowed/mutopia-share-alike', alike)])).toContain(alike);
    for (const folder of ['borrowed/bells', 'borrowed/mutopia', 'node_modules/bells'])
      expect(() => thirdPartyText([made(folder, alike)]), folder).toThrow(/not one of/);
  });
});
