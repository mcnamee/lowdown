import type { BoxId, Curriculum, ExerciseId, KeyId, ShapeId } from '../data/types.ts';
import { getBox, getExercise, shapeWithId } from '../music/neck.ts';
import type { CleanKey, ExerciseProgress, FinishedGo, Practice, Progress, Result, Run, ShapeProgress, Topic } from './types.ts';

/** Which go played this shape last, in any key. 0 if it never has been. */
export const lastGoOf = (p: Progress, shape: ShapeId): number => Math.max(0, ...Object.values(p.shapes[shape]?.keys ?? {}));

export const isPlayed = (p: Progress, shape: ShapeId): boolean => lastGoOf(p, shape) > 0;

/** Whether the shape has been played in this key. */
export const isPlayedIn = (p: Progress, shape: ShapeId, key: KeyId): boolean => (p.shapes[shape]?.keys[key] ?? 0) > 0;

export const cleanKeys = (p: Progress, shape: ShapeId, exercise: ExerciseId): readonly CleanKey[] =>
  p.shapes[shape]?.exercises[exercise]?.cleanKeys ?? [];

/** All the clean keys the exercise needs in this shape. */
export const isFinished = (c: Curriculum, p: Progress, shape: ShapeId, exercise: ExerciseId): boolean =>
  p.shapes[shape]?.masteredBefore === true || cleanKeys(p, shape, exercise).length >= c.cleanKeysToFinish;

export const finishedCount = (c: Curriculum, p: Progress, shape: ShapeId): number =>
  c.exercises.filter((e) => isFinished(c, p, shape, e.id)).length;

export const isMastered = (c: Curriculum, p: Progress, shape: ShapeId): boolean =>
  finishedCount(c, p, shape) === c.exercises.length;

/** Clean keys collected, out of nine. */
export const marksDone = (c: Curriculum, p: Progress, shape: ShapeId): number =>
  c.exercises.reduce((sum, e) => sum + cleanKeys(p, shape, e.id).length, 0);

/** The shape's own setting. The main shape starts hidden, as the player knows it. The rest start showing. */
export const isShowing = (c: Curriculum, p: Progress, shape: ShapeId): boolean =>
  p.shapes[shape]?.showing ?? shape !== c.mainShape;

/** The first time a shape is played in a key with open strings, where the fingers change. */
export function hasNewFingers(c: Curriculum, p: Progress, id: BoxId): boolean {
  const { shape, key, openStringBox } = getBox(c, id);
  return openStringBox === true && !isPlayedIn(p, shape, key);
}

/** Whether the shape is up at the start of a go. */
export interface ShapeChoice {
  visible: boolean;
  /**
   * Set when this go shows the shape whatever its own setting: the first ever go of an exercise, and
   * the first in a key with open strings. This is that setting, so showing the shape can leave it alone.
   */
  justThisGo: { showing: boolean } | null;
}

/** For the next go of an exercise. */
export function shapeFor(c: Curriculum, p: Progress, id: BoxId, exercise: ExerciseId): ShapeChoice {
  const showing = isShowing(c, p, getBox(c, id).shape);
  return !p.explained.includes(exercise) || hasNewFingers(c, p, id)
    ? { visible: true, justThisGo: { showing } }
    : { visible: showing, justThisGo: null };
}

/** For Start again. A go that shows the shape once stays one, with the shape as the player left it. */
export const shapeAgain = (c: Curriculum, p: Progress, id: BoxId, { visible, justThisGo }: ShapeChoice): ShapeChoice =>
  justThisGo ? { visible, justThisGo } : { visible: isShowing(c, p, getBox(c, id).shape), justThisGo };

/** What to save for the shape when the player hides or shows it before a go. */
export const settingFor = ({ visible, justThisGo }: ShapeChoice): boolean =>
  // Bringing it back on one of those goes is for that go, so the shape gets its own setting back.
  visible && justThisGo ? justThisGo.showing : visible;

export const nextTempo = (c: Curriculum, p: Progress, shape: ShapeId, exercise: ExerciseId): number =>
  p.shapes[shape]?.exercises[exercise]?.nextTempo ?? getExercise(c, exercise).startTempo;

/** The song pattern for the next In a song go. */
export function nextPattern(c: Curriculum, p: Progress, shape: ShapeId): string {
  const { patterns } = shapeWithId(c, shape);
  return (patterns.find((pattern) => pattern.id === p.shapes[shape]?.pattern) ?? patterns[0]!).id;
}

const savedShape = (c: Curriculum, p: Progress, shape: ShapeId): ShapeProgress =>
  p.shapes[shape] ?? {
    showing: isShowing(c, p, shape),
    pattern: nextPattern(c, p, shape),
    keys: {},
    exercises: {},
    masteredBefore: false,
  };

export const setShowing = (c: Curriculum, p: Progress, shape: ShapeId, showing: boolean): Progress => ({
  ...p,
  shapes: { ...p.shapes, [shape]: { ...savedShape(c, p, shape), showing } },
});

/** Records that something has been explained. It never opens by itself again. */
export const explain = (p: Progress, ...topics: Topic[]): Progress => ({
  ...p,
  explained: [...new Set([...p.explained, ...topics])],
});

/** A Clean go that can earn a clean key, or fill one. */
export const counts = (c: Curriculum, go: FinishedGo): boolean =>
  go.result === 'clean' && !go.shapeShown && go.tempo >= getExercise(c, go.exercise).targetTempo;

