import { describe, expect, it } from 'vitest';
import { curriculum as c } from '../data/curriculum.ts';
import type { BoxId, ShapeId } from '../data/types.ts';
import { boxOf } from '../music/neck.ts';
import { seededRandom } from '../music/random.ts';
import { applyResult, changeResult } from './rules.ts';
import { DAY, day, target, goIn, playDay, playNext, settled, withMastered, type Answer } from './play.testing.ts';
import {
  chooseKey,
  chooseShape,
  comingUp,
  endPractice,
  isDone,
  nextAfter,
  nextGo,
  nextOpened,
  openPart,
  practiseThis,
  shapeToLearn,
  stalled,
  startOpened,
  startPractice,
  stayWithShape,
  swapShape,
  todaysPractice,
} from './practice.ts';
import { cleanKeys, isMastered, isShowing, marksDone, setShowing, shapeFor } from './rules.ts';
import { noProgress, type Progress } from './types.ts';

const NEW = ['minor', 'pentatonic', 'blues', 'majorFromTwo', 'minorFromThree'];
const nearly = () => 'nearly' as const;
const clean = () => 'clean' as const;
/** Clean enough to move on, but below target, so it earns nothing. */
const slowClean = (): Answer => ({ result: 'clean', tempo: 60 });

/** Plays whole practices on days in a row, and gives back each day's plan as "key shape", with a star for a visit. */
function playDays(p: Progress, count: number, answer: () => Answer = nearly, from = 0): [Progress, string[]] {
  const plans: string[] = [];
  let now = p;
  for (let i = from; i < from + count; i++) {
    const { key, shape, visit } = todaysPractice(c, now, day(i));
    plans.push(`${key} ${shape}${visit ? '*' : ''}`);
    [now] = playDay(now, day(i), answer);
  }
  return [now, plans];
}
const keysIn = (plans: string[]) => plans.map((plan) => plan.split(' ')[0]);
const shapesIn = (plans: string[]) => plans.map((plan) => plan.split(' ')[1]);

describe("today's key", () => {
  it('goes through all 12 in order, then the one played longest ago', () => {
    const [, plans] = playDays(settled(), 14);
    expect(keysIn(plans)).toEqual([...c.keyOrder, 'G', 'D']);
  });
  it('comes back to what was missed when the player picks another', () => {
    let p = chooseKey(c, settled(), DAY, 'Db');
    [p] = playDay(p, DAY, nearly);
    const [, plans] = playDays(p, 12, nearly, 1);
    // Every other key first, in order. D flat isn't due again until the rest have had a turn.
    expect(keysIn(plans)).toEqual([...c.keyOrder.filter((key) => key !== 'Db'), 'Db']);
  });
  it('counts only the Major scale', () => {
    const p = goIn(settled(), 'minor', 'G', 'anyStart', DAY);
    expect(todaysPractice(c, p, day(1)).key).toBe('G');
  });
  it('stays the same all day, whatever is played', () => {
    let [p] = playDay(settled(), DAY, clean);
    expect(todaysPractice(c, p, DAY).key).toBe('G');
    [p] = playDay(p, DAY, clean);
    expect(todaysPractice(c, p, DAY).key).toBe('G');
    expect(todaysPractice(c, p, day(1)).key).toBe('D');
  });
  it('is used for every part', () => {
    const [, offered] = playDay(chooseKey(c, settled(), DAY, 'Ab'), DAY, nearly);
    expect(new Set(offered.map((go) => go.split(' ')[2]))).toEqual(new Set(['Ab']));
  });
});

