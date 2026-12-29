import type { Box, BoxId, Curriculum, Exercise, ExerciseId, Finger, Key, Shape, StringName } from '../data/types.ts';

export interface Position {
  label: string;
  string: StringName;
  /** 0 is the thickest string. */
  stringIndex: number;
  fret: number;
  /** "open" when no finger is used. */
  finger: Finger | 'open';
  /** 0 is the open E string, one per fret. */
  pitch: number;
}

function found<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`Not in the curriculum: ${what}`);
  return value;
}

export const boxIdOf = (box: Box): BoxId => `${box.shape}:${box.key}`;

export const getBox = (c: Curriculum, id: BoxId): Box => found(c.boxes.find((b) => boxIdOf(b) === id), id);
export const getShape = (c: Curriculum, id: BoxId): Shape => {
  const { shape } = getBox(c, id);
  return found(c.shapes.find((s) => s.id === shape), shape);
};
export const getKey = (c: Curriculum, id: BoxId): Key => {
  const { key } = getBox(c, id);
  return found(c.keys.find((k) => k.id === key), key);
};
export const getExercise = (c: Curriculum, id: ExerciseId): Exercise => found(c.exercises.find((e) => e.id === id), id);

/** "Home in E flat" */
export const boxName = (c: Curriculum, id: BoxId): string => `${getShape(c, id).name} in ${getKey(c, id).name}`;

/** Every note in a box, lowest to highest. Throws rather than return a note that is off the neck. */
export function positions(c: Curriculum, id: BoxId): Position[] {
  const box = getBox(c, id);
  const oneString = c.strings.findIndex((s) => s.name === box.one.string);
  return getShape(c, id).notes.map((note) => {
    const [stringOffset, fretOffset] = box.moved?.[note.label] ?? [note.string, note.fret];
    const stringIndex = oneString + stringOffset;
    const fret = box.one.fret + fretOffset;
    const string = c.strings[stringIndex];
    if (!string || fret < 0 || fret > c.highestFret) throw new Error(`${id} note ${note.label} is off the neck`);
    const finger =
      fret === 0
        ? 'open'
        : box.fingersByFret
          ? found(box.fingersByFret[fret], `${id} finger at fret ${fret}`)
          : note.finger;
    return { label: note.label, string: string.name, stringIndex, fret, finger, pitch: string.pitch + fret };
  });
}

/** "1 at E string, fret 3, middle finger", or "1 at open D string, no finger". */
export function whereTheOneSits(c: Curriculum, id: BoxId): string {
  const one = found(positions(c, id).find((p) => p.label === '1'), `${id} note 1`);
  return one.finger === 'open'
    ? `1 at open ${one.string} string, no finger`
    : `1 at ${one.string} string, fret ${one.fret}, ${one.finger} finger`;
}
