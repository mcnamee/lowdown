import { describe, expect, it } from 'vitest';
import { curriculum as c } from '../data/curriculum.ts';
import type { ExerciseId, KeyId, ShapeId } from '../data/types.ts';
import { todaysLick } from './licks.ts';
import { DAY, day, goIn, playDay, playNext, settled, withMastered } from './play.testing.ts';
import { chooseKey, chooseShape } from './practice.ts';
import { explain, setShowing, undoResult } from './rules.ts';
import { summarise } from './summary.ts';
import { noProgress, type FinishedGo, type Progress } from './types.ts';

type Turn = Partial<Omit<FinishedGo, 'box'>> & { shape?: ShapeId; key?: KeyId };
const play = (p: Progress, turn: Turn = {}) => {
  const { shape = 'major', key = 'G', exercise = 'anyOrder', date = DAY, ...more } = turn;
  return goIn(p, shape, key, exercise, date, more);
};
/** The words after the last go. */
/** The day's lick is over too, so what follows is the next practice. */
const lickDone = (p: Progress, date: string): Progress => ({ ...p, licks: { ...p.licks, today: { ...todaysLick(c, p, date), done: true } } });
const saved = (after: Progress) => summarise(c, undoResult(c, after), after, after.last!.go);
const say = (p: Progress, turn?: Turn) => saved(play(p, turn));
/** Clean keys in the Minor scale, one a day, before today. */
const earned = (exercise: ExerciseId, ...keys: KeyId[]) => (p: Progress) =>
  keys.reduce((now, key, i) => ({ ...play(now, { shape: 'minor', exercise, key, date: day(i - 9) }), practice: null }), p);
const onMinor = { shape: 'minor', exercise: 'inASong', key: 'Eb' } as const;

