import type { BoxId, Curriculum, KeyId, ShapeId } from '../data/types.ts';
import { getShape, keyWithId, sitsOnTheSix } from '../music/neck.ts';
import { lickIsNext } from './licks.ts';
import { boxFor, isDone, keyFor, nextInPart, partsOf, type NextGo } from './practice.ts';
import { hasNewFingers, isMastered, isPlayed, isShowing, marksDone } from './rules.ts';
import { daysBetween, type LocalDate, type Practice, type Progress } from './types.ts';

/** One of the first three parts of the practice, as Today lists it. The lick's row is in lickWords.ts. Wording is from docs/design/v2.md. */
export interface Row {
  part: NextGo['part'];
  /** First or Then, or how it is going once the practice has started. */
  when: string;
  name: string;
  line: string;
  /** Both null for In a song, which uses two. */
  shape: ShapeId | null;
  box: BoxId | null;
  onTheSix: boolean;
  /** Its nine marks show from the first one earned. */
  marked: boolean;
}

export function rowsFor(c: Curriculum, p: Progress, practice: Practice): Row[] {
  const { shape, visit, goes } = practice;
  const done = isDone(c, p, practice);
  const started = goes.length > 0;
  const upNext = partsOf(practice).find((part) => nextInPart(c, p, practice, part));
  const moved = keyFor(c, p, practice, shape) !== practice.key;
  const keyLine = (key: KeyId) => `Key of ${keyWithId(c, key).name}`;

  return partsOf(practice).map((part, i): Row => {
    const when = !nextInPart(c, p, practice, part)
      ? 'Done'
      : done
        ? // Stopped early. What was begun is done, and the rest wasn't played.
          goes.some((go) => (part === 'song' ? go.exercise === 'inASong' : go.exercise !== 'inASong' && go.shape === (part === 'main' ? c.mainShape : shape)))
          ? 'Done'
          : 'Not today'
        : started && part === upNext
          ? 'Next'
          : ['First', 'Then', 'Then'][i]!;
    if (part === 'song')
      return {
        part,
        when,
        name: 'In a song',
        // In the order they are played.
        line: moved ? `${keyLine(practice.key)}, then ${keyWithId(c, keyFor(c, p, practice, shape)).name}` : 'Both shapes together',
        shape: null,
        box: null,
        onTheSix: false,
        marked: false,
      };
    const own = part === 'main' ? c.mainShape : shape;
    const box = boxFor(c, p, practice, own);
    const row = {
      part,
      shape: own,
      name: getShape(c, box).name,
      box,
      onTheSix: sitsOnTheSix(getShape(c, box)),
      marked: isMastered(c, p, own) || marksDone(c, p, own) > 0,
    };
    if (part === 'main') return { ...row, when, line: mainLine() };
    const kind = visit ? 'back to' : 'new shape';
    return { ...row, when: when === 'Done' || when === 'Not today' ? when : `${when}, ${kind}`, line: shapeLine() };

    function mainLine(): string {
      if (hasNewFingers(c, p, box)) return 'Open strings';
      // Once it is played, there is nothing left to warm up.
      return p.filledKeys.length === 0 && !done && when !== 'Done' ? "Warm up in today's key" : keysFilled(c, p);
    }

    function shapeLine(): string {
      if (moved) return keyLine(keyFor(c, p, practice, shape));
      if (hasNewFingers(c, p, box)) return 'Open strings';
      if (visit) return 'Keep it fresh.';
      if (isMastered(c, p, shape)) return 'Yours, in every key';
      if (!isPlayed(p, shape) && isShowing(c, p, shape)) return 'See it first';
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
  // A full practice, with the lick there as an extra.
  if (lickIsNext(c, p, date)) return "Practice done. Today's key";
  if (isDone(c, p, practice)) return "Done for today. Today's key";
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
