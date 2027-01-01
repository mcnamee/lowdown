import { curriculum as c } from '../data/curriculum.ts';
import type { ExerciseId, KeyId, ShapeId } from '../data/types.ts';
import { boxOf } from '../music/neck.ts';
import { boxFor, chooseKey, chooseShape, endPractice, nextGo, otherShapes, practiseThis, startPractice, type NextGo } from './practice.ts';
import { licks } from '../data/licks.ts';
import { seededRandom } from '../music/random.ts';
import { applyLickResult, changeLickResult, chooseLick, endLick, heardLick, learnBar, loopedBar, settleLick, stalledLick, stayWithLick, swapLick, tempoFor, todaysLick, undoLickResult } from './licks.ts';
import { applyResult, changeResult, explain, nextTempo, setShowing, shapeFor } from './rules.ts';
import { addDays, noProgress, type FinishedGo, type LocalDate, type Progress, type Result } from './types.ts';

/** For tests: plays goes and whole practices the way the app does. */

export const DAY = '2026-03-02';
export const day = (n: number): LocalDate => addDays(DAY, n);

export const target = (id: ExerciseId): number => c.exercises.find((e) => e.id === id)!.targetTempo;

/** A player who has seen every How this works. */
export const settled = (): Progress => explain(noProgress(), 'anyStart', 'anyOrder', 'inASong', 'sitsOnTheSix', 'yourLick');

/** One go, in the practice of its date. Clean, at target and hidden, unless `more` says otherwise. */
export function goIn(p: Progress, shape: ShapeId, key: KeyId, exercise: ExerciseId, date: LocalDate, more: Partial<FinishedGo> = {}): Progress {
  const ready = startPractice(c, p, date);
  const go = { box: boxOf(shape, key), exercise, tempo: target(exercise), shapeShown: false, result: 'clean' as const, date };
  return applyResult(c, ready, ready.practice!, { ...go, ...more });
}

export type Answer = Partial<FinishedGo> | Result;
type Decide = (next: NextGo & { key: KeyId; index: number }) => Answer;

/** Plays the next go the app offers. */
export function playNext(p: Progress, date: LocalDate, decide: Decide): Progress {
  const ready = startPractice(c, p, date);
  const next = nextGo(c, ready, ready.practice!)!;
  const box = boxFor(c, ready, ready.practice!, next.shape);
  const key = box.split(':')[1]!;
  const answer = decide({ ...next, key, index: ready.practice!.goes.length });
  const more = typeof answer === 'string' ? { result: answer } : answer;
  const go = { box, exercise: next.exercise, tempo: target(next.exercise), shapeShown: false, result: 'clean' as const, date };
  return applyResult(c, ready, ready.practice!, { ...go, ...more });
}

/** Plays a whole practice. Gives back what was offered, as "major anyStart G". */
export function playDay(p: Progress, date: LocalDate, decide: Decide): [Progress, string[]] {
  const offered: string[] = [];
  let now = p;
  do {
    now = playNext(now, date, (next) => {
      offered.push(`${next.shape} ${next.exercise} ${next.key}`);
      return decide(next);
    });
  } while (nextGo(c, now, now.practice!));
  return [now, offered];
}

/** Masters a shape on three dates of its own, without touching the practice days or today. */
export function withMastered(p: Progress, ...shapes: ShapeId[]): Progress {
  let now = p;
  for (const shape of shapes)
    (['A', 'Bb', 'B'] as const).forEach((key, i) => {
      for (const { id } of c.exercises) now = goIn(now, shape, key, id, addDays('2025-01-01', i));
    });
  const { practiceDays, lastPractised, practice, run, filledKeys } = p;
  return { ...now, practiceDays, lastPractised, practice, run, filledKeys, last: null };
}

const RESULTS = ['clean', 'nearly', 'notYet'] as const;

/** Made-up practice days, as a player might play them. The same seed gives the same days. */
export function randomDays(seed: number, from: Progress, days: number): Progress {
  const random = seededRandom(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const skill = 0.4 + (seed % 5) / 10;
  let p = from;
  let date = from.lastPractised ? addDays(from.lastPractised, 1) : DAY;
  for (let i = 0; i < days; i++) {
    if (random() < 0.1) p = chooseKey(c, p, date, pick(c.keys).id);
    if (random() < 0.08) p = chooseShape(c, p, date, pick(otherShapes(c)));
    if (random() < 0.05) p = practiseThis(c, p, date, pick(c.shapes).id, pick(c.keys).id);
    if (random() < 0.05) p = setShowing(c, p, pick(c.shapes).id, random() < 0.5);
    p = startPractice(c, p, date);
    const stop = random() < 0.2 ? Math.floor(random() * 5) : 99;
    for (let go = 0; go < stop && nextGo(c, p, p.practice!); go++) {
      p = playNext(p, date, ({ shape, exercise, key }) => ({
        tempo: nextTempo(c, p, shape, exercise),
        shapeShown: shapeFor(c, p, boxOf(shape, key), exercise).visible,
        result: random() < skill ? 'clean' : pick(RESULTS),
      }));
      if (random() < 0.04) p = changeResult(c, p, pick(RESULTS));
    }
    if (random() < 0.3) p = endPractice(p);
    date = addDays(date, 1 + Math.floor(random() * random() * 5));
  }
  return p;
}

/** Made-up days on licks, with every kind of tap. */
export function randomLicks(seed: number, from: Progress, days: number): Progress {
  const random = seededRandom(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  let p = from;
  for (let i = 0; i < days; i++) {
    const day = addDays(from.lastPractised ?? DAY, i + 1);
    const stall = stalledLick(c, p, day);
    if (stall) p = random() < 0.5 ? swapLick(c, p, day, stall) : stayWithLick(p, stall.lick);
    if (random() < 0.15) p = chooseLick(c, p, day, pick(licks).id);
    p = settleLick(c, p, day);
    for (let go = 0; go < 6; go++) {
      const { lick } = random() < 0.9 ? todaysLick(c, p, day) : { lick: pick(licks).id };
      const at = { day, lick, key: pick(c.keys).id };
      const { bars } = licks.find(({ id }) => id === lick)!;
      const x = random();
      if (x < 0.1) p = heardLick(c, p, at);
      else if (x < 0.35) p = learnBar(c, p, at, Math.floor(random() * bars.length), 60);
      else if (x < 0.4) p = loopedBar(c, p, at);
      else {
        const step = pick(['bass', 'drums'] as const);
        const tempo = random() < 0.4 ? tempoFor(p, lick, 'hear') : tempoFor(p, lick, step);
        p = applyLickResult(c, p, day, { lick, key: at.key, step, tempo, notesShown: random() < 0.1, result: random() < 0.6 ? 'clean' : pick(RESULTS), date: day });
        if (random() < 0.1) p = changeLickResult(c, p, day, pick(RESULTS));
        if (random() < 0.05) p = undoLickResult(p);
      }
    }
    if (random() < 0.3) p = endLick(c, p, day);
  }
  return p;
}