/** Why a go that counts earns no clean key, or null if it earns one. */
export function whyNoCleanKey(c: Curriculum, p: Progress, go: FinishedGo): 'finished' | 'sameDay' | 'sameKey' | null {
  const { shape, key } = getBox(c, go.box);
  const had = cleanKeys(p, shape, go.exercise);
  if (isFinished(c, p, shape, go.exercise)) return 'finished';
  if (had.some((clean) => clean.date === go.date)) return 'sameDay';
  return had.some((clean) => clean.key === key) ? 'sameKey' : null;
}

export const earnsCleanKey = (c: Curriculum, p: Progress, go: FinishedGo): boolean =>
  counts(c, go) && whyNoCleanKey(c, p, go) === null;

/** Whether this go fills its key on the ring. */
export function fillsKey(c: Curriculum, p: Progress, go: FinishedGo): boolean {
  const { shape, key } = getBox(c, go.box);
  return shape === c.mainShape && go.exercise === c.fillsKey && counts(c, go) && !p.filledKeys.includes(key);
}

function afterGo(c: Curriculum, before: ExerciseProgress | undefined, go: FinishedGo, earned: boolean): ExerciseProgress {
  const { min, step } = c.tempo;
  const { targetTempo } = getExercise(c, go.exercise);
  const was = before ?? { nextTempo: go.tempo, nearlies: 0, cleanKeys: [], bestClean: null };
  const slower = Math.max(min, go.tempo - step);

  if (go.result === 'notYet') return { ...was, nextTempo: slower, nearlies: 0 };
  if (go.result === 'nearly')
    return was.nearlies > 0
      ? { ...was, nextTempo: slower, nearlies: 0 }
      : { ...was, nextTempo: go.tempo, nearlies: 1 };

  if (go.shapeShown) return { ...was, nextTempo: go.tempo, nearlies: 0 };
  return {
    nextTempo: go.tempo < targetTempo ? Math.min(go.tempo + step, targetTempo) : go.tempo,
    nearlies: 0,
    cleanKeys: earned ? [...was.cleanKeys, { key: getBox(c, go.box).key, date: go.date }] : was.cleanKeys,
    bestClean: Math.max(was.bestClean ?? 0, go.tempo),
  };
}

function patternAfter(c: Curriculum, shape: ShapeId, pattern: string): string {
  const { patterns } = shapeWithId(c, shape);
  return patterns[(patterns.findIndex((p) => p.id === pattern) + 1) % patterns.length]!.id;
}

/** Counts a go on the new shape towards its days in a row. Visits and the main shape leave the count alone. */
function runAfter(run: Run | null, practice: Practice, go: FinishedGo, moved: boolean): Run {
  const { shape, date: day } = practice;
  const played = go.date;
  if (run?.shape !== shape) return { shape, day, played, quietDays: 0, moved };
  if (run.day === day) return { ...run, played, moved: run.moved || moved };
  return { shape, day, played, quietDays: run.moved ? 0 : run.quietDays + 1, moved };
}

/** Records a result in the practice it was played in. Returns new progress and leaves the old one untouched. */
export function applyResult(c: Curriculum, p: Progress, practice: Practice, go: FinishedGo): Progress {
  const { shape, key } = getBox(c, go.box);
  const was = savedShape(c, p, shape);
  const clean = go.result === 'clean';
  const goCount = p.goCount + 1;
  const pattern = nextPattern(c, p, shape);
  const earned = earnsCleanKey(c, p, go);
  const exercise = afterGo(c, was.exercises[go.exercise], go, earned);
  const faster = (exercise.bestClean ?? 0) > (was.exercises[go.exercise]?.bestClean ?? 0);
  const onNewShape = shape === practice.shape && !practice.visit;
  return {
    ...p,
    goCount,
    practiceDays: p.practiceDays + (p.lastPractised === go.date ? 0 : 1),
    lastPractised: go.date,
    shapes: {
      ...p.shapes,
      [shape]: {
        ...was,
        showing: clean ? false : was.showing,
        pattern: clean && go.exercise === 'inASong' ? patternAfter(c, shape, pattern) : pattern,
        keys: { ...was.keys, [key]: goCount },
        exercises: { ...was.exercises, [go.exercise]: exercise },
      },
    },
    filledKeys: fillsKey(c, p, go) ? [...p.filledKeys, key] : p.filledKeys,
    run: onNewShape ? runAfter(p.run, practice, go, earned || faster) : p.run,
    practice: { ...practice, goes: [...practice.goes, { shape, key, exercise: go.exercise, cleanKey: earned }] },
    last: {
      go,
      before: {
        practiceDays: p.practiceDays,
        lastPractised: p.lastPractised,
        filledKeys: p.filledKeys,
        run: p.run,
        practice,
        shape: p.shapes[shape] ?? null,
      },
    },
  };
}

/** Takes the last result back, as if it was never given. */
export function undoResult(c: Curriculum, p: Progress): Progress {
  if (!p.last) throw new Error('There is no result to take back');
  const { go, before } = p.last;
  const { shape: was, ...rest } = before;
  const { shape } = getBox(c, go.box);
  const shapes = { ...p.shapes };
  if (was) shapes[shape] = was;
  else delete shapes[shape];
  return { ...p, ...rest, goCount: p.goCount - 1, shapes, last: null };
}

/** Replaces the last result. It never adds a second one. */
export function changeResult(c: Curriculum, p: Progress, result: Result): Progress {
  const before = undoResult(c, p);
  return applyResult(c, before, before.practice!, { ...p.last!.go, result });
}
