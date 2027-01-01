import { useCallback, useEffect, useRef, useState } from 'react';
import type { BeatRequest } from '../audio/beat.ts';
import { curriculum } from '../data/curriculum.ts';
import type { BoxId, ExerciseId, KeyId, ShapeId } from '../data/types.ts';
import { buildGo, type Go } from '../music/go.ts';
import { getShape, sitsOnTheSix } from '../music/neck.ts';
import { freshSeed, seededRandom } from '../music/random.ts';
import { lickIsNext, settleLick } from '../progress/licks.ts';
import {
  boxFor,
  endPractice,
  nextAfter,
  nextGo as nextGoOf,
  nextOpened,
  openPart,
  practiseThis,
  startOpened,
  startPractice,
  todaysPractice,
  type NextGo,
  type Opened,
  type Part,
} from '../progress/practice.ts';
import { applyResult, changeResult, explain, nextPattern, nextTempo, setShowing, settingFor, shapeAgain, shapeFor, undoResult, type ShapeChoice } from '../progress/rules.ts';
import { summarise, type Summary } from '../progress/summary.ts';
import { localDate, type LocalDate, type Practice, type Progress, type Result, type Topic } from '../progress/types.ts';
import { beat } from './useBeat.ts';
import type { ProgressStore } from './useProgress.ts';

/** The first go of each part of a practice, when the hand moves to another shape. */
const FIRST_GET_SET_SECONDS = 8;
const GET_SET_SECONDS = 4;

export interface Session extends ShapeChoice {
  /**
   * "how" is How this works, before the first ever go of an exercise. "six" is Sits on the 6, before
   * the first go in a shape that does.
   */
  stage: 'how' | 'six' | 'go' | 'result' | 'saved';
  go: Go;
  /** The practice this go belongs to. */
  practice: Practice;
  /** The part opened by tapping it on Today, until it has been played. */
  opened: Opened | null;
  /** What is explained before this go. Recorded when the go starts. */
  explains: Topic[];
  /** Seconds Get set holds before the count-in. */
  wait: number;
  /** The neck is on screen now. */
  visible: boolean;
  /** The shape has been on screen at some point in this go, so it can't count. */
  shown: boolean;
  /** The player asked for the shape from Paused, for this go only. */
  peeked: boolean;
  /** The tempo changed while paused, so Carry on starts this go from the top. */
  fromTheTop: boolean;
  finishedOn: LocalDate | null;
  /** The result being saved, or kept after a failed save. */
  answer: Result | null;
  saveFailed: boolean;
  /** Set once a result is saved. */
  summary: Summary | null;
}

function newGo(p: Progress, box: BoxId, exercise: ExerciseId, tempo?: number): Go {
  const { id: shape } = getShape(curriculum, box);
  return buildGo(
    curriculum,
    {
      box,
      exercise,
      tempo: tempo ?? nextTempo(curriculum, p, shape, exercise),
      pattern: nextPattern(curriculum, p, shape),
    },
    seededRandom(freshSeed()),
  );
}

/** Starting a practice also settles its lick, so nothing later in the day changes which one it is. */
const startToday = (p: Progress, day: LocalDate, opened: Opened | null): Progress =>
  settleLick(curriculum, (opened ? startOpened : startPractice)(curriculum, p, day), day);

const shapeOf = (go: Go): ShapeId => getShape(curriculum, go.box).id;

