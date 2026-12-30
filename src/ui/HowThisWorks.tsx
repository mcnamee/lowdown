import { useMemo, useState } from 'react';
import { curriculum } from '../data/curriculum.ts';
import type { BoxId, ExerciseId, PatternId } from '../data/types.ts';
import { buildDemo, momentAt, SLOTS_PER_BAR, type Go } from '../music/go.ts';
import { getExercise, getShape } from '../music/neck.ts';
import { comingUp } from '../progress/practice.ts';
import { nextPattern } from '../progress/rules.ts';
import { localDate, type Progress } from '../progress/types.ts';
import { BackSign } from './art.tsx';
import { Dot, Neck } from './Neck.tsx';
import { barOf, Count, COUNT, NoteTiles, SongTiles } from './Practice.tsx';
import { useDemo } from './useDemo.ts';
import { useReduceMotion } from './useReduceMotion.ts';
import type { Session, SessionControls } from './useSession.ts';
import { useSettled } from './useSettled.ts';

interface FirstTimeProps {
  session: Session;
  controls: SessionControls;
  progress: Progress;
}

/** Before the first ever go of an exercise. Nothing starts until I'm ready. */
export function FirstTime({ session, controls, progress }: FirstTimeProps) {
  const { go, visible } = session;
  const [demo, setDemo] = useState(false);
  if (!demo)
    return (
      <Words
        exercise={go.exercise}
        app={!curriculum.exercises.some((e) => progress.explained.includes(e.id))}
        onBack={controls.leave}
        onShow={() => setDemo(true)}
      />
    );
  return (
    <Demo
      box={go.box}
      exercise={go.exercise}
      pattern={go.pattern ?? null}
      shape={{ visible, onToggle: controls.toggleOnHow }}
      onBack={() => setDemo(false)}
      done="I'm ready"
      onDone={controls.ready}
    />
  );
}

/** From a button on Today, or on Paused with the go that is waiting. Changes nothing. */
export function ReadAgain({ progress, go, onClose }: { progress: Progress; go: Go | null; onClose(): void }) {
  // Worked out once, so nothing moves if the day changes while it is open.
  const [{ box, exercise: first }] = useState(() => go ?? comingUp(curriculum, progress, localDate()));
  const [exercise, setExercise] = useState(first);
  const [demo, setDemo] = useState(false);
  if (!demo) return <Words exercise={exercise} app onPick={setExercise} onBack={onClose} onShow={() => setDemo(true)} />;
  return (
    <Demo
      box={box}
      exercise={exercise}
      pattern={go?.pattern ?? nextPattern(curriculum, progress, getShape(curriculum, box).id)}
      onBack={() => setDemo(false)}
      done={go ? 'Back to Paused' : 'Back to Today'}
      onDone={onClose}
    />
  );
}

export const Top = ({ title, onBack }: { title?: string; onBack(): void }) => (
  <header className="how-top">
    <button className="btn2 back" onClick={onBack}>
      <BackSign />
      Back
    </button>
    <span>{title}</span>
  </header>
);

interface WordsProps {
  exercise: ExerciseId;
  /** Say what the app is and how a day goes, too. */
  app: boolean;
  onPick?(exercise: ExerciseId): void;
  onBack(): void;
  onShow(): void;
}

function Words({ exercise, app, onPick, onBack, onShow }: WordsProps) {
  const settled = useSettled();
  const { name, steps } = getExercise(curriculum, exercise);
  return (
    <main className="screen dark how" onClickCapture={settled}>
      <Top title="How this works" onBack={onBack} />
      {onPick && (
        <div className="pick" role="group" aria-label="Exercise">
          {curriculum.exercises.map((e) => (
            <button key={e.id} aria-pressed={e.id === exercise} onClick={() => onPick(e.id)}>
              {e.name}
            </button>
          ))}
        </div>
      )}
      {app && (
        <section className="tile cream-tile about-app">
          <p>{curriculum.howThisWorks.app}</p>
          <p>{curriculum.howThisWorks.day}</p>
        </section>
      )}
      <section className="tile purple steps-to-play">
        <h1 className="d">{name}</h1>
        <ol>
          {steps.map((step, i) => (
            <li key={step}>
              <b>{i + 1}.</b>
              {step}
            </li>
          ))}
        </ol>
      </section>
      <div className="grow" />
      <button className="btn orange" onClick={onShow}>
        Show me
      </button>
    </main>
  );
}