describe('a new shape and open strings', () => {
  const songKeys = (p: Progress, shape: ShapeId, key: string, byHand = false) => {
    const ready = startPractice(c, chooseShape(c, p, DAY, shape), DAY);
    const practice = byHand ? chooseKey(c, ready, DAY, key).practice! : { ...ready.practice!, key };
    const [, offered] = playDay({ ...ready, practice }, DAY, nearly);
    return [...new Set(offered.map((go) => go.replace(/ \w+ /, ' ')))].sort();
  };
  it.each(c.boxes.filter((b) => b.openStringBox && b.shape !== 'major').map((b) => [b.shape, b.key] as const))(
    '%s in %s moves six places along, while the Major scale stays',
    (shape, key) => {
      const moved = c.keyOrder[(c.keyOrder.indexOf(key) + 6) % 12];
      expect(songKeys(settled(), shape, key)).toEqual([`${shape} ${moved}`, `major ${key}`].sort());
    },
  );
  it('plays the Minor scale in the key of E on a day in the key of G, as in the curriculum', () => {
    expect(songKeys(settled(), 'minor', 'G')).toEqual(['major G', 'minor E']);
  });
  it('uses the key the player picked, open strings and all', () => {
    expect(songKeys(settled(), 'minor', 'G', true)).toEqual(['major G', 'minor G']);
  });
  it('moves nothing for the Major scale, or for a mastered shape on a visit', () => {
    expect(songKeys(settled(), 'blues', 'E')).toEqual(['blues E', 'major E']);
    expect(songKeys(withMastered(settled(), 'minor'), 'minor', 'G')).toEqual(['major G', 'minor G']);
  });
  it('stays put when the shape is mastered part-way through a practice', () => {
    let p = settled();
    ['A', 'D'].forEach((key, i) => c.exercises.forEach((e) => (p = goIn(p, 'minor', key, e.id, day(i - 9)))));
    p = goIn(goIn(p, 'minor', 'B', 'anyStart', day(-5)), 'minor', 'B', 'inASong', day(-5));
    p = { ...p, practice: null };
    const [after, offered] = playDay(p, DAY, clean);
    expect(isMastered(c, after, 'minor')).toBe(true);
    expect(offered.filter((go) => go.startsWith('minor'))).toEqual(['minor anyOrder E', 'minor anyOrder E', 'minor inASong E'].slice(1));
  });
});

describe('the goes', () => {
  const offeredBy = (p: Progress, answer: Parameters<typeof playDay>[2] = nearly) =>
    playDay(p, DAY, answer)[1].map((go) => go.split(' ').slice(0, 2).join(' '));

  it('are eight on a first day with nothing Clean', () => {
    expect(offeredBy(settled())).toEqual([
      'major anyStart',
      'major anyOrder',
      'major anyOrder',
      'minor anyStart',
      'minor anyOrder',
      'minor anyOrder',
      'major inASong',
      'minor inASong',
    ]);
  });
  it('play the Major scale Any order once when the key fills, or is filled', () => {
    expect(offeredBy(settled(), clean).filter((go) => go === 'major anyOrder')).toHaveLength(1);
    const [filled] = playDay(settled(), DAY, clean);
    const again = chooseKey(c, { ...filled, practice: null }, DAY, 'G');
    expect(offeredBy(again).filter((go) => go === 'major anyOrder')).toHaveLength(1);
  });

  const minorPart = (p: Progress, answer: Parameters<typeof playDay>[2] = nearly) =>
    offeredBy(p, answer)
      .filter((go) => go.startsWith('minor'))
      .map((go) => go.split(' ')[1]);
  const earned = (counts: Partial<Record<'anyStart' | 'anyOrder' | 'inASong', number>>) => {
    let p = settled();
    for (const [exercise, count] of Object.entries(counts))
      ['A', 'D', 'F'].slice(0, count).forEach((key, i) => (p = goIn(p, 'minor', key, exercise as 'anyStart', day(i - 9))));
    return { ...p, practice: null };
  };

  it('give the extra go to the exercise with fewer clean keys', () => {
    expect(minorPart(earned({ anyOrder: 1 }))).toEqual(['anyStart', 'anyOrder', 'anyStart', 'inASong']);
    expect(minorPart(earned({ anyStart: 1 }))).toEqual(['anyStart', 'anyOrder', 'anyOrder', 'inASong']);
  });
  it('then to the one further below target, then to Any order', () => {
    const tempos = (starts: number, orders: number) => minorPart(settled(), ({ exercise }) => ({
      result: 'nearly',
      tempo: exercise === 'anyStart' ? starts : orders,
    }))[2];
    expect(tempos(60, 80)).toBe('anyStart');
    expect(tempos(90, 70)).toBe('anyOrder');
    expect(tempos(80, 70)).toBe('anyOrder');
  });
  it('give the extra go to the other one after a clean key today, and skip it after both', () => {
    const cleanOnly = (id: string) => ({ exercise }: { exercise: string }) => (exercise === id ? 'clean' : 'nearly');
    expect(minorPart(earned({ anyOrder: 2 }), cleanOnly('anyStart'))).toEqual(['anyStart', 'anyOrder', 'anyOrder', 'inASong']);
    expect(minorPart(earned({ anyStart: 2 }), cleanOnly('anyOrder'))).toEqual(['anyStart', 'anyOrder', 'anyStart', 'inASong']);
    expect(minorPart(settled(), clean)).toEqual(['anyStart', 'anyOrder', 'inASong']);
  });
  it('drop an exercise with all its clean keys, and play the other twice', () => {
    expect(minorPart(earned({ anyStart: 3 }))).toEqual(['anyOrder', 'anyOrder', 'inASong']);
    expect(minorPart(earned({ anyOrder: 3 }))).toEqual(['anyStart', 'anyStart', 'inASong']);
  });
  it('with both done, play Any order once and In a song twice', () => {
    expect(minorPart(earned({ anyStart: 3, anyOrder: 3 }))).toEqual(['anyOrder', 'inASong', 'inASong']);
  });
  it('stop after the go that masters the shape', () => {
    expect(minorPart(earned({ anyStart: 3, anyOrder: 3, inASong: 2 }), clean)).toEqual(['anyOrder', 'inASong']);
  });
  it('never give an exercise more than two goes, and always end in a song, whatever happens', () => {
    const answers: Answer[] = ['clean', 'nearly', 'notYet', { tempo: 60 }, { shapeShown: true }];
    for (let seed = 0; seed < 60; seed++) {
      let p = settled();
      for (let d = 0; d < 25; d++) {
        const [now, offered] = playDay(p, day(d), ({ index }) => answers[(seed * 31 + d * 7 + index * (seed % 7)) % answers.length]!);
        p = now;
        const goes = offered.map((go) => go.split(' ').slice(0, 2).join(' '));
        for (const go of goes) expect(goes.filter((other) => other === go).length).toBeLessThanOrEqual(2);
        expect(goes.length).toBeGreaterThanOrEqual(5);
        expect(goes.length).toBeLessThanOrEqual(8);
        expect(goes.at(-2 - Number(goes.at(-2) === goes.at(-1)))).toBe('major inASong');
        expect(goes.at(-1)).toMatch(/ inASong$/);
      }
    }
  });
});

