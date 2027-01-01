import { describe, expect, it } from 'vitest';
import { curriculum as c } from '../data/curriculum.ts';
import { licks } from '../data/licks.ts';
import type { KeyId, LickId } from '../data/types.ts';
import * as rules from './licks.ts';
import { howMany, lickHowFar, lickListLine, lickRow, summariseLick, upToLine } from './lickWords.ts';
import { DAY, day, playDay, playNext, randomLicks, settled } from './play.testing.ts';
import { chooseKey, endPractice, startPractice, todaysPractice } from './practice.ts';
import type { FinishedLickGo, LickStep, LocalDate, Progress, Result } from './types.ts';

type Turn = Partial<FinishedLickGo>;
const at = (lick: LickId = 'earlyBird', date = DAY, key: KeyId = 'D') => ({ day: date, lick, key });
const go = (p: Progress, turn: Turn = {}) => {
  const lick = turn.lick ?? 'earlyBird';
  const step = turn.step ?? 'bass';
  const date = turn.date ?? DAY;
  const full = { lick, key: 'D', step, tempo: rules.tempoFor(p, lick, step), notesShown: false, result: 'clean' as Result, date, ...turn };
  return rules.applyLickResult(c, p, date, full);
};
const lick = (p: Progress, id: LickId = 'earlyBird') => p.licks.each[id]!;
/** Heard, with every bar learnt. */
const learnt = (p: Progress = settled(), id: LickId = 'earlyBird', date = DAY) =>
  rules.lickWithId(id).bars.reduce((now, _, bar) => rules.learnBar(c, now, at(id, date), bar, 60), rules.heardLick(c, p, at(id, date)));
const cleanDay = (p: Progress, id: LickId, date: LocalDate) => go(p, { lick: id, step: 'drums', tempo: rules.lickWithId(id).targetTempo, date });
const finished = (p: Progress, id: LickId, ...dates: [LocalDate, LocalDate]) => dates.reduce((now, date) => cleanDay(now, id, date), p);
const practised = (p: Progress, practiceDays: number, lastPractised: LocalDate): Progress => ({ ...p, practiceDays, lastPractised });

describe('learning a lick', () => {
  it('goes from Hear it to each bar in order, then with the bass', () => {
    let p = settled();
    const steps: LickStep[] = [rules.stepFor(c, p, DAY, 'hallway', false)];
    p = rules.heardLick(c, p, at('hallway'));
    for (let bar = 0; bar < 4; bar++) {
      steps.push(lick(p, 'hallway').step);
      p = rules.learnBar(c, p, at('hallway'), bar, 60);
    }
    steps.push(lick(p, 'hallway').step);
    expect(steps).toEqual(['hear', 0, 1, 2, 3, 'bass']);
    expect(lick(p, 'hallway')).toMatchObject({ bars: [0, 1, 2, 3], loopTempo: 60, key: 'D' });
  });
  it('any step can be opened early, and going back never loses the place', () => {
    const p = rules.learnBar(c, settled(), at(), 1, 50);
    expect(lick(p)).toMatchObject({ step: 'bass', bars: [1] });
    expect(rules.isStepDone(p, 'earlyBird', 0)).toBe(false);
    const again = rules.heardLick(c, rules.learnBar(c, p, at(), 0, 50), at());
    expect(lick(again)).toMatchObject({ step: 'bass', bars: [0, 1] });
    expect(rules.afterHearing(again, 'earlyBird')).toBe('bass');
  });
  it('hearing it again part-way goes on to the first bar still to learn', () => {
    const p = rules.learnBar(c, rules.heardLick(c, settled(), at('hallway')), at('hallway'), 0, 50);
    expect(rules.afterHearing(p, 'hallway')).toBe(1);
  });
});

