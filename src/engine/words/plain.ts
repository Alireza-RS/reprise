// What the words over the notes say, in plain English. The word list
// (src/content/words.txt) knows single words and fixed expressions; this file
// puts them together, so that "poco a poco più animato" needs no entry of its
// own.

/** What some words on the page come to. */
export type Plain =
  | {
      kind: 'plain';
      /** The language they are written in, by its short name ("it"), where it is another one than English. */
      language: string | null;
      /** What they mean, as a sentence without its full stop. */
      means: string;
      /** What the player does, in whole sentences. */
      does: readonly string[];
    }
  /** They are English already. */
  | { kind: 'english' }
  /** The word list does not know them. */
  | { kind: 'unknown' };

/**
 * What an entry of the word list is for:
 * a quality ("sweetly"), c the same compared ("slower"), v a change that goes on ("slowing down"),
 * n what is played with ("feeling"), p a whole expression, P the same but only where it stands alone,
 * y the end of one ("up to the end"), d a kind of piece ("minuet"), t what makes a speed of it, k what
 * makes a likeness of it, o the part that is spoken of ("the tune"), i who plays, m a word that says how
 * much, j "and" and "but", w "with", "without" and "for", x a word that adds nothing, e an English one
 * (E where another language has the same word for something else).
 */
type Kind =
  | ('a' | 'c' | 'v' | 'n' | 'p' | 'P' | 'y' | 'd')
  | ('t' | 'k' | 'o' | 'i' | 'm' | 'j' | 'w' | 'x' | 'e');

interface Entry {
  kind: Kind;
  gloss: string;
  does: string;
  /** What more of it is called ("slower"). */
  more: string;
  language: string;
  /** An English word that is meant where another language has it too: "fast" is German for "almost". */
  isFirst?: boolean;
}

/** The words of one language. */
interface Book {
  /** By their tidied form. */
  words: Map<string, Entry>;
  /** What means something only in just this spelling: "M." for the middle of a bow. */
  exact: Map<string, Entry>;
}

/** The longest expression in the list, in words. */
const LONGEST = 12;

const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8 };
Object.assign(ROMAN, { ix: 9, x: 10, xi: 11, xii: 12, xiii: 13, xiv: 14, xv: 15, xvi: 16 });
const ORDER = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];

