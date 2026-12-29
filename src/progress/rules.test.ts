import { describe, expect, it } from 'vitest';
import { curriculum as c } from '../data/curriculum.ts';
import type { BoxId, ExerciseId } from '../data/types.ts';
import { boxStatus, changeResult, applyResult, isMastered, isShowing, nextPattern, nextTempo, setShowing, undoResult } from './rules.ts';
import { localDate, noProgress, type FinishedGo, type Progress } from './types.ts';

const base: FinishedGo = {
  box: 'home:G',
  exercise: 'anyStart',
  tempo: 100,
  shapeShown: false,
  result: 'clean',
  date: '2026-03-01',
};
const play = (p: Progress, ...goes: Partial<FinishedGo>[]) =>
  goes.reduce((now, go) => applyResult(c, now, { ...base, ...go }), p);
const target = (id: ExerciseId) => c.exercises.find((e) => e.id === id)!.targetTempo;
const master = (p: Progress, box: BoxId, dates = ['2026-01-01', '2026-01-02']) =>
  play(p, ...dates.flatMap((date) => c.exercises.map((e) => ({ box, exercise: e.id, tempo: e.targetTempo, date }))));
const anyStart = (p: Progress) => p.boxes['home:G']!.exercises.anyStart!;

describe('tempo', () => {
  const next = (...goes: Partial<FinishedGo>[]) => nextTempo(c, play(noProgress(), ...goes), 'home:G', 'anyStart');

  it('starts at 70, 60 and 70', () => {
    expect(c.exercises.map((e) => nextTempo(c, noProgress(), 'home:G', e.id))).toEqual([70, 60, 70]);
  });
  it('Clean, hidden, below target: 10 faster, never past the target', () => {
    expect(next({ tempo: 70 })).toBe(80);
    expect(next({ tempo: 90 })).toBe(100);
    expect(next({ tempo: 95 })).toBe(100);
  });
  it('Clean, hidden, at or above target: the same', () => {
    expect(next({ tempo: 100 })).toBe(100);
    expect(next({ tempo: 120 })).toBe(120);
  });
  it('Clean, showing: the same tempo, then hidden', () => {
    const p = play(setShowing(c, noProgress(), 'home:G', true), { tempo: 70, shapeShown: true });
    expect(nextTempo(c, p, 'home:G', 'anyStart')).toBe(70);
    expect(isShowing(c, p, 'home:G')).toBe(false);
  });
  it('Nearly: the same once, slower the second time, then counts again from zero', () => {
    const n = { tempo: 80, result: 'nearly' } as const;
    expect(next(n)).toBe(80);
    expect(next(n, n)).toBe(70);
    expect(next(n, n, { ...n, tempo: 70 })).toBe(70);
    expect(next(n, n, { ...n, tempo: 70 }, { ...n, tempo: 70 })).toBe(60);
  });
  it('Clean and Not yet reset the Nearly count', () => {
    const n = { tempo: 80, result: 'nearly' } as const;
    expect(next(n, { tempo: 80 }, n)).toBe(80);
    expect(next(n, { tempo: 80, result: 'notYet' }, n)).toBe(80);
    expect(next(n, { tempo: 80, shapeShown: true }, n)).toBe(80);
  });
  it('Not yet: 10 slower, but never below 50', () => {
    expect(next({ tempo: 80, result: 'notYet' })).toBe(70);
    expect(next({ tempo: 50, result: 'notYet' })).toBe(50);
  });
  it('is remembered for each exercise in each box', () => {
    const p = play(noProgress(), { tempo: 80 }, { tempo: 60, exercise: 'anyOrder' }, { tempo: 70, box: 'home:A' });
    expect(nextTempo(c, p, 'home:G', 'anyStart')).toBe(90);
    expect(nextTempo(c, p, 'home:G', 'anyOrder')).toBe(70);
    expect(nextTempo(c, p, 'home:A', 'anyStart')).toBe(80);
  });
});

describe('head start', () => {
  const passed = play(noProgress(), { date: '2026-03-01' }, { date: '2026-03-02' });
  it('starts 10 below target in other keys of the same shape', () => {
    expect(nextTempo(c, passed, 'home:A', 'anyStart')).toBe(90);
  });
  it('needs a pass, and is only for that exercise and shape', () => {
    expect(nextTempo(c, play(noProgress(), {}), 'home:A', 'anyStart')).toBe(70);
    expect(nextTempo(c, passed, 'home:A', 'anyOrder')).toBe(60);
    expect(nextTempo(c, passed, 'basement:A', 'anyStart')).toBe(70);
  });
  it('leaves a box that has been played alone', () => {
    const p = play(noProgress(), { box: 'home:A', tempo: 70, result: 'nearly' }, {}, { date: '2026-03-02' });
    expect(nextTempo(c, p, 'home:A', 'anyStart')).toBe(70);
  });
  it('never goes to an open-string box', () => {
    expect(nextTempo(c, passed, 'home:F', 'anyStart')).toBe(70);
    expect(nextTempo(c, passed, 'home:E', 'anyStart')).toBe(70);
  });
});