describe('a part opened from Today', () => {
  type Part = 'main' | 'shape' | 'song';
  /** Opens a part and plays on until `stop`, the way the app does. Gives back what was played. */
  function open(p: Progress, part: Part, answer: () => Answer = nearly, onlyThePart = true): [Progress, string[]] {
    const opened = openPart(c, p, todaysPractice(c, p, DAY), part);
    const offered: string[] = [];
    let now = startOpened(c, p, DAY);
    for (;;) {
      const practice = now.practice!;
      const next = (onlyThePart ? nextOpened : nextAfter)(c, now, practice, opened);
      if (!next) return [now, offered];
      offered.push(`${next.shape} ${next.exercise}`);
      const said = answer();
      const go = { box: boxOf(next.shape, practice.key), exercise: next.exercise, tempo: target(next.exercise), shapeShown: false, result: 'clean' as const, date: DAY };
      now = applyResult(c, now, practice, { ...go, ...(typeof said === 'string' ? { result: said } : said) });
      expect(offered.length).toBeLessThan(20);
    }
  }
  const SONG = ['major inASong', 'minor inASong'];
  const MAIN = ['major anyStart', 'major anyOrder', 'major anyOrder'];
  const SHAPE = ['minor anyStart', 'minor anyOrder', 'minor anyOrder'];

  it('comes first, then the rest in order', () => {
    expect(open(settled(), 'song', nearly, false)[1]).toEqual([...SONG, ...MAIN, ...SHAPE]);
    expect(open(settled(), 'shape', nearly, false)[1]).toEqual([...SHAPE, ...MAIN, ...SONG]);
  });
  it('carries on where that part was left', () => {
    const begun = playNext(settled(), DAY, nearly);
    expect(open(begun, 'main')[1]).toEqual(MAIN.slice(1));
  });
  it('plays again once finished, and the day stays finished with every go kept', () => {
    const [over] = playDay(settled(), DAY, nearly);
    // The third go in a shape is whichever exercise is further behind by then.
    for (const [part, goes] of [['main', MAIN], ['shape', SHAPE.slice(0, 2)], ['song', SONG]] as const) {
      const before = startOpened(c, over, DAY);
      expect(before.practice).toEqual(over.practice);
      const [after, offered] = open(over, part);
      expect(offered.slice(0, goes.length)).toEqual(goes);
      expect(offered).toHaveLength(part === 'song' ? 2 : 3);
      expect(after.practice!.goes.slice(0, over.practice!.goes.length)).toEqual(over.practice!.goes);
      expect(nextGo(c, after, after.practice!)).toBeNull();
      expect(after.practiceDays).toBe(over.practiceDays);
    }
  });
  it('can be one that was skipped after Done for today', () => {
    const stopped = endPractice(playNext(settled(), DAY, nearly));
    expect(startOpened(c, stopped, DAY).practice!.done).toBe(false);
    expect(open(stopped, 'song')[1]).toEqual(SONG);
  });
  it('earns no second clean key on the same day', () => {
    const [over] = playDay(settled(), DAY, clean);
    const [after] = open(over, 'main', clean);
    expect(cleanKeys(after, 'major', 'anyStart')).toEqual(cleanKeys(over, 'major', 'anyStart'));
  });
  it('always ends, loses no go, and can have its answer changed, in any order', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const random = seededRandom(seed);
      const pick = <T>(all: readonly T[]) => all[Math.floor(random() * all.length)]!;
      let p = seed % 3 ? settled() : withMastered(settled(), 'major', 'minor');
      for (let i = 0; i < 8; i++) {
        const goes = p.practice?.goes.length ?? 0;
        const [after, offered] = open(p, pick(['main', 'shape', 'song']), () => pick(['clean', 'nearly', 'notYet'] as const));
        expect(offered.length).toBeGreaterThan(0);
        expect(after.practice!.goes.length).toBe(goes + offered.length);
        expect(changeResult(c, changeResult(c, after, 'notYet'), after.last!.go.result)).toEqual(after);
        p = after;
      }
    }
  });
});

