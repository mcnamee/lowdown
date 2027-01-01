import type { BoxId, Curriculum, ExerciseId, KeyId, ShapeId } from '../data/types.ts';
import { boxOf, getBox, getExercise } from '../music/neck.ts';
import { cleanKeys, isFinished, isMastered, isShowing, lastGoOf, nextTempo } from './rules.ts';
import type { LocalDate, Practice, Progress } from './types.ts';

/** Every shape that can be the new shape, in order. The main shape has its own part every day. */
export const otherShapes = (c: Curriculum): ShapeId[] => c.shapes.map((s) => s.id).filter((id) => id !== c.mainShape);

/** The new shape: the player's choice, then the last one swapped out, then the next in order. Null once all are mastered. */
export function shapeToLearn(c: Curriculum, p: Progress): ShapeId | null {
  const wanted = [p.chosenShape, ...p.waitingShapes.toReversed(), ...otherShapes(c)];
  return wanted.find((shape) => shape !== null && !isMastered(c, p, shape)) ?? null;
}

export const practiceDayOn = (p: Progress, date: LocalDate): number =>
  p.lastPractised === date ? p.practiceDays : p.practiceDays + 1;

/** The mastered shape due a visit on this day, if there is one. */
function shapeToVisit(c: Curriculum, p: Progress, date: LocalDate): ShapeId | null {
  const longestAgo = otherShapes(c)
    .filter((shape) => isMastered(c, p, shape))
    .sort((a, b) => lastGoOf(p, a) - lastGoOf(p, b))[0];
  if (!longestAgo) return null;
  if (shapeToLearn(c, p) === null) return longestAgo;
  const justMastered = p.run?.shape === longestAgo && p.run.played === p.lastPractised;
  return practiceDayOn(p, date) % c.returnVisitEvery === 0 && !justMastered ? longestAgo : null;
}

/** The first key the main shape hasn't been played in, or the one it was played in longest ago. */
export function pickKey(c: Curriculum, p: Progress): KeyId {
  const played = p.shapes[c.mainShape]?.keys ?? {};
  return [...c.keyOrder].sort((a, b) => (played[a] ?? 0) - (played[b] ?? 0))[0]!;
}

/** Today's practice: the one already going, or a new one the app picks. */
export function todaysPractice(c: Curriculum, p: Progress, date: LocalDate): Practice {
  if (p.practice?.date === date) return p.practice;
  const visiting = shapeToVisit(c, p, date);
  return {
    date,
    key: pickKey(c, p),
    pickedKey: false,
    shape: visiting ?? shapeToLearn(c, p)!,
    visit: visiting !== null,
    shapeFirst: false,
    goes: [],
    done: false,
  };
}

/** The key a shape is played in. A new shape keeps clear of open strings, unless the player picked the key. */
export function keyFor(c: Curriculum, p: Progress, practice: Practice, shape: ShapeId): KeyId {
  const { key, pickedKey } = practice;
  const { openStringBox } = getBox(c, boxOf(shape, key));
  // Mastering today's shape doesn't move it part-way through the practice.
  const known = shape === practice.shape ? practice.visit : shape === c.mainShape || isMastered(c, p, shape);
  if (!openStringBox || pickedKey || known) return key;
  return c.keyOrder[(c.keyOrder.indexOf(key) + c.openStringShift) % c.keyOrder.length]!;
}

/** Clean keys, then how far below target: which of two exercises has further to go. */
function furtherBehind(c: Curriculum, p: Progress, shape: ShapeId, exercises: ExerciseId[]): ExerciseId | null {
  const toGo = (id: ExerciseId) => getExercise(c, id).targetTempo - nextTempo(c, p, shape, id);
  return (
    [...exercises].sort(
      (a, b) =>
        cleanKeys(p, shape, a).length - cleanKeys(p, shape, b).length ||
        toGo(b) - toGo(a) ||
        Number(b === 'anyOrder') - Number(a === 'anyOrder'),
    )[0] ?? null
  );
}

export type Part = 'main' | 'shape' | 'song';
export interface NextGo {
  part: Part;
  shape: ShapeId;
  exercise: ExerciseId;
}

export const partsOf = ({ shapeFirst }: Practice): Part[] =>
  shapeFirst ? ['shape', 'main', 'song'] : ['main', 'shape', 'song'];

