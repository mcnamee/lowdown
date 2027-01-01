import { describe, expect, it } from 'vitest';
import { curriculum as c } from '../data/curriculum.ts';
import { DAY, day, goIn, playDay, playNext, settled, withMastered } from './play.testing.ts';
import { chooseKey, chooseShape, endPractice, practiseThis, todaysPractice } from './practice.ts';
import { endLick, heardLick } from './licks.ts';
import { labelFor, rowsFor } from './today.ts';
import type { Progress } from './types.ts';

const rows = (p: Progress, date = DAY) =>
  rowsFor(c, p, todaysPractice(c, p, date)).map(({ when, name, line }) => `${when} / ${name} / ${line}`);
const label = (p: Progress, date = DAY) => labelFor(c, p, todaysPractice(c, p, date), date);
const nearly = () => 'nearly' as const;
const clean = () => 'clean' as const;

describe('the parts on Today', () => {
  it('on a first day: a new shape, moved off open strings', () => {
    expect(rows(settled())).toEqual([
      "First / Major scale / Warm up in today's key",
      'Then, new shape / Minor scale / Key of E',
      'Then / In a song / Key of G, then E',
    ]);
  });
  it('on a first day in a key without open strings', () => {
    expect(rows(chooseKey(c, settled(), DAY, 'D'))[1]).toBe('Then, new shape / Minor scale / See it first');
  });
  it('on a later day', () => {
    const [p] = playDay(playDay(settled(), DAY, clean)[0], day(1), nearly);
    expect(rows(p, day(2))).toEqual([
      'First / Major scale / 1 of 12 keys filled',
      'Then, new shape / Minor scale / 3 of 9 done',
      'Then / In a song / Both shapes together',
    ]);
  });
  it('in a key with open strings, picked by hand', () => {
    expect(rows(chooseKey(c, settled(), DAY, 'G'))[1]).toBe('Then, new shape / Minor scale / Open strings');
    expect(rows(chooseKey(c, settled(), DAY, 'F'))[0]).toBe('First / Major scale / Open strings');
    const played = goIn(settled(), 'major', 'F', 'anyStart', day(-1));
    expect(rows(chooseKey(c, played, DAY, 'F'))[0]).toBe("First / Major scale / Warm up in today's key");
  });
  it('part-way through', () => {
    let p = playNext(settled(), DAY, clean);
    expect(rows(p)[0]).toBe("Next / Major scale / Warm up in today's key");
    p = playNext(p, DAY, clean);
    expect(rows(p).map((row) => row.split(' /')[0])).toEqual(['Done', 'Next, new shape', 'Then']);
  });
  const whens = (p: Progress) => rows(p).map((row) => row.split(' /')[0]);
  it('when stopped early, says what was never played', () => {
    let p = playNext(settled(), DAY, clean);
    expect(whens(endPractice(p))).toEqual(['Done', 'Not today', 'Not today']);
    expect(label(endPractice(p))).toBe("Done for today. Today's key");
    for (let i = 0; i < 2; i++) p = playNext(p, DAY, clean);
    expect(whens(endPractice(p))).toEqual(['Done', 'Done', 'Not today']);
    // Begun from one shape, so the Major scale is what was missed.
    const shapeFirst = endPractice(playNext(practiseThis(c, settled(), DAY, 'blues', 'D'), DAY, nearly));
    expect(rows(shapeFirst)).toEqual(['Done / Blues scale / 0 of 9 done', 'Not today / Major scale / 0 of 12 keys filled', 'Not today / In a song / Both shapes together']);
  });
  it('when all three are finished, with the lick left and then without', () => {
    const over = playDay(settled(), DAY, nearly)[0];
    for (const p of [over, endPractice(over)]) {
      expect(whens(p)).toEqual(['Done', 'Done', 'Done']);
      expect(label(p)).toBe("Practice done. Today's key");
    }
    expect(label(endLick(c, heardLick(c, over, { day: DAY, lick: 'earlyBird', key: 'G' }), DAY))).toBe("Done for today. Today's key");
  });
  it('on a return visit', () => {
    const p = chooseShape(c, withMastered(settled(), 'majorFromTwo'), DAY, 'majorFromTwo');
    expect(rows(p)[1]).toBe('Then, back to / Major from the 2 / Keep it fresh.');
  });
  it('puts the shape first after Practise this one', () => {
    const p = playNext(practiseThis(c, settled(), DAY, 'blues', 'D'), DAY, nearly);
    expect(rows(p)).toEqual([
      'Next, new shape / Blues scale / 0 of 9 done',
      "Then / Major scale / Warm up in today's key",
      'Then / In a song / Both shapes together',
    ]);
  });
  it('with every key filled, and the shape mastered today', () => {
    let p = settled();
    c.keyOrder.forEach((key, i) => (p = goIn(p, 'major', key, 'anyOrder', day(i - 20))));
    expect(rows(p)[0]).toBe('First / Major scale / All 12 keys filled');
    for (let i = 0; i < 3; i++) [p] = playDay(p, day(i), clean);
    expect(rows(p, day(2))[1]).toBe('Done / Minor scale / Yours, in every key');
  });
  it('names both keys in the order In a song plays them, for every shape that moves', () => {
    const moving = c.boxes.filter((b) => b.openStringBox && b.shape !== 'major');
    expect(moving.length).toBeGreaterThan(5);
    for (const { shape, key } of moving) {
      const ready = chooseShape(c, settled(), DAY, shape);
      let p: Progress = { ...ready, practice: { ...ready.practice!, key } };
      const line = rows(p)[2];
      [p] = playDay(p, DAY, nearly);
      const songs = p.practice!.goes.filter((go) => go.exercise === 'inASong');
      const [first, second] = songs.map((go) => c.keys.find((k) => k.id === go.key)!.name);
      expect(songs).toHaveLength(2);
      expect(line).toBe(`Then / In a song / Key of ${first}, then ${second}`);
    }
  });
  it('stops talking about a warm up once it is played', () => {
    expect(rows(playDay(settled(), DAY, nearly)[0])[0]).toBe('Done / Major scale / 0 of 12 keys filled');
  });
  it('shows the nine marks from the first one earned', () => {
    const marked = (p: Progress) => rowsFor(c, p, todaysPractice(c, p, DAY)).map((row) => row.marked);
    expect(marked(settled())).toEqual([false, false, false]);
    expect(marked(playNext(settled(), DAY, nearly))).toEqual([false, false, false]);
    expect(marked(goIn(settled(), 'major', 'G', 'anyStart', DAY))).toEqual([true, false, false]);
    expect(marked(chooseKey(c, goIn(settled(), 'minor', 'D', 'anyStart', day(-1)), DAY, 'D'))).toEqual([false, true, false]);
    expect(marked(withMastered(settled(), 'major'))).toEqual([true, false, false]);
  });
  it('marks the shapes that sit on the 6', () => {
    const onTheSix = c.shapes.slice(1).filter(({ id }) => rowsFor(c, settled(), chooseShape(c, settled(), DAY, id).practice!)[1]!.onTheSix);
    expect(onTheSix.map((s) => s.name)).toEqual(['Minor scale', 'Blues scale', 'Minor from the 3']);
  });
});

describe('the label', () => {
  it('has one thing to say at a time', () => {
    const played = playDay(settled(), DAY, nearly)[0];
    expect(label(settled())).toBe("Today's key");
    expect(label(played, day(6))).toBe("Today's key");
    expect(label(played, day(7))).toBe("Good to see you. Today's key");
    const all = withMastered(played, ...c.shapes.map((s) => s.id));
    expect(label(all, day(7))).toBe('All six are yours. Keep them sharp.');
    expect(label(all)).toBe("Practice done. Today's key");
  });
});
