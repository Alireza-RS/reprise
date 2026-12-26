import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ask, kindOf, line, questions } from '../scripts/check-libraries';
import { yearQuestions } from '../src/engine/taste/years';

const bytes = (text: string) => new TextEncoder().encode(text);

describe('the report on the libraries', () => {
  it('asks every library, each at all of its sites, the five that are asked at run time, and two for later', () => {
    const catalogue = readFileSync('src/content/catalogue.txt', 'utf8');
    const all = questions(catalogue, 5);
    const hosts = [...new Set(all.map(({ url }) => new URL(url).host))].sort();
    expect(hosts).toEqual([
      'api.deezer.com',
      'api.hooktheory.com',
      'api.openverse.org',
      'imslp.org',
      'lrclib.net',
      'musicbrainz.org',
      'raw.githubusercontent.com',
      'sca.uwaterloo.ca',
      'thesession.org',
      'www.ibiblio.org',
      'www.mutopiaproject.org',
    ]);
    expect(all.filter(({ who }) => who.startsWith('Mutopia'))).toHaveLength(6);
    // MusicBrainz is asked at the address that the app itself asks.
    const [own] = yearQuestions('Greensleeves', 'Nobody').map((url) => new URL(url).pathname);
    expect(all.some(({ url }) => new URL(url).pathname === own)).toBe(true);
    // Another day, another piece.
    expect(questions(catalogue, 6).map(({ url }) => url)).not.toEqual(all.map(({ url }) => url));
  });

  it('can be started: Node by itself finds every file of the app that it needs', () => {
    const { scripts } = JSON.parse(readFileSync('package.json', 'utf8')) as {
      scripts: Record<string, string>;
    };
    const [node, ...words] = scripts['check:libraries']!.split(' ');
    expect(node).toBe('node');
    // Only loaded, not run: nobody is asked anything.
    const load = `import('./${words.pop()!}').then((it) => console.log(typeof it.ask))`;
    const said = execFileSync(process.execPath, [...words, '-e', load], { encoding: 'utf8' });
    expect(said.trim()).toBe('function');
  });

  it('tries the other names that a file may have at the same site, as the app does', async () => {
    const catalogue = readFileSync('src/content/catalogue.txt', 'utf8');
    const mutopia = questions(catalogue, 5).filter(({ who }) => who.startsWith('Mutopia'));
    expect(mutopia.some(({ orElse }) => orElse!.length > 0)).toBe(true);
    const asked: string[] = [];
    const question = {
      who: 'Somewhere',
      url: 'https://a.example/1',
      orElse: ['https://a.example/2'],
    };
    const answers = (first: number, second: number) => {
      asked.length = 0;
      return ask(question, 'https://b.example', (url) => {
        asked.push(url as string);
        const status = asked.length === 1 ? first : second;
        return Promise.resolve(new Response('MThd', { status }));
      });
    };
    expect((await answers(404, 200)).status).toBe(200);
    expect(asked).toEqual(['https://a.example/1', 'https://a.example/2']);
    expect((await answers(404, 404)).status).toBe(404);
    expect((await answers(200, 404)).status).toBe(200);
    expect(asked).toHaveLength(1);
    expect((await answers(503, 200)).status).toBe(503);
  });

  it('asks next for the first sound file that a search found, and tells only the site it lies on', async () => {
    const [search] = questions('', 1).filter(({ who }) => who.startsWith('Openverse'));
    const found = { results: [{ id: 'a', url: 'https://files.example/secret-name.mp3' }] };
    const first = await ask(search!, 'https://b.example', () =>
      Promise.resolve(new Response(JSON.stringify(found))),
    );
    expect(first.what).toBe('JSON with results');
    expect(first.then).toEqual({
      who: 'The first sound file Openverse found, at files.example',
      url: 'https://files.example/secret-name.mp3',
    });
    expect(line(first)).not.toMatch(/secret/);
    // Nothing found, or turned away: then there is nothing to ask next.
    for (const answer of [new Response('{"results":[]}'), new Response('{}', { status: 429 })])
      expect((await ask(search!, 'https://b.example', () => Promise.resolve(answer))).then).toBe(
        undefined,
      );
  });

  it('tells of what comes back its kind and its names, never what is in it', () => {
    expect(kindOf(bytes(`ID3${'x'.repeat(3000)}`))).toBe('an MP3 file, 3 KB');
    expect(kindOf(new Uint8Array([0xff, 0xfb, 0x90, 0x00]))).toBe('an MP3 file, 1 KB');
    expect(kindOf(bytes('OggS and more'))).toBe('a sound file, 1 KB');
    expect(kindOf(bytes('PK\u0003\u0004 and more'))).toBe('a zip file, 1 KB');
    expect(kindOf(bytes(`MThd${'x'.repeat(4000)}`))).toBe('a MIDI file, 4 KB');
    expect(kindOf(bytes('<!DOCTYPE html>'))).toBe('a file in XML or HTML, 1 KB');
    expect(kindOf(bytes('{"tunes":[{"name":"secret"}],"total":1}'))).toBe('JSON with tunes, total');
    expect(kindOf(bytes('[{"id":1,"words":"secret"},{"id":2}]'))).toBe(
      'a list in JSON of 2, each with id, words',
    );
    expect(kindOf(bytes('Hello'))).toBe('something else, 1 KB');
  });

  it('says who is asking, because MusicBrainz turns nameless programs away', async () => {
    let sent = new Headers();
    await ask({ who: 'Somewhere', url: 'https://example.org' }, 'https://a.example', (_, init) => {
      sent = new Headers(init?.headers);
      return Promise.resolve(new Response('MThd'));
    });
    expect(sent.get('user-agent')).toMatch(/^Reprise\/\d+\.\d+\.\d+/);
    expect(sent.get('origin')).toBe('https://a.example');
  });

  it('asks Hooktheory only what a browser asks beforehand, for nobody is signed in here', async () => {
    const theirs = questions('', 1).filter(({ who }) => who.startsWith('Hooktheory'));
    expect(theirs.map(({ url }) => new URL(url).pathname)).toEqual([
      '/v1/users/auth',
      '/v1/trends/nodes',
    ]);
    expect(theirs.every(({ beforehand }) => beforehand !== undefined)).toBe(true);
    const page = 'https://somebody.github.io';
    const asked: { method: string | undefined; headers: Headers }[] = [];
    const says = (headers: Record<string, string>, status = 204) =>
      Promise.all(
        theirs.map((question) =>
          ask(question, page, (_, init) => {
            asked.push({ method: init?.method, headers: new Headers(init?.headers) });
            return Promise.resolve(new Response(null, { status, headers }));
          }),
        ),
      );
    const may = async (...answer: Parameters<typeof says>) =>
      (await says(...answer)).map(({ isForPages }) => isForPages);
    const star = { 'access-control-allow-origin': '*' };
    const named = { ...star, 'access-control-allow-headers': 'Content-Type, Authorization' };
    expect(await may(named)).toEqual([true, true]);
    expect(await may({ ...named, 'access-control-allow-origin': page })).toEqual([true, true]);
    expect(await may({ ...named, 'access-control-allow-origin': 'https://b.example' })).toEqual([
      false,
      false,
    ]);
    // A browser does not count the header that says who is signed in among "all of them".
    expect(await may({ ...star, 'access-control-allow-headers': '*' })).toEqual([true, false]);
    expect(await may(star)).toEqual([false, false]);
    expect(await may(named, 405)).toEqual([false, false]);
    expect(asked[0]!.method).toBe('OPTIONS');
    expect(asked[0]!.headers.get('access-control-request-method')).toBe('POST');
    expect(asked[0]!.headers.get('access-control-request-headers')).toBe('content-type');
    expect(asked[1]!.headers.get('access-control-request-method')).toBe('GET');
    expect(asked[1]!.headers.get('access-control-request-headers')).toBe('authorization');
    const [signIn, pattern] = (await says(named)).map(line);
    expect(signIn).toMatch(
      /^Hooktheory, signing in: 204, asked beforehand only, in 0\.0 s\. A web page may ask it\.$/,
    );
    expect(pattern).toMatch(/^Hooktheory, a pattern: 204, .* A web page may ask it\.$/);
    const [no] = (await says({})).map(line);
    expect(no).toMatch(/did not come\. A web page may NOT ask it\.$/);
  });

  it('says whether a web page may read the answer, and goes on when none comes', async () => {
    const question = { who: 'Somewhere', url: 'https://example.org/a.mid' };
    const page = 'https://somebody.github.io';
    const from = (allowed: string | null, status = 200) =>
      ask(question, page, async () =>
        Promise.resolve(
          new Response('MThd', {
            status,
            headers: allowed ? { 'access-control-allow-origin': allowed } : {},
          }),
        ),
      );
    expect((await from('*')).isForPages).toBe(true);
    expect((await from(page)).isForPages).toBe(true);
    expect((await from('https://other.example')).isForPages).toBe(false);
    expect(line(await from(null))).toMatch(
      /^Somewhere: 200, a MIDI file, 1 KB, in 0\.0 s\. A web page may NOT read it\.$/,
    );
    // Also of an answer that says no: MusicBrainz does so to a computer that others have used as well.
    expect(line(await from('*', 503))).toMatch(/503.* did not come\. A web page may read it\.$/);
    const silent = await ask(question, page, () => Promise.reject(new TypeError('no')));
    expect(line(silent)).toMatch(/^Somewhere: no answer, nothing \(TypeError\).*did not come\.$/);
    const refused = Object.assign(new TypeError('no'), { cause: { code: 'ECONNREFUSED' } });
    const why = await ask(question, page, () => Promise.reject(refused));
    expect(line(why)).toContain('nothing (TypeError, ECONNREFUSED)');
  });
});