/** What is left of one part of the practice, or null if it is finished. */
export function nextInPart(c: Curriculum, p: Progress, practice: Practice, part: Part): NextGo | null {
  const main = c.mainShape;
  const { shape, visit, goes } = practice;
  const played = (shape: ShapeId, exercise: ExerciseId) =>
    goes.filter((go) => go.shape === shape && go.exercise === exercise).length;
  const next = (shape: ShapeId, exercise: ExerciseId): NextGo => ({ part, shape, exercise });
  const bothFinished = isFinished(c, p, shape, 'anyStart') && isFinished(c, p, shape, 'anyOrder');

  if (part === 'main') {
    if (played(main, 'anyStart') === 0) return next(main, 'anyStart');
    const orders = goes.filter((go) => go.shape === main && go.exercise === 'anyOrder');
    // Twice if the first one didn't leave its key filled. Changing the key later doesn't reopen the part.
    return orders.length === 0 || (orders.length === 1 && !p.filledKeys.includes(orders[0]!.key)) ? next(main, 'anyOrder') : null;
  }

  if (part === 'song') {
    if (played(main, 'inASong') === 0) return next(main, 'inASong');
    // With the other two finished, this one gets their time, until it is finished as well.
    const wanted = !visit && bothFinished && !isFinished(c, p, shape, 'inASong') ? 2 : 1;
    return played(shape, 'inASong') < wanted ? next(shape, 'inASong') : null;
  }

  const starts = played(shape, 'anyStart');
  const orders = played(shape, 'anyOrder');
  if (visit) return starts === 0 ? next(shape, 'anyStart') : orders === 0 ? next(shape, 'anyOrder') : null;
  if (bothFinished) return starts + orders === 0 ? next(shape, 'anyOrder') : null;
  // One finished on an earlier day drops out, and its go moves to the other one.
  if (starts === 0 && isFinished(c, p, shape, 'anyStart')) return orders < 2 ? next(shape, 'anyOrder') : null;
  if (starts === 0) return next(shape, 'anyStart');
  if (orders === 0 && isFinished(c, p, shape, 'anyOrder')) return starts < 2 ? next(shape, 'anyStart') : null;
  if (orders === 0) return next(shape, 'anyOrder');
  if (starts + orders >= 3) return null;
  // One more of whichever is further behind, unless it earned a clean key today.
  const earned = (exercise: ExerciseId) =>
    goes.some((go) => go.shape === shape && go.exercise === exercise && go.cleanKey) ||
    cleanKeys(p, shape, exercise).some((clean) => clean.date === practice.date);
  const open = (['anyStart', 'anyOrder'] as const).filter((exercise) => !earned(exercise));
  const extra = furtherBehind(c, p, shape, open);
  return extra && next(shape, extra);
}

/** The next go, or null when the practice is finished. */
export function nextGo(c: Curriculum, p: Progress, practice: Practice): NextGo | null {
  for (const part of partsOf(practice)) {
    const next = nextInPart(c, p, practice, part);
    if (next) return next;
  }
  return null;
}

/** One part, opened by tapping it on Today. Goes before `from` don't count towards it, so a finished part plays again. */
export interface Opened {
  part: Part;
  from: number;
}

export function openPart(c: Curriculum, p: Progress, practice: Practice, part: Part): Opened {
  return { part, from: nextInPart(c, p, practice, part) ? 0 : practice.goes.length };
}

/** What is left of the opened part. Null once it has been played, or if none was opened. */
export const nextOpened = (c: Curriculum, p: Progress, practice: Practice, opened: Opened | null): NextGo | null =>
  opened && nextInPart(c, p, { ...practice, goes: practice.goes.slice(opened.from) }, opened.part);

/** The next go: the rest of the opened part, then whatever the practice has left. */
export const nextAfter = (c: Curriculum, p: Progress, practice: Practice, opened: Opened | null): NextGo | null =>
  nextOpened(c, p, practice, opened) ?? nextGo(c, p, practice);

/** The shape and key of a go in this practice. */
export const boxFor = (c: Curriculum, p: Progress, practice: Practice, shape: ShapeId): BoxId =>
  boxOf(shape, keyFor(c, p, practice, shape));

/** For the Start button. Carries on a part-done practice, or begins again if today's is finished. */
export function startPractice(c: Curriculum, p: Progress, date: LocalDate): Progress {
  const today = todaysPractice(c, p, date);
  if (nextGo(c, p, today)) return { ...p, practice: { ...today, done: false } };
  const visit = isMastered(c, p, today.shape);
  return { ...p, practice: { ...today, visit, shapeFirst: false, goes: [], done: false } };
}

