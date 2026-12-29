import type { ReactNode } from 'react';
import { curriculum } from '../data/curriculum.ts';
import type { Go } from '../music/go.ts';
import { getShape } from '../music/neck.ts';
import type { Result as Answer } from '../progress/types.ts';
import { CleanSign, NearlySign, NotYetSign, Pluck, Tick } from './art.tsx';
import { Chord, Dot, Neck } from './Neck.tsx';
import { Days, keep } from './parts.tsx';
import type { Session, SessionControls } from './useSession.ts';
import { useSettled } from './useSettled.ts';

const ANSWERS: { id: Answer; colour: string; sign: ReactNode; name: string; meaning: string }[] = [
  { id: 'clean', colour: 'green', sign: <CleanSign />, name: 'Clean', meaning: 'No stops. One slip at most. Eyes off your hand.' },
  { id: 'nearly', colour: 'purple', sign: <NearlySign />, name: 'Nearly', meaning: 'Kept going, but slipped or looked.' },
  { id: 'notYet', colour: 'orange', sign: <NotYetSign />, name: 'Not yet', meaning: 'Stopped, got lost, or it hurt.' },
];

export function Result({ session, controls }: { session: Session; controls: SessionControls }) {
  const { go, answer, saveFailed } = session;
  const settled = useSettled();
  const busy = answer !== null && !saveFailed;
  return (
    <main className="screen light result" onClickCapture={settled}>
      <h1 className="d h1">How was that?</h1>
      <Neck box={go.box} show="all" />
      <Called go={go} />
      {saveFailed && answer ? (
        <section className="tile sand ask" role="alert">
          <p className="p">That didn't save. Your phone may be full.</p>
          <button className="btn orange" onClick={() => void controls.answer(answer)}>
            Try again
          </button>
        </section>
      ) : (
        ANSWERS.map(({ id, colour, sign, name, meaning }) => (
          <button key={id} className={`rate ${colour}`} disabled={busy} onClick={() => void controls.answer(id)}>
            {sign}
            <span>
              <b className="d">{name}</b>
              {meaning}
            </span>
          </button>
        ))
      )}
    </main>
  );
}

/** What the go asked for. */
function Called({ go }: { go: Go }) {
  const { notes } = getShape(curriculum, go.box);
  const dot = (place: number, key?: number) => (
    <svg key={key} viewBox="-31 -31 62 62" role="img" aria-label={`note ${notes[place]!.label}`}>
      <Dot label={notes[place]!.label} mode="now" />
    </svg>
  );
  if (go.exercise === 'inASong') {
    const pattern = curriculum.patterns.find((p) => p.id === go.pattern)!;
    return (
      <section className="tile sand called">
        <p className="loop">{pattern.chords.join(' ')}</p>
        <div className="strip" tabIndex={0}>
          {go.cues.slice(0, pattern.chords.length).map((cue) => (
            <span key={cue.slot} className="step">
              <i>
                <Chord number={cue.chord!} />
              </i>
              {dot(cue.walk![0])}
              {dot(cue.walk![1])}
            </span>
          ))}
        </div>
      </section>
    );
  }
  return (
    <section className="tile sand called">
      <p>{go.exercise === 'anyStart' ? `${go.cues.length} starts` : `${go.cues.length} called. Swipe for the rest.`}</p>
      <div className={`strip ${go.cues.length <= 8 ? 'fits' : ''}`} tabIndex={0}>
        {go.cues.map((cue) => dot(cue.place, cue.slot))}
      </div>
    </section>
  );
}

interface SavedProps {
  session: Session;
  controls: SessionControls;
  showing: boolean;
  onShowShape(): void;
}

export function Saved({ session, controls, showing, onShowShape }: SavedProps) {
  const { headline, about, next, nextExercise } = session.summary!;
  const clean = session.answer === 'clean';
  return (
    <main className="screen green saved">
      <header>
        <h1 className={`d ${headline.length > 10 ? 'long' : ''}`}>{keep(headline)}</h1>
        {clean && <Pluck />}
      </header>
      <section className="tile cream-tile">
        <p className="label">{keep(about.label)}</p>
        <h2 className={`d ${about.tick ? 'long' : ''}`}>
          {about.tick && <Tick on="light" />}
          <span>{about.title}</span>
        </h2>
        {about.days !== null && <Days done={about.days} of={curriculum.cleanDaysToPass} />}
        {about.lines.map((line) => (
          <p key={line} className="p">
            {line}
          </p>
        ))}
        {about.offerShape &&
          (showing ? (
            <p className="p">Showing doesn't count towards mastered.</p>
          ) : (
            <button className="btn2 outline" onClick={onShowShape}>
              Show the shape
            </button>
          ))}
      </section>
      <section className="tile purple">
        {next.label && <p className="label">{next.label}</p>}
        <h2 className="d">{keep(next.title)}</h2>
        <p className="p">
          {keep(next.line)}
          {next.hidesShape && !showing && ' Shape hidden.'}
        </p>
      </section>
      <div className="grow" />
      <footer className="foot">
        {nextExercise ? (
          <button className="btn orange" onClick={controls.nextGo}>
            Next go
          </button>
        ) : (
          <button className="btn orange" onClick={controls.doneForToday}>
            Back to Today
          </button>
        )}
        <div className="pair">
          <button className="btn2 outline" onClick={controls.changeAnswer}>
            Change result
          </button>
          {nextExercise ? (
            <button className="btn2 outline" onClick={controls.doneForToday}>
              Done for today
            </button>
          ) : (
            <button className="btn2 outline" onClick={controls.nextGo}>
              Go again
            </button>
          )}
        </div>
      </footer>
    </main>
  );
}
