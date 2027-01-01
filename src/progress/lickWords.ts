import { licks, lickRules } from '../data/licks.ts';
import type { Curriculum, LickId } from '../data/types.ts';
import { isDone, nextGo, todaysPractice } from './practice.ts';
import { countsForDay, isStarted, isYours, lickToLearn, lickWithId, stepFor, tempoFor, todaysLick, yourLicks } from './licks.ts';
import { addDays, type FinishedLickGo, type LickProgress, type LocalDate, type Practice, type Progress } from './types.ts';

/** What the screens say about licks. Wording is from docs/design/licks.md and docs/curriculum/licks.md. */

const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
/** "ten", or the figure for a number without a word here. */
export const howMany = NUMBERS[licks.length]?.toLowerCase() ?? `${licks.length}`;

const stepName = { bass: 'With the bass', drums: 'Drums only' };
const daysSoFar = ({ cleanDays }: LickProgress) => `${cleanDays.length} of ${lickRules.daysToFinish} days`;

/** Where a lick is up to, for Today: "Learn bar 2 of 2". */
export function upToLine(p: Progress, id: LickId): string {
  const saved = p.licks.each[id];
  if (!saved || saved.step === 'hear') return 'Hear it first';
  if (isYours(p, id)) return 'Yours';
  if (typeof saved.step === 'number') return `Learn bar ${saved.step + 1} of ${lickWithId(id).bars.length}`;
  if (saved.step === 'drums' && saved.cleanDays.length > 0) return `Drums only, ${daysSoFar(saved)}`;
  return `${stepName[saved.step]}, ${saved.nextTempo} BPM`;
}

/** The same for a list, where there is less room: "Bar 2 of 2". */
export function lickHowFar(p: Progress, id: LickId): string {
  const saved = p.licks.each[id];
  if (!saved || saved.step === 'hear') return 'Not started';
  if (isYours(p, id)) return 'Yours';
  if (typeof saved.step === 'number') return `Bar ${saved.step + 1} of ${lickWithId(id).bars.length}`;
  if (saved.step === 'drums' && saved.cleanDays.length > 0) return `Drums, ${daysSoFar(saved)}`;
  return `${saved.step === 'bass' ? 'Bass' : 'Drums'}, ${saved.nextTempo} BPM`;
}

/** "Funk. Not started". The hardest says so until it is started. */
export function lickListLine(p: Progress, id: LickId, onNow: boolean): string {
  const { feel } = lickWithId(id);
  const [short, note] = feel.split('. ');
  const line = note && !isStarted(p, id) ? feel : `${short}. ${lickHowFar(p, id)}`;
  return onNow ? `${line}. On now.` : line;
}

/** "Best 100 BPM, drums only." */
export function bestLine(p: Progress, id: LickId): string {
  const saved = p.licks.each[id];
  if (saved?.bestDrums) return `Best ${saved.bestDrums} BPM, drums only.`;
  return saved?.bestBass ? `Best ${saved.bestBass} BPM, with the bass.` : saved ? 'No clean go yet.' : 'Not played yet.';
}

export interface LickRow {
  when: string;
  lick: LickId;
  name: string;
  line: string;
  tick: boolean;
}

/** The lick's row on Today. */
export function lickRow(c: Curriculum, p: Progress, practice: Practice): LickRow {
  const today = todaysLick(c, p, practice.date);
  const { lick, visit, done } = today;
  const extra = practice.goes.length > 0 && nextGo(c, p, practice) === null;
  const isNew = !isStarted(p, lick);
  return {
    when: done
      ? 'Done'
      : extra
        ? visit
          ? 'Extra, back to'
          : 'Extra, your lick'
        : isDone(c, p, practice)
          ? // The practice was stopped early.
            today.played
            ? 'Done'
            : 'Not today'
          : visit
            ? 'Last, back to'
            : isNew
              ? 'Last, new lick'
              : 'Last, your lick',
    lick,
    name: lickWithId(lick).name,
    line: visit ? 'Keep it fresh.' : upToLine(p, lick),
    tick: isYours(p, lick),
  };
}

export interface LickSummary {
  headline: string;
  /** The lick has just become the player's. It has a screen of its own. */
  won: boolean;
  about: {
    label: string;
    title: string;
    lines: string[];
    tick: boolean;
    /** Clean days so far, to draw as marks, or null for none. */
    days: number | null;
    /** The clean day was today's. */
    earned: boolean;
    /** Offer to go back to one bar. */
    offerBar: boolean;
  };
  next: { label: string; title: string; lines: string[] };
  /** Opened from Today before the rest of the practice, which is still to play. */
  partsLeft: boolean;
  /** What Next go opens, or null when the section is over. */
  nextStep: 'bass' | 'drums' | null;
}