/** Whether the last go was in the same part of the practice, so the hand is already there. */
function handIsThere({ goes }: Practice, { shape, exercise }: NextGo): boolean {
  const last = goes.at(-1);
  return last?.shape === shape && (last.exercise === 'inASong') === (exercise === 'inASong');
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
export function useSession(store: ProgressStore, onLick: (day: LocalDate, key: KeyId) => void) {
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

  // An old page can't save, so it says so before the player puts in a go. After one, Result says it.
  const old = store.status === 'newer';
  const stage = session?.stage;
  useEffect(() => {
    if (!old || !stage || stage === 'result') return;
    void beat.release();
    setSession(null);
  }, [old, stage]);

  type Opening = Pick<Session, 'go' | 'practice' | 'opened' | 'explains' | 'wait' | 'visible' | 'justThisGo'>;
  const show = (stage: 'how' | 'six' | 'go', opening: Opening) =>
    setSession({
      ...opening,
      stage,
      shown: opening.visible,
      peeked: false,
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

  /** Plays the next go in the practice of `day`. If something about it is new, that is explained first. */
  const playNext = (now: Progress, day: string, opened: Opened | null = null) => {
    const p = (opened ? startOpened : startPractice)(curriculum, now, day);
    const practice = p.practice!;
    const next = nextAfter(curriculum, p, practice, opened)!;
    const go = newGo(p, boxFor(curriculum, p, practice, next.shape), next.exercise);
    const isNew = (topic: Topic) => !p.explained.includes(topic);
    const how = isNew(next.exercise);
    const six = sitsOnTheSix(getShape(curriculum, go.box)) && isNew('sitsOnTheSix');
    const explains: Topic[] = [...(how ? [next.exercise] : []), ...(six ? ['sitsOnTheSix' as const] : [])];
    // Reading Sits on the 6 takes the place of the long wait.
    const wait = six || handIsThere(practice, next) ? GET_SET_SECONDS : FIRST_GET_SET_SECONDS;
    const opening = { ...shapeFor(curriculum, p, go.box, next.exercise), go, practice, opened, explains, wait };
    if (how || six) return show(how ? 'how' : 'six', opening);
    play(opening);
    change((p) => startToday(p, day, opened));
  };

  /** From a row on Today. Plays that part, even if it is finished, then whatever is left. */
  const openRow = (part: Part | 'lick') => {
    const today = localDate();
    const { progress: p } = store;
    const practice = todaysPractice(curriculum, p, today);
    if (part === 'lick') onLick(today, practice.key);
    else playNext(p, today, openPart(curriculum, p, practice, part));
  };

  /** From Today. The lick, once the first three parts are over. */
  const begin = () => {
    const today = localDate();
    const { progress: p } = store;
    if (lickIsNext(curriculum, p, today)) onLick(today, p.practice!.key);
    else playNext(p, today);
  };

  /** From one shape. */
  const practise = (shape: ShapeId, key: KeyId) => {
    const today = localDate();
    playNext(
      change((p) => practiseThis(curriculum, p, today, shape, key)),
      today,
    );
  };

  const nextGo = () => {
    const { progress: p } = store;
    if (session?.summary?.lickNext) {
      setSession(null);
      return onLick(session.practice.date, session.practice.key);
    }
    if (session?.opened && p.practice) {
      const { practice, opened } = session;
      if (nextOpened(curriculum, p, p.practice, opened)) return playNext(p, practice.date, opened);
      // Go again, with nothing left, plays the same part again. Otherwise the practice carries on.
      const over = nextGoOf(curriculum, p, p.practice) === null;
      return playNext(p, practice.date, over ? openPart(curriculum, p, p.practice, opened.part) : null);
    }
    // A practice that runs past midnight stays one practice.
    playNext(p, p.practice && nextGoOf(curriculum, p, p.practice) ? p.practice.date : localDate());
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
    const { go, practice, opened, shown, finishedOn, summary } = session;
    update({ answer: result, saveFailed: false });
    try {
      const after = await save((p) =>
        summary && p.last
          ? changeResult(curriculum, p, result)
          : applyResult(curriculum, p, practice, {
              box: go.box,
              exercise: go.exercise,
              tempo: go.tempo,
              shapeShown: shown,
              result,
              date: finishedOn,
            }),
      );
      update({ stage: 'saved', summary: summarise(curriculum, undoResult(curriculum, after), after, after.last!.go, opened) });
    } catch {
      update({ saveFailed: true });
    } finally {
      saving.current = false;
    }
  };

  return {
    session,
    begin,
    openRow,
    practise,
    nextGo,
    leave,
    answer,

    /** On How this works, before a first go. Saved for the shape only if the go starts. */
    toggleOnHow: () => setSession((s) => s && { ...s, visible: !s.visible, shown: !s.visible }),

    /** Ends How this works or Sits on the 6, for good, and starts the go. With both, one follows the other. */
    ready() {
      if (session?.stage !== 'how' && session?.stage !== 'six') return;
      const { go, practice, opened, explains, visible } = session;
      if (session.stage === 'how' && explains.includes('sitsOnTheSix')) return update({ stage: 'six' });
      play(session);
      change((p) => {
        const next = explain(startToday(p, practice.date, opened), ...explains);
        return visible ? next : setShowing(curriculum, next, shapeOf(go), false);
      });
    },

    /** On Get set. Saved for the shape, and gives the player the same wait again. */
    toggleOnGetSet() {
      if (!session) return;
      const visible = !session.visible;
      void beat.start(beatFor(session.go), session.wait);
      change((p) => setShowing(curriculum, p, shapeOf(session.go), settingFor({ ...session, visible })));
      update({ visible, shown: visible });
    },

    /** On Paused. Showing it is for this go only. Hiding a shape that was already showing is saved. */
    toggleOnPaused() {
      if (!session) return;
      if (!session.visible) return update({ visible: true, shown: true, peeked: true });
      if (!session.peeked) change((p) => setShowing(curriculum, p, shapeOf(session.go), false));
      update({ visible: false, peeked: false });
    },

    carryOn() {
      if (!session) return;
      if (session.fromTheTop) void beat.start(beatFor(session.go), GET_SET_SECONDS);
      else void beat.carryOn();
      update({ fromTheTop: false });
    },

    setTempo(tempo: number) {
      if (!session) return;
      const go = newGo(store.progress, session.go.box, session.go.exercise, tempo);
      update({ go, fromTheTop: true, shown: session.visible });
    },

    startAgain() {
      if (!session) return;
      const { progress: p } = store;
      play({
        ...session,
        go: newGo(p, session.go.box, session.go.exercise, session.go.tempo),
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
