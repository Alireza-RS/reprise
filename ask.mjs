// A trial, run once: the questions of the app (questions.mjs is packed from its own code) are put to three
// open catalogues of music, whose facts are free of rights (CC0). It prints whether a web page
// may read the answer, how long it took, and what the app makes of it.
import {
  asked, isOneSong, numbersIn, originOf, songsBy, songsCalled, songsIn, songsNumbered, WIKIDATA, WRITERS_AT_ONCE, yearIn, yearQuestions,
} from './questions.mjs';

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
async function ask(name, url, init = {}) {
  await wait(1500);
  const began = performance.now();
  try {
    const answer = await fetch(url, {
      ...init,
      headers: { 'user-agent': 'Reprise/1.20.0', origin: 'https://example.github.io', ...init.headers },
      signal: AbortSignal.timeout(70_000),
    });
    const text = await answer.text();
    const head = (h) => answer.headers.get(h) ?? '-';
    console.log(`\n== ${name}: ${answer.status}, cors ${head('access-control-allow-origin')}, ${text.length} letters, ${Math.round(performance.now() - began)} ms, retry ${head('retry-after')}, kind ${head('content-type')}`);
    if (!answer.ok) console.log('  ', text.slice(0, 600).replace(/\s+/g, ' '));
    return answer.ok ? text : null;
  } catch (error) {
    console.log(`\n== ${name}: ${error} ${error.cause ?? ''} after ${Math.round(performance.now() - began)} ms`);
    return null;
  }
}
const json = (text) => { try { return JSON.parse(text); } catch { return null; } };
const wikidata = async (name, question, at = 0) => {
  const { headers, form } = asked(question);
  return ask(`Wikidata ${at === 0 ? 'new' : 'old'}, ${name}`, WIKIDATA[at], { method: 'POST', headers, body: new URLSearchParams(form) });
};

const SONGS = [
  ['NIGHT AND DAY', 'Porter'], ['Moon River', 'Mancini, Mercer'], ['Respect', 'Redding'], ['What’s Going On', 'Gaye, Cleveland, Benson'],
  ['Hallelujah', 'Cohen'], ['Rocket Man', 'Taupin'], ['Stand By Me', 'Leiber, Stoller'], ['Lean On Me', 'Withers'],
  ['Summertime', 'Heyward'], ['Take Five', 'Desmond'], ['Jolene', 'Parton'], ['Crazy', 'Nelson'], ['Misty', 'Garner'],
  ['Georgia On My Mind', 'Carmichael, Gorrell'], ['Fly Me To The Moon', 'Howard'], ['Autumn Leaves', 'Kosma'], ['My Funny Valentine', 'Hart'],
  ['Hit The Road Jack', 'Mayfield'], ['Ain’t No Sunshine', 'Withers'], ['Oh, Pretty Woman', 'Orbison, Dees'],
].map(([title, writers]) => ({ key: title, title, artist: '', writers: writers.split(', ') }));

// 1. Who wrote these twenty?
const question = songsCalled(SONGS.map(({ title }) => title));
let at = 0;
let first = await wikidata('the numbers of 20 songs', question);
if (!first) { at = 1; }
const second = await wikidata('the same', question, 1);
first ??= second;
const ids = numbersIn(first ?? '') ?? [];
console.log('   numbers', ids.length, '| at the old address', numbersIn(second ?? '')?.length, '| the same', new Set([...ids, ...(numbersIn(second ?? '') ?? [])]).size);
const facts = await wikidata('all about them', songsNumbered(ids), at);
const answers = songsIn(facts ?? '') ?? [];
const origins = SONGS.map((song) => originOf(song, answers));
console.log('   songs', answers.length, '| found', origins.filter((one) => one.isFound).length, 'of', SONGS.length);
for (const one of origins) console.log('  ', one.isFound ? 'yes' : 'NO ', one.key, '|', one.year, '|', one.writers.join(', '), '|', one.writerIds.join(' '), '|', one.kinds.join(', '));
for (const one of origins.filter(({ isFound }) => !isFound)) {
  const near = answers.filter(({ title }) => title.toLowerCase().startsWith(one.key.toLowerCase().slice(0, 5)));
  console.log('   not found:', one.key, near.slice(0, 6).map((n) => `${n.id} ${n.title} (${n.writers.join(', ')}; ${n.is.join(', ')}; ${n.fame})`).join(' // '));
}