describe('the new shape', () => {
  it('is the Minor scale first, then the next in order once each is mastered', () => {
    expect(shapeToLearn(c, noProgress())).toBe('minor');
    NEW.forEach((_, i) => expect(shapeToLearn(c, withMastered(noProgress(), ...NEW.slice(0, i)))).toBe(NEW[i]));
    expect(shapeToLearn(c, withMastered(noProgress(), ...NEW))).toBeNull();
  });
  it('is never the Major scale, mastered or not', () => {
    expect(shapeToLearn(c, withMastered(noProgress(), 'major'))).toBe('minor');
  });
  it('is mastered in three practice days when every go is Clean at target, and the next starts the day after', () => {
    const [p, plans] = playDays(settled(), 4, clean);
    expect(plans).toEqual(['G minor', 'D minor', 'A minor', 'Eb pentatonic']);
    expect(isMastered(c, p, 'major')).toBe(true);
    expect(p.filledKeys).toEqual(['G', 'D', 'A', 'Eb']);
    expect(cleanKeys(p, 'minor', 'anyStart').map((k) => k.key)).toEqual(['E', 'D', 'A']);
  });
  it('stays the shape for the rest of the day once mastered, and is a visit if they go again', () => {
    const [p] = playDays(settled(), 3, clean);
    expect(todaysPractice(c, p, day(2)).shape).toBe('minor');
    expect(startPractice(c, p, day(2)).practice).toMatchObject({ shape: 'minor', visit: true, goes: [] });
  });
  it('can be any shape the player picks, until it is mastered', () => {
    const p = chooseShape(c, settled(), DAY, 'blues');
    const [after, plans] = playDays(p, 5, clean);
    expect(shapesIn(plans)).toEqual(['blues', 'blues', 'blues', 'minor', 'blues*']);
    expect(marksDone(c, after, 'blues')).toBe(9);
  });
  it('keeps everything when it is left part-way', () => {
    let [p] = playDays(settled(), 2, clean);
    p = chooseShape(c, p, day(2), 'blues');
    expect(marksDone(c, p, 'minor')).toBe(6);
    expect(todaysPractice(c, chooseShape(c, p, day(2), 'minor'), day(2)).shape).toBe('minor');
  });
  it('is not replaced by picking a mastered one, which is a visit for today only', () => {
    const p = chooseShape(c, withMastered(settled(), 'majorFromTwo'), DAY, 'majorFromTwo');
    expect(p.practice).toMatchObject({ shape: 'majorFromTwo', visit: true });
    const [, plans] = playDays(p, 2);
    expect(shapesIn(plans)).toEqual(['majorFromTwo*', 'minor']);
  });
});

