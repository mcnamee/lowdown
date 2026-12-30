import type { ExerciseId } from '../data/types.ts';
import type { LocalDate } from '../progress/types.ts';
import { bool, boxId, date, exerciseId, fail, list, object, orNull, tempo, whole } from './readers.ts';

/**
 * Turns version two's saved data into version three's, by section 8 of docs/curriculum/v2.md. Version
 * two kept results for each of 36 boxes, a shape in one key. Version three keeps them for each shape.
 *
 * Everything here is fixed. It holds its own copy of the names and rules it needs, so later changes to
 * the app can't change what old results become. Never edit it.
 */

/** The old shape ids, and what each shape is called now. */
const SHAPES = { home: 'major', basement: 'minor', nextDoor: 'majorFromTwo' } as const;
type OldShape = keyof typeof SHAPES;
const KEYS = ['F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B', 'C', 'Db', 'D', 'Eb', 'E'];
/** Old boxes that began by showing the shape, because of open strings. */
const OPEN_STRING_BOXES = ['home:F', 'home:E', 'basement:G', 'basement:C', 'nextDoor:D', 'nextDoor:Eb'];
const EXERCISES: ExerciseId[] = ['anyStart', 'anyOrder', 'inASong'];
const DAYS_TO_PASS = 2;
const KEYS_TO_FINISH = 3;

interface OldExercise {
  nextTempo: number;
  cleanDays: LocalDate[];
  bestClean: number | null;
}
interface OldBox {
  id: string;
  key: string;
  showing: boolean;
  lastGo: number;
  pattern: string;
  exercises: Partial<Record<ExerciseId, OldExercise>>;
}

function readExercise(value: unknown): OldExercise {
  const e = object(value, 'exercise progress');
  whole(e.nearlies, 'nearlies', 0, 1);
  return {
    nextTempo: tempo(e.nextTempo),
    cleanDays: [...new Set(list(e.cleanDays, 'clean days').map(date))],
    bestClean: orNull(e.bestClean, tempo),
  };
}

function readBox(id: string, value: unknown): OldBox & { shape: OldShape } {
  const [shape, key] = boxId(id).split(':') as [string, string];
  if (!Object.hasOwn(SHAPES, shape) || !KEYS.includes(key)) fail('box');
  const b = object(value, 'box progress');
  return {
    id,
    shape: shape as OldShape,
    key,
    showing: bool(b.showing, 'showing'),
    lastGo: whole(b.lastGo, 'last go'),
    pattern: typeof b.pattern === 'string' ? b.pattern : fail('pattern'),
    exercises: Object.fromEntries(
      Object.entries(object(b.exercises, 'exercises')).map(([id, e]) => [exerciseId(id), readExercise(e)]),
    ),
  };
}

const isMastered = (box: OldBox) =>
  EXERCISES.every((id) => (box.exercises[id]?.cleanDays.length ?? 0) >= DAYS_TO_PASS);

/** One exercise, from every key it was played in. */
function joinExercise(boxes: OldBox[], id: ExerciseId) {
  const played = boxes.flatMap((box) => (box.exercises[id] ? [{ key: box.key, ...box.exercises[id] }] : []));
  if (played.length === 0) return null;
  const bests = played.flatMap((e) => e.bestClean ?? []);
  return {
    nextTempo: Math.max(...played.map((e) => e.nextTempo)),
    nearlies: 0,
    // The earliest first. Two days in the same key count as two.
    cleanKeys: played
      .flatMap(({ key, cleanDays }) => cleanDays.map((date) => ({ key, date })))
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, KEYS_TO_FINISH),
    bestClean: bests.length > 0 ? Math.max(...bests) : null,
  };
}

function joinShape(shape: OldShape, boxes: OldBox[]) {
  const last = boxes.reduce((a, b) => (b.lastGo > a.lastGo ? b : a));
  // Hidden anywhere means hidden. The known shape also stays hidden if it only showed because of open strings.
  const showing =
    boxes.every((box) => box.showing) && (shape !== 'home' || boxes.some((box) => !OPEN_STRING_BOXES.includes(box.id)));
  const exercises = EXERCISES.flatMap((id) => {
    const joined = joinExercise(boxes, id);
    return joined ? [[id, joined] as const] : [];
  });
  return {
    showing,
    // This shape's song patterns are new, so it starts them from the top.
    pattern: shape === 'basement' ? 'A' : last.pattern,
    keys: Object.fromEntries(boxes.map((box) => [box.key, box.lastGo])),
    exercises: Object.fromEntries(exercises),
    masteredBefore: boxes.some(isMastered),
  };
}

export function fromVersionTwo(saved: unknown): unknown {
  const p = object(saved, 'progress');
  const boxes = Object.entries(object(p.boxes, 'boxes')).map(([id, box]) => readBox(id, box));
  // One that was only set up, and never played, holds no results.
  const played = boxes.filter((box) => box.lastGo > 0);
  const shapes = (Object.keys(SHAPES) as OldShape[]).flatMap((shape) => {
    const own = played.filter((box) => box.shape === shape);
    return own.length > 0 ? [[SHAPES[shape], joinShape(shape, own)] as const] : [];
  });
  return {
    explained: list(p.explained, 'explained').map(exerciseId),
    hadOldNames: played.length > 0,
    goCount: p.goCount,
    practiceDays: p.practiceDays,
    lastPractised: p.lastPractised,
    shapes: Object.fromEntries(shapes),
    filledKeys: played
      .filter((box) => box.shape === 'home' && (box.exercises.anyOrder?.cleanDays.length ?? 0) > 0)
      .map((box) => box.key),
    chosenShape: null,
    waitingShapes: [],
    run: null,
    // A practice left part-way starts fresh. Its results are kept.
    practice: null,
    last: null,
  };
}