describe('results and tempo, from the table in the curriculum', () => {
  // Early Bird: starts at 60, and is up to speed at 90.
  it.each<[string, Turn, Turn | null, LickStep, number]>([
    ['bass, Clean below target', { tempo: 60 }, null, 'bass', 70],
    ['bass, Clean just below target', { tempo: 85 }, null, 'bass', 90],
    ['bass, Clean at target', { tempo: 90 }, null, 'drums', 90],
    ['bass, Clean past target', { tempo: 110 }, null, 'drums', 110],
    ['bass, Nearly', { tempo: 70, result: 'nearly' }, null, 'bass', 70],
    ['bass, Nearly twice', { tempo: 70, result: 'nearly' }, { tempo: 70, result: 'nearly' }, 'bass', 60],
    ['bass, Not yet', { tempo: 70, result: 'notYet' }, null, 'bass', 60],
    ['a miss at 50', { tempo: 50, result: 'notYet' }, null, 'bass', 50],
    ['drums, Clean below target', { step: 'drums', tempo: 70 }, null, 'drums', 80],
    ['drums, Clean at target', { step: 'drums', tempo: 90 }, null, 'drums', 90],
    ['drums, Clean, notes showing', { step: 'drums', tempo: 90, notesShown: true }, null, 'drums', 90],
    ['drums, Nearly', { step: 'drums', tempo: 90, result: 'nearly' }, null, 'drums', 90],
    ['drums, Nearly twice', { step: 'drums', tempo: 90, result: 'nearly' }, { step: 'drums', tempo: 90, result: 'nearly' }, 'bass', 80],
    ['drums, Not yet', { step: 'drums', tempo: 90, result: 'notYet' }, null, 'bass', 80],
  ])('%s', (_, first, second, step, tempo) => {
    let p = go(learnt(), first);
    if (second) p = go(p, second);
    expect(lick(p)).toMatchObject({ step, nextTempo: tempo });
    expect(rules.stepFor(c, p, DAY, 'earlyBird', false)).toBe(step);
  });
  it('two Nearlies only count in a row', () => {
    const p = go(go(learnt(), { tempo: 70, result: 'nearly' }), { tempo: 70 });
    expect(lick(go(p, { tempo: 80, result: 'nearly' })).nextTempo).toBe(80);
  });
});

describe('making it yours', () => {
  const ready = () => learnt();
  it('takes Clean, drums only, at target, notes hidden, on two dates', () => {
    const one = cleanDay(ready(), 'earlyBird', DAY);
    expect(lick(one).cleanDays).toEqual([DAY]);
    expect(rules.isYours(cleanDay(one, 'earlyBird', DAY), 'earlyBird')).toBe(false);
    expect(rules.isYours(cleanDay(one, 'earlyBird', day(1)), 'earlyBird')).toBe(true);
  });
  it.each<[string, Turn]>([
    ['the bass is on', { step: 'bass' }],
    ['it is slower than the target', { tempo: 80 }],
    ['the notes are showing', { notesShown: true }],
    ['it was only Nearly', { result: 'nearly' }],
  ])('earns no day when %s', (_, change) => {
    expect(lick(go(ready(), { step: 'drums', tempo: 90, ...change })).cleanDays).toEqual([]);
  });
  it('is never taken away, whatever is played later', () => {
    let p = finished(ready(), 'earlyBird', DAY, day(1));
    const { cleanDays, step } = lick(p);
    for (const step of ['bass', 'drums'] as const) for (const result of ['notYet', 'nearly', 'nearly'] as const) p = go(p, { step, result, tempo: 60, date: day(2) });
    expect(lick(p)).toMatchObject({ cleanDays, step, nextTempo: 90, bestDrums: 90 });
    expect(lick(go(p, { step: 'drums', tempo: 120, date: day(3) })).bestDrums).toBe(120);
  });
  it('clean days are never lost before then either', () => {
    const p = go(go(cleanDay(ready(), 'earlyBird', DAY), { step: 'drums', result: 'notYet' }), { result: 'notYet' });
    expect(lick(p).cleanDays).toEqual([DAY]);
  });
});

describe('Change result', () => {
  it('replaces the last result, as if the first was never given', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const before = randomLicks(seed, settled(), 5);
      const date = day(9);
      for (const result of ['clean', 'nearly', 'notYet'] as const) {
        const changed = rules.changeLickResult(c, go(before, { step: 'drums', tempo: 90, date, result: 'clean' }), date, result);
        expect(changed).toEqual(go(before, { step: 'drums', tempo: 90, date, result }));
      }
      expect(rules.undoLickResult(go(before, { date }))).toEqual({ ...before, licks: { ...before.licks, last: null } });
    }
  });
});