// 2. What else did these people write?
const writers = [...new Set(origins.flatMap(({ writerIds }) => writerIds))];
console.log('\nwriters', writers.length);
const songs = new Map();
for (let i = 0; i < writers.length; i += WRITERS_AT_ONCE) {
  const part = writers.slice(i, i + WRITERS_AT_ONCE);
  const text = await wikidata(`songs by ${part.length} writers`, songsBy(part, 2), at);
  const found = songsIn(text ?? '') ?? [];
  console.log('   entries', found.length, '| songs', found.filter(isOneSong).length, '| with a singer', found.filter(({ singers }) => singers.length > 0).length, '| with a year', found.filter(({ year }) => year).length);
  for (const one of found) songs.set(one.id, one);
}
const all = [...songs.values()].sort((a, b) => b.fame - a.fame);
const real = all.filter(isOneSong);
console.log('\nall', all.length, '| songs', real.length, '| in 8 Wikipedias or more', real.filter(({ fame }) => fame >= 8).length, '| with a singer', real.filter(({ singers }) => singers.length > 0).length, '| with a year', real.filter(({ year }) => year).length);
const line = (one) => `${one.title} (${one.year ?? '?'}; by ${one.writers.join(', ')}; sung by ${one.singers.slice(0, 3).join(', ') || '?'}; ${one.is.join(', ')}; ${one.fame})`;
console.log('best known:', real.slice(0, 30).map(line).join('\n   '));
console.log('around 8:', real.filter(({ fame }) => fame === 8).slice(0, 10).map(line).join('\n   '));
console.log('around 2:', real.filter(({ fame }) => fame === 2).slice(0, 10).map(line).join('\n   '));
const count = (of) => Object.entries(Object.groupBy(of, (x) => x)).map(([k, v]) => [k, v.length]).sort((a, b) => b[1] - a[1]);
console.log('kinds of those taken:', count(real.flatMap(({ is }) => is)).slice(0, 25).map(([k, n]) => `${k} ${n}`).join('; '));
console.log('kinds of those left out:', count(all.filter((one) => !isOneSong(one)).flatMap(({ is }) => (is.length > 0 ? is : ['(nothing)']))).slice(0, 25).map(([k, n]) => `${k} ${n}`).join('; '));
console.log('left out, best known:', all.filter((one) => !isOneSong(one)).slice(0, 15).map(line).join('\n   '));

// 3. When did a song come out? The question of the listening page.
let ofOne = [];
for (const [title, artist] of [['Jolene', 'Dolly Parton'], ['Lean on Me', 'Bill Withers'], ['My Funny Valentine', 'Chet Baker']]) {
  const text = await ask(`MusicBrainz, ${title}`, yearQuestions(title, artist)[0], { headers: { accept: 'application/json' } });
  const answer = json(text);
  console.log('   recordings', answer?.recordings?.length, 'of', answer?.count, '| year', yearIn(answer, title, artist));
  if (ofOne.length === 0) ofOne = (answer?.recordings ?? []).map(({ id }) => id);
}

// 4. What do those who play a song also play? (Not in the app: only whether that would be possible without an account.)
const played = json(await ask('ListenBrainz, how often recordings are played', 'https://api.listenbrainz.org/1/popularity/recording', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ recording_mbids: ofOne.slice(0, 50) }) }));
const top = Array.isArray(played) ? played.filter(Boolean).sort((a, b) => (b.total_listen_count ?? 0) - (a.total_listen_count ?? 0)) : [];
console.log('  ', JSON.stringify(top.slice(0, 3)).slice(0, 500));
const form = 'session_based_days_7500_session_300_contribution_5_threshold_10_limit_100_filter_True_skip_30';
const alike = await ask('ListenBrainz labs, songs alike', `https://labs.api.listenbrainz.org/similar-recordings/json?recording_mbids=${top[0]?.recording_mbid ?? ofOne[0]}&algorithm=${form}`);
const rows = json(alike);
console.log('   many', Array.isArray(rows) ? rows.length : JSON.stringify(rows)?.slice(0, 300), Array.isArray(rows) ? rows.slice(0, 12).map((r) => `${r.score} ${r.recording_name} (${r.artist_credit_name})`).join(' // ') : '');
