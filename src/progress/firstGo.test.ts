import { describe, expect, it } from 'vitest';
import { curriculum as c } from '../data/curriculum.ts';
import type { ExerciseId } from '../data/types.ts';
import { comingUp } from './practice.ts';
import { applyResult, explain, isShowing, setShowing, settingFor, shapeAgain, shapeFor } from './rules.ts';
import { noProgress, type Result } from './types.ts';

const DAY = '2026-03-02';
const G = 'home:G';
const hidden = setShowing(c, noProgress(), G, false);
const showing = setShowing(c, noProgress(), G, true);
const exercises = c.exercises.map((e) => e.id);

describe('the first ever go of an exercise', () => {
  it('shows the shape in any box, and remembers its own setting', () => {
    for (const box of c.practiceOrder)
      for (const exercise of exercises)
        expect(shapeFor(c, noProgress(), box, exercise)).toEqual({
          visible: true,
          firstGo: { showing: isShowing(c, noProgress(), box) },
        });
  });
  it('happens once for each exercise, not each box', () => {
    const p = explain(hidden, 'anyStart');
    expect(shapeFor(c, p, G, 'anyStart')).toEqual({ visible: false, firstGo: null });
    expect(shapeFor(c, p, 'home:A', 'anyStart')).toEqual({ visible: false, firstGo: null });
    expect(shapeFor(c, p, G, 'anyOrder').firstGo).not.toBeNull();
    expect(shapeFor(c, explain(showing, ...exercises), G, 'inASong')).toEqual({ visible: true, firstGo: null });
  });
  it('still happens for someone with results from before How this works', () => {
    const p = applyResult(c, noProgress(), { box: G, exercise: 'anyStart', tempo: 70, shapeShown: false, result: 'clean', date: DAY });
    expect(shapeFor(c, p, G, 'anyStart')).toEqual({ visible: true, firstGo: { showing: false } });
  });
  it('Start again keeps the shape as the player left it', () => {
    const p = explain(hidden, 'anyStart');
    const firstGo = { showing: false };
    expect(shapeAgain(c, p, G, { visible: true, firstGo })).toEqual({ visible: true, firstGo });
    expect(shapeAgain(c, p, G, { visible: false, firstGo })).toEqual({ visible: false, firstGo });
    // Any other go starts from the box's setting.
    expect(shapeAgain(c, p, G, { visible: true, firstGo: null }).visible).toBe(false);
  });
  it('hiding is saved for the box, and bringing it back restores what the box had', () => {
    expect(settingFor({ visible: false, firstGo: { showing: true } })).toBe(false);
    expect(settingFor({ visible: true, firstGo: { showing: false } })).toBe(false);
    expect(settingFor({ visible: true, firstGo: { showing: true } })).toBe(true);
    expect(settingFor({ visible: true, firstGo: null })).toBe(true);
    expect(settingFor({ visible: false, firstGo: null })).toBe(false);
  });
  it.each<[Result, number, boolean]>([
    ['clean', 100, false],
    ['nearly', 100, false],
    ['notYet', 90, false],
  ])('%s with the shape up never counts, and the box setting applies after', (result, nextTempo, after) => {
    const p = applyResult(c, explain(hidden, 'anyStart'), { box: G, exercise: 'anyStart', tempo: 100, shapeShown: true, result, date: DAY });
    expect(p.boxes[G]!.exercises.anyStart).toMatchObject({ nextTempo, cleanDays: [], bestClean: null });
    expect(p.practice!.goes).toEqual([{ exercise: 'anyStart', result, countedClean: false }]);
    expect(shapeFor(c, p, G, 'anyStart').visible).toBe(after);
  });
  it('a box that starts showing stays showing after Nearly', () => {
    const box = 'basement:A';
    const p = applyResult(c, explain(noProgress(), 'anyStart'), { box, exercise: 'anyStart', tempo: 70, shapeShown: true, result: 'nearly', date: DAY });
    expect(shapeFor(c, p, box, 'anyStart').visible).toBe(true);
  });
});

it('comingUp is what Start would play', () => {
  let p = noProgress();
  expect(comingUp(c, p, DAY)).toEqual({ box: G, exercise: 'anyStart' });
  const play = (exercise: ExerciseId) => {
    p = applyResult(c, p, { box: G, exercise, tempo: 100, shapeShown: false, result: 'clean', date: DAY });
  };
  play('anyStart');
  expect(comingUp(c, p, DAY)).toEqual({ box: G, exercise: 'anyOrder' });
  play('anyOrder');
  play('inASong');
  expect(comingUp(c, p, DAY)).toEqual({ box: G, exercise: 'anyStart' });
});
