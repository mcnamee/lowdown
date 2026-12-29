import { describe, expect, it } from 'vitest';
import { curriculum as c } from '../data/curriculum.ts';
import type { BoxId, ExerciseId } from '../data/types.ts';
import { chooseBox, endPractice, isDone, nextExercise, pickBox, startPractice, todaysPractice } from './practice.ts';
import { applyResult, isMastered } from './rules.ts';
import { addDays, noProgress, type FinishedGo, type Progress, type Result } from './types.ts';

const DAY = '2026-03-01';
const day = (n: number) => addDays(DAY, n);
const go = (p: Progress, box: BoxId, date: string, more: Partial<FinishedGo> = {}) =>
  applyResult(c, p, { box, exercise: 'anyStart', tempo: 70, shapeShown: false, result: 'nearly', date, ...more });

/** A box mastered on two dates of its own, without touching the count of practice days. */
function withMastered(p: Progress, ...boxes: BoxId[]): Progress {
  let now = p;
  for (const box of boxes)
    for (const date of ['2025-01-01', '2025-01-02'])
      for (const e of c.exercises) now = go(now, box, date, { exercise: e.id, tempo: e.targetTempo, result: 'clean' });
  return { ...now, practiceDays: p.practiceDays, lastPractised: p.lastPractised, practice: p.practice };
}

/** Plays one go of the picked box each day and returns the boxes. */
function playDays(p: Progress, count: number): [Progress, BoxId[]] {
  const picked: BoxId[] = [];
  let now = p;
  for (let i = 0; i < count; i++) {
    const box = pickBox(c, now, day(i));
    picked.push(box);
    now = go(now, box, day(i));
  }
  return [now, picked];
}

describe('choosing the box', () => {
  it('starts with Home in G', () => {
    expect(pickBox(c, noProgress(), DAY)).toBe('home:G');
  });

  it('starts three, then takes turns, and skips the return visit while nothing is mastered', () => {
    const [, picked] = playDays(noProgress(), 11);
    expect(picked).toEqual(
      ['G', 'A', 'D', 'G', 'A', 'D', 'G', 'A', 'D', 'G', 'A'].map((key) => `home:${key}`),
    );
  });

  it('opens Basement after one mastered box and Next Door after three', () => {
    const [p] = playDays(withMastered(noProgress(), 'home:G'), 2);
    expect(Object.keys(p.boxes)).toEqual(['home:G', 'home:A', 'home:D']);
    expect(pickBox(c, p, day(2))).toBe('basement:A');
    const [q] = playDays(withMastered(noProgress(), 'home:G', 'home:A', 'home:D'), 2);
    expect(pickBox(c, q, day(2))).toBe('nextDoor:G');
  });

  it('goes back to a mastered box on every fifth practice day', () => {
    const [, picked] = playDays(withMastered(noProgress(), 'home:G', 'home:A'), 15);
    const returns = picked.map((box, i) => (['home:G', 'home:A'].includes(box) ? i + 1 : 0)).filter(Boolean);
    expect(returns).toEqual([5, 10, 15]);
    expect([picked[4], picked[9], picked[14]]).toEqual(['home:G', 'home:A', 'home:G']);
  });

  it('counts days practised, not calendar days or goes', () => {
    let p = withMastered(noProgress(), 'home:G');
    for (const n of [0, 0, 0, 9, 9, 30]) p = go(p, 'home:A', day(n));
    expect(p.practiceDays).toBe(3);
    expect(pickBox(c, p, day(40))).not.toBe('home:G');
    p = go(p, 'home:A', day(40));
    expect(pickBox(c, p, day(41))).toBe('home:G');
  });

  it('a skipped return visit is not made up the next day', () => {
    let [p] = playDays(noProgress(), 5);
    p = withMastered(p, 'home:G');
    expect(pickBox(c, p, day(5))).not.toBe('home:G');
  });

  it('skips the return visit if that box is also the last one played, and does not carry it over', () => {
    let [p] = playDays(noProgress(), 3);
    // Home in G is mastered on day four, by the last go played.
    p = withMastered(p, 'home:G');
    p = { ...p, practiceDays: 4, lastPractised: day(3) };
    expect(p.boxes['home:G']!.lastGo).toBe(p.goCount);
    const fifth = pickBox(c, p, day(4));
    expect(fifth).toBe('basement:A');
    p = go(p, fifth, day(4));
    const [, picked] = playDays({ ...p, lastPractised: null }, 5);
    // Days six to ten: nothing until the next one is due.
    expect(picked.map((box) => box === 'home:G')).toEqual([false, false, false, false, true]);
  });

  it('counts a box the player picked as one of the three', () => {
    let p = go(noProgress(), 'nextDoor:Gb', DAY);
    p = go(p, 'home:G', day(1));
    p = go(p, 'home:A', day(2));
    expect(pickBox(c, p, day(3))).toBe('nextDoor:Gb');
  });

  it('with every box started, uses the longest ago, even with fewer than three left', () => {
    let p = withMastered(noProgress(), ...c.practiceOrder.slice(0, 34));
    p = go(p, 'basement:Gb', DAY);
    p = go(p, 'nextDoor:Gb', DAY);
    expect(pickBox(c, p, day(1))).toBe('basement:Gb');
  });

  it('with all 36 mastered, picks the one played longest ago', () => {
    let p = withMastered(noProgress(), ...c.practiceOrder);
    expect(c.practiceOrder.every((b) => isMastered(c, p, b))).toBe(true);
    p = go(p, 'home:G', DAY);
    expect(pickBox(c, p, day(1))).toBe('home:A');
  });
});

