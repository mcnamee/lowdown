import { useCallback, useEffect, useRef, useState } from 'react';
import type { BeatRequest } from '../audio/beat.ts';
import { curriculum } from '../data/curriculum.ts';
import type { BoxId, ExerciseId } from '../data/types.ts';
import { buildGo, type Go } from '../music/go.ts';
import { freshSeed, seededRandom } from '../music/random.ts';
import { chooseBox, endPractice, nextExercise, startPractice } from '../progress/practice.ts';
import { applyResult, changeResult, explain, nextPattern, nextTempo, setShowing, settingFor, shapeAgain, shapeFor, undoResult, type ShapeChoice } from '../progress/rules.ts';
import { summarise, type Summary } from '../progress/summary.ts';
import { localDate, type LocalDate, type Progress, type Result } from '../progress/types.ts';
import { beat } from './useBeat.ts';
import type { ProgressStore } from './useProgress.ts';

/** The first go of each exercise in a practice needs time to read what to play. */
const FIRST_GET_SET_SECONDS = 8;
const GET_SET_SECONDS = 4;

export interface Session extends ShapeChoice {
  /** "how" is How this works, before the first ever go of an exercise. */
  stage: 'how' | 'go' | 'result' | 'saved';
  go: Go;
  /** The date of the practice this go belongs to. */
  day: LocalDate;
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

  type Opening = Pick<Session, 'go' | 'day' | 'wait' | 'visible' | 'firstGo'>;
  const show = (stage: 'how' | 'go', opening: Opening) =>
    setSession({
      ...opening,
      stage,
      shown: opening.visible,
      opened: false,
      fromTheTop: false,
      finishedOn: null,
      answer: null,
      saveFailed: false,
      summary: null,
    });

  const play = (opening: Opening) => {
    void beat.start(beatFor(opening.go), opening.wait);
    show('go', opening);
  };

  /** Plays the next go in the practice of `day`. The first ever go of an exercise opens How this works instead. */
  const playNext = (now: Progress, day: LocalDate) => {
    const p = startPractice(curriculum, now, day);
    const exercise = nextExercise(curriculum, p, p.practice!)!;
    const go = newGo(p, exercise);
    const shape = shapeFor(curriculum, p, go.box, exercise);
    if (shape.firstGo) return show('how', { ...shape, go, day, wait: FIRST_GET_SET_SECONDS });
    const repeat = p.practice!.goes.some((done) => done.exercise === exercise);
    play({ ...shape, go, day, wait: repeat ? GET_SET_SECONDS : FIRST_GET_SET_SECONDS });
    change((p) => startPractice(curriculum, p, day));
  };

  /** From Today, or from one box. */
  const begin = (box?: BoxId) => {
    const today = localDate();
    playNext(box ? change((p) => chooseBox(curriculum, p, today, box)) : store.progress, today);
  };

  const nextGo = () => {
    const { progress: p } = store;
    // A practice that runs past midnight stays one practice.
    playNext(p, p.practice && nextExercise(curriculum, p, p.practice) ? p.practice.date : localDate());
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

    /** On How this works, before a first go. Saved for the box only if the go starts. */
    toggleOnHow: () => setSession((s) => s && { ...s, visible: !s.visible, shown: !s.visible }),

    /** Ends How this works, for good, and starts the first go. */
    ready() {
      if (session?.stage !== 'how') return;
      const { go, day, visible } = session;
      play(session);
      change((p) => {
        const next = explain(startPractice(curriculum, p, day), go.exercise);
        return visible ? next : setShowing(curriculum, next, go.box, false);
      });
    },

    /** On Get set. Saved for the box, and gives the player the same wait again. */
    toggleOnGetSet() {
      if (!session) return;
      const visible = !session.visible;
      void beat.start(beatFor(session.go), session.wait);
      change((p) => setShowing(curriculum, p, session.go.box, settingFor({ ...session, visible })));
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
      if (!session) return;
      const { progress: p } = store;
      play({
        ...session,
        go: newGo(p, session.go.exercise, session.go.tempo),
        wait: GET_SET_SECONDS,
        ...shapeAgain(curriculum, p, session.go.box, session),
      });
    },

    changeAnswer: () => update({ stage: 'result', answer: null }),

    doneForToday() {
      change(endPractice);
      leave();
    },
  };
}
