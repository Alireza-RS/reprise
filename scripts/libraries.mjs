// Makes src/content/catalogue.txt: what three free libraries of music have,
// so that the app can look a song up without asking anybody. Only names and
// addresses are taken over. The music itself stays where it is, and is fetched
// from there when somebody adds it.
//
//   node scripts/libraries.mjs <OpenEWLD> <Lieder> <MutopiaProject> [where to write it]
//
// The three are clones of github.com/00sapo/OpenEWLD, OpenScore/Lieder and
// MutopiaProject/MutopiaProject. The text has one piece to a line, its parts
// divided by tabs; src/engine/songs/pieces.ts says what they are. Of a lead
// sheet the chords are there as well, as numbers in its key, so that songs can
// be found by what their chords do.
//
// The first line says when the libraries were looked at, and the last how
// many pieces there are: a job makes this list anew every day on which a
// library has changed (.github/workflows/list.yml), the app fetches it, and
// by these two lines it tells a newer list from an older one and a whole one
// from one that was cut short (src/engine/songs/freshlist.ts). Where the
// clones were fetched earlier than this runs, REPRISE_LIST_MADE says when:
// a day (2026-12-24), or a day and a time (2026-12-24T04:23:00Z).

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

const [leadSheets, lieder, mutopia, elsewhere] = process.argv.slice(2);
if (!mutopia) throw new Error('Name the three clones: OpenEWLD, Lieder, MutopiaProject.');

/** Whoever died in this year or before is in the public domain where that takes seventy years. */
const LAST_YEAR = 1955;
/** What was published before this year is in the public domain in the United States. */
const PUBLISHED_BEFORE = 1931;