describe('return visits', () => {
  it('come every fifth practice day, to the shape played longest ago', () => {
    const [, plans] = playDays(withMastered(settled(), 'minor', 'pentatonic'), 15);
    expect(shapesIn(plans).map((shape, i) => (shape!.endsWith('*') ? `${i + 1} ${shape}` : '')).filter(Boolean)).toEqual([
      '5 minor*',
      '10 pentatonic*',
      '15 minor*',
    ]);
  });
  it('are Any start, Any order and In a song, once each, and leave the Major scale alone', () => {
    const p = { ...withMastered(settled(), 'minor'), practiceDays: 4, lastPractised: day(-1) };
    const [after, offered] = playDay(p, DAY, () => 'notYet');
    expect(offered.filter((go) => go.startsWith('minor')).map((go) => go.split(' ')[1])).toEqual(['anyStart', 'anyOrder', 'inASong']);
    expect(isMastered(c, after, 'minor')).toBe(true);
  });
  it('are skipped with nothing but the Major scale mastered', () => {
    const [, plans] = playDays(withMastered(settled(), 'major'), 6);
    expect(shapesIn(plans)).toEqual(Array(6).fill('minor'));
  });
  it('are skipped, not moved, if that shape was the new one on the last practice day', () => {
    let p: Progress = { ...settled(), practiceDays: 1, lastPractised: day(-1) };
    // Practice days two to four master the Minor scale, so it is due on day five.
    [p] = playDays(p, 3, clean);
    expect([p.practiceDays, isMastered(c, p, 'minor')]).toEqual([4, true]);
    const [, plans] = playDays(p, 7, nearly, 3);
    expect(shapesIn(plans)).toEqual(['pentatonic', 'pentatonic', 'pentatonic', 'pentatonic', 'pentatonic', 'minor*', 'pentatonic']);
  });
  it('that rule holds when the last practice ran past midnight', () => {
    let p: Progress = { ...settled(), practiceDays: 1, lastPractised: day(-1) };
    [p] = playDays(p, 2, clean);
    let ready = startPractice(c, p, day(2));
    while (nextGo(c, ready, ready.practice!)) {
      ready = playNext(ready, day(2), ({ index }) => ({ date: index > 2 ? day(3) : day(2) }));
    }
    expect(isMastered(c, ready, 'minor')).toBe(true);
    expect(todaysPractice(c, { ...ready, practiceDays: 4 }, day(4))).toMatchObject({ shape: 'pentatonic', visit: false });
  });
  it('happen every day once all six are mastered, taking turns', () => {
    const p = withMastered(settled(), 'major', ...NEW);
    const [, plans] = playDays(p, 6);
    expect(shapesIn(plans)).toEqual([...NEW, 'minor'].map((shape) => `${shape}*`));
  });
  it('count days practised, not calendar days or goes', () => {
    let p = withMastered(settled(), 'minor');
    for (const n of [0, 0, 9, 30]) p = playDay(p, day(n), nearly)[0];
    expect(todaysPractice(c, p, day(40)).visit).toBe(false);
    [p] = playDay(p, day(40), nearly);
    expect(todaysPractice(c, p, day(41)).visit).toBe(true);
  });
});