interface DemoProps {
  box: BoxId;
  exercise: ExerciseId;
  /** Only In a song needs one. */
  pattern: PatternId | null;
  /** The choice for the first go. Left out when reading again. */
  shape?: { visible: boolean; onToggle(): void };
  onBack(): void;
  done: string;
  onDone(): void;
}

function Demo({ box, exercise, pattern, shape, onBack, done, onDone }: DemoProps) {
  const settled = useSettled();
  const calm = useReduceMotion();
  const go = useMemo(
    () => buildDemo(curriculum, box, exercise, pattern ?? getShape(curriculum, box).patterns[0]!.id),
    [box, exercise, pattern],
  );
  const { slot, again } = useDemo(go, !calm);
  return (
    <main className="screen dark demo" onClickCapture={settled}>
      <Top title="Demo" onBack={onBack} />
      {calm ? <DemoInARow go={go} /> : <DemoAt go={go} slot={slot} />}
      {shape && (
        <p className="notice" role="status">
          {shape.visible
            ? "The shape is showing for this first go, so it won't count towards mastered."
            : 'Shape hidden. This go can count.'}
        </p>
      )}
      {(shape || !calm) && (
        <div className={shape && !calm ? 'pair' : ''}>
          {shape && (
            <button className="btn2 outline" onClick={shape.onToggle}>
              {shape.visible ? 'Hide the shape' : 'Show the shape'}
            </button>
          )}
          {!calm && (
            <button className="btn2 outline" onClick={again}>
              Watch again
            </button>
          )}
        </div>
      )}
      <button className="btn orange" onClick={onDone}>
        {done}
      </button>
    </main>
  );
}

/** The practice screen, a moment into the demo. */
function DemoAt({ go, slot }: { go: Go; slot: number }) {
  const waiting = slot < 0;
  const { now, next, playing } = momentAt(go, Math.max(0, slot));
  const tiles = { go, now, next, hidden: false };
  return (
    <>
      {go.exercise === 'inASong' ? (
        <SongTiles {...tiles} step={slot - now.slot} />
      ) : (
        <NoteTiles {...tiles} short bar={waiting ? null : barOf(slot - now.slot)} />
      )}
      <Count go={go} slot={slot} />
      <Neck
        box={go.box}
        show="play"
        now={waiting ? null : go.exercise === 'anyOrder' ? now.place : (playing?.place ?? null)}
        next={waiting ? now.place : (next?.place ?? null)}
      />
    </>
  );
}

/** For Reduce Motion: the same notes, all at once, each under its count. */
function DemoInARow({ go }: { go: Go }) {
  const { notes } = getShape(curriculum, go.box);
  const bars = Array.from({ length: Math.ceil(go.slots / SLOTS_PER_BAR) }, (_, bar) =>
    go.notes.filter((n) => Math.floor(n.slot / SLOTS_PER_BAR) === bar),
  );
  return (
    <>
      <section className="tile moss in-a-row">
        <div className="cells" aria-hidden="true">
          {COUNT.map((label, i) => (
            <span key={i}>{label}</span>
          ))}
        </div>
        {bars.map((bar, i) => (
          <div
            key={i}
            className="cells"
            role="img"
            aria-label={`Bar ${i + 1}: ${bar.map((n) => notes[n.place]!.label).join(', ')}`}
          >
            {bar.map((n) => (
              <svg key={n.slot} viewBox="-31 -31 62 62" style={{ gridColumn: (n.slot % SLOTS_PER_BAR) + 1 }}>
                <Dot label={notes[n.place]!.label} mode={go.cues.some((cue) => cue.slot === n.slot) ? 'now' : 'wait'} />
              </svg>
            ))}
          </div>
        ))}
      </section>
      <Neck box={go.box} show="all" />
    </>
  );
}