const commitOf = (folder) =>
  execFileSync('git', ['-C', folder, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
// Signs that write nothing, and the sign that stands where a letter was lost. The app takes no
// list that has one (src/engine/songs/freshlist.ts has the same), so none gets in.
const UNSEEN =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200e\u200f\u2028-\u202e\u2066-\u2069\ufeff\ufffd]/g;
// Only what would break the list: two folders have an unusual space in their name.
const clean = (text) =>
  String(text ?? '')
    // In two French titles the sign of "numéro" was lost on its way into the library.
    .replace(/n\ufffd(?=\d)/g, 'n°')
    .replace(UNSEEN, '')
    .replace(/[ \t\r\n]+/g, ' ')
    .trim();
const spaced = (name) => clean(name.replace(/_/g, ' '));
const lines = [];
const put = (...parts) => lines.push(parts.map(clean).join('\t').replace(/\t+$/, ''));
const counts = {};

// ---- lead sheets -------------------------------------------------------------------
// The library says that all of its songs are free. They are not: many of their
// writers died less than seventy years ago, or are not named. So only those are
// taken whose writers are all known and long dead and that are old enough, and
// of these the ones below are left out, for what the library does not say.

const LEFT_OUT = {
  // Words that were written later than the tune, by somebody whose rights still hold.
  Amapola: 'English words of 1940',
  'El cóndor pasa': 'English words of 1970',
  Fascination: 'English words of 1932 and later',
  'Indian Summer': 'words of 1939',
  'Melody of Love': 'words of 1954',
  'Oh My Beloved Father': 'words by G. Forzano, who died in 1970',
  'Scotland the Brave': 'words of the 1950s',
  'Still, Still, Still': 'words by G. Götsch, who died in 1956',
  'The Teddy Bears Picnic': 'words by J. Kennedy, who died in 1984',
  // Later than it seems, or by more people than are named.
  "I Believe I'll Dust My Broom": 'first recorded in 1936',
  'Just a Closer Walk with Thee': 'printed in 1940, and its age is not known',
  'Little Sir Echo': 'known in its version of 1939',
  'Paper Doll': 'printed in 1942',
  'Paris je t’aime': 'more writers than are named',
  "Paris je t'aime": 'more writers than are named',
  'She Wore a Yellow Ribbon': 'known in its version of 1949',
  'The Army, the Navy and the Air Force': 'of 1939',
  'The Hour of Parting': 'music by M. Spoliansky, who died in 1985',
  'The Jitterbug Waltz': 'of 1942',
  "The Prisoner's Song": 'who wrote it is disputed',
  "The Quartermaster's Stores": 'known in its version of 1940',
  // Minstrel songs, whose words are an insult.
  'Carry Me Back to Old Virginny': 'words',
  'Gwine to Run All Night, or De Camptown Races': 'words',
  "I Wish I Was in Dixie's Land": 'words',
  'Old Folks at Home': 'words',
};

// The app's own reader, which is made of many files, as one that runs here.
const bundle = await rolldown({
  input: fileURLToPath(new URL('walk.ts', import.meta.url)),
  platform: 'node',
});
const { output } = await bundle.generate({ format: 'esm' });
const { walkIn } = await import(`data:text/javascript,${encodeURIComponent(output[0].code)}`);

const db = new DatabaseSync(join(leadSheets, 'OpenEWLD.db'), { readOnly: true });
const year = (date) => Number(/^\d{4}/.exec(String(date ?? ''))?.[0] ?? NaN);
const deaths = new Map(
  db
    .prepare('select common_name, death from authors')
    .all()
    .map((a) => [String(a.common_name), year(a.death)]),
);
lines.push(
  `@made ${process.env.REPRISE_LIST_MADE ?? new Date().toISOString().replace(/\.\d+Z$/, 'Z')}`,
);
lines.push(`@leadsheets ${commitOf(leadSheets)}`);
const seen = new Set();
const works = db.prepare('select title, first_performance_date, path_leadsheet from works').all();
for (const work of works.sort((a, b) => (String(a.title) < String(b.title) ? -1 : 1))) {
  const path = String(work.path_leadsheet);
  const title = clean(work.title);
  if (seen.has(path) || LEFT_OUT[title] || !existsSync(join(leadSheets, path))) continue;
  seen.add(path);
  const [, writers, name] = path.split('/');
  const names = writers.split('-').map((n) => n.replace(/_/g, ' '));
  const isOld = names.every((n) => n === '[Traditional]' || deaths.get(n) <= LAST_YEAR);
  if (!isOld || year(work.first_performance_date) >= PUBLISHED_BEFORE) continue;
  const said = names.map((n) =>
    n === '[Traditional]' ? 'Traditional' : n.replace(/ \[\d\]$/, ''),
  );
  const chords = await walkIn(readFileSync(join(leadSheets, path)));
  put(title, said.join(', '), `${writers}/${name}`, chords);
}
counts.leadsheets = lines.filter((line) => !line.startsWith('@')).length;

// ---- songs with piano ---------------------------------------------------------------

/**
 * Pieces in which one staff keeps another time than the others. The MusicXML
 * files that MuseScore wrote for these are wrong; its own files beside them are right.
 */
const OWN_FILE = new Set(
  '6903010 6480349 6217099 5060972 6259403 6598318 6017382 6217375 5026266 6984553 5060975 6243836 5840072 6156388 6214587 6199576 5052823'.split(
    ' ',
  ),
);

/** The entries of one of the library's lists: a number, and lines with a name and a value under it. */
function entries(name) {
  const all = new Map();
  let now;
  for (const line of readFileSync(join(lieder, 'data', name), 'utf8').split('\n')) {
    const head = /^(\d+):\s*$/.exec(line);
    const field = /^ {2}(\w+): (.*)$/.exec(line);
    if (head) all.set(head[1], (now = {}));
    else if (field && now) now[field[1]] = field[2].replace(/^'(.*)'$/, '$1').replaceAll("''", "'");
  }
  return all;
}
/** Where each file really is: the lists spell some folders in another way. */
const places = new Map();
(function walk(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.isDirectory()) walk(join(folder, entry.name));
    else if (/^lc\d+\.(mxl|mscx)$/.test(entry.name)) places.set(entry.name, folder);
  }
})(join(lieder, 'scores'));
const sets = entries('sets.yaml');
const composers = entries('composers.yaml');
lines.push(`@lieder ${commitOf(lieder)}`);
counts.lieder = 0;
const songs = [...entries('scores.yaml')].sort((a, b) => (a[1].path < b[1].path ? -1 : 1));
for (const [id, song] of songs) {
  const set = sets.get(song.set_id);
  const composer = composers.get(set?.composer_id);
  const file = `lc${id}.${OWN_FILE.has(id) ? 'mscx' : 'mxl'}`;
  const folder = places.get(file);
  if (!composer || !folder) continue;
  if (!(Number(composer.died) <= LAST_YEAR)) continue;
  const own = spaced(basename(song.path));
  const [, number, title] = /^(\d+)\.? (.+)$/.exec(own) ?? [, '', own];
  const from = /^Other songs by /.test(set.name) ? '' : set.name;
  const place = relative(join(lieder, 'scores'), folder);
  put(title, composer.name, place, file, from, number && Number(number), song.lyricist);
  counts.lieder += 1;
}

// ---- pieces typed for LilyPond --------------------------------------------------------

