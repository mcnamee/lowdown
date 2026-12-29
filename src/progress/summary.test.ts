import { describe, expect, it } from 'vitest';
import { curriculum as c } from '../data/curriculum.ts';
import type { ExerciseId } from '../data/types.ts';
import { applyResult, setShowing } from './rules.ts';
import { summarise } from './summary.ts';
import { noProgress, type FinishedGo, type Progress } from './types.ts';

const base: FinishedGo = { box: 'home:G', exercise: 'anyOrder', tempo: 90, shapeShown: false, result: 'clean', date: '2026-03-02' };
const play = (p: Progress, go: Partial<FinishedGo> = {}) => applyResult(c, p, { ...base, ...go });
const say = (p: Progress, go: Partial<FinishedGo> = {}) => summarise(c, p, play(p, go), { ...base, ...go });
const freshDay = (p: Progress): Progress => ({ ...p, practice: null });
const dayOf = (p: Progress, date: string, exercises: ExerciseId[] = ['anyStart', 'anyOrder', 'inASong']) =>
  freshDay(exercises.reduce((now, exercise) => play(now, { exercise, tempo: 100, date }), p));

describe('result saved', () => {
  it('first clean day', () => {
    expect(say(noProgress())).toMatchObject({
      headline: 'Clean.',
      about: {
        label: 'Any order, Home in G',
        title: '1 of 2 days',
        days: 1,
        lines: ["One more clean go at 90 BPM, on another day, and it's yours."],
      },
      next: { label: 'Next', title: 'In a song', line: 'Home in G, 70 BPM.' },
      nextExercise: 'inASong',
    });
  });
  it('already counted today', () => {
    const p = freshDay(play(noProgress()));
    expect(say(p).about).toMatchObject({ title: '1 of 2 days', lines: ['Today is already counted. Come back another day.'] });
  });
  it('second day', () => {
    expect(say(dayOf(noProgress(), '2026-03-01', ['anyOrder']))).toMatchObject({ about: { title: 'Passed', days: null } });
  });
  it('box mastered on the last go, then the next box', () => {
    let p = dayOf(noProgress(), '2026-03-01');
    p = play(play(p, { exercise: 'anyStart', tempo: 100 }), { exercise: 'anyOrder' });
    expect(say(p, { exercise: 'inASong', tempo: 100 })).toMatchObject({
      headline: 'Home in G is yours.',
      about: { title: 'Mastered', tick: true },
      next: { title: 'Home in A' },
      nextExercise: null,
    });
  });
  it('clean, below target', () => {
    expect(say(noProgress(), { tempo: 80 })).toMatchObject({
      about: { label: 'Best clean tempo', title: '80 BPM' },
      next: { title: '90 BPM', line: 'Same again, a touch quicker.' },
    });
  });
  it('clean, shape showing', () => {
    const p = setShowing(c, noProgress(), 'home:G', true);
    expect(say(p, { shapeShown: true })).toMatchObject({
      about: { title: 'Now hide it.' },
      next: { title: '90 BPM', line: 'Same tempo, shape hidden.' },
    });
  });
  it('nearly, once then twice', () => {
    const n = { tempo: 80, result: 'nearly' } as const;
    expect(say(noProgress(), n)).toMatchObject({
      headline: 'Nearly.',
      about: { label: 'Best clean tempo', title: 'No clean go yet' },
      next: { title: '80 BPM', line: 'Same tempo. Go again.' },
    });
    expect(say(play(noProgress(), n), n).next).toMatchObject({ title: '70 BPM', line: 'A touch slower.' });
  });
  it('not yet, and at 50 BPM', () => {
    expect(say(noProgress(), { result: 'notYet' })).toMatchObject({
      headline: 'Not yet.',
      about: { title: "That's fine. Slow it down.", lines: ['If your hand hurts, stop for the day.'], offerShape: false },
      next: { title: '80 BPM' },
    });
    expect(say(noProgress(), { result: 'notYet', tempo: 50 })).toMatchObject({
      about: { title: 'Want to see the shape?', offerShape: true, lines: ['If your hand hurts, stop for the day.'] },
      next: { title: '50 BPM' },
    });
  });
  it('a return visit never shows clean days', () => {
    const p = dayOf(dayOf(noProgress(), '2026-02-01'), '2026-02-02');
    const about = (result: FinishedGo['result']) => say(p, { result }).about;
    expect(about('clean')).toMatchObject({ title: 'Still mastered', tick: true, days: null, lines: ['Still got it.'] });
    expect(about('nearly').lines).toEqual(['This one stays yours.']);
    expect(about('notYet').lines).toEqual(['This one stays yours. If your hand hurts, stop for the day.']);
    expect(say(p, { exercise: 'inASong', result: 'nearly' }).next).toMatchObject({
      title: 'Done for today.',
      line: 'Home in G is still yours.',
    });
  });
  it('practice over', () => {
    const p = play(noProgress(), { exercise: 'inASong', result: 'nearly' });
    expect(say(p, { exercise: 'inASong', result: 'nearly' })).toMatchObject({
      next: { title: 'Done for today.', line: '2 goes. Home in G.' },
      nextExercise: null,
    });
  });
});
