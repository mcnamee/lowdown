import type { BoxId, Curriculum, ExerciseId } from '../data/types.ts';
import { boxIdOf, getBox, getExercise } from '../music/neck.ts';
import type { BoxProgress, ExerciseProgress, FinishedGo, Progress, Result } from './types.ts';

export const isPlayed = (p: Progress, box: BoxId): boolean => (p.boxes[box]?.lastGo ?? 0) > 0;

export const cleanDays = (p: Progress, box: BoxId, exercise: ExerciseId): number =>
  p.boxes[box]?.exercises[exercise]?.cleanDays.length ?? 0;

export const isPassed = (c: Curriculum, p: Progress, box: BoxId, exercise: ExerciseId): boolean =>
  cleanDays(p, box, exercise) >= c.cleanDaysToPass;

export const passedCount = (c: Curriculum, p: Progress, box: BoxId): number =>
  c.exercises.filter((e) => isPassed(c, p, box, e.id)).length;

export type BoxStatus = 'notStarted' | 'workingOn' | 'mastered';

export function boxStatus(c: Curriculum, p: Progress, box: BoxId): BoxStatus {
  if (passedCount(c, p, box) === c.exercises.length) return 'mastered';
  return isPlayed(p, box) ? 'workingOn' : 'notStarted';
}

export const isMastered = (c: Curriculum, p: Progress, box: BoxId): boolean => boxStatus(c, p, box) === 'mastered';

/** The first box played in each shape, except the shape the player already knows. */
export function isNewShape(c: Curriculum, p: Progress, id: BoxId): boolean {
  const { shape } = getBox(c, id);
  const knownShape = c.shapes[0]!.id;
  return shape !== knownShape && !c.boxes.some((b) => b.shape === shape && isPlayed(p, boxIdOf(b)));
}

/** Whether the next go in this box starts with the shape showing. */
export const isShowing = (c: Curriculum, p: Progress, id: BoxId): boolean =>
  p.boxes[id]?.showing ?? (getBox(c, id).openStringBox === true || isNewShape(c, p, id));

/** Whether the shape is up at the start of a go. */
export interface ShapeChoice {
  visible: boolean;
  /**
   * Set for the first ever go of an exercise, which shows the shape whatever the box's own setting.
   * This is that setting, so showing the shape can leave it alone.
   */
  firstGo: { showing: boolean } | null;
}

/** For the next go of an exercise. */
export function shapeFor(c: Curriculum, p: Progress, id: BoxId, exercise: ExerciseId): ShapeChoice {
  const showing = isShowing(c, p, id);
  return p.explained.includes(exercise) ? { visible: showing, firstGo: null } : { visible: true, firstGo: { showing } };
}

/** For Start again. A first go stays one, with the shape as the player left it. */
export const shapeAgain = (c: Curriculum, p: Progress, id: BoxId, { visible, firstGo }: ShapeChoice): ShapeChoice =>
  firstGo ? { visible, firstGo } : { visible: isShowing(c, p, id), firstGo };

/** What to save for the box when the player hides or shows the shape before a go. */
export const settingFor = ({ visible, firstGo }: ShapeChoice): boolean =>
  // Bringing it back on a first go is for that go, so the box gets its own setting back.
  visible && firstGo ? firstGo.showing : visible;

export function nextTempo(c: Curriculum, p: Progress, id: BoxId, exerciseId: ExerciseId): number {
  const saved = p.boxes[id]?.exercises[exerciseId];
  if (saved) return saved.nextTempo;
  const exercise = getExercise(c, exerciseId);
  const box = getBox(c, id);
  const headStart =
    !box.openStringBox && c.boxes.some((b) => b.shape === box.shape && isPassed(c, p, boxIdOf(b), exerciseId));
  return headStart ? exercise.targetTempo - c.tempo.headStartBelowTarget : exercise.startTempo;
}

/** The song pattern for the next In a song go. */
export function nextPattern(c: Curriculum, p: Progress, id: BoxId): string {
  const saved = p.boxes[id]?.pattern;
  return (c.patterns.find((pattern) => pattern.id === saved) ?? c.patterns[0]!).id;
}

const savedBox = (c: Curriculum, p: Progress, id: BoxId): BoxProgress =>
  p.boxes[id] ?? { showing: isShowing(c, p, id), lastGo: 0, pattern: nextPattern(c, p, id), exercises: {} };

