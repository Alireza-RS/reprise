import { daysBetween, learnerDay } from '../engine/schedule/scheduler';

/** "today", "tomorrow", "on Monday", "on 3 January": when something falls, from the learner's point of view. */
export function whenPhrase(target: Date, now: Date): string {
  const days = daysBetween(learnerDay(now), learnerDay(target));
  if (days <= 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days < 7) return `on ${target.toLocaleDateString(undefined, { weekday: 'long' })}`;
  return `on ${target.toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}`;
}

export function minutesPhrase(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  return `${minutes} minute${minutes === 1 ? '' : 's'}`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Saves text as a file from the browser. */
export function downloadText(name: string, text: string, type = 'application/json'): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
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
