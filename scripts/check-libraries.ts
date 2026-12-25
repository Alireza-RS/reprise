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
  /** Other names the same file may have there. The app tries them as well when the first is not found. */
  orElse?: readonly string[];
  /**
   * Set where the app sends more than an address: then a browser asks the site
   * beforehand whether a page may do that, and this script asks only as far as
   * that. The way of asking, and the headers that would go along.
   */
  beforehand?: { method: 'GET' | 'POST'; headers: readonly string[] };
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
    const [one, of] = Array.isArray(json) ? [json[0], ` of ${json.length}, each`] : [json, ''];
    if (one && typeof one === 'object')
      return `${of ? 'a list in ' : ''}JSON${of} with ${Object.keys(one).join(', ')}`;
  } catch {
    // Something else, then.
  }
  return `something else, ${size}`;
}

/** Whether the answer lets a page at this address do what it asks for. */
function allows({ ok, headers }: Response, origin: string, question: Question): boolean {
  const who = headers.get('access-control-allow-origin');
  if (who !== '*' && who !== origin) return false;
  if (!question.beforehand) return true;
  const named = (headers.get('access-control-allow-headers') ?? '').toLowerCase().split(/[ ,]+/);
  // A star stands for every header but the one that says who is signed in.
  return (
    ok &&
    question.beforehand.headers.every(
      (one) => named.includes(one) || (one !== 'authorization' && named.includes('*')),
    )
  );
}

export async function ask(
  question: Question,
  origin: string,
  fetchIt: typeof fetch = fetch,
): Promise<Result> {
  const { beforehand } = question;
  const began = performance.now();
  const told = (rest: Pick<Result, 'status' | 'what' | 'isForPages'>): Result => ({
    ...question,
    ...rest,
    seconds: (performance.now() - began) / 1000,
  });
  try {
    const at = (url: string) =>
      fetchIt(url, {
        method: beforehand ? 'OPTIONS' : 'GET',
        headers: {
          origin,
          'user-agent': NAME,
          ...(beforehand && {
            'access-control-request-method': beforehand.method,
            'access-control-request-headers': beforehand.headers.join(','),
          }),
        },
        signal: AbortSignal.timeout(PATIENCE),
      });
    let answer = await at(question.url);
    for (const url of question.orElse ?? []) if (answer.status === 404) answer = await at(url);
    const data = new Uint8Array(await answer.arrayBuffer());
    return told({
      status: answer.status,
      what: beforehand ? 'asked beforehand only' : kindOf(data),
      isForPages: allows(answer, origin, question),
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
        sites.map(([url, ...orElse]) => ({
          who: `${library} at ${new URL(url!).host}`,
          url: url!,
          orElse,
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
    // The app does not ask these two yet. Whether it can is what is to be found out.
    { who: 'LRCLIB, words', url: 'https://lrclib.net/api/search?track_name=greensleeves' },
    { who: 'Deezer, a speed', url: 'https://api.deezer.com/track/3135556' },
    // Hooktheory answers whoever has an account there. Without one there is only this to ask.
    {
      who: 'Hooktheory, signing in',
      url: 'https://api.hooktheory.com/v1/users/auth',
      beforehand: { method: 'POST', headers: ['content-type'] },
    },
    {
      who: 'Hooktheory, a pattern',
      url: 'https://api.hooktheory.com/v1/trends/nodes?cp=1',
      beforehand: { method: 'GET', headers: ['authorization'] },
    },
  ];
}

export const line = (it: Result) =>
  [
    `${it.who}: ${it.status ?? 'no answer'}, ${it.what}, in ${it.seconds.toFixed(1)} s.`,
    // To the question beforehand, "nothing to say" (204) is as good an answer as any.
    !(it.beforehand ? it.isForPages : it.status === 200) &&
      'The app tells the learner that it did not come.',
    it.status !== null &&
      `A web page ${it.isForPages ? 'may' : 'may NOT'} ${it.beforehand ? 'ask' : 'read'} it.`,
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
