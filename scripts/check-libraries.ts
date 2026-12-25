// Asks each place that Reprise gets music or facts from for one thing or two, and
// says whether it answered, and whether a web page may read the answer:
//
//   npm run check:libraries
//
// In Obsidian the app may read any answer. On the web a browser only hands it
// one in which the site says so, in a line called access-control-allow-origin.
// Which sites do is theirs to decide and to change, so this is a report and
// not a test: it never fails. Of what comes back it tells the kind and the
// size, never what is in it, because some of these libraries have terms about
// what their music may be used for.

import { appendFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readCatalogue } from '../src/engine/songs/pieces.ts';

export interface Question {
  /** Who is asked, and for what. */
  who: string;
  url: string;
}

export interface Result extends Question {
  /** What the site answered with: 200 is well, 404 is "there is no such thing". Null when nothing came. */
  status: number | null;
  /** What came, by its first letters and its size. */
  what: string;
  /** Whether a web page at this address may read it. */
  isForPages: boolean;
  seconds: number;
}

const PATIENCE = 20_000;

const { version } = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as { version: string };

/**
 * Who is asking. MusicBrainz turns away programs that give no name of their
 * own, which a script does not do by itself. A browser says what it is, and so
 * does Obsidian.
 */
const NAME = `Reprise/${version}`;

/** What a file is, as far as its first letters tell. Of an answer in JSON: the names of what is in it. */
export function kindOf(data: Uint8Array): string {
  const text = new TextDecoder().decode(data.subarray(0, 4));
  const size = `${Math.max(1, Math.round(data.length / 1024))} KB`;
  if (text.startsWith('PK')) return `a zip file, ${size}`;
  if (text === 'MThd') return `a MIDI file, ${size}`;
  if (text.startsWith('<')) return `a file in XML or HTML, ${size}`;
  try {
    const json: unknown = JSON.parse(new TextDecoder().decode(data));
    if (json && typeof json === 'object') return `JSON with ${Object.keys(json).join(', ')}`;
  } catch {
    // Something else, then.
  }
  return `something else, ${size}`;
}

export async function ask(
  question: Question,
  origin: string,
  fetchIt: typeof fetch = fetch,
): Promise<Result> {
  const began = performance.now();
  const told = (rest: Pick<Result, 'status' | 'what' | 'isForPages'>): Result => ({
    ...question,
    ...rest,
    seconds: (performance.now() - began) / 1000,
  });
  try {
    const answer = await fetchIt(question.url, {
      headers: { origin, 'user-agent': NAME },
      signal: AbortSignal.timeout(PATIENCE),
    });
    const allowed = answer.headers.get('access-control-allow-origin');
    return told({
      status: answer.status,
      what: kindOf(new Uint8Array(await answer.arrayBuffer())),
      isForPages: allowed === '*' || allowed === origin,
    });
  } catch (error) {
    // "TypeError" alone says little. The reason beneath it, such as a refused connection, has a name of its own.
    const { name = 'unknown', cause } = error as { name?: string; cause?: { code?: string } };
    const why = cause?.code ? `${name}, ${cause.code}` : name;
    return told({ status: null, what: `nothing (${why})`, isForPages: false });
  }
}

/** The first piece of each library at each of its sites, and one more that is another every day. */
export function questions(catalogue: string, day: number): Question[] {
  const pieces = readCatalogue(catalogue);
  const libraries = [...new Set(pieces.map((piece) => piece.terms.library))];
  return [
    ...libraries.flatMap((library) => {
      const own = pieces.filter((piece) => piece.terms.library === library);
      return [own[0]!, own[day % own.length]!].flatMap(({ sites }) =>
        sites.map((addresses) => ({
          who: `${library} at ${new URL(addresses[0]!).host}`,
          url: addresses[0]!,
        })),
      );
    }),
    {
      who: 'The Session, a search',
      url: 'https://thesession.org/tunes/search?q=reel&format=json&perpage=12',
    },
    { who: 'The Session, a tune', url: 'https://thesession.org/tunes/1?format=json' },
    {
      who: 'IMSLP, a search',
      url: 'https://imslp.org/api.php?action=query&list=search&srsearch=waltz&srlimit=8&format=json&origin=*',
    },
    {
      who: 'MusicBrainz, a year',
      url: 'https://musicbrainz.org/ws/2/recording?query=recording%3A%22greensleeves%22&limit=1&fmt=json',
    },
  ];
}

export const line = (it: Result) =>
  [
    `${it.who}: ${it.status ?? 'no answer'}, ${it.what}, in ${it.seconds.toFixed(1)} s.`,
    it.status !== 200 && 'The app tells the learner that it did not come.',
    it.status !== null && `A web page ${it.isForPages ? 'may' : 'may NOT'} read it.`,
  ]
    .filter(Boolean)
    .join(' ');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const catalogue = readFileSync(new URL('../src/content/catalogue.txt', import.meta.url), 'utf8');
  // The page a fork is published at has another address. It only matters to a site that has a list.
  const owner = (process.env.GITHUB_REPOSITORY_OWNER ?? 'example').toLowerCase();
  const day = Math.floor(Date.now() / 86_400_000);
  const results = await Promise.all(
    questions(catalogue, day).map((question) => ask(question, `https://${owner}.github.io`)),
  );
  const lines = results.map(line);
  console.log(lines.join('\n'));
  const { GITHUB_STEP_SUMMARY: summary } = process.env;
  if (summary) appendFileSync(summary, `${lines.map((one) => `- ${one}`).join('\n')}\n`);
}