describe('which lick', () => {
  const now = (p: Progress, date = DAY) => rules.todaysLick(c, p, date);
  it('the first in the list, then the next once that one is finished', () => {
    let p = settled();
    const seen: LickId[] = [];
    licks.forEach((_, i) => {
      const date = day(i * 10);
      // Never the fifth day, so there are no visits.
      p = practised(p, 0, day(i * 10 - 5));
      const { lick, visit } = now(p, date);
      expect(visit).toBe(false);
      seen.push(lick);
      p = finished(p, lick, day(i * 10 + 1), day(i * 10 + 2));
    });
    expect(seen).toEqual(licks.map(({ id }) => id));
    expect(rules.lickToLearn(p)).toBeNull();
  });
  it('the one picked, then the last one swapped out, then the list', () => {
    let p = learnt(settled(), 'earlyBird');
    p = rules.chooseLick(c, p, DAY, 'oilStain');
    expect(now(p)).toMatchObject({ lick: 'oilStain', visit: false });
    p = rules.chooseLick(c, learnt(p, 'oilStain'), DAY, 'hallway');
    expect(p.licks.waiting).toEqual(['earlyBird', 'oilStain']);
    p = finished(p, 'hallway', DAY, day(1));
    expect(rules.lickToLearn(p)).toBe('oilStain');
    p = finished(p, 'oilStain', DAY, day(1));
    expect(rules.lickToLearn(p)).toBe('earlyBird');
  });
  it('a swapped lick keeps everything it had', () => {
    const p = go(learnt(), { tempo: 70 });
    const back = rules.chooseLick(c, rules.chooseLick(c, p, DAY, 'sideDoor'), DAY, 'earlyBird');
    expect(lick(back)).toEqual(lick(p));
    expect(back.licks.waiting).toEqual([]);
  });
  it('stays the same all day, even once it is finished', () => {
    let p = cleanDay(learnt(), 'earlyBird', day(-1));
    p = rules.settleLick(c, p, DAY);
    p = cleanDay(p, 'earlyBird', DAY);
    expect(rules.isYours(p, 'earlyBird')).toBe(true);
    expect(now(p)).toMatchObject({ lick: 'earlyBird', done: true });
    expect(now(practised(p, 1, DAY), day(1)).lick).toBe('sideDoor');
  });
});

describe('keeping them fresh', () => {
  const two = () => finished(finished(settled(), 'earlyBird', day(-20), day(-19)), 'sideDoor', day(-18), day(-17));
  const now = (p: Progress, date = DAY) => rules.todaysLick(c, p, date);
  it('is every fifth practice day, with the one played longest ago', () => {
    const visits = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => now(practised(two(), n - 1, day(-1))));
    expect(visits.map(({ visit }) => visit)).toEqual([false, false, false, false, true, false, false, false, false, true]);
    expect(visits[4]!.lick).toBe('earlyBird');
    const played = go(two(), { lick: 'earlyBird', date: day(-2) });
    expect(now(practised(played, 4, day(-1))).lick).toBe('sideDoor');
  });
  it('is skipped with none finished, or when it was finished last practice', () => {
    expect(now(practised(settled(), 4, day(-1))).visit).toBe(false);
    expect(now(practised(finished(settled(), 'earlyBird', day(-2), day(-1)), 4, day(-1))).visit).toBe(false);
  });
  it('is one go with the bass, then one with drums only, at target', () => {
    let p = rules.settleLick(c, practised(two(), 4, day(-1)), DAY);
    const steps: unknown[] = [];
    while (!now(p).done) {
      const step = rules.stepFor(c, p, DAY, 'earlyBird', true) as 'bass' | 'drums';
      steps.push(step, rules.tempoFor(p, 'earlyBird', step, true));
      p = go(p, { step, tempo: rules.tempoFor(p, 'earlyBird', step, true), result: 'notYet' });
    }
    expect(steps).toEqual(['bass', 90, 'drums', 90]);
    expect(rules.isYours(p, 'earlyBird')).toBe(true);
  });
  it('is every day once all ten are finished', () => {
    const all = licks.reduce((p, { id }, i) => finished(p, id, day(-60 + 2 * i), day(-59 + 2 * i)), settled());
    for (let n = 0; n < 5; n++) expect(now(practised(all, n, day(-1)))).toMatchObject({ lick: 'earlyBird', visit: true });
  });
});

describe('a stall', () => {
  const loops = (p: Progress, from: number, to: number) => {
    for (let i = from; i <= to; i++) p = rules.loopedBar(c, p, at('earlyBird', day(i)));
    return p;
  };
  const stall = (p: Progress, n: number) => rules.stalledLick(c, p, day(n));
  it('is five practice days on a lick with no progress, and offers the next one', () => {
    const p = learnt();
    expect(stall(loops(p, 1, 3), 4)).toBeNull();
    expect(stall(loops(p, 1, 4), 5)).toBeNull();
    expect(stall(loops(p, 1, 5), 6)).toEqual({ lick: 'earlyBird', other: 'sideDoor' });
  });
  it('days without the lick do not count, and progress starts it again', () => {
    expect(stall(loops(learnt(), 1, 3), 40)).toBeNull();
    const p = go(loops(learnt(), 1, 4), { date: day(5) });
    expect(stall(loops(p, 6, 9), 10)).toBeNull();
    expect(stall(loops(p, 6, 10), 11)).not.toBeNull();
  });
  it('staying asks again after five more days, and swapping keeps the place', () => {
    const p = loops(learnt(), 1, 5);
    const stayed = rules.stayWithLick(p, 'earlyBird');
    expect(stall(stayed, 6)).toBeNull();
    expect(stall(loops(stayed, 6, 9), 10)).toBeNull();
    expect(stall(loops(stayed, 6, 10), 11)).not.toBeNull();
    const swapped = rules.swapLick(c, p, day(6), stall(p, 6)!);
    expect(rules.todaysLick(c, swapped, day(6)).lick).toBe('sideDoor');
    expect(swapped.licks.waiting).toEqual(['earlyBird']);
    expect({ ...lick(swapped), run: null }).toEqual({ ...lick(p), run: null });
  });
});