describe('today', () => {
  it('keeps the box all day, then picks again', () => {
    const p = go(noProgress(), 'home:G', DAY);
    expect(todaysPractice(c, p, DAY).box).toBe('home:G');
    expect(todaysPractice(c, p, day(1)).box).toBe('home:A');
  });
  it('lets the player change it, for the rest of the day', () => {
    const p = chooseBox(c, noProgress(), DAY, 'nextDoor:Db');
    expect(todaysPractice(c, p, DAY).box).toBe('nextDoor:Db');
    expect(todaysPractice(c, p, day(1)).box).toBe('home:G');
  });
  it('carries on a part-done practice, and starts a finished one again', () => {
    const p = go(startPractice(c, noProgress(), DAY), 'home:G', DAY);
    expect(startPractice(c, p, DAY).practice!.goes).toHaveLength(1);
    const ended = endPractice(p);
    expect(isDone(c, ended, ended.practice!)).toBe(true);
    expect(startPractice(c, ended, DAY).practice).toMatchObject({ done: false, goes: [{}] });
    const all = playThrough(p, () => 'nearly')[0];
    expect(isDone(c, all, all.practice!)).toBe(true);
    expect(startPractice(c, all, DAY).practice!.goes).toEqual([]);
  });
  it('stays one practice past midnight', () => {
    let p = go(startPractice(c, noProgress(), DAY), 'home:G', DAY);
    p = go(p, 'home:G', day(1));
    expect(p.practice).toMatchObject({ date: DAY, goes: [{}, {}] });
  });
});

function playThrough(start: Progress, answer: (e: ExerciseId, n: number) => Result, box: BoxId = 'home:G', date = DAY) {
  let p = start.practice?.box === box ? start : chooseBox(c, start, date, box);
  const order: ExerciseId[] = p.practice!.goes.map((g) => g.exercise);
  for (let e = nextExercise(c, p, p.practice!); e; e = nextExercise(c, p, p.practice!)) {
    order.push(e);
    p = go(p, box, date, { exercise: e, tempo: 100, result: answer(e, order.length) });
    if (order.length > 20) throw new Error('never ends');
  }
  return [p, order] as const;
}

describe('the 10 minutes', () => {
  const [S, O, I] = ['anyStart', 'anyOrder', 'inASong'];
  it('is at most two, three and two goes, ending with In a song', () => {
    expect(playThrough(noProgress(), () => 'nearly')[1]).toEqual([S, S, O, O, O, I, I]);
  });
  it('moves on as soon as an exercise gets its clean day', () => {
    expect(playThrough(noProgress(), () => 'clean')[1]).toEqual([S, O, I]);
    expect(playThrough(noProgress(), (_, n) => (n === 2 ? 'clean' : 'nearly'))[1]).toEqual([S, S, O, O, O, I, I]);
    expect(playThrough(noProgress(), (_, n) => (n === 4 ? 'clean' : 'nearly'))[1]).toEqual([S, S, O, O, I, I]);
  });
  it('plays a passed exercise once, so a return visit is three goes', () => {
    const p = withMastered(noProgress(), 'home:G');
    expect(playThrough(p, () => 'notYet')[1]).toEqual([S, O, I]);
  });
});
