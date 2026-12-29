import { useCallback, useEffect, useRef, useState } from 'react';
import type { BeatRequest } from '../audio/beat.ts';
import { curriculum } from '../data/curriculum.ts';
import type { ExerciseId } from '../data/types.ts';
import { buildGo, type Go } from '../music/go.ts';
import { freshSeed, seededRandom } from '../music/random.ts';
import { endPractice, nextExercise, startPractice } from '../progress/practice.ts';
import { applyResult, changeResult, isShowing, nextPattern, nextTempo, setShowing, undoResult } from '../progress/rules.ts';
import { summarise, type Summary } from '../progress/summary.ts';
import { localDate, type LocalDate, type Progress, type Result } from '../progress/types.ts';
import { beat } from './useBeat.ts';
import type { ProgressStore } from './useProgress.ts';

/** The first go of each exercise in a practice needs time to read what to play. */
const FIRST_GET_SET_SECONDS = 8;
const GET_SET_SECONDS = 4;

export interface Session {
  stage: 'go' | 'result' | 'saved';
  go: Go;
  /** Seconds Get set holds before the count-in. */
  wait: number;
  /** The neck is on screen now. */
  visible: boolean;
  /** The shape has been on screen at some point in this go, so it can't count. */
  shown: boolean;
  /** The player asked for the shape from Paused, for this go only. */
  opened: boolean;
  /** The tempo changed while paused, so Carry on starts this go from the top. */
  fromTheTop: boolean;
  finishedOn: LocalDate | null;
  /** The result being saved, or kept after a failed save. */
  answer: Result | null;
  saveFailed: boolean;
  /** Set once a result is saved. */
  summary: Summary | null;
}

function newGo(p: Progress, exercise: ExerciseId, tempo?: number): Go {
  const { box } = p.practice!;
  return buildGo(
    curriculum,
    {
      box,
      exercise,
      tempo: tempo ?? nextTempo(curriculum, p, box, exercise),
      pattern: nextPattern(curriculum, p, box),
    },
    seededRandom(freshSeed()),
  );
}

const beatFor = ({ tempo, slots, drums, restartEvery }: Go): BeatRequest => ({
  tempo,
  slots,
  drums,
  restartEvery,
});

export type SessionControls = ReturnType<typeof useSession>;

/**
 * Runs a practice, go by go. Every function that starts sound calls the beat straight away, inside
 * the tap, because iPhone only allows sound to start there.
 */
export function useSession(store: ProgressStore) {
  const [session, setSession] = useState<Session | null>(null);
  const update = useCallback((change: Partial<Session>) => setSession((s) => s && { ...s, ...change }), []);
  const { change, save } = store;

  useEffect(
    () =>
      beat.subscribe(() => {
        if (beat.state.status === 'finished') update({ stage: 'result', finishedOn: localDate() });
      }),
    [update],
  );

  const play = (p: Progress, go: Go, repeat = p.practice!.goes.some((done) => done.exercise === go.exercise)) => {
    const wait = repeat ? GET_SET_SECONDS : FIRST_GET_SET_SECONDS;
    void beat.start(beatFor(go), wait);
    const showing = isShowing(curriculum, p, go.box);
    setSession({
      stage: 'go',
      go,
      wait,
      visible: showing,
      shown: showing,
      opened: false,
      fromTheTop: false,
      finishedOn: null,
      answer: null,
      saveFailed: false,
      summary: null,
    });
  };

  /** Plays the next go of the practice, beginning one if there is none. `prepare` runs first. */
  const begin = (prepare: (p: Progress) => Progress = (p) => p) => {
    const p = change((p) => startPractice(curriculum, prepare(p), localDate()));
    play(p, newGo(p, nextExercise(curriculum, p, p.practice!)!));
  };

  const nextGo = () => {
    const p = store.progress;
    const exercise = p.practice && nextExercise(curriculum, p, p.practice);
    if (exercise) play(p, newGo(p, exercise));
    else begin();
  };

  const leave = () => {
    void beat.release();
    setSession(null);
  };

  // A second tap while the first is saving must not record a second go.
  const saving = useRef(false);
  const answer = async (result: Result) => {
    if (!session?.finishedOn || saving.current) return;
    saving.current = true;
    const { go, shown, finishedOn, summary } = session;
    update({ answer: result, saveFailed: false });
    try {
      const after = await save((p) =>
        summary && p.last
          ? changeResult(curriculum, p, result)
          : applyResult(curriculum, p, {
              box: go.box,
              exercise: go.exercise,
              tempo: go.tempo,
              shapeShown: shown,
              result,
              date: finishedOn,
            }),
      );
      update({ stage: 'saved', summary: summarise(curriculum, undoResult(after), after, after.last!.go) });
    } catch {
      update({ saveFailed: true });
    } finally {
      saving.current = false;
    }
  };

  return {
    session,
    begin,
    nextGo,
    leave,
    answer,

    /** On Get set. Saved for the box, and gives the player the same wait again. */
    toggleOnGetSet() {
      if (!session) return;
      const visible = !session.visible;
      void beat.start(beatFor(session.go), session.wait);
      change((p) => setShowing(curriculum, p, session.go.box, visible));
      update({ visible, shown: visible });
    },

    /** On Paused. Showing it is for this go only. Hiding a shape that was already showing is saved. */
    toggleOnPaused() {
      if (!session) return;
      if (!session.visible) return update({ visible: true, shown: true, opened: true });
      if (!session.opened) change((p) => setShowing(curriculum, p, session.go.box, false));
      update({ visible: false, opened: false });
    },

    carryOn() {
      if (!session) return;
      if (session.fromTheTop) void beat.start(beatFor(session.go), GET_SET_SECONDS);
      else void beat.carryOn();
      update({ fromTheTop: false });
    },

    setTempo(tempo: number) {
      if (!session) return;
      const go = newGo(store.progress, session.go.exercise, tempo);
      update({ go, fromTheTop: true, shown: session.visible });
    },

    startAgain() {
      if (session) play(store.progress, newGo(store.progress, session.go.exercise, session.go.tempo), true);
    },

    changeAnswer: () => update({ stage: 'result', answer: null }),

    doneForToday() {
      change(endPractice);
      leave();
    },
  };
}