describe('a stalled shape', () => {
  const stall = (p: Progress, count = 4) => playDays(p, count)[0];

  it('is offered another after four practice days without progress', () => {
    for (let days = 1; days < 4; days++) expect(stalled(c, stall(settled(), days), day(days))).toBeNull();
    expect(stalled(c, stall(settled()), day(4))).toEqual({ shape: 'minor', other: 'pentatonic' });
    expect(stalled(c, stall(settled()), day(20))).toEqual({ shape: 'minor', other: 'pentatonic' });
  });
  it('is not stalled on the fourth day itself', () => {
    expect(stalled(c, stall(settled()), day(3))).toBeNull();
  });
  it.each<[string, () => Answer]>([
    ['a new clean key', clean],
    ['a faster best clean tempo', slowClean],
  ])('starts counting again after %s', (_, answer) => {
    let p = stall(settled(), 3);
    [p] = playDays(p, 1, answer, 3);
    expect(stalled(c, p, day(4))).toBeNull();
    [p] = playDays(p, 3, nearly, 4);
    expect(stalled(c, p, day(7))).toBeNull();
    [p] = playDays(p, 1, nearly, 7);
    expect(stalled(c, p, day(8))).not.toBeNull();
  });
  it('counts a day once, however many practices, and progress anywhere in the day', () => {
    let p = settled();
    for (let i = 0; i < 5; i++) [p] = playDay(p, DAY, nearly);
    expect(p.run).toMatchObject({ quietDays: 0, day: DAY });
    p = playNext(p, DAY, slowClean);
    p = playNext(playNext(p, DAY, slowClean), DAY, slowClean);
    p = playNext(p, DAY, slowClean);
    expect(p.run!.moved).toBe(true);
  });
  it('does not count the Major scale getting better or worse', () => {
    let p = settled();
    for (let i = 0; i < 4; i++) [p] = playDay(p, day(i), ({ shape }) => (shape === 'major' ? 'clean' : 'nearly'));
    expect(stalled(c, p, day(4))).not.toBeNull();
  });
  it('does not count a day that never reached the shape, or a return visit', () => {
    let p = stall(settled(), 3);
    p = playNext(p, day(3), nearly);
    expect(stalled(c, p, day(4))).toBeNull();
    // Days five and ten are visits.
    const visited = playDays({ ...withMastered(settled(), 'blues'), practiceDays: 1 }, 4)[0];
    expect(visited.run).toMatchObject({ shape: 'minor', quietDays: 2 });
    expect(stalled(c, visited, day(4))).toBeNull();
  });
  it('starts again on another shape', () => {
    let p = stall(settled(), 3);
    p = chooseShape(c, p, day(3), 'blues');
    [p] = playDay(p, day(3), nearly);
    expect(stalled(c, p, day(4))).toBeNull();
  });
  it('is not offered part-way through a practice, and is asked again the next day if it was ignored', () => {
    let p = stall(settled());
    p = playNext(p, day(4), nearly);
    expect(stalled(c, p, day(4))).toBeNull();
    [p] = playDay(p, day(4), nearly);
    expect(stalled(c, p, day(5))).not.toBeNull();
  });
  it('stay: asks again after four more days', () => {
    let p = stayWithShape(stall(settled()));
    expect(stalled(c, p, day(4))).toBeNull();
    [p] = playDays(p, 3, nearly, 4);
    expect(stalled(c, p, day(7))).toBeNull();
    [p] = playDays(p, 1, nearly, 7);
    expect(stalled(c, p, day(8))).not.toBeNull();
  });
  it('swap: starts the next shape today, keeps what was earned, and comes back when that one is mastered', () => {
    let [p] = playDays(settled(), 2, clean);
    [p] = playDays(p, 4, nearly, 2);
    p = swapShape(c, p, day(6), stalled(c, p, day(6))!);
    expect(todaysPractice(c, p, day(6)).shape).toBe('pentatonic');
    expect(marksDone(c, p, 'minor')).toBe(6);
    const [after, plans] = playDays(p, 4, clean, 6);
    expect(shapesIn(plans)).toEqual(['pentatonic', 'pentatonic', 'pentatonic', 'pentatonic*'].slice(0, 3).concat('minor'));
    expect(isMastered(c, after, 'minor')).toBe(true);
  });
  it('comes back even when an earlier shape is still waiting its turn', () => {
    let p = chooseShape(c, settled(), DAY, 'blues');
    p = stall(p);
    p = swapShape(c, p, day(4), stalled(c, p, day(4))!);
    expect(shapeToLearn(c, p)).toBe('majorFromTwo');
    p = withMastered(p, 'majorFromTwo');
    expect(shapeToLearn(c, p)).toBe('blues');
    expect(shapeToLearn(c, withMastered(p, 'blues'))).toBe('minor');
  });
  it('offers one before it when there is none after, and none when it is the last', () => {
    const last = chooseShape(c, settled(), DAY, 'minorFromThree');
    expect(stalled(c, stall(last), day(4))!.other).toBe('minor');
    const only = setShowing(c, withMastered(settled(), ...NEW.filter((shape) => shape !== 'blues')), 'blues', false);
    const [p] = playDays({ ...only, practiceDays: 0 }, 4);
    // Day five is a visit, so it asks on day six.
    expect(stalled(c, p, day(4))).toBeNull();
    const [stuck] = playDay(p, day(4), nearly);
    expect(stalled(c, stuck, day(5))).toEqual({ shape: 'blues', other: null });
    // With the shape showing already, there is nothing left to offer.
    expect(stalled(c, setShowing(c, stuck, 'blues', true), day(5))).toBeNull();
  });
});

