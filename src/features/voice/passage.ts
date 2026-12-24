// A part of a song as somebody sings it: the notes that are asked for, the key
// they are in, and what a try comes to. Nothing here listens or draws.

import { plural } from '../../app/format';
import type { DrillResult } from '../../drills/types';
import { namesIn, noteName } from '../../engine/music/notes';
import { keyNameForSignature } from '../../engine/music/scales';
import type { Score } from '../../engine/score/score';
import { keyWith } from '../../engine/score/sheet';
import { mover, signatureMoved } from '../../engine/score/transpose';
import { gradeRun } from '../../engine/session/grade';
import { atTarget } from '../../engine/time/tempo';
import type { Timeline } from '../../engine/time/timeline';
import { SKILL_BENEATH, type SungFinding } from '../../engine/voice/findings';
import type { Fitted } from '../../engine/voice/fit';
import type { Sung, SungNote, SungTarget } from '../../engine/voice/sung';
import type { Bar } from './Graph';
import { offWords } from './words';

/** The notes of a passage, moved by so many semitones, each with the syllable that is sung on it. */
export function askedIn(score: Score, timeline: Timeline, shift: number): Bar[] {
  const written = new Map(score.melody.map((n) => [n.startChar, n]));
  const moved = mover(keyWith(score.signature, score.key.mode), shift);
  return timeline.onsets.map((onset) => {
    const { lyric, lyricContinues, spelled } = written.get(onset.startChar)!;
    return {
      ms: onset.ms,
      lengthMs: onset.beats * timeline.beatMs,
      midi: onset.midi! + shift,
      name: noteName(moved(spelled)),
      ...(lyric ? { word: lyric + (lyricContinues ? '-' : '') } : {}),
    };
  });
}

/** Which key a tune is in when it is moved so far, where that is, and whether it lies in the voice. */
export function whereWords(score: Score, { shift, low, high, below, above }: Fitted): string {
  const { mode } = score.key;
  const signature = signatureMoved(score.signature, shift);
  const nameOf = namesIn(signature);
  const key = `${keyNameForSignature(signature, mode)} ${mode}`;
  const moved =
    shift === 0
      ? 'where it is written'
      : shift % 12 === 0
        ? `its own key, ${Math.abs(shift) === 12 ? 'an octave' : `${Math.abs(shift) / 12} octaves`} ${shift < 0 ? 'lower' : 'higher'}`
        : `${plural(Math.abs(shift), 'semitone')} ${shift < 0 ? 'lower' : 'higher'} than written`;
  const over = `Its top note is ${plural(above, 'semitone')} above your easy range`;
  const under = `its lowest note is ${plural(below, 'semitone')} below`;
  const reach =
    above > 0 && below > 0
      ? `${over}, and ${under} it.`
      : above > 0
        ? `${over}.`
        : below > 0
          ? `I${under.slice(1)} your easy range.`
          : 'All of it lies in your easy range.';
  return `In ${key}, ${moved}: ${nameOf(low)} to ${nameOf(high)}. ${reach}`;
}

/** What a marked note says when it is pointed at. */
export function noteWords({ midi, name = noteName(midi) }: SungTarget, note: SungNote): string {
  if (note.off === null) return `${name}: not heard`;
  const more =
    note.sag !== null && Math.abs(note.sag) >= 30
      ? `, ${note.sag < 0 ? 'sinking' : 'rising'} towards its end`
      : '';
  return `${name}: ${offWords(note.off)}${more}`;
}

export interface Tried {
  sung: Sung;
  findings: readonly SungFinding[];
  bars: readonly Bar[];
  /** The speed it was sung at, and the one the tune is marked at. */
  bpm: number;
  target: number;
  /** Whether a skill has been met before. What has not been is not marked by the way. */
  isMet: (skill: string) => boolean;
}

/** What a sung passage comes to in the record. */
export function resultOf(tried: Tried): Omit<DrillResult, 'ms'> {
  const { sung, findings, bars, bpm, target, isMet } = tried;
  const { correct, grade } = gradeRun(sung.total - sung.right, sung.total);
  // Below the marked speed, or in another key than was given, it is a step on the way and not the finished thing.
  const isFinished = atTarget(bpm, target) && sung.moved === 0;
  const wrong = sung.notes.findIndex((n) => n.outcome === 'low' || n.outcome === 'high');
  const beneath = new Set(
    findings
      .map((f) => SKILL_BENEATH[f.kind])
      .filter((skill): skill is string => !!skill && isMet(skill)),
  );
  return {
    correct,
    grade: grade === 3 && !isFinished ? 2 : grade,
    source: 'mic',
    wrong: sung.total - sung.right,
    total: sung.total,
    level: bpm,
    seen: findings.map((finding) => finding.kind),
    ...(sung.overall === null ? {} : { cents: Math.round(sung.overall) }),
    ...(wrong >= 0
      ? {
          expected: bars[wrong]!.name ?? noteName(bars[wrong]!.midi),
          got: noteName(Math.round(sung.notes[wrong]!.midi!)),
        }
      : {}),
    ...(beneath.size > 0 ? { also: [...beneath].map((skill) => ({ skill, correct: false })) } : {}),
  };
}