export const setShowing = (c: Curriculum, p: Progress, id: BoxId, showing: boolean): Progress => ({
  ...p,
  boxes: { ...p.boxes, [id]: { ...savedBox(c, p, id), showing } },
});

/** Records that How this works has done its job for an exercise. It never opens by itself for that one again. */
export const explain = (p: Progress, ...exercises: ExerciseId[]): Progress => ({
  ...p,
  explained: [...new Set([...p.explained, ...exercises])],
});

/** A Clean go that can count towards mastered. */
export const counts = (c: Curriculum, go: FinishedGo): boolean =>
  go.result === 'clean' && !go.shapeShown && go.tempo >= getExercise(c, go.exercise).targetTempo;

function afterGo(c: Curriculum, before: ExerciseProgress | undefined, go: FinishedGo): ExerciseProgress {
  const { min, step } = c.tempo;
  const { targetTempo } = getExercise(c, go.exercise);
  const was = before ?? { nextTempo: go.tempo, nearlies: 0, cleanDays: [], bestClean: null };
  const slower = Math.max(min, go.tempo - step);

  if (go.result === 'notYet') return { ...was, nextTempo: slower, nearlies: 0 };
  if (go.result === 'nearly')
    return was.nearlies > 0
      ? { ...was, nextTempo: slower, nearlies: 0 }
      : { ...was, nextTempo: go.tempo, nearlies: 1 };

  if (go.shapeShown) return { ...was, nextTempo: go.tempo, nearlies: 0 };
  const newCleanDay = counts(c, go) && was.cleanDays.length < c.cleanDaysToPass && !was.cleanDays.includes(go.date);
  return {
    nextTempo: go.tempo < targetTempo ? Math.min(go.tempo + step, targetTempo) : go.tempo,
    nearlies: 0,
    cleanDays: newCleanDay ? [...was.cleanDays, go.date] : was.cleanDays,
    bestClean: Math.max(was.bestClean ?? 0, go.tempo),
  };
}

function patternAfter(c: Curriculum, pattern: string): string {
  const index = c.patterns.findIndex((p) => p.id === pattern);
  return c.patterns[(index + 1) % c.patterns.length]!.id;
}

/** Records a result. Returns new progress and leaves the old one untouched. */
export function applyResult(c: Curriculum, p: Progress, go: FinishedGo): Progress {
  const box = savedBox(c, p, go.box);
  const clean = go.result === 'clean';
  const goCount = p.goCount + 1;
  const pattern = nextPattern(c, p, go.box);
  const practice = p.practice?.box === go.box ? p.practice : { date: go.date, box: go.box, goes: [], done: false };
  return {
    explained: p.explained,
    goCount,
    practiceDays: p.practiceDays + (p.lastPractised === go.date ? 0 : 1),
    lastPractised: go.date,
    boxes: {
      ...p.boxes,
      [go.box]: {
        showing: clean ? false : box.showing,
        lastGo: goCount,
        pattern: clean && go.exercise === 'inASong' ? patternAfter(c, pattern) : pattern,
        exercises: { ...box.exercises, [go.exercise]: afterGo(c, box.exercises[go.exercise], go) },
      },
    },
    practice: {
      ...practice,
      goes: [...practice.goes, { exercise: go.exercise, result: go.result, countedClean: counts(c, go) }],
    },
    last: {
      go,
      before: {
        practiceDays: p.practiceDays,
        lastPractised: p.lastPractised,
        practice: p.practice,
        box: p.boxes[go.box] ?? null,
      },
    },
  };
}

/** Takes the last result back, as if it was never given. */
export function undoResult(p: Progress): Progress {
  if (!p.last) throw new Error('There is no result to take back');
  const { go, before } = p.last;
  const { box, ...rest } = before;
  const boxes = { ...p.boxes };
  if (box) boxes[go.box] = box;
  else delete boxes[go.box];
  return { ...rest, explained: p.explained, goCount: p.goCount - 1, boxes, last: null };
}

/** Replaces the last result. It never adds a second one. */
export function changeResult(c: Curriculum, p: Progress, result: Result): Progress {
  const before = undoResult(p);
  return applyResult(c, before, { ...p.last!.go, result });
}