describe('the first tile', () => {
  it('a clean key: first, second, and all three', () => {
    expect(say(settled(), onMinor)).toMatchObject({
      headline: 'Clean.',
      won: null,
      about: { label: 'Minor scale, In a song', title: '1 of 3 keys', marks: ['Eb'], lines: ['Two more, in other keys on other days.'] },
    });
    expect(say(earned('inASong', 'A')(settled()), onMinor).about).toMatchObject({
      title: '2 of 3 keys',
      marks: ['A', 'Eb'],
      lines: ['One more, in another key on another day.'],
    });
    expect(say(earned('inASong', 'A', 'D')(settled()), onMinor).about).toMatchObject({
      title: 'All 3 keys',
      marks: ['A', 'D', 'Eb'],
      lines: ['1 of 3 exercises done.'],
    });
  });
  it('already counted, by day and by key, with the day first', () => {
    const today = play(earned('inASong', 'A')(settled()), onMinor);
    expect(say(today, { ...onMinor, key: 'F' }).about).toMatchObject({
      title: '2 of 3 keys',
      lines: ['Today is already counted. Try another key tomorrow.'],
    });
    expect(say(today, onMinor).about.lines).toEqual(['Today is already counted. Try another key tomorrow.']);
    expect(say(today, { ...onMinor, date: day(1) }).about).toMatchObject({
      title: '2 of 3 keys',
      marks: ['A', 'Eb'],
      lines: ['E flat is already counted. Try another key.'],
    });
  });
  it('Clean again, with the exercise already done', () => {
    expect(say(earned('inASong', 'A', 'D', 'F')(settled()), onMinor).about).toMatchObject({
      title: 'Still got it.',
      marks: null,
      lines: ['In a song: all 3 keys.'],
    });
  });
  it('a key filled, with and without the Major scale still to master', () => {
    expect(say(settled(), { key: 'Eb' }).about).toMatchObject({
      label: 'Major scale, Any order',
      title: 'E flat is filled.',
      lines: ['1 of 12 keys. Any order: 1 of 3 keys.'],
    });
    const mastered = withMastered(settled(), 'major');
    expect(say(mastered, { key: 'Eb' }).about).toMatchObject({ title: 'E flat is filled.', lines: ['1 of 12 keys.'] });
    // Filled before, so it says what it always says.
    expect(say({ ...mastered, filledKeys: ['Eb'] }, { key: 'Eb' }).about).toMatchObject({ title: 'Still mastered', lines: ['Still got it.'] });
  });
  it('below target, showing, Nearly and Not yet', () => {
    expect(say(settled(), { tempo: 80 }).about).toMatchObject({ label: 'Major scale, Any order', title: 'Best 80 BPM' });
    expect(say(settled(), { tempo: 80, result: 'nearly' }).about).toMatchObject({ label: 'Major scale, Any order', title: 'No clean go yet' });
  });
  describe('only gives an order when the next go is the same thing again', () => {
    const HURTS = 'If your hand hurts, stop for the day.';
    // After this, the Major scale's Any order is played twice.
    const warm = play(settled(), { exercise: 'anyStart' });
    const twice = play(warm, { result: 'nearly' });
    const showing = (p: Progress) => setShowing(c, p, 'major', true);
    const lastGo = (more: Partial<FinishedGo>) => {
      let p = settled();
      while (p.practice?.goes.length !== 7) p = playNext(p, DAY, () => 'nearly');
      const said = say(p, { shape: 'minor', key: 'E', exercise: 'inASong', ...more });
      expect(said.nextGo).toBeNull();
      return said.about;
    };
    it('Not yet', () => {
      const notYet = { result: 'notYet', tempo: 80 } as const;
      expect(say(warm, notYet)).toMatchObject({
        headline: 'Not yet.',
        about: { label: 'Major scale, Any order', title: "That's fine. Slow it down.", lines: [HURTS], offerShape: false },
      });
      const later = { title: "That's fine.", lines: [`It's slower next time. ${HURTS}`] };
      // Another exercise, another shape, and nothing left.
      expect(say(settled(), { ...notYet, exercise: 'anyStart' }).about).toMatchObject(later);
      expect(say(twice, notYet).about).toMatchObject(later);
      expect(lastGo(notYet)).toMatchObject(later);
    });
    it('Not yet at the slowest tempo, with the shape showing', () => {
      const slowest = { result: 'notYet', tempo: 50, shapeShown: true } as const;
      expect(say(showing(warm), slowest).about).toMatchObject({ title: "That's fine. Go again.", lines: [HURTS] });
      const later = { title: "That's fine.", lines: [HURTS], offerShape: false };
      expect(say(showing(settled()), { ...slowest, exercise: 'anyStart' }).about).toMatchObject(later);
      expect(say(showing(twice), slowest).about).toMatchObject(later);
      expect(lastGo(slowest)).toMatchObject(later);
    });
    it('Clean with the shape showing', () => {
      const shown = { tempo: 60, shapeShown: true } as const;
      expect(say(warm, shown).about.title).toBe('Now hide it.');
      expect(say(settled(), { ...shown, exercise: 'anyStart' }).about.title).toBe('Next time, hidden.');
      expect(say(twice, shown).about.title).toBe('Next time, hidden.');
      expect(lastGo(shown).title).toBe('Next time, hidden.');
    });
  });
  it('at 50 BPM offers the shape, if it is hidden', () => {
    const warm = play(settled(), { exercise: 'anyStart' });
    expect(say(warm, { result: 'notYet', tempo: 50 })).toMatchObject({
      about: { title: 'Want to see the shape?', offerShape: true, lines: ['If your hand hurts, stop for the day.'] },
      next: { title: '50 BPM', lines: ['Same tempo.'] },
    });
    const showing = setShowing(c, warm, 'major', true);
    expect(say(showing, { result: 'notYet', tempo: 50, shapeShown: true })).toMatchObject({
      about: { title: "That's fine. Go again.", offerShape: false },
      next: { title: '50 BPM', lines: ['Same tempo.'] },
    });
    const n = { tempo: 50, result: 'nearly' } as const;
    expect(say(settled(), n).about).toMatchObject({ title: 'No clean go yet', offerShape: false });
    // A second Nearly in a row. The next go is another shape by then, so nothing is said about this tempo.
    expect(say(play(settled(), n), n).about).toMatchObject({ label: 'Major scale, Any order', title: 'Want to see the shape?', offerShape: true });
    expect(say(play(showing, n), n).about).toMatchObject({ title: 'No clean go yet', offerShape: false });
    expect(say(play(settled(), { ...n, tempo: 60 }), { ...n, tempo: 60 }).about.offerShape).toBe(false);
  });
  it('a visit never shows clean keys', () => {
    const p = chooseShape(c, withMastered(settled(), 'minor'), DAY, 'minor');
    const about = (result: FinishedGo['result']) => say(p, { ...onMinor, result }).about;
    expect(about('clean')).toMatchObject({ title: 'Still mastered', tick: true, marks: null, lines: ['Still got it.'] });
    expect(about('nearly').lines).toEqual(['This one stays yours.']);
    expect(about('notYet').lines).toEqual(['This one stays yours. If your hand hurts, stop for the day.']);
  });
});

