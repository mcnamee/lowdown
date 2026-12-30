import { curriculum as c } from '../data/curriculum.ts';
import type { ExerciseId, KeyId, ShapeId } from '../data/types.ts';
import { boxOf } from '../music/neck.ts';
import { boxFor, nextGo, startPractice, type NextGo } from './practice.ts';
import { applyResult, explain } from './rules.ts';
import { addDays, noProgress, type FinishedGo, type LocalDate, type Progress, type Result } from './types.ts';

/** For tests: plays goes and whole practices the way the app does. */

export const DAY = '2026-03-02';
export const day = (n: number): LocalDate => addDays(DAY, n);

export const target = (id: ExerciseId): number => c.exercises.find((e) => e.id === id)!.targetTempo;

/** A player who has seen every How this works. */
export const settled = (): Progress => explain(noProgress(), 'anyStart', 'anyOrder', 'inASong', 'sitsOnTheSix');

/** One go, in the practice of its date. Clean, at target and hidden, unless `more` says otherwise. */
export function goIn(p: Progress, shape: ShapeId, key: KeyId, exercise: ExerciseId, date: LocalDate, more: Partial<FinishedGo> = {}): Progress {
  const ready = startPractice(c, p, date);
  const go = { box: boxOf(shape, key), exercise, tempo: target(exercise), shapeShown: false, result: 'clean' as const, date };
  return applyResult(c, ready, ready.practice!, { ...go, ...more });
}

export type Answer = Partial<FinishedGo> | Result;
type Decide = (next: NextGo & { key: KeyId; index: number }) => Answer;

/** Plays the next go the app offers. */
export function playNext(p: Progress, date: LocalDate, decide: Decide): Progress {
  const ready = startPractice(c, p, date);
  const next = nextGo(c, ready, ready.practice!)!;
  const box = boxFor(c, ready, ready.practice!, next.shape);
  const key = box.split(':')[1]!;
  const answer = decide({ ...next, key, index: ready.practice!.goes.length });
  const more = typeof answer === 'string' ? { result: answer } : answer;
  const go = { box, exercise: next.exercise, tempo: target(next.exercise), shapeShown: false, result: 'clean' as const, date };
  return applyResult(c, ready, ready.practice!, { ...go, ...more });
}

/** Plays a whole practice. Gives back what was offered, as "major anyStart G". */
export function playDay(p: Progress, date: LocalDate, decide: Decide): [Progress, string[]] {
  const offered: string[] = [];
  let now = p;
  do {
    now = playNext(now, date, (next) => {
      offered.push(`${next.shape} ${next.exercise} ${next.key}`);
      return decide(next);
    });
  } while (nextGo(c, now, now.practice!));
  return [now, offered];
}

/** Masters a shape on three dates of its own, without touching the practice days or today. */
export function withMastered(p: Progress, ...shapes: ShapeId[]): Progress {
  let now = p;
  for (const shape of shapes)
    (['A', 'Bb', 'B'] as const).forEach((key, i) => {
      for (const { id } of c.exercises) now = goIn(now, shape, key, id, addDays('2025-01-01', i));
    });
  const { practiceDays, lastPractised, practice, run, filledKeys } = p;
  return { ...now, practiceDays, lastPractised, practice, run, filledKeys, last: null };
}
