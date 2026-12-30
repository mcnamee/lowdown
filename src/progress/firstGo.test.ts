import { describe, expect, it } from 'vitest';
import { curriculum as c } from '../data/curriculum.ts';
import { boxIdOf } from '../music/neck.ts';
import { DAY, goIn } from './play.testing.ts';
import { comingUp } from './practice.ts';
import { cleanKeys, explain, isShowing, setShowing, settingFor, shapeAgain, shapeFor } from './rules.ts';
import { noProgress, type Result } from './types.ts';

const G = 'major:G';
const hidden = setShowing(c, noProgress(), 'major', false);
const showing = setShowing(c, noProgress(), 'major', true);
const exercises = c.exercises.map((e) => e.id);

describe('the first ever go of an exercise', () => {
  it('shows the shape in any shape and key, and remembers the setting', () => {
    for (const box of c.boxes.map(boxIdOf))
      for (const exercise of exercises)
        expect(shapeFor(c, noProgress(), box, exercise)).toEqual({
          visible: true,
          justThisGo: { showing: isShowing(c, noProgress(), box.split(':')[0]!) },
        });
  });
  it('happens once for each exercise, not each shape or key', () => {
    const p = explain(hidden, 'anyStart');
    expect(shapeFor(c, p, G, 'anyStart')).toEqual({ visible: false, justThisGo: null });
    expect(shapeFor(c, p, 'major:A', 'anyStart')).toEqual({ visible: false, justThisGo: null });
    expect(shapeFor(c, p, G, 'anyOrder').justThisGo).not.toBeNull();
    expect(shapeFor(c, explain(showing, ...exercises), G, 'inASong')).toEqual({ visible: true, justThisGo: null });
  });
  it('Start again keeps the shape as the player left it', () => {
    const p = explain(hidden, 'anyStart');
    const justThisGo = { showing: false };
    expect(shapeAgain(c, p, G, { visible: true, justThisGo })).toEqual({ visible: true, justThisGo });
    expect(shapeAgain(c, p, G, { visible: false, justThisGo })).toEqual({ visible: false, justThisGo });
    // Any other go starts from the shape's setting.
    expect(shapeAgain(c, p, G, { visible: true, justThisGo: null }).visible).toBe(false);
  });
  it('hiding is saved for the shape, and bringing it back restores what the shape had', () => {
    expect(settingFor({ visible: false, justThisGo: { showing: true } })).toBe(false);
    expect(settingFor({ visible: true, justThisGo: { showing: false } })).toBe(false);
    expect(settingFor({ visible: true, justThisGo: { showing: true } })).toBe(true);
    expect(settingFor({ visible: true, justThisGo: null })).toBe(true);
    expect(settingFor({ visible: false, justThisGo: null })).toBe(false);
  });
  it.each<[Result, number]>([
    ['clean', 90],
    ['nearly', 90],
    ['notYet', 80],
  ])('%s with the shape up earns and fills nothing, and the setting applies after', (result, nextTempo) => {
    const p = goIn(explain(hidden, 'anyOrder'), 'major', 'G', 'anyOrder', DAY, { shapeShown: true, result });
    expect(p.shapes.major!.exercises.anyOrder).toMatchObject({ nextTempo, cleanKeys: [], bestClean: null });
    expect(p.practice!.goes).toEqual([{ shape: 'major', key: 'G', exercise: 'anyOrder', cleanKey: false }]);
    expect(p.filledKeys).toEqual([]);
    expect(shapeFor(c, p, G, 'anyOrder').visible).toBe(false);
  });
  it('a new shape stays showing after Nearly', () => {
    const p = goIn(explain(noProgress(), 'anyStart'), 'minor', 'A', 'anyStart', DAY, { shapeShown: true, result: 'nearly' });
    expect(shapeFor(c, p, 'minor:A', 'anyStart').visible).toBe(true);
    expect(cleanKeys(p, 'minor', 'anyStart')).toEqual([]);
  });
});

it('comingUp is what Start would play', () => {
  let p = noProgress();
  expect(comingUp(c, p, DAY)).toEqual({ box: G, exercise: 'anyStart' });
  p = goIn(p, 'major', 'G', 'anyStart', DAY);
  expect(comingUp(c, p, DAY)).toEqual({ box: G, exercise: 'anyOrder' });
  p = goIn(p, 'major', 'G', 'anyOrder', DAY);
  expect(comingUp(c, p, DAY)).toEqual({ box: 'minor:E', exercise: 'anyStart' });
});
