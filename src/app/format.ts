import { daysBetween, learnerDay } from '../engine/schedule/scheduler';
import { hostSaveText } from './host';

/** "today", "tomorrow", "on Monday", "on 3 January": when something falls, from the learner's point of view. */
export function whenPhrase(target: Date, now: Date): string {
  const days = daysBetween(learnerDay(now), learnerDay(target));
  if (days <= 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days < 7) return `on ${target.toLocaleDateString(undefined, { weekday: 'long' })}`;
  return `on ${target.toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}`;
}

/** A day by its date: "3 January". */
export function dayPhrase(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
}

/** A time of day, as it is written where the learner lives: "14:05". */
export function timePhrase(ms: number): string {
  return new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

export function minutesPhrase(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  return `${minutes} minute${minutes === 1 ? '' : 's'}`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** How fast a piece goes, in beats a minute: with which speed it begins, and which one it keeps for the longest time. */
export function speedPhrase(first: number, main: number): string {
  const [begins, goes] = [Math.round(first), Math.round(main)];
  return Math.abs(main / first - 1) < 0.08
    ? `${begins} beats a minute`
    : `${begins} beats a minute at the beginning and ${goes} for most of it`;
}

/** "one", "one and two", "one, two and three". */
export function listed(names: readonly string[]): string {
  const last = names.at(-1) ?? '';
  return names.length < 2 ? last : `${names.slice(0, -1).join(', ')} and ${last}`;
}

/**
 * Gives the learner a text file. Resolves to the place it was put in, or to
 * '' where the browser saved it as a download.
 */
export async function saveTextFile(
  name: string,
  text: string,
  type = 'application/json',
): Promise<string> {
  const toHost = hostSaveText();
  if (toHost) return toHost(name, text);
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  return '';
}

/** Reads a file the learner picked, as text. */
export function readFileText(file: File): Promise<string> {
  return file.text();
}

/** Seconds as minutes and seconds: 75 becomes "1:15". */
export function clockText(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
