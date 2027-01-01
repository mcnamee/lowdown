import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { BeatPosition } from '../audio/beat.ts';
import { kitLoader, type KitState } from '../audio/kit.ts';
import { curriculum } from '../data/curriculum.ts';
import { lickRules } from '../data/licks.ts';
import type { KeyId, Lick, LickId } from '../data/types.ts';
import { LICK_SLOTS_PER_BAR, lickLine, type LickPosition } from '../music/lick.ts';
import {
  afterHearing,
  allBarsLearnt,
  applyLickResult,
  changeLickResult,
  endLick,
  heardLick,
  learnBar,
  lickWithId,
  loopedBar,
  settleLick,
  stepAfter,
  stepFor,
  tempoFor,
  todaysLick,
  undoLickResult,
} from '../progress/licks.ts';
import { summariseLick, type LickSummary } from '../progress/lickWords.ts';
import { endPractice } from '../progress/practice.ts';
import { explain } from '../progress/rules.ts';
import { localDate, type LickStep, type LocalDate, type Result } from '../progress/types.ts';
import { beat } from './useBeat.ts';
import type { ProgressStore } from './useProgress.ts';

export const useKit = (): KitState => useSyncExternalStore(kitLoader.subscribe, kitLoader.getState);

export interface LickSession {
  lick: Lick;
  key: KeyId;
  /** The practice it belongs to. One that runs past midnight stays one practice. */
  day: LocalDate;
  /** Opened from Today or from Progress, which is where Back goes. */
  from: 'today' | 'progress';
  /** "how" is Your lick, before the first ever lick. "still" waits for a tap, and "playing" is the moving screen. */
  stage: 'how' | 'still' | 'playing' | 'result' | 'saved';
  step: LickStep;
  tempo: number;
  /** Bass and drums steps: how a lick back for a visit is played. */
  visit: boolean;
  /** Hear it has just played. */
  heard: boolean;
  /** Drums only, with the notes brought back. */
  notesShown: boolean;
  /** What the still screen says first, when the step before has just been done. */
  arrivedBy: 'lastBar' | 'upToSpeed' | null;
  /** The last tap started nothing. */
  noSound: boolean;
  /** Three minutes of sound today, and the player hasn't said to keep going. */
  timeUp: boolean;
  finishedOn: LocalDate | null;
  /** The result being saved, or kept after a failed save. */
  answer: Result | null;
  saveFailed: boolean;
  summary: LickSummary | null;
}

/** How many slots a go plays. A loop has no end. */
export const slotsFor = ({ lick, step }: Pick<LickSession, 'lick' | 'step'>): number => {
  if (typeof step === 'number') return Infinity;
  const { hearBars, barsPerGo } = lickRules;
  const bars = step === 'hear' ? (lick.bars.length > 2 ? hearBars.long : hearBars.short) : barsPerGo;
  return bars * LICK_SLOTS_PER_BAR;
};

/** Seconds of sound so far, from the first click of the count-in. */
const sounded = (slot: number, tempo: number) => Math.max(0, ((slot + LICK_SLOTS_PER_BAR) * 15) / tempo);

export type LickControls = ReturnType<typeof useLick>;

/**
 * Runs the lick section. As in useSession, whatever starts sound calls the beat straight away, inside the
 * tap, because iPhone only allows sound to start there.
 */