describe('changing key or shape part-way', () => {
  const partOne = () => playNext(playNext(settled(), DAY, clean), DAY, clean);
  const upNext = (p: Progress) => comingUp(c, p, DAY);

  it('keeps what is done and changes what is left', () => {
    const p = partOne();
    expect(upNext(p)).toEqual({ box: 'minor:E', exercise: 'anyStart' });
    expect(upNext(chooseKey(c, p, DAY, 'C'))).toEqual({ box: 'minor:C', exercise: 'anyStart' });
    expect(upNext(chooseShape(c, p, DAY, 'blues'))).toEqual({ box: 'blues:E', exercise: 'anyStart' });
    expect(chooseKey(c, p, DAY, 'C').practice!.goes).toHaveLength(2);
  });
  it('after a finished practice, a new key starts a fresh one', () => {
    const [p] = playDay(settled(), DAY, clean);
    const again = chooseKey(c, p, DAY, 'F');
    expect(again.practice).toMatchObject({ key: 'F', goes: [] });
    expect(upNext(again)).toEqual({ box: 'major:F', exercise: 'anyStart' });
  });
  it('after a finished practice, a new shape is what is left', () => {
    const [p] = playDay(settled(), DAY, clean);
    expect(isDone(c, p, p.practice!)).toBe(true);
    const again = chooseShape(c, p, DAY, 'pentatonic');
    expect(isDone(c, again, again.practice!)).toBe(false);
    expect(upNext(again)).toEqual({ box: 'pentatonic:G', exercise: 'anyStart' });
  });
  it('lasts for the day, and the next day picks for itself', () => {
    const p = chooseKey(c, settled(), DAY, 'Db');
    expect(todaysPractice(c, p, DAY).key).toBe('Db');
    expect(todaysPractice(c, p, day(1))).toMatchObject({ key: 'G', pickedKey: false });
  });
});

