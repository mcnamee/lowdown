import type { BoxId, Curriculum, ShapeId } from '../data/types.ts';
import { getShape, keyWithId, sitsOnTheSix } from '../music/neck.ts';
import { boxFor, isDone, keyFor, nextInPart, partsOf, type NextGo } from './practice.ts';
import { hasNewFingers, isMastered, isPlayed, isShowing, marksDone } from './rules.ts';
import { daysBetween, type LocalDate, type Practice, type Progress } from './types.ts';

/** One part of the practice, as Today lists it. Wording is from docs/design/v2.md. */
export interface Row {
  part: NextGo['part'];
  /** First, Then or Last, or how it is going once the practice has started. */
  when: string;
  name: string;
  line: string;
  /** Both null for In a song, which uses two. */
  shape: ShapeId | null;
  box: BoxId | null;
  onTheSix: boolean;
}

export function rowsFor(c: Curriculum, p: Progress, practice: Practice): Row[] {
  const { shape, visit, goes } = practice;
  const done = isDone(c, p, practice);
  const started = goes.length > 0;
  const upNext = partsOf(practice).find((part) => nextInPart(c, p, practice, part));
  const moved = keyFor(c, p, practice, shape) !== practice.key;

  return partsOf(practice).map((part, i): Row => {
    const when =
      done || !nextInPart(c, p, practice, part)
        ? 'Done'
        : started && part === upNext
          ? 'Next'
          : ['First', 'Then', 'Last'][i]!;
    if (part === 'song')
      return {
        part,
        when,
        name: 'In a song',
        line: moved ? 'Each in its own key' : 'Both shapes together',
        shape: null,
        box: null,
        onTheSix: false,
      };
    const own = part === 'main' ? c.mainShape : shape;
    const box = boxFor(c, p, practice, own);
    const row = {
      part,
      shape: own,
      name: getShape(c, box).name,
      box,
      onTheSix: sitsOnTheSix(getShape(c, box)),
    };
    if (part === 'main') return { ...row, when, line: hasNewFingers(c, p, box) ? 'Open strings' : keysFilled(c, p) };
    const kind = visit ? 'back to' : 'new shape';
    return { ...row, when: when === 'Done' ? when : `${when}, ${kind}`, line: shapeLine() };

    function shapeLine(): string {
      if (moved) return `Key of ${keyWithId(c, keyFor(c, p, practice, shape)).name}`;
      if (hasNewFingers(c, p, box)) return 'Open strings';
      if (visit) return 'Keep it fresh.';
      if (isMastered(c, p, shape)) return 'Yours, in every key';
      if (!isPlayed(p, shape) && isShowing(c, p, shape)) return 'Showing first';
      return marks(c, p, shape);
    }
  });
}

export const keysFilled = (c: Curriculum, p: Progress): string => {
  const all = c.keys.length;
  return p.filledKeys.length === all ? `All ${all} keys filled` : `${p.filledKeys.length} of ${all} keys filled`;
};

/** "6 of 9 done" */
export const marks = (c: Curriculum, p: Progress, shape: ShapeId): string =>
  `${marksDone(c, p, shape)} of ${c.exercises.length * c.cleanKeysToFinish} done`;

/** The small line above today's key. */
export function labelFor(c: Curriculum, p: Progress, practice: Practice, date: LocalDate): string {
  if (isDone(c, p, practice)) return 'Done for today.';
  if (c.shapes.every(({ id }) => isMastered(c, p, id))) return 'All six are yours. Keep them sharp.';
  if (p.lastPractised && daysBetween(p.lastPractised, date) >= 7) return "Good to see you. Today's key";
  return "Today's key";
}

/** How far a shape has come, for its row: "6 of 9 done". */
export function howFar(c: Curriculum, p: Progress, shape: ShapeId): string {
  if (isMastered(c, p, shape)) return 'Yours, in every key';
  if (isPlayed(p, shape) || marksDone(c, p, shape) > 0) return marks(c, p, shape);
  return p.goCount === 0 && shape === c.mainShape ? 'Start here.' : 'Not started';
}