/** Small letters without accents, dots and quotation marks: what the list is looked up by. */
export function tidy(words: string): string {
  return words
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/<[^>]*>/g, ' ')
    .replace(/ß/g, 'ss')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[‘’´`]/g, "'")
    .replace(/\bt[°º]\.?/g, 'tempo ')
    .replace(/(\d)\.?\s*[ºª°]/g, '$1 ')
    .replace(/\bi\s*[º°]/g, 'i ')
    .replace(/[()[\]{}"“”„«»*_=♩♪†‡|~^]/g, ' ')
    .replace(/(?<=(?:^|[^\p{L}])\p{L})\.(?=\p{L}(?:[^\p{L}]|$))/gu, '')
    .replace(/\b(\d+)(?:o|a|mo|ma|do|da|ere?|re|e|eme|me|de|st|nd|rd|th)\b/g, '$1')
    .replace(/\bimo\b/g, 'i')
    .replace(/[.:!?…]/g, ' ')
    .replace(/\s[-–—]+|[-–—]+\s|[-–—]{2,}|^[-–—]+|[-–—]+$/g, ' ')
    .replace(/(?<=\p{L})[-–](?=\p{L})/gu, ' ')
    .replace(/\s*([,;/+&])\s*/g, ' $1 ')
    .replace(/\b(ca|no|nr)\s+(?=\d)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The word list: one book for each language, from the text it is written down in. */
function readBooks(text: string): Map<string, Book> {
  const books = new Map<string, Book>();
  let language = '';
  for (const line of text.split('\n')) {
    if (line.startsWith('== ')) {
      language = line.slice(3).trim();
      books.set(language, { words: new Map(), exact: new Map() });
      continue;
    }
    if (!line || line.startsWith('#')) continue;
    const [forms = '', kindAndGloss = '', does = '', more = ''] = line
      .split('|')
      .map((part) => part.trim());
    const entry: Entry = {
      kind: kindAndGloss[0]!.toLowerCase() === 'e' ? 'e' : (kindAndGloss[0] as Kind),
      isFirst: kindAndGloss[0] === 'E',
      gloss: kindAndGloss.slice(2),
      does,
      more,
      language,
    };
    const { words, exact } = books.get(language)!;
    for (const form of forms.split(',').map((one) => one.trim())) {
      if (form.startsWith('=')) {
        exact.set(form.slice(1), entry);
        continue;
      }
      const key = tidy(form);
      // (An English word stands for itself.)
      if (key && !words.has(key))
        words.set(key, entry.kind === 'e' ? { ...entry, gloss: key } : entry);
    }
  }
  return books;
}

// ---- Putting them together ----

/** One thing that is said, with the words that say how much. */
interface Said {
  entry: Entry;
  how: string[];
  /** Whether "with" or "without" came before it. */
  with: string | null;
  /** What is spoken of: "the tune". */
  of: string | null;
  /** How it goes on from the one before: "and", "but", or nothing. */
  after: string | null;
}

/** "in a singing way", "as if weeping": what cannot take a plain "very". */
const ROUND = /^(in|at|as|like|from|through|almost|full|letting) /;
/** "held": here it is "well held" and not "very held". */
const DONE = /^(held|sustained|stressed)\b/;

/** Puts "very", "a little", "not too" and the like before a quality. */
function quality({ gloss, more }: Entry, how: readonly string[], compared = false): string {
  const is = (...words: string[]) => words.some((word) => how.includes(word));
  const g = gloss;
  if (g.startsWith('with ') && !compared) return along(g.slice(5), how, 'with');
  const comparison = compared
    ? g
    : more || (ROUND.test(g) ? `more ${g}` : `more ${g.replace(/^very /, '')}`);
  const much = is('very', 'much', 'extremely', 'great');
  let out = g;
  if (is('aspossible')) out = `as ${g.replace(/^very /, '')} as possible`;
  else if (is('moreandmore') || ((compared || is('more')) && is('always')))
    out = more || compared ? `${comparison} and ${comparison}` : `more and more ${g}`;
  else if (compared || is('more')) {
    const step = is('tiny') ? 'a tiny bit ' : is('little') ? 'a little ' : much ? 'much ' : '';
    // "moving on a little more"
    const [, front = '', back = comparison] = /^(\w.*) (more)$/.exec(comparison) ?? [];
    out = `${is('still') ? 'still ' : ''}${front && `${front} `}${step}${back}`;
    if (compared && is('not', 'notso', 'nottoo', 'notvery')) out = `not ${out}`;
    if (compared && is('nottoo')) out = `not much ${comparison}`;
  } else if (is('lessandless')) out = `less and less ${g}`;
  else if (is('less')) out = `${is('little') ? 'a little ' : much ? 'much ' : ''}less ${g}`;
  else {
    const [very, little, too] = ROUND.test(g)
      ? ['very much ', 'a little ', 'too much ']
      : ['very ', 'a little ', 'too '];
    const plain = g.replace(/^very /, '');
    if (g.startsWith('at ') && is('nottoo', 'notvery', 'notso')) out = `${g}, but not too much`;
    else if (is('nottoo')) out = `not ${too}${plain}`;
    else if (is('notvery')) out = `not ${very}${plain}`;
    else if (is('notso')) out = `not so ${plain}`;
    else if (is('not')) out = `not ${g}`;
    else if ((much || is('well')) && g.startsWith('at a moderate'))
      out = g.replace('moderate', 'very moderate');
    else if (is('too')) out = `${too}${g}`;
    else if (is('extremely')) out = `extremely ${g.replace(/^very /, '')}`;
    else if (is('well') && DONE.test(g)) out = `well ${g}`;
    else if (much || is('well'))
      out = g.startsWith('very ')
        ? `extremely ${g.slice(5)}`
        : `${very}${g.replace(/^fairly /, '')}`;
    else if (is('tiny')) out = `just a little ${g}`;
    else if (is('little'))
      out = g.startsWith('fairly ')
        ? g
        : /^(very |slow|fast|quick|lively)/.test(g)
          ? `rather ${g.replace(/^very /, '')}`
          : `${little}${g}`;
    else if (is('moderately')) out = `moderately ${g}`;
    else if (is('fairly')) out = g.startsWith('fairly ') ? g : `fairly ${g}`;
    else if (is('so')) out = `so ${g}`;
    else if (is('half')) out = `half ${g}`;
    if (is('still')) out = `still ${out}`;
  }
  return timed(out, how, !(compared || is('more')));
}

/** "all the time", "little by little", "suddenly": when it is so. */
function timed(out: string, how: readonly string[], withAlways = true): string {
  const is = (word: string) => how.includes(word);
  let all = out;
  if (is('hardly')) all = `hardly ${all}`;
  if (is('almost')) all = `almost ${all}`;
  if (is('suddenly')) all = `suddenly ${all}`;
  if (is('then')) all = `then ${all}`;
  if (is('stepwise')) all = `${all}, little by little`;
  if (is('again')) all = `${all} again`;
  if (is('always') && withAlways) all = `${all} all the time`;
  return all;
}

/** Puts "a little", "a lot", "more" behind a change that goes on. */
function change({ gloss }: Entry, how: readonly string[]): string {
  const is = (...words: string[]) => words.some((word) => how.includes(word));
  const much = is('very', 'much', 'extremely', 'well', 'great');
  if (is('not', 'without')) return `without ${gloss}`;
  let out = gloss;
  // "getting a little louder"
  const [, grows, louder] = /^(getting|growing) (.*)$/.exec(gloss) ?? [];
  const step = is('tiny')
    ? 'just a little '
    : is('little', 'fairly')
      ? 'a little '
      : much
        ? 'much '
        : '';
  if (louder && step && !is('more', 'less', 'stepwise', 'nottoo', 'notvery', 'notso', 'too'))
    out = `${grows} ${step}${louder}`;
  else if (is('moreandmore') || (is('more') && is('always'))) out += ' more and more';
  else if (is('more')) out += is('little') ? ' a little more' : much ? ' much more' : ' more';
  else if (is('less')) out += is('little') ? ' a little less' : ' less';
  else if (is('nottoo', 'notvery', 'notso', 'too')) out += ', but not too much';
  else if (is('tiny')) out += ' just a little';
  else if (is('stepwise')) out += ' little by little';
  else if (is('little', 'fairly', 'moderately')) out += ' a little';
  else if (much) out += ' a lot';
  if (is('hardly')) out = `hardly ${out}`;
  if (is('almost')) out = `almost ${out}`;
  if (is('still')) out = `still ${out}`;
  if (is('then')) out = `then ${out}`;
  if (is('suddenly')) out += ' at once';
  if (is('again')) out += ' again';
  if (is('always') && !is('more')) out += ' all the time';
  return out;
}

/** "with a little feeling", "without strictness". */
function along(gloss: string, how: readonly string[], along: string | null): string {
  const is = (...words: string[]) => words.some((word) => how.includes(word));
  if (along === 'without' || is('not')) return timed(`without ${gloss}`, how);
  const much = is('very', 'much', 'extremely', 'well');
  let how_ = '';
  if (is('more')) how_ = is('little') ? 'a little more ' : much ? 'much more ' : 'more ';
  else if (is('moreandmore')) how_ = 'more and more ';
  else if (is('less')) how_ = is('little') ? 'a little less ' : 'less ';
  else if (is('nottoo', 'too')) how_ = 'not too much ';
  else if (is('notvery', 'notso')) how_ = 'not much ';
  else if (is('aspossible')) how_ = 'as much ';
  else if (is('all')) how_ = 'all your ';
  else if (is('great')) how_ = 'great ';
  else if (is('fairly', 'moderately')) how_ = 'some ';
  else if (much) how_ = 'a lot of ';
  else if (is('tiny', 'little')) how_ = 'a little ';
  const thing = how_ ? gloss.replace(/^a great /, '') : gloss;
  return timed(`with ${how_}${thing}${is('aspossible') ? ' as possible' : ''}`, how, !is('more'));
}

/** What stands for itself, with what was said of it behind. */
function whole(gloss: string, how: readonly string[]): string {
  const is = (...words: string[]) => words.some((word) => how.includes(word));
  if (is('not')) return `not ${gloss}`;
  let out = gloss;
  if (is('nottoo', 'too')) out += ', but not too much';
  else if (is('notvery', 'notso')) out += ', but not much';
  else if (is('more')) out += is('little') ? ', a little more' : ', more';
  else if (is('less')) out += ', less';
  else if (is('very', 'much', 'extremely')) out += ', very much so';
  else if (is('little', 'tiny', 'fairly')) out += ', a little';
  return timed(out, how).replace(/ all the time$/, ', all the time');
}

const article = (word: string) => (/^[aeiou]/.test(word) ? `an ${word}` : `a ${word}`);

function say({ entry, how, with: along_, of }: Said, isLike: 'speed' | 'like' | null): string {
  const { kind, gloss } = entry;
  const without = along_ === 'without';
  const out = (() => {
    if (along_ === 'for') return `for ${gloss}`;
    switch (kind) {
      case 'a':
        return quality(entry, without ? [...how, 'not'] : how);
      case 'c':
        return quality(entry, without ? [...how, 'not'] : how, true);
      case 'v':
        return change(entry, without ? [...how, 'without'] : how);
      case 'n':
        return along(gloss, how, along_);
      case 'd':
        if (isLike === 'speed') return `at the speed of ${article(gloss)}`;
        if (isLike === 'like' || how.includes('like') || how.includes('almost'))
          return `like ${article(gloss)}`;
        return timed(article(gloss), how);
      case 'i':
        if (along_) return `${along_} ${gloss}`;
        if (isLike || how.includes('like') || how.includes('almost')) return `like ${gloss}`;
        return gloss;
      case 'o':
        return along_ ? `${along_} ${gloss}` : gloss;
      default:
        return how.includes('like') ? `as if ${gloss}` : whole(gloss, how);
    }
  })();
  return of ? `${of} ${out}` : out;
}

/** Words that say only how much, with nothing to say it of. */
const ALONE: Record<string, string> = {
  little: 'a little',
  tiny: 'just a little',
  very: 'very much',
  much: 'much',
  more: 'more',
  less: 'less',
  moreandmore: 'more and more',
  always: 'go on like this all the time',
  suddenly: 'suddenly',
  stepwise: 'little by little',
  nottoo: 'not too much',
  notso: 'not so much',
  notvery: 'not very much',
  not: 'not',
  almost: 'almost',
  still: 'still',
  again: 'again',
  aspossible: 'as much as possible',
  fairly: 'fairly',
  too: 'too much',
  moderately: 'at a moderate speed',
  then: 'then',
};

const upper = (text: string) => text[0]!.toUpperCase() + text.slice(1);

// ---- Expressions with a number, and names ----

const numberOf = (word: string | undefined) =>
  word === undefined ? null : /^\d+$/.test(word) ? Number(word) : (ROMAN[word] ?? null);

/** A number among other words. */
const NUMBER: Entry = { kind: 'x', gloss: '', does: '', more: '', language: '' };

/** Verses, variations and the like, which have a number. */
function numbered(key: string): string | null {
  const words = key.split(' ').filter((word) => !['la', 'le', 'the', 'and', '/'].includes(word));
  const [first = '', second] = words;
  const n = numberOf(second) ?? numberOf(first);
  if (n === null || words.length > 5) return null;
  const kinds = new Set(words.filter((word) => numberOf(word) === null));
  const only = (...names: string[]) => kinds.size > 0 && [...kinds].every((k) => names.includes(k));
  if (only('var', 'variation', 'variatio', 'variazione', 'variationi', 'veranderung'))
    return 'a variation: the tune again, but changed';
  if (only('verse', 'verses', 'vers', 'strophe', 'couplet', 'v', 'st', 'strofa', 'verso'))
    return 'a verse, by its number';
  if (only('time', 'volta', 'fois', 'mal', 'x', 'times'))
    return kinds.has('x') || kinds.has('times')
      ? `play it ${n} times`
      : `the ${ORDER[n - 1] ?? `${n}th`} time`;
  if (only('ca', 'mm', 'm', 'circa', 'about') && n > 20) return `about ${n} beats a minute`;
  if (only('pieds', 'p', 'pied', 'fuss', 'piedi', 'ft'))
    return `organ pipes ${n} feet long${n > 8 ? ', which sound lower than written' : n < 8 ? ', which sound higher than written' : ''}`;
  return null;
}

const LETTER = /^\s*[[(]?[A-Z]['’]?[\])]?\s*$/;
/** "Sem:", "Don Giovanni:" */
const NAME = /^\s*[[(]?\p{Lu}[\p{L}.'’ ]{1,24}:\s*[\])]?\s*$/u;
const CHORD = /^\s*[A-G][b#♭♯]?(m|mi|min|maj|dim|aug|sus|add)?\d{0,2}(\/[A-G][b#]?)?\.?\s*$/;

export type Glossary = (words: string) => Plain;

/** Reads the word list. What comes back knows what any words over the notes mean. */
export function readGlossary(text: string): Glossary {
  const books = readBooks(text);
  const names = [...books.keys()];
  /** The books that belong to every language, and the languages in the order in which a doubt is settled. */
  const shared = names.filter((name) => name.startsWith('+'));
  const languages = names.filter((name) => !name.startsWith('+'));

  interface Found {
    entry: Entry;
    length: number;
    isForeign: boolean;
  }

  const look = (key: string, language: string): Omit<Found, 'length'> | null => {
    const own = books.get(language)!.words.get(key);
    if (own) return { entry: own, isForeign: false };
    for (const name of shared) {
      const entry = books.get(name)!.words.get(key);
      if (entry) return { entry, isForeign: false };
    }
    for (const name of languages) {
      const entry = name === language ? undefined : books.get(name)!.words.get(key);
      if (entry && entry.kind !== 'x' && entry.kind !== 'P') return { entry, isForeign: true };
    }
    return null;
  };

  /** The words of some runs, read in one language. The more doubt, the fewer of them it knows. */
  interface Read {
    language: string;
    doubt: number;
    taken: ReturnType<typeof take>[];
  }

  /** The words of one language that a clause is made of, the longest expressions first. */
  const take = (words: readonly string[], language: string) => {
    const found: Found[] = [];
    let unknown = 0;
    const joined = words.length > 1 ? look(words.join(''), language) : null;
    if (joined && !look(words.join(' '), language) && joined.entry.kind !== 'x')
      return { found: [{ ...joined, length: words.length }], unknown: 0, foreign: 0 };
    for (let at = 0; at < words.length;) {
      let hit: Found | null = null;
      for (let length = Math.min(LONGEST, words.length - at); length > 0 && !hit; length--) {
        const known = look(words.slice(at, at + length).join(' '), language);
        // Some words mean what they mean only where nothing stands beside them.
        const isAlone = length === words.length;
        if (known?.entry.kind === 'P' && !isAlone) {
          if (length === 1) hit = { ...known, length, entry: { ...known.entry, kind: 'x' } };
        } else if (known) hit = { ...known, length };
      }
      if (!hit) {
        const [, small, rest] = /^([a-z]{1,4})'(.+)$/.exec(words[at]!) ?? [];
        const known = small && rest ? look(rest, language) : null;
        if (known) hit = { ...known, length: 1 };
      }
      const n = hit ? null : numberOf(words[at]);
      if (n !== null) hit = { entry: { ...NUMBER, gloss: String(n) }, length: 1, isForeign: false };
      if (hit) found.push(hit);
      else unknown += 1;
      at += hit?.length ?? 1;
    }
    return { found, unknown, foreign: found.filter(({ isForeign }) => isForeign).length };
  };

  /** What a run of words between two commas says. */
  const clause = (
    found: readonly Found[],
  ): { means: string; does: string[]; isBut?: boolean } | null => {
    const said: { it: Said; isLike: 'speed' | 'like' | null }[] = [];
    let how: string[] = [];
    let along_: string | null = null;
    let after: string | null = null;
    let of: string | null = null;
    let isLike: 'speed' | 'like' | null = null;
    /** Words that say how much and stand behind what they belong to: "rit. molto". */
    const giveBack = () => {
      const last = said.at(-1);
      if (!last || how.length === 0) return;
      const isBut = after === 'but' && how.every((word) => word.startsWith('not'));
      if (isBut) last.it.how.push('nottoo', 'but');
      else last.it.how.push(...how);
      how = [];
    };
    for (const { entry } of found) {
      const { kind, gloss } = entry;
      if (kind === 'm') how.push(...gloss.split('+'));
      else if (kind === 'w') along_ = gloss;
      else if (kind === 't') isLike = 'speed';
      else if (kind === 'k') isLike = 'like';
      else if (kind === 'j') {
        giveBack();
        // "mässig und zierlich": the first of them stands for itself.
        const alone = said.length === 0 && ALONE[how.join('+')];
        if (alone) {
          const entry: Entry = { kind: 'p', gloss: alone, does: '', more: '', language: '' };
          said.push({ it: { entry, how: [], with: null, of: null, after: null }, isLike: null });
          how = [];
        }
        after = gloss;
      } else if (kind === 'o' && !along_) {
        const last = said.at(-1);
        if (
          last &&
          !last.it.of &&
          after === null &&
          ['a', 'v', 'n', 'c'].includes(last.it.entry.kind)
        ) {
          giveBack();
          last.it.of = gloss;
        } else of = gloss;
      } else if (kind === 'x' && gloss && said.at(-1)?.it.entry.kind === 'i') {
        const { it } = said.at(-1)!;
        it.entry = { ...it.entry, gloss: `${it.entry.gloss}, part ${gloss}` };
      } else if (kind === 'e' && said.at(-1)?.it.entry.kind === 'e' && after === null) {
        const { it } = said.at(-1)!;
        it.entry = { ...it.entry, gloss: `${it.entry.gloss} ${gloss}` };
      } else if (kind !== 'x') {
        const isOf = of !== null && ['a', 'v', 'n', 'c', 'p'].includes(kind);
        said.push({ it: { entry, how, with: along_, of: isOf ? of : null, after }, isLike });
        if (isOf) of = null;
        [how, along_, after, isLike] = [[], null, null, null];
      }
    }
    if (of !== null) {
      const thing: Entry = { kind: 'p', gloss: of, does: '', more: '', language: '' };
      said.push({ it: { entry: thing, how: [], with: null, of: null, after }, isLike: null });
      after = null;
    }
    giveBack();
    const isBut = found.find(({ entry }) => entry.kind !== 'x')?.entry.gloss === 'but';
    if (said.length === 0) {
      const means = [...new Set(how)].map((word) => ALONE[word]).filter(Boolean);
      return means.length > 0 ? { means: means.join(' '), does: [], isBut } : null;
    }
    let means = '';
    const parts = new Set<string>();
    for (const { it, isLike: like } of said) {
      const isLess = it.how.includes('but');
      const plain = isLess
        ? { ...it, how: it.how.filter((h) => h !== 'but' && h !== 'nottoo') }
        : it;
      const part = say(plain, like) + (isLess ? ', but not too much' : '');
      // (Many a page says the same thing in two languages.)
      if (parts.has(part)) continue;
      parts.add(part);
      if (!means) means = part;
      else if (it.entry.kind === 'y') means += ` ${part}`;
      else if (it.after === null) means += `, ${part}`;
      else if (it.after === 'but') means += `, but ${part}`;
      else means += `${means.includes(',') ? ',' : ''} ${it.after} ${part}`;
    }
    const does = said
      .filter(
        ({ it }) => it.with !== 'without' && !it.how.some((h) => ['not', 'without'].includes(h)),
      )
      .map(({ it }) => it.entry.does)
      .filter(Boolean);
    return { means, does, isBut };
  };

  /** What is known of some words without a look at their language. */
  const fixed = (words: string): { means: string; does: string[]; language?: string } | null => {
    for (const [language, { exact }] of books) {
      const entry = exact.get(words.trim());
      if (entry) return { means: entry.gloss, does: entry.does ? [entry.does] : [], language };
    }
    const number = numbered(tidy(words));
    if (number) return { means: number, does: [] };
    if (!LETTER.test(words)) return null;
    return {
      means: 'a letter to find the place by',
      does: ['Players who practise together say “from A” and all begin at the same bar.'],
    };
  };
  /** What words may be that no language knows. */
  const guessed = (words: string): string | null =>
    NAME.test(words)
      ? 'the name of the person in the story who sings here'
      : CHORD.test(words)
        ? 'the name of a chord'
        : null;

  /**
   * Each part in the language that knows most of its words. Where two know as many, the one of the whole
   * decides.
   */
  const inWhich = (runs: readonly string[][], usual: string | null) => {
    let best: Read | null = null;
    for (const language of languages) {
      const taken = runs.map((run) => take(run, language));
      const isPlain =
        language === 'en' && taken.some(({ found }) => found.some(({ entry }) => entry.isFirst));
      const doubt =
        taken.reduce((sum, t) => sum + 100 * t.unknown + t.foreign, 0) -
        (isPlain ? 0.6 : language === usual ? 0.5 : 0);
      if (!best || doubt < best.doubt) best = { language, doubt, taken };
    }
    return best!;
  };

  const read = (words: string): Plain => {
    const parts = words
      .split(/[,;]/)
      .filter((part) => /\p{L}/u.test(tidy(part)) || fixed(part))
      .map((part) => ({
        raw: part,
        fixed: fixed(part),
        runs: tidy(part)
          .split(/[/+&]/)
          .map((run) => run.split(' ').filter(Boolean))
          .filter((run) => run.length > 0),
      }));
    if (parts.length === 0) return { kind: 'english' };
    const open = parts.filter((part) => !part.fixed);
    const usual =
      open.length > 0
        ? inWhich(
            open.flatMap(({ runs }) => runs),
            null,
          ).language
        : null;
    const said: { means: string; does: readonly string[]; isBut?: boolean }[] = [];
    /** The languages they are in. */
    const from = new Set<string>();
    let isEnglish = false;
    for (const { raw, fixed: known, runs } of parts) {
      if (known) {
        said.push(known);
        if (known.language) from.add(known.language);
        continue;
      }
      const { language, taken } = inWhich(runs, usual);
      const all = taken.flatMap(({ found }) => found);
      const hasEnglish = all.some(({ entry }) => entry.kind === 'e');
      if (taken.some(({ unknown }) => unknown > 0)) {
        const guess = guessed(raw);
        if (guess) said.push({ means: guess, does: [] });
        else if (hasEnglish) isEnglish = true;
        else return { kind: 'unknown' };
        continue;
      }
      // Of an English sentence only the words of another language are explained.
      if (hasEnglish && language === 'en') {
        isEnglish = true;
        continue;
      }
      for (const { entry } of all)
        if (entry.language && !entry.language.startsWith('+')) from.add(entry.language);
      for (const { found } of taken) {
        const one = clause(found);
        if (one && said.every(({ means }) => means !== one.means)) said.push(one);
      }
    }
    if (said.length === 0) return { kind: isEnglish ? 'english' : 'unknown' };
    const [first, ...more] = said;
    return {
      kind: 'plain',
      // ("Andante très expressif" is neither Italian nor French.)
      language: from.size === 1 ? [...from][0]! : null,
      means: upper(
        first!.means + more.map(({ means, isBut }) => `, ${isBut ? 'but ' : ''}${means}`).join(''),
      ),
      does: [...new Set(said.flatMap(({ does }) => does))],
    };
  };

  /** (The same few words come again and again.) */
  const before = new Map<string, Plain>();
  return (words) => {
    const plain = before.get(words) ?? read(words);
    before.set(words, plain);
    return plain;
  };
}