describe('the next tile', () => {
  const atStart = (p: Progress, key = 'D') => chooseKey(c, p, DAY, key);
  const goes = (p: Progress, count: number, answer = () => 'nearly' as const as FinishedGo['result']) => {
    let now = p;
    for (let i = 0; i < count; i++) now = playNext(now, DAY, answer);
    return saved(now).next;
  };

  it('the same shape: the exercise, then the shape, key, tempo and setting', () => {
    expect(goes(atStart(settled()), 1)).toMatchObject({
      label: 'Next',
      title: 'Any order',
      lines: ['Major scale, key of D. 60 BPM. Shape hidden.'],
    });
  });
  it('the same exercise: the tempo', () => {
    const p = play(settled(), { exercise: 'anyStart' });
    expect(say(p, { tempo: 60, result: 'nearly' }).next).toMatchObject({ title: '60 BPM', lines: ['Same tempo. Go again.'] });
    expect(say(p, { tempo: 60 }).next).toMatchObject({ title: '70 BPM', lines: ['Same again, a touch quicker.'] });
    expect(say(p, { tempo: 70, result: 'notYet' }).next).toMatchObject({ title: '60 BPM', lines: ['A touch slower.'] });
    expect(say(p, { tempo: 60, shapeShown: true }).next).toMatchObject({ title: '60 BPM', lines: ['Same tempo, shape hidden.'] });
  });
  it('says when the shape goes back to hidden after a go that showed it', () => {
    const p = play(settled(), { exercise: 'anyStart' });
    const shown = { tempo: 60, shapeShown: true } as const;
    expect(say(p, { ...shown, result: 'nearly' }).next).toMatchObject({ lines: ['Same tempo. Go again.'], hidesShape: true });
    // Clean has its own words. A shape that is set to showing stays showing. Hidden all along is no surprise.
    expect(say(p, shown).next.hidesShape).toBe(false);
    expect(say(setShowing(c, p, 'major', true), { ...shown, result: 'nearly' }).next.hidesShape).toBe(false);
    expect(say(p, { tempo: 60, result: 'nearly' }).next.hidesShape).toBe(false);
  });
  it('a new shape, in the same key', () => {
    expect(goes(atStart(settled()), 3)).toMatchObject({
      label: 'Next, new shape',
      title: 'Minor scale',
      lines: ['Key of D. Sits on the 6.', 'Any start, 70 BPM. Shape showing.'],
    });
    expect(goes(atStart(chooseShape(c, settled(), DAY, 'pentatonic')), 3).lines[0]).toBe('Key of D.');
  });
  it('a new shape that moves off open strings says why', () => {
    expect(goes(settled(), 3)).toMatchObject({
      title: 'Minor scale',
      lines: ['Now key of E, for no open strings.', 'Any start, 70 BPM. Shape showing.'],
    });
  });
  it('back to the Major scale for the song, then the new shape again', () => {
    expect(goes(settled(), 6)).toMatchObject({
      label: 'Next, back to',
      title: 'Major scale',
      lines: ['Key of G.', 'In a song, 70 BPM. Shape hidden.'],
    });
    expect(goes(settled(), 7)).toMatchObject({ label: 'Next, new shape', title: 'Minor scale' });
  });
  it('a return visit', () => {
    const p = chooseShape(c, withMastered(settled(), 'blues'), DAY, 'blues');
    expect(goes(atStart(p), 3)).toMatchObject({ label: 'Next, back to', title: 'Blues scale' });
  });
  it('says the shape is showing before a first ever go, whatever its setting', () => {
    expect(goes(explain(noProgress(), 'anyStart'), 1).lines).toEqual(['Major scale, key of G. 60 BPM. Shape showing.']);
  });
  it('the lick, once the first three sections are over', () => {
    expect(goes(atStart(settled()), 8)).toEqual({ label: 'Next, your lick', title: 'Early Bird', lines: ['Hear it first.'], hidesShape: false });
  });
  it('practice over', () => {
    expect(goes(lickDone(atStart(settled()), DAY), 8)).toEqual({ label: '', title: 'Done for today.', lines: ['8 goes. Key of D.'], hidesShape: false });
    const visit = lickDone(atStart(chooseShape(c, withMastered(settled(), 'majorFromTwo'), DAY, 'majorFromTwo')), DAY);
    expect(goes(visit, 7).lines).toEqual(['Major from the 2 is still yours.']);
  });
});