const ftp = join(mutopia, 'ftp');
const sources = [];
(function walk(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.isDirectory()) walk(join(folder, entry.name));
    else if (entry.name.endsWith('.ly')) sources.push(join(folder, entry.name));
  }
})(ftp);
/** A piece has a folder. Where it is typed in several files these lie in one that ends with "-lys". */
const pieces = new Map();
for (const file of sources.sort()) {
  const folder = dirname(file).replace(/\/[^/]*-lys(\/.*)?$/, '');
  pieces.set(folder, [...(pieces.get(folder) ?? []), file]);
}
const people = new Map();
for (const [, key, name, more] of readFileSync(
  join(mutopia, 'catalog', 'composers.scm'),
  'utf8',
).matchAll(/^\(composer (\S+)\s+"((?:[^"\\]|\\.)*)"([^]*?)\)\s*$/gm))
  people.set(key, { name, died: Number(/#:died\s+\(?(?:[a-z]+ )?(\d{4})/.exec(more)?.[1]) });

/** What a file says of its terms, in the wording of today or of some years ago. */
const LICENCES = {
  'CC0-1.0': '0',
  'Public Domain': 'free',
  'CC-BY-4.0': 'by4.0',
  'CC-BY-SA-4.0': 'sa4.0',
  'Creative Commons Attribution 3.0': 'by3.0',
  'Creative Commons Attribution-ShareAlike 3.0': 'sa3.0',
  'Creative Commons Attribution-ShareAlike 2.5': 'sa2.5',
};

/** The quarter notes before the first full bar. Nothing, where the source leaves room for doubt. */
function pickupIn(text) {
  const plain = text.replace(/%\{[^]*?%\}/g, ' ').replace(/%.*/g, ' ');
  const found = /\\partial\s+(\d+)(\.*)(?:\*(\d+)(?:\/(\d+))?)?/.exec(plain);
  if (!found) return /\\partial\b/.test(plain) ? '' : 0;
  // What stands before it in the same braces: notes there mean that it comes later in the piece.
  let depth = 0;
  let from = found.index;
  while (from > 0 && !(plain[from] === '{' && depth === 0)) {
    if (plain[from] === '}') depth += 1;
    if (plain[from] === '{') depth -= 1;
    from -= 1;
  }
  const before = plain
    .slice(from + 1, found.index)
    .replace(/\\key\s+[a-g]\w*\s*\\\w+/g, ' ')
    .replace(/\\\w+/g, ' ')
    .replace(/"[^"]*"/g, ' ');
  if (/(^|[\s{<])[a-grs](is|es|s|f|sharp|flat)*[',]*\d/.test(before)) return '';
  const [, base, dots, times = 1, of = 1] = found;
  const quarters = ((4 / Number(base)) * (2 - 0.5 ** dots.length) * times) / of;
  return Math.round(quarters * 1000) / 1000;
}

lines.push(`@mutopia ${commitOf(mutopia)}`);
counts.mutopia = 0;
const left = { 'no header': 0, 'no licence': 0, 'nothing to hear': 0, 'too young': 0 };
for (const [folder, files] of [...pieces].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
  const texts = files.map((file) => readFileSync(file, 'utf8'));
  const head = texts.find(
    (text) => /mutopiacomposer\s*=\s*"/.test(text) && /Mutopia-\d/.test(text),
  );
  if (!head) {
    left['no header'] += 1;
    continue;
  }
  const field = (name) =>
    clean(new RegExp(`^\\s*${name}\\s*=\\s*"((?:[^"\\\\]|\\\\.)*)"`, 'm').exec(head)?.[1]).replace(
      /\\(.)/g,
      '$1',
    );
  const licence = LICENCES[field('license') || field('mutopiacopyright')];
  const person = people.get(field('mutopiacomposer'));
  const id = /Mutopia-\d{4}\/\d\d\/\d\d-(\d+)/.exec(head)?.[1];
  // Somebody who died later can only have given away what is his own.
  const isFree = !(person?.died > LAST_YEAR) || field('maintainer') === field('composer');
  const why = !licence
    ? 'no licence'
    : !texts.some((text) => /\\midi\b/.test(text))
      ? 'nothing to hear'
      : !isFree
        ? 'too young'
        : null;
  if (why) {
    left[why] += 1;
    continue;
  }
  const isOne = files.length === 1;
  // One piece of music gives one MIDI file. Several are handed out together, in a zip.
  const isPacked = !isOne || (texts[0].match(/\\midi\b/g) ?? []).length > 1;
  put(
    field('mutopiatitle') || field('title') || spaced(basename(folder)),
    person?.name ?? field('mutopiacomposer'),
    relative(ftp, folder),
    id,
    licence,
    field('mutopiaopus'),
    field('mutopiainstrument'),
    // (Some give their address with their name. It is not passed on.)
    field('maintainer').replace(/\s*<[^<>]*@[^<>]*>/, ''),
    isPacked ? 'zip' : pickupIn(texts[0]),
  );
  counts.mutopia += 1;
}

lines.push(`@end ${lines.filter((line) => !line.startsWith('@')).length}`);
const out = elsewhere ?? new URL('../src/content/catalogue.txt', import.meta.url);
writeFileSync(out, `${lines.join('\n')}\n`);
console.log(counts, 'left out of the last:', left);
