import type { Curriculum, KeyId, ShapeId } from '../data/types.ts';
import { getBox, getExercise, keyWithId, shapeWithId, sitsOnTheSix } from '../music/neck.ts';
import { lickIsNext } from './licks.ts';
import { lickRow } from './lickWords.ts';
import { boxFor, nextAfter, otherShapes, todaysPractice, type NextGo, type Opened } from './practice.ts';
import {
  cleanKeys,
  counts,
  earnsCleanKey,
  fillsKey,
  finishedCount,
  isFinished,
  isMastered,
  isShowing,
  nextTempo,
  shapeFor,
  whyNoCleanKey,
} from './rules.ts';
import { addDays, type FinishedGo, type Progress } from './types.ts';

export interface Summary {
  headline: string;
  /** Moments with a screen of their own: a shape mastered, or the last key filled. */
  won: 'shape' | 'allKeys' | null;
  /** The line under the headline, when something is won. */
  wonLine: string;
  /** The first tile. */
  about: {
    label: string;
    title: string;
    lines: string[];
    tick: boolean;
    /** The keys counted so far, to draw as marks, or null for none. */
    marks: KeyId[] | null;
    /** Offer to show the shape. */
    offerShape: boolean;
  };
  next: {
    label: string;
    title: string;
    /** Each is a line of its own. */
    lines: string[];
    /** The shape was up for this go, and the next one goes back to hidden. Say so, unless it is shown again first. */
    hidesShape: boolean;
  };
  /** What Next go plays, or null when the first three parts are over. */
  nextGo: NextGo | null;
  /** The lick comes next. */
  lickNext: boolean;
}

const HURTS = 'If your hand hurts, stop for the day.';
const NUMBERS = ['No', 'One', 'Two', 'Three'];