describe('in the daily practice', () => {
  const songs = () => playDay(settled(), DAY, () => 'nearly')[0];
  it('comes after the first three sections, and never before', () => {
    let p = startPractice(c, settled(), DAY);
    for (let i = 0; i < 7; i++) {
      p = playNext(p, DAY, () => 'nearly');
      expect(rules.lickIsNext(c, p, DAY)).toBe(false);
    }
    expect(rules.lickIsNext(c, playNext(p, DAY, () => 'nearly'), DAY)).toBe(true);
  });
  it('the practice counts without it', () => {
    const p = songs();
    expect(p).toMatchObject({ practiceDays: 1, lastPractised: DAY });
    expect(cleanDay(p, 'earlyBird', DAY)).toMatchObject({ practiceDays: 1, lastPractised: DAY });
  });
  it('Done for today ends it only if something was played', () => {
    expect(rules.lickIsNext(c, rules.endLick(c, songs(), DAY), DAY)).toBe(true);
    expect(rules.lickIsNext(c, rules.endLick(c, rules.heardLick(c, songs(), at()), DAY), DAY)).toBe(false);
  });
  it('a clean day ends it', () => {
    expect(rules.lickIsNext(c, cleanDay(songs(), 'earlyBird', DAY), DAY)).toBe(false);
  });
  it('a finished lick played from Progress does not end it', () => {
    const p = finished(songs(), 'sideDoor', day(-3), day(-2));
    expect(rules.lickIsNext(c, cleanDay(p, 'sideDoor', DAY), DAY)).toBe(true);
  });
});

