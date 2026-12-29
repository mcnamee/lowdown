import { describe, expect, it } from 'vitest';
import { curriculum as c } from '../data/curriculum.ts';
import type { ExerciseId } from '../data/types.ts';
import { applyResult, changeResult, explain, setShowing } from './rules.ts';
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
        lines: ["One more clean go at 90 BPM, on another day, and it's passed."],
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
      next: { label: 'Next time', title: 'Home in A', line: 'Done for today.' },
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
  it('says when the shape goes back to hidden after a first go', () => {
    const shown = { tempo: 70, shapeShown: true } as const;
    expect(say(noProgress(), { ...shown, result: 'nearly' }).next).toMatchObject({ line: 'Same tempo. Go again.', hidesShape: true });
    expect(say(noProgress(), { ...shown, result: 'notYet' }).next).toMatchObject({ title: '60 BPM', hidesShape: true });
    // Clean has its own words. A box that starts showing stays showing. Hidden all along is no surprise.
    expect(say(noProgress(), { ...shown, result: 'clean' }).next.hidesShape).toBe(false);
    expect(say(setShowing(c, noProgress(), 'home:G', true), { ...shown, result: 'nearly' }).next.hidesShape).toBe(false);
    expect(say(noProgress(), { tempo: 70, result: 'nearly' }).next.hidesShape).toBe(false);
    // Nothing to say when another exercise is next.
    const last = play(play(noProgress(), { ...shown, result: 'nearly' }), { ...shown, result: 'nearly' });
    expect(say(last, { ...shown, result: 'nearly' }).next.hidesShape).toBe(false);
  });
  it('keeps what has been explained through a result and a change of result', () => {
    const p = explain(noProgress(), 'anyStart', 'anyOrder', 'anyStart');
    expect(p.explained).toEqual(['anyStart', 'anyOrder']);
    expect(changeResult(c, play(p), 'nearly').explained).toEqual(['anyStart', 'anyOrder']);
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
      next: { title: '50 BPM', line: 'Same tempo.' },
    });
  });
  it('at 50 BPM with the shape showing, says go again, not slow down', () => {
    const p = setShowing(c, noProgress(), 'home:G', true);
    expect(say(p, { result: 'notYet', tempo: 50, shapeShown: true })).toMatchObject({
      about: { title: "That's fine. Go again.", offerShape: false },
      next: { title: '50 BPM', line: 'Same tempo.' },
    });
  });
  it('a second Nearly in a row at 50 BPM offers the shape, if it is hidden', () => {
    const n = { tempo: 50, result: 'nearly' } as const;
    expect(say(noProgress(), n)).toMatchObject({ about: { title: 'No clean go yet', offerShape: false } });
    expect(say(play(noProgress(), n), n)).toMatchObject({
      about: { label: 'Any order, Home in G', title: 'Want to see the shape?', lines: [], offerShape: true },
      next: { title: '50 BPM', line: 'Same tempo.' },
    });
    const showing = setShowing(c, noProgress(), 'home:G', true);
    expect(say(play(showing, n), n)).toMatchObject({
      about: { label: 'Best clean tempo', offerShape: false },
      next: { title: '50 BPM', line: 'Same tempo. Go again.' },
    });
    // At 60 there is still somewhere slower to go.
    const at60 = { ...n, tempo: 60 };
    expect(say(play(noProgress(), at60), at60)).toMatchObject({ about: { offerShape: false }, next: { title: '50 BPM' } });
    // A Clean in between starts the count again.
    expect(say(play(play(noProgress(), n), { tempo: 50 }), n).about.offerShape).toBe(false);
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
