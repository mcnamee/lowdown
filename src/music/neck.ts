import type { Box, BoxId, Curriculum, Exercise, ExerciseId, Finger, Key, KeyId, PatternId, Shape, ShapeId, StringName } from '../data/types.ts';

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
export const shapeWithId = (c: Curriculum, id: ShapeId): Shape => found(c.shapes.find((s) => s.id === id), id);
export const getShape = (c: Curriculum, id: BoxId): Shape => shapeWithId(c, getBox(c, id).shape);
export const keyWithId = (c: Curriculum, id: KeyId): Key => found(c.keys.find((k) => k.id === id), id);
export const getKey = (c: Curriculum, id: BoxId): Key => keyWithId(c, getBox(c, id).key);
export const getExercise = (c: Curriculum, id: ExerciseId): Exercise => found(c.exercises.find((e) => e.id === id), id);

export const boxOf = (shape: ShapeId, key: KeyId): BoxId => `${shape}:${key}`;

/** "Minor scale, key of E flat". Never "in E flat", which a bass player reads as a scale that sits on it. */
export const boxName = (c: Curriculum, id: BoxId): string => `${getShape(c, id).name}, key of ${getKey(c, id).name}`;

/** Three of the shapes rest on the 6 of the key instead of the 1. */
export const sitsOnTheSix = ({ sitsOn }: Shape): boolean => sitsOn.endsWith('6');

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

/** "1 at E string, fret 3, middle finger", or "Low 6 at open A string, no finger". */
export function whereItSits(c: Curriculum, id: BoxId): string {
  const { sitsOn } = getShape(c, id);
  const { finger, string, fret } = found(positions(c, id).find((p) => p.label === sitsOn), `${id} note ${sitsOn}`);
  const name = sitsOn[0]!.toUpperCase() + sitsOn.slice(1);
  return finger === 'open'
    ? `${name} at open ${string} string, no finger`
    : `${name} at ${string} string, fret ${fret}, ${finger} finger`;
}

/**
 * Which note to play for a chord whose number is in the shape twice: "5 chord: play the high 5." Leaves out
 * the note the shape sits on, as `whereItSits` has said that one.
 */
export function rootLines(c: Curriculum, id: BoxId, pattern: PatternId): string[] {
  const { chordRoots, sitsOn, patterns } = getShape(c, id);
  const { chords } = found(patterns.find((p) => p.id === pattern), `${id} pattern ${pattern}`);
  return [...new Set(chords)]
    .sort()
    .filter((chord) => chordRoots[chord] && chordRoots[chord] !== sitsOn)
    .map((chord) => `${chord} chord: play the ${chordRoots[chord]}.`);
}
