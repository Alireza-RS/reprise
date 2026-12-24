// What the learner says about a song: a gut verdict fifteen seconds in, a
// verdict at the end, and what their ear caught in between. The app only
// collects these and hands them back; it makes no prediction of its own here.

import type { Mode } from '../music/scales';
import type { Sound } from './sound';
import { homeName, keyLabel } from './tonic';

export type Gut = 'like' | 'not';
export type Final = 'liked' | 'not_liked';

/** Seconds into a song at which the gut verdict is asked for. */
export const GUT_SECONDS = 15;

export const INSTRUMENTS = [
  'strings',
  'brass',
  'woodwind',
  'piano',
  'guitar',
  'organ or synth',
  'drums',
  'choir',
  'solo voice',
] as const;

export interface Listening {
  /** When the song was started, in milliseconds since 1970. */
  at: number;
  gut: Gut | null;
  /** 1 (a coin toss) to 5 (certain). */
  sureness: number | null;
  /** Seconds into the song at which the gut verdict was given. */
  gutAtSeconds: number | null;
  final: Final | null;
  finalAtSeconds: number | null;
  tempo: { bpm: number; gaps: number; wobbleMs: number } | null;
  tonic: { pc: number; cents: number; hz: number; by: 'hum' | 'key' } | null;
  mode: Mode | 'unsure' | null;
  instruments: string[];
  voiceAtSeconds: number | null;
  /** What a streaming service shows for the track, typed in for comparison. */
  service: { bpm: number | null; key: string } | null;
  note: string;
  /** What the app itself heard, where it was allowed to listen along. */
  heard?: Heard;
}

export interface Heard {
  /** Through the microphone, or straight out of a sound file. A room changes a sound, so the two are never compared. */
  by: 'mic' | 'file';
  /** The first fifteen seconds. */
  opening: Sound | null;
  /** All of it, from beginning to end. */
  whole: Sound | null;
}

export interface TrackVerdicts {
  key: string;
  title: string;
  artist: string;
  /** Where the track is listed: the record box from the private file, or typed in. */
  source: 'vinyl' | 'other';
  record?: number;
  side?: string;
  track?: number;
  /** The record a song that was typed in is on, where its name was typed in as well. */
  album?: string;
  listenings: Listening[];
}

export function emptyListening(at: number): Listening {
  return {
    at,
    gut: null,
    sureness: null,
    gutAtSeconds: null,
    final: null,
    finalAtSeconds: null,
    tempo: null,
    tonic: null,
    mode: null,
    instruments: [],
    voiceAtSeconds: null,
    service: null,
    note: '',
  };
}

/** The listening that counts as the verdict: the first one with both answers. A second hearing is no longer a first impression. */
export function verdictOf(track: TrackVerdicts): Listening | null {
  return track.listenings.find((l) => l.gut !== null && l.final !== null) ?? null;
}

export interface VerdictSummary {
  judged: number;
  liked: number;
  /** Songs where the fifteen-second verdict agreed with the final one. */
  gutMatched: number;
  /** The same, split by how sure the gut verdict was. */
  sure: { matched: number; of: number };
  unsure: { matched: number; of: number };
}

export function summarise(tracks: readonly TrackVerdicts[]): VerdictSummary {
  const out: VerdictSummary = {
    judged: 0,
    liked: 0,
    gutMatched: 0,
    sure: { matched: 0, of: 0 },
    unsure: { matched: 0, of: 0 },
  };
  for (const track of tracks) {
    const v = verdictOf(track);
    if (!v) continue;
    out.judged += 1;
    if (v.final === 'liked') out.liked += 1;
    const matched = (v.gut === 'like') === (v.final === 'liked');
    if (matched) out.gutMatched += 1;
    const bucket = (v.sureness ?? 0) >= 4 ? out.sure : out.unsure;
    bucket.of += 1;
    if (matched) bucket.matched += 1;
  }
  return out;
}

function cell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export const CSV_COLUMNS = [
  'key',
  'record',
  'side',
  'track',
  'title',
  'artist',
  'listening',
  'started_at',
  'gut_verdict',
  'sureness',
  'gut_at_seconds',
  'final_verdict',
  'final_at_seconds',
  'tapped_bpm',
  'tap_wobble_ms',
  'resting_note',
  'resting_cents',
  'resting_note_from',
  'colour_by_ear',
  'instruments',
  'voice_enters_seconds',
  'service_bpm',
  'service_key',
  'note',
  'app_heard_by',
  'app_seconds',
  'app_bpm',
  'app_beat_plainness',
  'app_starts_per_second',
  'app_between_beats',
  'app_brightness_hz',
  'app_loudness_swing_db',
  'app_key',
  'app_key_ahead',
  'app_opening_bpm',
  'app_opening_starts_per_second',
  'app_opening_brightness_hz',
  'app_opening_loudness_swing_db',
  'app_opening_key',
] as const;

/** Every listening as one line of a spreadsheet file, first listenings first. */
export function verdictsCsv(tracks: readonly TrackVerdicts[]): string {
  const lines = [CSV_COLUMNS.join(',')];
  const keyOf = (sound: Sound | null | undefined) =>
    sound?.key ? keyLabel(sound.key.pc, sound.key.mode) : '';
  const round = (x: number | null | undefined, places = 1) =>
    x === null || x === undefined ? '' : Number(x.toFixed(places));
  for (const t of [...tracks].sort((a, b) => a.key.localeCompare(b.key, 'en', { numeric: true }))) {
    t.listenings.forEach((l, i) => {
      lines.push(
        [
          t.key,
          t.record ?? '',
          t.side ?? '',
          t.track ?? '',
          t.title,
          t.artist,
          i + 1,
          new Date(l.at).toISOString(),
          l.gut ?? '',
          l.sureness ?? '',
          round(l.gutAtSeconds),
          l.final ?? '',
          round(l.finalAtSeconds),
          round(l.tempo?.bpm),
          round(l.tempo?.wobbleMs, 0),
          l.tonic ? homeName(l.tonic.pc, l.mode === 'minor' ? 'minor' : 'major') : '',
          round(l.tonic?.cents, 0),
          l.tonic?.by ?? '',
          l.mode ?? '',
          l.instruments.join('; '),
          round(l.voiceAtSeconds),
          l.service?.bpm ?? '',
          l.service?.key ?? '',
          l.note,
          l.heard?.by ?? '',
          round(l.heard?.whole?.seconds, 0),
          round(l.heard?.whole?.tempo?.bpm),
          round(l.heard?.whole?.tempo?.plain, 2),
          round(l.heard?.whole?.starts, 2),
          round(l.heard?.whole?.between, 2),
          round(l.heard?.whole?.brightness, 0),
          round(l.heard?.whole?.range),
          keyOf(l.heard?.whole),
          round(l.heard?.whole?.key?.ahead, 2),
          round(l.heard?.opening?.tempo?.bpm),
          round(l.heard?.opening?.starts, 2),
          round(l.heard?.opening?.brightness, 0),
          round(l.heard?.opening?.range),
          keyOf(l.heard?.opening),
        ]
          .map(cell)
          .join(','),
      );
    });
  }
  return `${lines.join('\r\n')}\r\n`;
}
