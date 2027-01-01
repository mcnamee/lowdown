import { licks, lickRules } from '../data/licks.ts';
import type { Curriculum, KeyId, Lick, LickId } from '../data/types.ts';
import { nextGo, practiceDayOn, todaysPractice } from './practice.ts';
import type { FinishedLickGo, LickDay, LickProgress, LicksProgress, LickStep, LocalDate, Progress, Result } from './types.ts';

/** The rules for licks, from sections 3 and 4 of docs/curriculum/licks.md. They only ever change `licks`. */

export function lickWithId(id: LickId): Lick {
  const found = licks.find((lick) => lick.id === id);
  if (!found) throw new Error(`Not a lick: ${id}`);
  return found;
}

const lickProgress = (p: Progress, id: LickId): LickProgress | undefined => p.licks.each[id];

export const isStarted = (p: Progress, id: LickId): boolean => lickProgress(p, id) !== undefined;

/** Clean with drums only on two days. It stays the player's from then on. */
export const isYours = (p: Progress, id: LickId): boolean =>
  (lickProgress(p, id)?.cleanDays.length ?? 0) >= lickRules.daysToFinish;

export const yourLicks = (p: Progress): Lick[] => licks.filter(({ id }) => isYours(p, id));

/** The one being learnt: the player's pick, then the last one swapped out, then the next in order. Null once all are finished. */
export function lickToLearn(p: Progress): LickId | null {
  const { chosen, waiting } = p.licks;
  const wanted = [chosen, ...waiting.toReversed(), ...licks.map(({ id }) => id)];
  return wanted.find((id) => id !== null && licks.some((lick) => lick.id === id) && !isYours(p, id)) ?? null;
}

/** The finished lick due a visit on this day, if there is one. */
function lickToVisit(c: Curriculum, p: Progress, date: LocalDate): LickId | null {
  const longestAgo = yourLicks(p).sort((a, b) => p.licks.each[a.id]!.lastGo - p.licks.each[b.id]!.lastGo)[0]?.id;
  if (!longestAgo) return null;
  if (lickToLearn(p) === null) return longestAgo;
  const justFinished = p.licks.each[longestAgo]!.cleanDays.at(-1) === p.lastPractised;
  return practiceDayOn(p, date) % c.returnVisitEvery === 0 && !justFinished ? longestAgo : null;
}

/** Today's lick: the one already settled on, or the one the app picks. */
export function todaysLick(c: Curriculum, p: Progress, date: LocalDate): LickDay {
  const { today } = p.licks;
  if (today?.date === date && licks.some(({ id }) => id === today.lick)) return today;
  const visiting = lickToVisit(c, p, date);
  return { date, lick: visiting ?? lickToLearn(p)!, visit: visiting !== null, played: false, goes: [], done: false };
}

const withLicks = (p: Progress, change: Partial<LicksProgress>): Progress => ({ ...p, licks: { ...p.licks, ...change } });

/** Settles today's lick, so nothing that happens later in the day can change which one it is. */
export const settleLick = (c: Curriculum, p: Progress, date: LocalDate): Progress =>
  p.licks.today?.date === date ? p : withLicks(p, { today: todaysLick(c, p, date) });

/** The first three sections are over, and there is a lick to play. */
export const lickIsNext = (c: Curriculum, p: Progress, date: LocalDate): boolean => {
  const practice = todaysPractice(c, p, date);
  return practice.goes.length > 0 && nextGo(c, p, practice) === null && !todaysLick(c, p, date).done;
};

const place = (step: LickStep): number => (step === 'hear' ? -1 : step === 'bass' ? 100 : step === 'drums' ? 101 : step);

export const stepAfter = (lick: Lick, step: LickStep): LickStep => {
  if (step === 'hear') return 0;
  if (typeof step === 'number') return step + 1 < lick.bars.length ? step + 1 : 'bass';
  return 'drums';
};

/** Where to open a lick. */
export function stepFor(c: Curriculum, p: Progress, day: LocalDate, id: LickId, fromToday: boolean): LickStep {
  const today = todaysLick(c, p, day);
  if (fromToday && today.visit && !today.done) return today.goes.includes('bass') ? 'drums' : 'bass';
  return isYours(p, id) ? 'drums' : (lickProgress(p, id)?.step ?? 'hear');
}

export function tempoFor(p: Progress, id: LickId, step: LickStep, visit = false): number {
  const { startTempo, targetTempo } = lickWithId(id);
  const saved = lickProgress(p, id);
  if (step === 'hear') return targetTempo;
  if (typeof step === 'number') return saved?.loopTempo ?? startTempo;
  return visit ? targetTempo : (saved?.nextTempo ?? startTempo);
}

