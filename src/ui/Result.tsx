import type { ReactNode } from 'react';
import { curriculum } from '../data/curriculum.ts';
import type { Go } from '../music/go.ts';
import { getShape } from '../music/neck.ts';
import type { Summary } from '../progress/summary.ts';
import type { Result as Answer } from '../progress/types.ts';
import { CleanSign, NearlySign, NotYetSign, Pluck, Tick } from './art.tsx';
import { Chord, Dot, Neck } from './Neck.tsx';
import { keep, KeyMarks } from './parts.tsx';
import type { Session, SessionControls } from './useSession.ts';
import { REOPEN } from './useBackup.tsx';
import { useSettled } from './useSettled.ts';

const ANSWERS: { id: Answer; colour: string; sign: ReactNode; name: string; meaning: string }[] = [
  { id: 'clean', colour: 'green', sign: <CleanSign />, name: 'Clean', meaning: 'No stops. One slip at most. Eyes off your hand.' },
  { id: 'nearly', colour: 'purple', sign: <NearlySign />, name: 'Nearly', meaning: 'Kept going, but slipped or looked.' },
  { id: 'notYet', colour: 'orange', sign: <NotYetSign />, name: 'Not yet', meaning: 'Stopped, got lost, or it hurt.' },
];

export function Result({ session, controls, old }: { session: Session; controls: SessionControls; old: boolean }) {
  const { go } = session;
  const settled = useSettled();
  return (
    <main className="screen light result" onClickCapture={settled}>
      <h1 className="d h1">How was that?</h1>
      <Neck box={go.box} show="all" />
      <Called go={go} />
      <Answers {...session} old={old} onAnswer={controls.answer} />
    </main>
  );
}

interface AnswersProps {
  answer: Answer | null;
  saveFailed: boolean;
  old: boolean;
  /** Fills the screen, where there is no neck. */
  tall?: boolean;
  onAnswer(answer: Answer): Promise<void>;
}

/** The three answers, or what to do when one didn't save. */
export function Answers({ answer, saveFailed, old, tall = false, onAnswer }: AnswersProps) {
  if (saveFailed && answer)
    return (
      <section className="tile sand ask" role="alert">
        <p className="p">That didn't save. {old ? REOPEN : 'Your phone may be full.'}</p>
        {!old && (
          <button className="btn orange" onClick={() => void onAnswer(answer)}>
            Try again
          </button>
        )}
      </section>
    );
  return ANSWERS.map(({ id, colour, sign, name, meaning }) => (
    <button key={id} className={`rate ${colour} ${tall ? 'tall' : ''}`} disabled={answer !== null} onClick={() => void onAnswer(id)}>
      {sign}
      <span>
        <b className="d">{name}</b>
        {meaning}
      </span>
    </button>
  ));
}

/** What the go asked for. */
function Called({ go }: { go: Go }) {
  const { notes, patterns } = getShape(curriculum, go.box);
  const dot = (place: number, key?: number) => (
    <svg key={key} viewBox="-31 -31 62 62" role="img" aria-label={`note ${notes[place]!.label}`}>
      <Dot label={notes[place]!.label} mode="now" />
    </svg>
  );
  if (go.exercise === 'inASong') {
    const pattern = patterns.find((p) => p.id === go.pattern)!;
    return (
      <section className="tile sand called">
        <p className="loop">{pattern.chords.join(' ')}</p>
        <div className="strip" tabIndex={0}>
          {go.cues.slice(0, pattern.chords.length).map((cue) => (
            <span key={cue.slot} className="step">
              <i>
                <Chord number={cue.chord!} />
              </i>
              {dot(cue.place)}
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
  const { headline, about, next, nextGo, lickNext } = session.summary!;
  return (
    <main className="screen green saved">
      <header>
        <h1 className="d">{headline}</h1>
        {session.answer === 'clean' && <Pluck />}
      </header>
      <section className="tile cream-tile">
        <p className="label">{about.label}</p>
        <h2 className={`d ${about.tick ? 'long' : ''}`}>
          {about.tick && <Tick on="light" />}
          <span>{keep(about.title)}</span>
        </h2>
        {about.marks && <KeyMarks keys={about.marks} />}
        {about.lines.map((line) => (
          <p key={line} className="p">
            {keep(line)}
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
      <NextTile next={next} showing={showing} />
      <div className="grow" />
      <SavedButtons controls={controls} more={nextGo !== null || lickNext} />
    </main>
  );
}

export const NextTile = ({ next, showing }: { next: Summary['next']; showing: boolean }) => (
  <section className="tile purple next-tile">
    {next.label && <p className="label">{next.label}</p>}
    <h2 className="d">{keep(next.title)}</h2>
    {next.lines.map((line) => (
      <p key={line} className="p">
        {keep(line)}
        {next.hidesShape && !showing && ' Shape hidden.'}
      </p>
    ))}
  </section>
);

export const SavedButtons = ({ controls, more }: { controls: SessionControls; more: boolean }) => (
  <footer className="foot">
    <button className="btn orange" onClick={more ? controls.nextGo : controls.doneForToday}>
      {more ? 'Next go' : 'Back to Today'}
    </button>
    <div className="pair">
      <button className="btn2 outline" onClick={controls.changeAnswer}>
        Change result
      </button>
      <button className="btn2 outline" onClick={more ? controls.doneForToday : controls.nextGo}>
        {more ? 'Done for today' : 'Go again'}
      </button>
    </div>
  </footer>
);
