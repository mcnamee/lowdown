import type { Curriculum, ExerciseId } from '../data/types.ts';
import { boxName, getExercise } from '../music/neck.ts';
import { nextExercise, pickBox } from './practice.ts';
import { cleanDays, counts, isMastered, isPassed, isShowing, nextTempo } from './rules.ts';
import { addDays, type FinishedGo, type Progress } from './types.ts';

export interface Summary {
  headline: string;
  /** The first tile. */
  about: {
    label: string;
    title: string;
    lines: string[];
    tick: boolean;
    /** Clean days to draw as marks, or null for none. */
    days: number | null;
    /** Offer to show the shape. */
    offerShape: boolean;
  };
  next: {
    label: string;
    title: string;
    line: string;
    /** The shape was up for this go, and the next one goes back to hidden. Say so, unless it is shown again first. */
    hidesShape: boolean;
  };
  /** The exercise Next go plays, or null when the practice is over. */
  nextExercise: ExerciseId | null;
}

const HURTS = 'If your hand hurts, stop for the day.';

/** The words for the Result saved screen. Wording is from docs/design/v1.md section 11. */
export function summarise(c: Curriculum, before: Progress, after: Progress, go: FinishedGo): Summary {
  const box = boxName(c, go.box);
  const wasMastered = isMastered(c, before, go.box);
  const nearlies = before.boxes[go.box]?.exercises[go.exercise]?.nearlies ?? 0;
  /** A result that would slow the tempo, when it can't go any slower. */
  const stuck = go.tempo <= c.tempo.min && (go.result === 'notYet' || (go.result === 'nearly' && nearlies > 0));
  const offerShape = stuck && !wasMastered && !isShowing(c, after, go.box);
  const next = after.practice ? nextExercise(c, after, after.practice) : null;
  const newlyMastered = !wasMastered && isMastered(c, after, go.box);
  const headline = newlyMastered
    ? `${box} is yours.`
    : { clean: 'Clean.', nearly: 'Nearly.', notYet: 'Not yet.' }[go.result];
  return {
    headline,
    about: { lines: [], tick: false, days: null, offerShape: false, ...about() },
    next: {
      label: 'Next',
      hidesShape: next === go.exercise && go.result !== 'clean' && go.shapeShown && !isShowing(c, after, go.box),
      ...nextTile(),
    },
    nextExercise: next,
  };

  function about(): Pick<Summary['about'], 'label' | 'title'> & Partial<Summary['about']> {
    const { name, targetTempo } = getExercise(c, go.exercise);
    const label = `${name}, ${box}`;
    if (wasMastered) {
      const line = {
        clean: 'Still got it.',
        nearly: 'This one stays yours.',
        notYet: `This one stays yours. ${HURTS}`,
      }[go.result];
      return { label, title: 'Still mastered', tick: true, lines: [line] };
    }
    if (newlyMastered) return { label, title: 'Mastered', tick: true };
    if (go.result === 'notYet') {
      if (offerShape) return { label, title: 'Want to see the shape?', lines: [HURTS], offerShape };
      return { label, title: stuck ? "That's fine. Go again." : "That's fine. Slow it down.", lines: [HURTS] };
    }
    if (offerShape) return { label, title: 'Want to see the shape?', offerShape };
    if (go.result === 'clean' && go.shapeShown) return { label, title: 'Now hide it.' };
    if (counts(c, go)) {
      if (isPassed(c, after, go.box, go.exercise)) return { label, title: 'Passed' };
      const days = cleanDays(after, go.box, go.exercise);
      const already = cleanDays(before, go.box, go.exercise) === days;
      const line = already
        ? 'Today is already counted. Come back another day.'
        : `One more clean go at ${targetTempo} BPM, on another day, and it's passed.`;
      return { label, title: `${days} of ${c.cleanDaysToPass} days`, days, lines: [line] };
    }
    const best = after.boxes[go.box]?.exercises[go.exercise]?.bestClean;
    return { label: 'Best clean tempo', title: best ? `${best} BPM` : 'No clean go yet' };
  }

  function nextTile(): Pick<Summary['next'], 'title' | 'line'> & { label?: string } {
    if (!next) {
      if (newlyMastered) {
        const tomorrow = pickBox(c, after, addDays(go.date, 1));
        return { label: 'Next time', title: boxName(c, tomorrow), line: 'Done for today.' };
      }
      const goes = after.practice?.goes.length ?? 0;
      const line = wasMastered ? `${box} is still yours.` : `${goes} ${goes === 1 ? 'go' : 'goes'}. ${box}.`;
      return { label: '', title: 'Done for today.', line };
    }
    const tempo = nextTempo(c, after, go.box, next);
    if (next !== go.exercise) return { title: getExercise(c, next).name, line: `${box}, ${tempo} BPM.` };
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
    return { title: `${tempo} BPM`, line };
  }
}