/** What follows Hear it: the first bar still to learn, or where the lick is up to. */
export function afterHearing(p: Progress, id: LickId): LickStep {
  const bar = lickWithId(id).bars.findIndex((_, bar) => !isStepDone(p, id, bar));
  if (isYours(p, id)) return 'drums';
  const step = lickProgress(p, id)?.step;
  return step === 'bass' || step === 'drums' ? step : bar < 0 ? 'bass' : bar;
}

/** Whether this step has its tick. */
export function isStepDone(p: Progress, id: LickId, step: LickStep): boolean {
  const saved = lickProgress(p, id);
  if (!saved) return false;
  if (step === 'hear') return saved.step !== 'hear';
  if (typeof step === 'number') return saved.bars.includes(step);
  return step === 'bass' ? saved.bassDone : isYours(p, id);
}

export const allBarsLearnt = (p: Progress, id: LickId): boolean => lickWithId(id).bars.every((_, bar) => isStepDone(p, id, bar));

/** It was last played in another key, so the hand has to find its place again. */
export const hasMovedKey = (p: Progress, id: LickId, key: KeyId): boolean => {
  const saved = lickProgress(p, id);
  return saved !== undefined && saved.key !== key;
};

export interface LickPlace {
  /** The practice it belongs to. */
  day: LocalDate;
  lick: LickId;
  key: KeyId;
}

/** Records something done on a lick, and counts the day. Progress is a new bar, step, clean day or faster Clean. */
function record(c: Curriculum, p: Progress, { day, lick: id, key }: LickPlace, change: Partial<LickProgress>, moved: boolean): Progress {
  const { startTempo } = lickWithId(id);
  const was: LickProgress = lickProgress(p, id) ?? {
    step: 'hear',
    bars: [],
    bassDone: false,
    loopTempo: startTempo,
    nextTempo: startTempo,
    nearlies: 0,
    bestBass: null,
    bestDrums: null,
    cleanDays: [],
    key,
    lastGo: 1,
    run: null,
  };
  const { run } = was;
  const goCount = p.licks.goCount + 1;
  const today = todaysLick(c, p, day);
  return withLicks(p, {
    goCount,
    each: {
      ...p.licks.each,
      [id]: {
        ...was,
        ...change,
        key,
        lastGo: goCount,
        run:
          run?.day === day
            ? { ...run, moved: run.moved || moved }
            : { day, quietDays: !run || run.moved ? 0 : run.quietDays + 1, moved },
      },
    },
    today: today.lick === id ? { ...today, played: true } : today,
  });
}

/** Whichever is further along. Going back to an earlier step never loses the place. */
const further = (a: LickStep, b: LickStep): LickStep => (place(b) > place(a) ? b : a);
const upTo = (p: Progress, id: LickId): LickStep => lickProgress(p, id)?.step ?? 'hear';

/** After Hear it. */
export function heardLick(c: Curriculum, p: Progress, at: LickPlace): Progress {
  const was = upTo(p, at.lick);
  return record(c, p, at, { step: further(was, 0) }, was === 'hear');
}

/** After Got it. */
export function learnBar(c: Curriculum, p: Progress, at: LickPlace, bar: number, tempo: number): Progress {
  const bars = lickProgress(p, at.lick)?.bars ?? [];
  const isNew = !bars.includes(bar);
  const step = further(upTo(p, at.lick), stepAfter(lickWithId(at.lick), bar));
  return record(c, p, at, { step, bars: isNew ? [...bars, bar].sort((a, b) => a - b) : bars, loopTempo: tempo }, isNew);
}

/** A bar was looped and stopped. Only the day and the key count. */
export const loopedBar = (c: Curriculum, p: Progress, at: LickPlace): Progress => record(c, p, at, {}, false);

/** Clean, drums only, at target, with the notes hidden. */
export const countsForDay = (go: FinishedLickGo): boolean =>
  go.step === 'drums' && go.result === 'clean' && !go.notesShown && go.tempo >= lickWithId(go.lick).targetTempo;

const faster = (best: number | null, tempo: number) => Math.max(best ?? 0, tempo);

function afterGo(c: Curriculum, was: LickProgress | undefined, go: FinishedLickGo, yours: boolean): Partial<LickProgress> {
  const { targetTempo } = lickWithId(go.lick);
  const { min, step } = c.tempo;
  const bass = go.step === 'bass';
  const clean = go.result === 'clean';
  const best = bass
    ? { bestBass: faster(was?.bestBass ?? null, go.tempo) }
    : go.notesShown
      ? {}
      : { bestDrums: faster(was?.bestDrums ?? null, go.tempo) };
  // A finished lick can only gain a faster best.
  if (yours) return clean ? best : {};
  const nearlies = was?.nearlies ?? 0;
  if (go.result === 'nearly' && nearlies === 0) return { step: go.step, nextTempo: go.tempo, nearlies: 1 };
  if (!clean) return { step: 'bass', nextTempo: Math.max(min, go.tempo - step), nearlies: 0 };
  if (!bass && go.notesShown) return { step: 'drums', nextTempo: go.tempo, nearlies: 0 };
  if (go.tempo < targetTempo)
    return { ...best, step: go.step, nextTempo: Math.min(go.tempo + step, targetTempo), nearlies: 0 };
  const days = was?.cleanDays ?? [];
  return {
    ...best,
    step: 'drums',
    nextTempo: go.tempo,
    nearlies: 0,
    ...(bass ? { bassDone: true } : { cleanDays: days.includes(go.date) ? days : [...days, go.date] }),
  };
}