export function useLick(store: ProgressStore) {
  const [session, setSession] = useState<LickSession | null>(null);
  /** The session as it is now, for the beat, which calls from outside a render. */
  const now = useRef(session);
  const show = useCallback((next: LickSession | null) => {
    now.current = next;
    setSession(next);
  }, []);
  const update = useCallback((change: Partial<LickSession>) => now.current && show({ ...now.current, ...change }), [show]);
  const { change, save } = store;

  /** Today's playing time in the lick section. Only for offering to stop, so it isn't saved. */
  const spent = useRef({ day: '', seconds: 0, keepGoing: false });
  const spend = useCallback((position: Pick<BeatPosition, 'phase' | 'slot'> | null) => {
    const { current: s } = now;
    if (!s || s.from !== 'today' || !position || position.phase === 'waiting') return;
    if (spent.current.day !== s.day) spent.current = { day: s.day, seconds: 0, keepGoing: false };
    spent.current.seconds += sounded(position.slot, s.tempo);
  }, []);
  const isTimeUp = ({ from, day }: LickSession) =>
    from === 'today' && spent.current.day === day && spent.current.seconds >= lickRules.enough && !spent.current.keepGoing;

  const placeOf = ({ day, lick, key }: LickSession) => ({ day, lick: lick.id, key });

  /** Opens the still screen of a step. Nothing plays until a tap. */
  const open = useCallback(
    (step: LickStep, more: Partial<LickSession> = {}, p = store.progress) => {
      const s = now.current;
      if (!s) return;
      const tempo = tempoFor(p, s.lick.id, step, s.visit);
      show({
        ...s,
        stage: 'still',
        step,
        tempo,
        heard: false,
        notesShown: false,
        arrivedBy: null,
        noSound: false,
        timeUp: isTimeUp(s),
        finishedOn: null,
        answer: null,
        saveFailed: false,
        summary: null,
        ...more,
      });
    },
    [show, store.progress],
  );

  /** Ends the sound and goes back to the still screen, however it ended. */
  const settle = useCallback(
    (position: BeatPosition | null, noSound = false) => {
      const s = now.current;
      if (!s || s.stage !== 'playing') return;
      spend(position);
      const played = position?.phase === 'playing';
      if (played && typeof s.step === 'number') change((p) => loopedBar(curriculum, p, placeOf(s)));
      update({ stage: 'still', heard: s.step === 'hear' && played, noSound, arrivedBy: null, timeUp: isTimeUp(s) });
    },
    [change, spend, update],
  );

  useEffect(
    () =>
      beat.subscribe(() => {
        const s = now.current;
        if (!s || s.stage !== 'playing') return;
        const { state } = beat;
        if (state.status === 'paused') {
          // A call, or a tap that started nothing. A lick has no Paused screen, so it stops.
          const position = beat.position();
          beat.stop();
          settle(position, state.by === 'noSound');
        } else if (state.status === 'finished') {
          const end = { phase: 'playing' as const, slot: slotsFor(s), from: 0 };
          if (s.step === 'hear') return settle(end);
          spend(end);
          update({ stage: 'result', finishedOn: localDate(), timeUp: isTimeUp(s) });
        }
      }),
    [settle, spend, update],
  );

  // As in useSession: an old page can't save, so it says so before the player puts in a go.
  const old = store.status === 'newer';
  const stage = session?.stage;
  useEffect(() => {
    if (!old || !stage || stage === 'result') return;
    void beat.release();
    show(null);
  }, [old, stage, show]);

  const begin = (from: LickSession['from'], day: LocalDate, id: LickId, key: KeyId, step: LickStep, visit: boolean) => {
    void kitLoader.load();
    show({
      lick: lickWithId(id),
      key,
      day,
      from,
      stage: 'still',
      step,
      tempo: 0,
      visit,
      heard: false,
      notesShown: false,
      arrivedBy: null,
      noSound: false,
      timeUp: false,
      finishedOn: null,
      answer: null,
      saveFailed: false,
      summary: null,
    });
    open(step);
    if (!store.progress.explained.includes('yourLick')) update({ stage: 'how' });
  };

  const leave = () => {
    void beat.release();
    show(null);
  };

  const stop = () => {
    const position = beat.position();
    beat.stop();
    settle(position);
  };

  const play = (tempo?: number) => {
    const s = now.current;
    const kit = kitLoader.getState();
    if (!s || s.stage !== 'still' || kit.status !== 'ready') return;
    const { lick, key, step } = s;
    const at = tempo ?? s.tempo;
    const bar = typeof step === 'number' ? step : null;
    const line = lickLine(curriculum, lick, key, { bar, bass: step !== 'drums' });
    void beat.start({ tempo: at, slots: slotsFor(s), restartEvery: LICK_SLOTS_PER_BAR, line, kit: kit.kit }, lickRules.getSetSeconds);
    update({ stage: 'playing', tempo: at, noSound: false });
  };

  // A second tap while the first is saving must not record a second go.
  const saving = useRef(false);
  const answer = async (result: Result) => {
    const s = now.current;
    if (!s?.finishedOn || saving.current || typeof s.step === 'number' || s.step === 'hear') return;
    saving.current = true;
    const { lick, key, day, step, tempo, notesShown, finishedOn, summary, timeUp, from } = s;
    update({ answer: result, saveFailed: false });
    try {
      const after = await save((p) =>
        summary && p.licks.last
          ? changeLickResult(curriculum, p, day, result)
          : applyLickResult(curriculum, p, day, { lick: lick.id, key, step, tempo, notesShown, result, date: finishedOn }),
      );
      update({
        stage: 'saved',
        summary: summariseLick(curriculum, undoLickResult(after), after, after.licks.last!.go, { day, fromToday: from === 'today', timeUp }),
      });
    } catch {
      update({ saveFailed: true });
    } finally {
      saving.current = false;
    }
  };

  return {
    session,
    leave,
    play,
    stop,
    answer,
    open,

    /** From Today, or straight after In a song. Uses today's key. */
    openToday(day: LocalDate, key: KeyId) {
      const p = change((p) => settleLick(curriculum, p, day));
      const { lick, visit } = todaysLick(curriculum, p, day);
      begin('today', day, lick, key, stepFor(curriculum, p, day, lick, true), visit);
    },

    /** From one lick, on Progress. */
    openOne: (id: LickId, key: KeyId, step: LickStep) => begin('progress', localDate(), id, key, step, false),

    /** Your lick has been read. It never opens by itself again. */
    explained() {
      change((p) => explain(p, 'yourLick'));
      update({ stage: 'still' });
    },

    setTempo: (tempo: number) => update({ tempo }),
    toggleNotes: () => update({ notesShown: !session?.notesShown }),

    /** Plays one note of the lick. Silent until the recordings are here. */
    hear({ pitch, play }: LickPosition) {
      const kit = kitLoader.getState();
      if (kit.status === 'ready') void beat.hear(kit.kit, { midi: 28 + pitch, play });
    },

    learnIt() {
      const s = now.current!;
      const p = change((p) => heardLick(curriculum, p, placeOf(s)));
      open(afterHearing(p, s.lick.id), {}, p);
    },

    gotIt() {
      const s = now.current;
      if (s?.stage !== 'playing' || typeof s.step !== 'number') return;
      const { step, lick, tempo } = s;
      spend(beat.position());
      beat.stop();
      const p = change((p) => learnBar(curriculum, p, placeOf(s), step, tempo));
      const next = stepAfter(lick, step);
      open(next, { arrivedBy: next === 'bass' && allBarsLearnt(p, lick.id) ? 'lastBar' : null }, p);
    },

    /** From Result saved. */
    nextGo() {
      const { summary, step } = now.current!;
      const next = summary!.nextStep ?? 'drums';
      open(next, { arrivedBy: step === 'bass' && next === 'drums' && summary!.about.title === 'Up to speed' ? 'upToSpeed' : null });
    },
    keepGoing() {
      spent.current.keepGoing = true;
      if (now.current?.summary?.nextStep) open(now.current.summary.nextStep);
      else update({ timeUp: false });
    },
    changeAnswer: () => update({ stage: 'result', answer: null }),

    doneForToday() {
      const s = now.current;
      if (s?.from === 'today') change((p) => endLick(curriculum, endPractice(p), s.day));
      leave();
    },
  };
}