describe('the big moments', () => {
  const nearlyThere = () => {
    let p = settled();
    for (let i = 0; i < 2; i++) [p] = playDay(p, day(i), () => 'clean');
    return p;
  };
  /** The words after the first go of the day that wins something. */
  const winner = (p: Progress, date: string, shape: ShapeId) => {
    let now = p;
    do now = playNext(now, date, () => 'clean');
    while (saved(now).won === null || now.last!.go.box.split(':')[0] !== shape);
    return saved(lickDone(now, date));
  };

  it('a shape mastered at the end of a practice', () => {
    expect(winner(nearlyThere(), day(2), 'minor')).toMatchObject({
      headline: 'Minor scale is yours.',
      won: 'shape',
      wonLine: 'In every key.',
      next: { label: 'Next practice, new shape', title: 'Major pentatonic', lines: [] },
      nextGo: null,
    });
  });
  it('a shape mastered part-way through one', () => {
    const won = winner(nearlyThere(), day(2), 'major');
    expect(won).toMatchObject({ headline: 'Major scale is yours.', won: 'shape' });
    expect(won.next).toMatchObject({ label: 'Next, new shape', title: 'Minor scale', lines: ['In a song. Key of A. 100 BPM.'] });
  });
  it('names a visit when that is what the next practice is', () => {
    let p = withMastered(settled(), 'blues');
    p = { ...p, practiceDays: 1, lastPractised: day(-1) };
    for (let i = 0; i < 2; i++) [p] = playDay(p, day(i), () => 'clean');
    expect(winner(p, day(2), 'minor').next).toMatchObject({ label: 'Next practice, back to', title: 'Blues scale' });
  });
  it('the last shape', () => {
    const p = withMastered(nearlyThere(), 'major', 'pentatonic', 'blues', 'majorFromTwo', 'minorFromThree');
    expect(winner(p, day(2), 'minor')).toMatchObject({
      headline: 'All six are yours.',
      next: { label: 'Next practice', title: 'Keep them sharp' },
    });
  });
  it('the last key', () => {
    let p = withMastered(settled(), 'major', 'minor');
    p = { ...p, filledKeys: c.keyOrder.slice(0, 11) };
    expect(say(p, { key: 'Gb' })).toMatchObject({
      headline: 'All 12 keys.',
      won: 'allKeys',
      wonLine: 'The Major scale, anywhere on the neck.',
    });
    expect(say({ ...p, filledKeys: [...c.keyOrder] }, { key: 'Gb' }).won).toBeNull();
  });
  it('the last key and the Major scale at once', () => {
    let p = settled();
    for (const [i, key] of ['A', 'D'].entries())
      for (const { id } of c.exercises) p = play(p, { exercise: id, key, date: day(i - 9) });
    for (const id of ['anyStart', 'inASong'] as const) p = play(p, { exercise: id, key: 'F', date: day(-2) });
    p = { ...p, practice: null, filledKeys: c.keyOrder.slice(0, 11) };
    expect(say(p, { key: 'Gb' })).toMatchObject({ headline: 'Major scale is yours.', won: 'shape', wonLine: 'All 12 keys are filled.' });
  });
});

it('keeps what has been explained through a result', () => {
  const p = explain(noProgress(), 'anyStart', 'anyOrder', 'anyStart');
  expect(play(p).explained).toEqual(['anyStart', 'anyOrder']);
  expect(undoResult(c, play(p)).explained).toEqual(['anyStart', 'anyOrder']);
});