describe('clean days and mastered', () => {
  it('needs two different dates', () => {
    const twice = play(noProgress(), {}, {});
    expect(anyStart(twice).cleanDays).toEqual(['2026-03-01']);
    expect(anyStart(play(twice, { date: '2026-03-02' })).cleanDays).toHaveLength(2);
  });
  it('never counts a go with the shape showing, or below target', () => {
    const p = play(noProgress(), { shapeShown: true }, { tempo: 90 }, { tempo: 120, result: 'nearly' });
    expect(anyStart(p).cleanDays).toEqual([]);
  });
  it('counts a go above target', () => {
    expect(anyStart(play(noProgress(), { tempo: 110 })).cleanDays).toHaveLength(1);
  });
  it('masters a box only when all three exercises have two days', () => {
    const days = ['2026-03-01', '2026-03-02'];
    let p = noProgress();
    const goes = days.flatMap((date) => c.exercises.map((e) => ({ exercise: e.id, tempo: target(e.id), date })));
    goes.forEach((go, i) => {
      p = play(p, go);
      expect(isMastered(c, p, 'home:G')).toBe(i === goes.length - 1);
    });
    expect(boxStatus(c, p, 'home:G')).toBe('mastered');
  });
  it('is not mastered by six clean goes on one date, or two dates with the shape showing', () => {
    expect(isMastered(c, master(noProgress(), 'home:G', ['2026-03-01', '2026-03-01']), 'home:G')).toBe(false);
    const shown = c.exercises.flatMap((e) =>
      ['2026-03-01', '2026-03-02'].map((date) => ({ exercise: e.id, tempo: 100, date, shapeShown: true })),
    );
    expect(isMastered(c, play(noProgress(), ...shown), 'home:G')).toBe(false);
  });
  it('stays mastered after a miss on a return visit, while the tempo still drops', () => {
    const p = master(noProgress(), 'home:G');
    const after = play(p, { result: 'notYet', date: '2026-03-09' });
    expect(boxStatus(c, after, 'home:G')).toBe('mastered');
    expect(anyStart(after).cleanDays).toEqual(anyStart(p).cleanDays);
    expect(nextTempo(c, after, 'home:G', 'anyStart')).toBe(90);
  });
  it('keeps the best clean tempo from hidden goes only', () => {
    const p = play(noProgress(), { tempo: 80 }, { tempo: 130, shapeShown: true }, { tempo: 70 }, { tempo: 90, result: 'nearly' });
    expect(anyStart(p).bestClean).toBe(80);
  });
});

describe('showing the shape', () => {
  it('starts hidden, except new shapes and the six open-string boxes', () => {
    const showing = c.boxes.filter((b) => b.shape === 'home').map((b) => `home:${b.key}` as BoxId);
    expect(showing.filter((b) => isShowing(c, noProgress(), b)).sort()).toEqual(['home:E', 'home:F']);
    expect(isShowing(c, noProgress(), 'basement:A')).toBe(true);
    const p = play(noProgress(), { box: 'basement:A', tempo: 70, result: 'nearly', shapeShown: true });
    expect(isShowing(c, p, 'basement:A')).toBe(true);
    expect(isShowing(c, p, 'basement:D')).toBe(false);
    expect(isShowing(c, p, 'basement:G')).toBe(true);
    expect(isShowing(c, p, 'nextDoor:G')).toBe(true);
  });
  it('hides for all exercises after the first Clean, and can be switched on again', () => {
    const p = play(noProgress(), { box: 'basement:A', tempo: 70, shapeShown: true });
    expect(isShowing(c, p, 'basement:A')).toBe(false);
    expect(isShowing(c, setShowing(c, p, 'basement:A', true), 'basement:A')).toBe(true);
  });
  it('switching it on does not start the box', () => {
    expect(boxStatus(c, setShowing(c, noProgress(), 'home:A', true), 'home:A')).toBe('notStarted');
  });
});

it('song patterns move on after each Clean only: A, B, C, A', () => {
  let p = noProgress();
  const seen = [nextPattern(c, p, 'home:G')];
  for (const result of ['clean', 'nearly', 'notYet', 'clean', 'clean'] as const) {
    p = play(p, { exercise: 'inASong', result });
    seen.push(nextPattern(c, p, 'home:G'));
  }
  expect(seen.join('')).toBe('ABBBCA');
  expect(nextPattern(c, play(noProgress(), {}), 'home:G')).toBe('A');
});

describe('changing a result', () => {
  it('gives exactly what the new answer would have given', () => {
    const start = play(noProgress(), { tempo: 80 }, { date: '2026-03-02', box: 'home:A' });
    for (const first of ['clean', 'nearly', 'notYet'] as const)
      for (const second of ['clean', 'nearly', 'notYet'] as const) {
        const go = { date: '2026-03-03', exercise: 'inASong', result: first } as const;
        expect(changeResult(c, play(start, go), second)).toEqual(play(start, { ...go, result: second }));
      }
  });
  it('works on the very first go', () => {
    expect(undoResult(play(noProgress(), {}))).toEqual(noProgress());
  });
  it('can take back the go that mastered a box', () => {
    const p = changeResult(c, master(noProgress(), 'home:G'), 'nearly');
    expect(isMastered(c, p, 'home:G')).toBe(false);
  });
});

it('never changes the progress it is given', () => {
  const p = master(noProgress(), 'home:G');
  const copy = structuredClone(p);
  play(p, { result: 'notYet' });
  changeResult(c, p, 'nearly');
  expect(p).toEqual(copy);
});

it('uses the phone calendar for dates, not UTC', () => {
  expect(localDate(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05');
  expect(localDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
});