/** The words for the Result saved screens. Wording is from docs/design/v2.md, and v1.md for what it leaves alone. */
export function summarise(c: Curriculum, before: Progress, after: Progress, go: FinishedGo, opened: Opened | null = null): Summary {
  const practice = after.practice!;
  const { shape, key } = getBox(c, go.box);
  const shapeName = shapeWithId(c, shape).name;
  const keyName = keyWithId(c, key).name;
  const { name: exerciseName } = getExercise(c, go.exercise);
  const all = c.keys.length;
  const allExercises = c.exercises.length;

  const wasMastered = isMastered(c, before, shape);
  const newlyMastered = !wasMastered && isMastered(c, after, shape);
  const filled = fillsKey(c, before, go);
  const allFilled = filled && after.filledKeys.length === all;
  const nearlies = before.shapes[shape]?.exercises[go.exercise]?.nearlies ?? 0;
  /** A result that would slow the tempo, when it can't go any slower. */
  const stuck = go.tempo <= c.tempo.min && (go.result === 'notYet' || (go.result === 'nearly' && nearlies > 0));
  const offerShape = stuck && !wasMastered && !isShowing(c, after, shape);
  const next = nextAfter(c, after, practice, opened);
  /** Next go plays the same thing again. */
  const again = next?.shape === shape && next.exercise === go.exercise;
  const allMastered = c.shapes.every(({ id }) => isMastered(c, after, id));
  const lickNext = next === null && lickIsNext(c, after, practice.date);

  return {
    headline: newlyMastered
      ? allMastered
        ? 'All six are yours.'
        : `${shapeName} is yours.`
      : allFilled
        ? `All ${all} keys.`
        : { clean: 'Clean.', nearly: 'Nearly.', notYet: 'Not yet.' }[go.result],
    won: newlyMastered ? 'shape' : allFilled ? 'allKeys' : null,
    wonLine: newlyMastered
      ? allFilled
        ? `All ${all} keys are filled.`
        : 'In every key.'
      : allFilled
        ? `The ${shapeName}, anywhere on the neck.`
        : '',
    about: { label: `${shapeName}, ${exerciseName}`, lines: [], tick: false, marks: null, offerShape: false, ...about() },
    next: { label: 'Next', hidesShape: false, ...nextTile() },
    nextGo: next,
    lickNext,
  };

  /** "2 of 3 keys", or "all 3 keys". */
  function keysDone(): string {
    if (isFinished(c, after, shape, go.exercise)) return `all ${c.cleanKeysToFinish} keys`;
    return `${cleanKeys(after, shape, go.exercise).length} of ${c.cleanKeysToFinish} keys`;
  }

  function about(): Pick<Summary['about'], 'title'> & Partial<Summary['about']> {
    if (filled) {
      const keys = `${after.filledKeys.length} of ${all} keys.`;
      return { title: `${keyName} is filled.`, lines: [wasMastered ? keys : `${keys} ${exerciseName}: ${keysDone()}.`] };
    }
    if (wasMastered) {
      const line = {
        clean: 'Still got it.',
        nearly: 'This one stays yours.',
        notYet: `This one stays yours. ${HURTS}`,
      }[go.result];
      return { title: 'Still mastered', tick: true, lines: [line] };
    }
    if (go.result === 'notYet') {
      if (offerShape) return { title: 'Want to see the shape?', lines: [HURTS], offerShape };
      if (again) return { title: stuck ? "That's fine. Go again." : "That's fine. Slow it down.", lines: [HURTS] };
      return { title: "That's fine.", lines: [stuck ? HURTS : `It's slower next time. ${HURTS}`] };
    }
    if (offerShape) return { title: 'Want to see the shape?', offerShape };
    if (go.result === 'clean' && go.shapeShown) return { title: again ? 'Now hide it.' : 'Next time, hidden.' };
    if (counts(c, go)) return cleanTile();
    const best = after.shapes[shape]?.exercises[go.exercise]?.bestClean;
    return { title: best ? `Best ${best} BPM` : 'No clean go yet' };
  }

  function cleanTile(): Pick<Summary['about'], 'title' | 'lines'> & Partial<Summary['about']> {
    if (whyNoCleanKey(c, before, go) === 'finished') return { title: 'Still got it.', lines: [`${exerciseName}: ${keysDone()}.`] };
    const marks = cleanKeys(after, shape, go.exercise).map((clean) => clean.key);
    if (isFinished(c, after, shape, go.exercise))
      return {
        title: `All ${c.cleanKeysToFinish} keys`,
        marks,
        lines: [`${finishedCount(c, after, shape)} of ${allExercises} exercises done.`],
      };
    const left = c.cleanKeysToFinish - marks.length;
    const line = earnsCleanKey(c, before, go)
      ? left === 1
        ? 'One more, in another key on another day.'
        : `${NUMBERS[left]} more, in other keys on other days.`
      : whyNoCleanKey(c, before, go) === 'sameDay'
        ? 'Today is already counted. Try another key tomorrow.'
        : `${keyName} is already counted. Try another key.`;
    return { title: `${marks.length} of ${c.cleanKeysToFinish} keys`, marks, lines: [line] };
  }

  function nextTile(): Pick<Summary['next'], 'title' | 'lines'> & Partial<Summary['next']> {
    if (!next) return practiceOver();
    const box = boxFor(c, after, practice, next.shape);
    const { name } = getExercise(c, next.exercise);
    const tempo = nextTempo(c, after, next.shape, next.exercise);
    const { visible } = shapeFor(c, after, box, next.exercise);
    const shapeLine = visible ? 'Shape showing.' : 'Shape hidden.';
    const nextKey = keyWithId(c, getBox(c, box).key).name;

    if (next.shape !== shape) {
      const nextShape = shapeWithId(c, next.shape);
      const back = next.shape === c.mainShape || practice.visit;
      // The player is about to move to a key they didn't expect, so say why. "Sits on the 6" waits for Get set.
      const moved = getBox(c, box).key !== practice.key;
      const where = moved
        ? `Now key of ${nextKey}, for no open strings.`
        : `Key of ${nextKey}.${sitsOnTheSix(nextShape) ? ' Sits on the 6.' : ''}`;
      return {
        label: back ? 'Next, back to' : 'Next, new shape',
        title: nextShape.name,
        // The screens for something won have room for one line.
        lines: newlyMastered || allFilled ? [`${name}. Key of ${nextKey}. ${tempo} BPM.`] : [where, `${name}, ${tempo} BPM. ${shapeLine}`],
      };
    }
    if (next.exercise !== go.exercise || newlyMastered)
      return { title: name, lines: [`${shapeName}, key of ${nextKey}. ${tempo} BPM. ${shapeLine}`] };
    // The same exercise again, so what matters is the tempo.
    const line =
      go.result === 'clean' && go.shapeShown
        ? 'Same tempo, shape hidden.'
        : tempo > go.tempo
          ? 'Same again, a touch quicker.'
          : tempo < go.tempo
            ? 'A touch slower.'
            : offerShape || go.result === 'notYet'
              ? 'Same tempo.'
              : 'Same tempo. Go again.';
    return { title: `${tempo} BPM`, lines: [line], hidesShape: go.result !== 'clean' && go.shapeShown && !visible };
  }

  function practiceOver(): Pick<Summary['next'], 'label' | 'title' | 'lines'> {
    if (lickNext) {
      const { when, name, line } = lickRow(c, after, practice);
      return { label: when.replace('Extra', 'Next'), title: name, lines: [line.endsWith('.') ? line : `${line}.`] };
    }
    if (newlyMastered) {
      if (allMastered) return { label: 'Next practice', title: 'Keep them sharp', lines: [] };
      const tomorrow = todaysPractice(c, { ...after, practice: null }, addDays(go.date, 1));
      return {
        label: tomorrow.visit ? 'Next practice, back to' : 'Next practice, new shape',
        title: shapeWithId(c, tomorrow.shape).name,
        lines: [],
      };
    }
    const goes = practice.goes.length;
    const line =
      wasMastered && shape !== c.mainShape
        ? `${shapeName} is still yours.`
        : `${goes} ${goes === 1 ? 'go' : 'goes'}. Key of ${keyWithId(c, practice.key).name}.`;
    return { label: '', title: 'Done for today.', lines: [line] };
  }
}

/** How many of the shapes are mastered, for the shape mastered screen. */
export const masteredShapes = (c: Curriculum, p: Progress): ShapeId[] =>
  [c.mainShape, ...otherShapes(c)].filter((shape) => isMastered(c, p, shape));