describe('Practise this one', () => {
  const boxes = (p: Progress) => playDay(p, DAY, nearly)[1];
  const at = (box: BoxId) => box.split(':') as [string, string];

  it('plays the shape first, and the Major scale is still to play', () => {
    const p = practiseThis(c, settled(), DAY, ...at('blues:D'));
    expect(p.practice).toMatchObject({ key: 'D', pickedKey: true, shape: 'blues' });
    expect(boxes(p)).toEqual([
      'blues anyStart D',
      'blues anyOrder D',
      'blues anyOrder D',
      'major anyStart D',
      'major anyOrder D',
      'major anyOrder D',
      'major inASong D',
      'blues inASong D',
    ]);
    expect(shapeToLearn(c, p)).toBe('blues');
  });
  it('in the key on screen already, leaves the Major scale in its own', () => {
    const p = practiseThis(c, settled(), DAY, 'minor', 'E');
    expect(p.practice).toMatchObject({ key: 'G', pickedKey: false });
    expect(boxes(p)[0]).toBe('minor anyStart E');
    expect(boxes(p)).toContain('major anyStart G');
  });
  it('in a key with open strings, uses it', () => {
    expect(boxes(practiseThis(c, settled(), DAY, 'minor', 'G'))[0]).toBe('minor anyStart G');
  });
  it('on the Major scale, plays its part and leaves the new shape alone', () => {
    const p = practiseThis(c, settled(), DAY, 'major', 'F');
    expect(p.practice).toMatchObject({ key: 'F', shape: 'minor', shapeFirst: false });
    expect(boxes(p)[0]).toBe('major anyStart F');
  });
  it('plays a part again if it was finished', () => {
    const [p] = playDay(settled(), DAY, nearly);
    const again = boxes(practiseThis(c, p, DAY, 'minor', 'E'));
    expect(again.slice(0, 2)).toEqual(['minor anyStart E', 'minor anyOrder E']);
    // Its own part and its song, and nothing more from the Major scale.
    expect(again).toHaveLength(4);
    expect(again.at(-1)).toBe('minor inASong E');
    expect(again.join()).not.toContain('major');
    expect(boxes(practiseThis(c, p, DAY, 'major', 'D'))[0]).toBe('major anyStart D');
  });
  it('carries on a part that was half played', () => {
    const p = playNext(practiseThis(c, settled(), DAY, 'minor', 'E'), DAY, nearly);
    expect(boxes(practiseThis(c, p, DAY, 'minor', 'E'))[0]).toBe('minor anyOrder E');
  });
  it('on a mastered shape is a visit', () => {
    const p = practiseThis(c, withMastered(settled(), 'blues'), DAY, 'blues', 'A');
    expect(p.practice).toMatchObject({ visit: true, shape: 'blues' });
    expect(shapeToLearn(c, p)).toBe('minor');
  });
});

describe('the day', () => {
  it('carries on a part-done practice, and starts a finished one again', () => {
    let p = playNext(settled(), DAY, nearly);
    expect(startPractice(c, p, DAY).practice!.goes).toHaveLength(1);
    p = endPractice(p);
    expect(isDone(c, p, p.practice!)).toBe(true);
    expect(startPractice(c, p, DAY).practice).toMatchObject({ done: false, goes: [{}] });
    const [all] = playDay(p, DAY, nearly);
    expect(isDone(c, all, all.practice!)).toBe(true);
    expect(startPractice(c, all, DAY).practice!.goes).toEqual([]);
  });
  it('a practice past midnight stays one practice, and counts both dates', () => {
    let p = playNext(settled(), DAY, clean);
    p = playNext(p, DAY, () => ({ date: day(1) }));
    expect(p.practice).toMatchObject({ date: DAY, key: 'G', goes: [{}, {}] });
    expect(p).toMatchObject({ practiceDays: 2, lastPractised: day(1) });
    expect(todaysPractice(c, p, day(1))).toMatchObject({ date: day(1), key: 'D', goes: [] });
  });
  it('midnight between two goes of an exercise cannot earn a second key in the same key', () => {
    let p = goIn(settled(), 'minor', 'E', 'anyOrder', DAY);
    p = goIn(p, 'minor', 'E', 'anyOrder', day(1));
    expect(cleanKeys(p, 'minor', 'anyOrder')).toHaveLength(1);
  });
  it('a phone date turned back or forward starts another practice and loses nothing', () => {
    const p = playNext(playNext(settled(), DAY, clean), DAY, clean);
    for (const date of [day(-3), day(30)]) {
      expect(todaysPractice(c, p, date)).toMatchObject({ date, goes: [] });
      const [after] = playDay(p, date, nearly);
      expect(after.filledKeys).toEqual(['G']);
      expect(cleanKeys(after, 'major', 'anyStart')).toHaveLength(1);
    }
  });
});

describe('the first go in a key with open strings', () => {
  it('shows the shape once for each key, and then goes back to the setting', () => {
    let p = settled();
    expect(shapeFor(c, p, 'major:F', 'anyStart')).toEqual({ visible: true, justThisGo: { showing: false } });
    expect(shapeFor(c, p, 'major:G', 'anyStart')).toEqual({ visible: false, justThisGo: null });
    p = goIn(p, 'major', 'F', 'anyStart', DAY, { result: 'nearly', shapeShown: true });
    expect(shapeFor(c, p, 'major:F', 'anyOrder')).toEqual({ visible: false, justThisGo: null });
    expect(shapeFor(c, p, 'major:E', 'anyStart').visible).toBe(true);
    expect(isShowing(c, p, 'major')).toBe(false);
  });
});