/** Records a rated go in the practice of `day`. */
export function applyLickResult(c: Curriculum, p: Progress, day: LocalDate, go: FinishedLickGo): Progress {
  const was = lickProgress(p, go.lick);
  const yours = isYours(p, go.lick);
  const change = afterGo(c, was, go, yours);
  const moved =
    (change.bestBass ?? 0) > (was?.bestBass ?? 0) ||
    (change.bestDrums ?? 0) > (was?.bestDrums ?? 0) ||
    (change.bassDone === true && !was?.bassDone) ||
    (change.cleanDays?.length ?? 0) > (was?.cleanDays.length ?? 0);
  const next = record(c, p, { day, lick: go.lick, key: go.key }, change, moved);
  const today = next.licks.today!;
  const visiting = today.visit && today.lick === go.lick;
  const goes = visiting ? [...today.goes, go.step] : today.goes;
  const over = today.lick === go.lick && (visiting ? go.step === 'drums' : !yours && countsForDay(go));
  return withLicks(next, {
    today: { ...today, goes, done: today.done || over },
    last: { go, before: { goCount: p.licks.goCount, today: p.licks.today, lick: was ?? null } },
  });
}

/** Takes the last result back, as if it was never given. */
export function undoLickResult(p: Progress): Progress {
  const { last } = p.licks;
  if (!last) throw new Error('There is no result to take back');
  const { lick: was, ...rest } = last.before;
  const each = { ...p.licks.each };
  if (was) each[last.go.lick] = was;
  else delete each[last.go.lick];
  return withLicks(p, { ...rest, each, last: null });
}

/** Replaces the last result. It never adds a second one. */
export const changeLickResult = (c: Curriculum, p: Progress, day: LocalDate, result: Result): Progress =>
  applyLickResult(c, undoLickResult(p), day, { ...p.licks.last!.go, result });

/** Done for today, on a lick. One that was only looked at is still there to play. */
export function endLick(c: Curriculum, p: Progress, day: LocalDate): Progress {
  const today = todaysLick(c, p, day);
  return today.played ? withLicks(p, { today: { ...today, done: true } }) : p;
}

/** Makes a lick today's, and the one being learnt until it is finished. The one before keeps its place. */
export function chooseLick(c: Curriculum, p: Progress, date: LocalDate, id: LickId): Progress {
  const today = todaysLick(c, p, date);
  const visit = isYours(p, id);
  const learning = lickToLearn(p);
  const swapped = !visit && learning !== null && learning !== id && isStarted(p, learning) ? [learning] : [];
  return withLicks(p, {
    chosen: visit ? p.licks.chosen : id,
    waiting: [...p.licks.waiting.filter((waiting) => waiting !== id && !swapped.includes(waiting)), ...swapped],
    today: today.lick === id ? today : { date, lick: id, visit, played: false, goes: [], done: false },
  });
}

export interface LickStall {
  lick: LickId;
  other: LickId;
}

/** Five practice days on a lick without progress, and another one to offer. */
export function stalledLick(c: Curriculum, p: Progress, date: LocalDate): LickStall | null {
  const today = todaysLick(c, p, date);
  const run = lickProgress(p, today.lick)?.run;
  if (!run || today.visit || today.played || run.day === date) return null;
  if ((run.moved ? 0 : run.quietDays + 1) < lickRules.stallAfter) return null;
  const at = licks.findIndex(({ id }) => id === today.lick);
  const other = [...licks.slice(at + 1), ...licks.slice(0, at)].find(({ id }) => !isYours(p, id));
  return other ? { lick: today.lick, other: other.id } : null;
}

/** Stay with a stalled lick. The days are counted again from here. */
export const stayWithLick = (p: Progress, id: LickId): Progress =>
  withLicks(p, { each: { ...p.licks.each, [id]: { ...p.licks.each[id]!, run: null } } });

export const swapLick = (c: Curriculum, p: Progress, date: LocalDate, { lick, other }: LickStall): Progress =>
  chooseLick(c, stayWithLick(p, lick), date, other);
