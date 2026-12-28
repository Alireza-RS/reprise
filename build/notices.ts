// The licences of the packages whose code ends up in the app, read from the
// finished bundle, so that a package added later cannot be left out.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { brand } from './facts.ts';

/** Licences under which other people's code may be built into the app. */
const ALLOWED_LICENCES = ['MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', '0BSD'];

/** And licences under which recordings and the like may come with it. */
const ALLOWED_FOR_SOUNDS = ['CC0-1.0', 'CC-BY-3.0', 'CC-BY-4.0'];

/** What is not a package has a folder of its own here, with a package.json and a licence text like one. */
const BORROWED = '/borrowed/';

/**
 * One of these folders holds notes whose makers ask that what is made of them is shared on the same
 * terms. They are files of their own, fetched one at a time, and no code is made of them.
 */
const SHARED_ALIKE = '/borrowed/mutopia-share-alike';
const ALLOWED_THERE = ['CC-BY-SA-4.0', 'CC-BY-SA-3.0', 'CC-BY-SA-2.5'];

/** One singer has given his recordings to everybody in words of his own. They stand in that folder. */
const IN_HIS_WORDS = '/borrowed/motamedi';
const HIS_WORDS = ['SEE LICENSE IN LICENSE'];

/** The licence text a package came with: a file of its own or, failing that, the section of its README. */
function licenceText(folder: string): string | null {
  const names = readdirSync(folder);
  const file = names.find((f) => /^(licen[cs]e|copying)(\.|$)/i.test(f));
  if (file) return readFileSync(join(folder, file), 'utf8').trim();
  const readme = names.find((f) => /^readme(\.|$)/i.test(f));
  if (!readme) return null;
  const text = readFileSync(join(folder, readme), 'utf8');
  const heading = /^#+\s*licen[cs]e\s*$/im.exec(text);
  if (!heading) return null;
  const rest = text.slice(heading.index + heading[0].length);
  const next = /^#+\s/m.exec(rest);
  const section = (next ? rest.slice(0, next.index) : rest).trim();
  // A whole licence, not a line that only names one.
  return section.length > 200 ? section : null;
}

/** The packages that modules of a finished bundle came from, as folders. */
export function packageFolders(moduleIds: Iterable<string>): Set<string> {
  const folders = new Set<string>();
  for (const id of moduleIds) {
    const path = id.replace(/^\0/, '').split('?')[0]!.replaceAll('\\', '/');
    const lent = path.lastIndexOf(BORROWED);
    if (lent >= 0) {
      folders.add(path.slice(0, path.indexOf('/', lent + BORROWED.length)));
      continue;
    }
    const at = path.lastIndexOf('/node_modules/');
    if (at < 0) continue;
    const parts = path.slice(at + '/node_modules/'.length).split('/');
    const name = parts[0]!.startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0]!;
    folders.add(`${path.slice(0, at)}/node_modules/${name}`);
  }
  return folders;
}

/**
 * One text naming every package, with its version, its licence and the
 * licence text it came with. A package under a licence that is not on the
 * list above, or with no licence text, is an error and stops the build.
 */
export function thirdPartyText(folders: Iterable<string>): string {
  const entries: string[] = [];
  for (const folder of [...folders].sort()) {
    // The typefaces have licence texts of their own, beside this list.
    if (/\/node_modules\/@fontsource|\/borrowed\/typefaces$/.test(folder)) continue;
    const manifest = join(folder, 'package.json');
    if (!existsSync(manifest)) throw new Error(`No package.json in ${folder}`);
    const pkg = JSON.parse(readFileSync(manifest, 'utf8')) as {
      name: string;
      version: string;
      license?: string;
      homepage?: string;
    };
    const place = folder.replaceAll('\\', '/');
    const allowed = place.endsWith(SHARED_ALIKE)
      ? ALLOWED_THERE
      : place.endsWith(IN_HIS_WORDS)
        ? HIS_WORDS
        : place.includes(BORROWED)
          ? [...ALLOWED_LICENCES, ...ALLOWED_FOR_SOUNDS]
          : ALLOWED_LICENCES;
    if (!pkg.license?.split(' AND ').every((one) => allowed.includes(one)))
      throw new Error(
        `${pkg.name} is under "${pkg.license ?? 'no licence'}", which is not one of ${allowed.join(', ')}`,
      );
    const text = licenceText(folder);
    if (!text) throw new Error(`${pkg.name} comes with no licence text`);
    // The Apache licence asks that a package's NOTICE file travels with it.
    const notice = readdirSync(folder).find((f) => /^notice(\.|$)/i.test(f));
    entries.push(
      [
        `${pkg.name} ${pkg.version}`,
        `Licence: ${pkg.license}`,
        ...(pkg.homepage ? [pkg.homepage] : []),
        '',
        text,
        ...(notice ? ['', 'NOTICE', '', readFileSync(join(folder, notice), 'utf8').trim()] : []),
      ].join('\n'),
    );
  }
  if (entries.length === 0)
    throw new Error('Found no packages in the bundle: the list would be empty');
  const rule = `\n\n${'-'.repeat(72)}\n\n`;
  return (
    `${brand.name} is built with the work of other people. These are the packages and the\n` +
    `recordings that are part of the app, each with the licence it is shared under.\n` +
    `The typefaces have their own files beside this one.${rule}${entries.join(rule)}\n`
  );
}