describe('the words', () => {
  const row = (p: Progress, date = DAY) => {
    const { when, name, line } = lickRow(c, p, todaysPractice(c, p, date));
    return `${when} / ${name} / ${line}`;
  };
  const songs = () => playDay(chooseKey(c, settled(), DAY, 'D'), DAY, () => 'nearly')[0];
  it('on Today', () => {
    expect(row(settled())).toBe('Last, new lick / Early Bird / Hear it first');
    expect(row(rules.heardLick(c, settled(), at()))).toBe('Last, your lick / Early Bird / Learn bar 1 of 2');
    expect(row(songs())).toBe('Extra, your lick / Early Bird / Hear it first');
    expect(row(go(learnt(songs()), { tempo: 60 }))).toBe('Extra, your lick / Early Bird / With the bass, 70 BPM');
    expect(row(cleanDay(learnt(songs()), 'earlyBird', DAY))).toBe('Done / Early Bird / Drums only, 1 of 2 days');
    const visit = practised(finished(settled(), 'earlyBird', day(-9), day(-8)), 4, day(-1));
    expect(row(visit)).toBe('Last, back to / Early Bird / Keep it fresh.');
    expect(row(playDay(visit, DAY, () => 'nearly')[0])).toBe('Extra, back to / Early Bird / Keep it fresh.');
    const stopped = endPractice(playNext(settled(), DAY, () => 'nearly'));
    expect(row(stopped)).toBe('Not today / Early Bird / Hear it first');
    expect(row(rules.heardLick(c, stopped, at()))).toBe('Done / Early Bird / Learn bar 1 of 2');
  });
  it('in the lists', () => {
    const p = rules.heardLick(c, settled(), at('downInEgypt'));
    expect(lickListLine(p, 'downInEgypt', true)).toBe('Spiritual, with a groove. Bar 1 of 2. On now.');
    expect(lickListLine(p, 'hallway', false)).toBe('Gospel. The hardest');
    expect(lickListLine(rules.heardLick(c, p, at('hallway')), 'hallway', false)).toBe('Gospel. Bar 1 of 4');
    expect([lickHowFar(p, 'earlyBird'), upToLine(p, 'earlyBird'), howMany]).toEqual(['Not started', 'Hear it first', 'ten']);
  });

  const say = (before: Progress, turn: Turn, timeUp = false, fromToday = true) => {
    const after = go(before, turn);
    return summariseLick(c, before, after, after.licks.last!.go, { day: turn.date ?? DAY, fromToday, timeUp });
  };
  const drums = { step: 'drums' } as const;
  it('only say Done for today when the other parts are over too', () => {
    const first = say(learnt(), { ...drums, tempo: 90 });
    expect([first.next.title, first.partsLeft]).toEqual(["That's the lick done.", true]);
    const last = say(learnt(songs()), { ...drums, tempo: 90 });
    expect([last.next.title, last.partsLeft]).toEqual(['Done for today.', false]);
    // Finishing the lick first leaves the rest of the practice to play.
    const p = rules.endLick(c, cleanDay(learnt(), 'earlyBird', DAY), DAY);
    expect(todaysPractice(c, p, DAY)).toEqual(todaysPractice(c, settled(), DAY));
    expect(rules.lickIsNext(c, playDay(p, DAY, () => 'nearly')[0], DAY)).toBe(false);
  });
  it.each<[string, Turn, string[], string[], LickStep | null]>([
    ['bass, Clean below target', { tempo: 60 }, ['Best 60 BPM', 'On the way to 90.'], ['70 BPM', 'Same again, a touch quicker.'], 'bass'],
    ['bass, Clean at target', { tempo: 90 }, ['Up to speed'], ['Drums only', 'Now without the bass.'], 'drums'],
    ['drums, first clean day', { ...drums, tempo: 90 }, ['1 of 2 days', "Once more on another day, and it's yours."], ["That's the lick done."], null],
    ['drums, notes showing', { ...drums, tempo: 90, notesShown: true }, ['Now hide them.'], ['Drums only', 'Same tempo, notes hidden.'], 'drums'],
    ['Nearly', { tempo: 60, result: 'nearly' }, ['No clean go yet'], ['60 BPM', 'Same tempo. Go again.'], 'bass'],
    ['bass, Not yet', { tempo: 70, result: 'notYet' }, ["That's fine.", 'If your hand hurts, stop for the day.'], ['60 BPM', 'A touch slower.'], 'bass'],
    ['drums, Not yet', { ...drums, tempo: 80, result: 'notYet' }, ["That's fine.", 'If your hand hurts, stop for the day.'], ['With the bass, 70 BPM', 'Bring the bass back for one more.'], 'bass'],
  ])('after a go: %s', (_, turn, about, next, step) => {
    const said = say(learnt(), turn);
    expect([said.about.title, ...said.about.lines]).toEqual(about);
    expect([said.next.title, ...said.next.lines]).toEqual(next);
    expect(said.nextStep).toBe(step);
    expect(said.about.offerBar).toBe(turn.result === 'notYet');
  });
  it('when the day is already counted, and when three minutes are up', () => {
    const one = cleanDay(learnt(), 'earlyBird', DAY);
    expect(say(one, { ...drums, tempo: 90 }).about.lines).toEqual(['Today is already counted. Try again tomorrow.']);
    expect(say(learnt(), { tempo: 80, result: 'notYet' }, true).next).toEqual({ label: '', title: "That's three minutes.", lines: ['Next time: with the bass, 70 BPM.'] });
  });
  it('when it becomes the player\'s, with what is next', () => {
    const one = cleanDay(learnt(), 'earlyBird', day(-1));
    expect(say(one, { ...drums, tempo: 90 })).toMatchObject({
      won: true,
      headline: 'Early Bird is yours.',
      next: { label: 'Next practice, new lick', title: 'Side Door', lines: ['Motown.'] },
      nextStep: null,
    });
    const nine = licks.slice(1).reduce((p, { id }) => finished(p, id, day(-9), day(-8)), one);
    expect(say(nine, { ...drums, tempo: 90 })).toMatchObject({ headline: 'All ten licks are yours.', next: { label: 'Next practice', title: 'Keep them fresh' } });
  });
  it('for one that is already yours', () => {
    const p = finished(learnt(), 'earlyBird', day(-9), day(-8));
    expect(say(p, { ...drums, tempo: 90 }, false, false).about).toMatchObject({ title: 'Still yours', tick: true, lines: ['Still got it.'] });
    expect(say(p, { ...drums, tempo: 90, result: 'notYet' }, false, false)).toMatchObject({ won: false, headline: 'Not yet.', next: { title: 'Play it any time.' } });
  });
});
