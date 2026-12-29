import type { BoxId, Curriculum, ExerciseId } from '../data/types.ts';
import { boxStatus, isPassed, type BoxStatus } from './rules.ts';
import type { LocalDate, Practice, Progress } from './types.ts';

export const boxesWith = (c: Curriculum, p: Progress, status: BoxStatus): BoxId[] =>
  c.practiceOrder.filter((box) => boxStatus(c, p, box) === status);

/** Chooses the box for a day, by the rules in section 6 of the curriculum. */
export function pickBox(c: Curriculum, p: Progress, date: LocalDate): BoxId {
  const longestAgo = (boxes: BoxId[]) =>
    [...boxes].sort((a, b) => (p.boxes[a]?.lastGo ?? 0) - (p.boxes[b]?.lastGo ?? 0))[0];

  const mastered = longestAgo(boxesWith(c, p, 'mastered'));
  const practiceDay = p.lastPractised === date ? p.practiceDays : p.practiceDays + 1;
  const justPlayed = mastered !== undefined && p.boxes[mastered]?.lastGo === p.goCount;
  if (mastered && !justPlayed && practiceDay % c.returnVisitEvery === 0) return mastered;

  const workingOn = boxesWith(c, p, 'workingOn');
  const next = boxesWith(c, p, 'notStarted')[0];
  if (next && workingOn.length < c.boxesAtOnce) return next;
  return longestAgo(workingOn) ?? mastered ?? c.practiceOrder[0]!;
}

/** Today's practice: the one already going, or a new one with the box the app picks. */
export const todaysPractice = (c: Curriculum, p: Progress, date: LocalDate): Practice =>
  p.practice?.date === date ? p.practice : { date, box: pickBox(c, p, date), goes: [], done: false };

/** Makes a box today's box. Choosing the one already picked changes nothing. */
export function chooseBox(c: Curriculum, p: Progress, date: LocalDate, box: BoxId): Progress {
  const today = todaysPractice(c, p, date);
  return { ...p, practice: today.box === box ? today : { date, box, goes: [], done: false } };
}

/** For the Start button. Carries on a part-done practice, or begins again if today's is finished. */
export function startPractice(c: Curriculum, p: Progress, date: LocalDate): Progress {
  const today = todaysPractice(c, p, date);
  const finished = nextExercise(c, p, today) === null;
  return { ...p, practice: { ...today, goes: finished ? [] : today.goes, done: false } };
}

/** What the Start button would play. */
export function comingUp(c: Curriculum, p: Progress, date: LocalDate): { box: BoxId; exercise: ExerciseId } {
  const started = startPractice(c, p, date);
  return { box: started.practice!.box, exercise: nextExercise(c, started, started.practice!)! };
}

export const endPractice = (p: Progress): Progress =>
  p.practice ? { ...p, practice: { ...p.practice, done: true } } : p;

/** Whether today's practice is over, by finishing it or by tapping Done for today. */
export const isDone = (c: Curriculum, p: Progress, practice: Practice): boolean =>
  practice.goes.length > 0 && (practice.done || nextExercise(c, p, practice) === null);

/** The exercise for the next go, or null when the practice is finished. */
export function nextExercise(c: Curriculum, p: Progress, practice: Practice): ExerciseId | null {
  const lastPlayed = practice.goes.at(-1)?.exercise;
  const from = Math.max(0, c.exercises.findIndex((e) => e.id === lastPlayed));
  for (const exercise of c.exercises.slice(from)) {
    const goes = practice.goes.filter((go) => go.exercise === exercise.id);
    const enough =
      goes.length >= exercise.maxGoes ||
      goes.some((go) => go.countedClean) ||
      (goes.length > 0 && isPassed(c, p, practice.box, exercise.id));
    if (!enough) return exercise.id;
  }
  return null;
}
