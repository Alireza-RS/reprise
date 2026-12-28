// The words over some notes as a list to read beside them: each meaning once,
// with all the words that have it, in the order in which they are come to.

import { tidy, type Glossary } from './plain';

export interface Row {
  /** The words as they are printed, each of them once. */
  words: string[];
  means: string;
  /** What the player does, in whole sentences. */
  does: readonly string[];
  /** The language they are in, by its short name ("it"), where all of them are in one. */
  language: string | null;
}

export interface Rows {
  rows: Row[];
  /** For each of the texts the places of the rows that speak of it. */
  of: number[][];
  /** The words that nobody has written a meaning for. */
  unknown: string[];
}

/** What begins like this belongs to the words before it: "Allegro, ma non troppo". */
const GOES_ON = /^(ma|e|ed|et|mais|aber|doch|jedoch|und|but|and)\b/i;

/** Several remarks may stand over one note, with commas between them. */
export function remarksIn(text: string): string[] {
  const remarks: string[] = [];
  for (const part of text.split(', ').map((one) => one.trim())) {
    if (remarks.length > 0 && GOES_ON.test(part)) remarks.push(`${remarks.pop()!}, ${part}`);
    else if (part) remarks.push(part);
  }
  // (The letters by which players find their place say the least.)
  const isLetter = (remark: string) => /^\W*[A-Z]\W*$/.test(remark);
  return [...remarks.filter((one) => !isLetter(one)), ...remarks.filter(isLetter)].map((one) =>
    one.replace(/[,;:]+$/, ''),
  );
}

/** Whether it is worth saying that nobody knows some words. Half a word, or one that a file has spoilt, says nothing. */
const isWord = (remark: string) => /\p{L}{4}/u.test(remark) && !remark.includes('\ufffd');

export function rowsOf(texts: readonly string[], glossary: Glossary): Rows {
  const rows: Row[] = [];
  /** By what they mean. */
  const known = new Map<string, number>();
  /** The words that a row has already, however they are spelt. */
  const listed = new Set<string>();
  const unknown = new Map<string, string>();
  const of = texts.map((text) => {
    const its: number[] = [];
    for (const remark of remarksIn(text)) {
      const plain = glossary(remark);
      if (plain.kind === 'unknown' && isWord(remark)) unknown.set(tidy(remark), remark);
      if (plain.kind !== 'plain') continue;
      const { means, does, language } = plain;
      let row = known.get(means);
      if (row === undefined) {
        row = rows.push({ words: [], means, does, language }) - 1;
        known.set(means, row);
      }
      if (rows[row]!.language !== language) rows[row]!.language = null;
      const key = `${row} ${tidy(remark)}`;
      if (!listed.has(key)) rows[row]!.words.push(remark);
      listed.add(key);
      if (!its.includes(row)) its.push(row);
    }
    return its;
  });
  return { rows, of, unknown: [...unknown.values()] };
}