/** For a part opened from Today. Unlike Start, it never clears a finished practice. */
export function startOpened(c: Curriculum, p: Progress, date: LocalDate): Progress {
  const today = todaysPractice(c, p, date);
  return { ...p, practice: { ...today, done: today.done && nextGo(c, p, today) === null } };
}

/** What the Start button would play. */
export function comingUp(c: Curriculum, p: Progress, date: LocalDate): { box: BoxId; exercise: ExerciseId } {
  const started = startPractice(c, p, date);
  const { shape, exercise } = nextGo(c, started, started.practice!)!;
  return { box: boxFor(c, started, started.practice!, shape), exercise };
}

export const endPractice = (p: Progress): Progress =>
  p.practice ? { ...p, practice: { ...p.practice, done: true } } : p;

/** Whether today's practice is over, by finishing it or by tapping Done for today. */
export const isDone = (c: Curriculum, p: Progress, practice: Practice): boolean =>
  practice.goes.length > 0 && (practice.done || nextGo(c, p, practice) === null);

/** Changes today's key. Parts already played stay played. After a finished practice, it starts a fresh one. */
export function chooseKey(c: Curriculum, p: Progress, date: LocalDate, key: KeyId): Progress {
  const { practice } = startPractice(c, p, date);
  return { ...p, practice: { ...practice!, key, pickedKey: true } };
}

/** Makes a shape today's shape. One that isn't mastered stays the new shape until it is. */
export function chooseShape(c: Curriculum, p: Progress, date: LocalDate, shape: ShapeId): Progress {
  const visit = isMastered(c, p, shape);
  const today = todaysPractice(c, p, date);
  return {
    ...p,
    chosenShape: visit ? p.chosenShape : shape,
    waitingShapes: p.waitingShapes.filter((waiting) => waiting !== shape),
    practice: today.shape === shape ? { ...today, done: false } : { ...today, shape, visit, shapeFirst: false, done: false },
  };
}

/** For Practise this one: this shape, in this key, before anything else. */
export function practiseThis(c: Curriculum, p: Progress, date: LocalDate, shape: ShapeId, key: KeyId): Progress {
  const main = shape === c.mainShape;
  const chosen = main ? p : chooseShape(c, p, date, shape);
  let practice: Practice = { ...todaysPractice(c, chosen, date), shapeFirst: !main, done: false };
  if (key !== keyFor(c, p, practice, shape)) practice = { ...practice, key, pickedKey: true };
  // Already played today, so play it again.
  if (!nextInPart(c, p, practice, main ? 'main' : 'shape'))
    practice = { ...practice, goes: practice.goes.filter((go) => go.shape !== shape), visit: main ? practice.visit : isMastered(c, p, shape) };
  return { ...chosen, practice };
}

/** The new shape has had four days without progress. `other` is the next one to try, or null to offer showing the shape instead. */
export interface Stall {
  shape: ShapeId;
  other: ShapeId | null;
}

export function stalled(c: Curriculum, p: Progress, date: LocalDate): Stall | null {
  const today = todaysPractice(c, p, date);
  const { run } = p;
  if (!run || run.shape !== today.shape || today.visit || today.goes.length > 0 || run.day === date) return null;
  const quietDays = run.moved ? 0 : run.quietDays + 1;
  if (quietDays < c.stallAfter) return null;
  const shapes = otherShapes(c);
  const at = shapes.indexOf(run.shape);
  const after = [...shapes.slice(at + 1), ...shapes.slice(0, at)];
  const other = after.find((shape) => !isMastered(c, p, shape)) ?? null;
  // Showing already, and nothing else to try, so there is nothing to offer.
  return other === null && isShowing(c, p, run.shape) ? null : { shape: run.shape, other };
}

/** Stay with a stalled shape. The days are counted again from here. */
export const stayWithShape = (p: Progress): Progress => ({ ...p, run: null });

/** Swap a stalled shape for another. It comes back when the other one is mastered. */
export function swapShape(c: Curriculum, p: Progress, date: LocalDate, { shape, other }: Stall): Progress {
  if (!other) return stayWithShape(p);
  const next = chooseShape(c, p, date, other);
  return { ...next, run: null, waitingShapes: [...next.waitingShapes.filter((waiting) => waiting !== shape), shape] };
}