const HURTS = 'If your hand hurts, stop for the day.';

interface Situation {
  day: LocalDate;
  /** Opened from Today, not from Progress. */
  fromToday: boolean;
  /** The three minutes are up. */
  timeUp: boolean;
}

export function summariseLick(c: Curriculum, before: Progress, after: Progress, go: FinishedLickGo, { day, fromToday, timeUp }: Situation): LickSummary {
  const lick = lickWithId(go.lick);
  const wasYours = isYours(before, go.lick);
  const won = !wasYours && isYours(after, go.lick);
  const saved = after.licks.each[go.lick]!;
  const bass = go.step === 'bass';
  const clean = go.result === 'clean';
  const best = bass ? saved.bestBass : saved.bestDrums;
  const days = saved.cleanDays.length;
  const visit = fromToday && todaysLick(c, after, day).visit;
  const nextStep = whatNext();
  const practice = todaysPractice(c, after, day);
  const partsLeft = fromToday && !isDone(c, after, practice);
  const nextTempo = nextStep && tempoFor(after, go.lick, nextStep, visit);

  return {
    headline: won
      ? yourLicks(after).length === licks.length
        ? `All ${howMany} licks are yours.`
        : `${lick.name} is yours.`
      : { clean: 'Clean.', nearly: 'Nearly.', notYet: 'Not yet.' }[go.result],
    won,
    about: { label: `${lick.name}, ${stepName[go.step].toLowerCase()}`, lines: [], tick: false, days: null, earned: false, offerBar: go.result === 'notYet', ...about() },
    next: { label: 'Next', lines: [], ...nextTile() },
    partsLeft,
    nextStep: won ? null : nextStep,
  };

  function whatNext(): 'bass' | 'drums' | null {
    if (wasYours) return bass ? 'drums' : null;
    return countsForDay(go) ? null : (stepFor(c, after, day, go.lick, false) as 'bass' | 'drums');
  }

  function about(): Pick<LickSummary['about'], 'title'> & Partial<LickSummary['about']> {
    if (wasYours) {
      const line = clean ? 'Still got it.' : 'This one stays yours.';
      return { title: 'Still yours', tick: true, lines: go.result === 'notYet' ? [line, HURTS] : [line] };
    }
    if (go.result === 'notYet') return { title: "That's fine.", lines: [HURTS] };
    if (clean && go.notesShown) return { title: 'Now hide them.' };
    if (countsForDay(go)) {
      const earned = days > (before.licks.each[go.lick]?.cleanDays.length ?? 0);
      return {
        title: `${days} of ${lickRules.daysToFinish} days`,
        days,
        earned,
        lines: [earned ? "Once more on another day, and it's yours." : 'Today is already counted. Try again tomorrow.'],
      };
    }
    if (clean && go.tempo >= lick.targetTempo) return { title: 'Up to speed' };
    return { title: best ? `Best ${best} BPM` : 'No clean go yet', lines: clean ? [`On the way to ${lick.targetTempo}.`] : [] };
  }

  function nextTile(): Pick<LickSummary['next'], 'title'> & Partial<LickSummary['next']> {
    if (won) {
      if (lickToLearn(after) === null) return { label: 'Next practice', title: 'Keep them fresh' };
      const tomorrow = todaysLick(c, { ...after, lastPractised: go.date }, addDays(go.date > day ? go.date : day, 1));
      const { id, name, feel } = lickWithId(tomorrow.lick);
      return { label: tomorrow.visit ? 'Next practice, back to' : isStarted(after, id) ? 'Next practice, your lick' : 'Next practice, new lick', title: name, lines: [`${feel}.`] };
    }
    if (nextStep === null) return { label: '', title: partsLeft ? "That's the lick done." : fromToday ? 'Done for today.' : 'Play it any time.' };
    const words = `${stepName[nextStep]}, ${nextTempo} BPM`;
    if (timeUp) return { label: '', title: "That's three minutes.", lines: [`Next time: ${words[0]!.toLowerCase()}${words.slice(1)}.`] };
    if (nextStep !== go.step)
      return bass
        ? { title: 'Drums only', lines: ['Now without the bass.'] }
        : { title: words, lines: ['Bring the bass back for one more.'] };
    if (clean && go.notesShown) return { title: 'Drums only', lines: ['Same tempo, notes hidden.'] };
    const line =
      nextTempo! > go.tempo ? 'Same again, a touch quicker.' : nextTempo! < go.tempo ? 'A touch slower.' : go.result === 'notYet' ? 'Same tempo.' : 'Same tempo. Go again.';
    return { title: `${nextTempo} BPM`, lines: [line] };
  }
}
