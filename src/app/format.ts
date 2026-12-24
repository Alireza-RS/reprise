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

export function minutesPhrase(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  return `${minutes} minute${minutes === 1 ? '' : 's'}`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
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
