import { licks, lickRules } from '../data/licks.ts';
import { yourLicks } from '../progress/licks.ts';
import type { Progress } from '../progress/types.ts';
import { Pluck, Tick } from './art.tsx';
import { BarMap } from './BarMap.tsx';
import { keep } from './parts.tsx';
import { Answers, NextTile } from './Result.tsx';
import type { LickControls, LickSession } from './useLick.ts';
import { useSettled } from './useSettled.ts';

interface LickResultProps {
  session: LickSession;
  controls: LickControls;
}

export function LickResult({ session, controls, old }: LickResultProps & { old: boolean }) {
  const { lick, step, tempo } = session;
  const settled = useSettled();
  return (
    <main className="screen light result lick-result" onClickCapture={settled}>
      <header className="top">
        <b>
          {lick.name}, {step === 'bass' ? 'with the bass' : 'drums only'}
        </b>
        <b>{tempo} BPM</b>
      </header>
      <h1 className="d h1">How was that?</h1>
      <Answers {...session} tall old={old} onAnswer={controls.answer} />
    </main>
  );
}

export function LickSaved({ session, controls }: LickResultProps) {
  const { headline, about, next, nextStep } = session.summary!;
  const { from, timeUp } = session;
  const home = from === 'today' ? 'Back to Today' : 'Back to Progress';
  const finish = from === 'today' && !session.summary!.partsLeft ? 'Done for today' : home;
  const change = (
    <button className="btn2 outline" onClick={controls.changeAnswer}>
      Change result
    </button>
  );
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
        {about.days !== null && (
          <span className="key-marks days" role="img" aria-label={about.title}>
            {Array.from({ length: lickRules.daysToFinish }, (_, i) => (
              <i key={i} className={i < about.days! ? 'on' : ''}>
                {i === about.days! - 1 && 'Today'}
              </i>
            ))}
          </span>
        )}
        {about.lines.map((line) => (
          <p key={line} className="p">
            {keep(line)}
          </p>
        ))}
        {about.offerBar && (
          <button className="btn2 outline" onClick={() => controls.open(0)}>
            Go back to one bar
          </button>
        )}
      </section>
      <NextTile next={{ ...next, hidesShape: false }} showing />
      <div className="grow" />
      <footer className="foot">
        <button className="btn orange" onClick={nextStep && !timeUp ? controls.nextGo : controls.doneForToday}>
          {nextStep ? (timeUp ? finish : 'Next go') : home}
        </button>
        <div className="pair">
          {change}
          {nextStep && !timeUp ? (
            <button className="btn2 outline" onClick={controls.doneForToday}>
              {finish}
            </button>
          ) : (
            <button className="btn2 outline" onClick={nextStep ? controls.keepGoing : controls.nextGo}>
              {nextStep ? 'Keep going' : 'Go again'}
            </button>
          )}
        </div>
      </footer>
    </main>
  );
}

/** The lick has just become the player's. */
export function LickWon({ session, controls, progress }: LickResultProps & { progress: Progress }) {
  const { lick, from, summary } = session;
  const { headline, next } = summary!;
  const count = yourLicks(progress).length;
  const [name, rest] = headline.startsWith(lick.name) ? [lick.name, headline.slice(lick.name.length)] : [headline, ''];
  return (
    <main className="screen green saved won">
      <header>
        <h1 className="d">
          {name}
          {rest && <br />}
          {rest.trim()}
        </h1>
        <div>
          <p>Go and show someone.</p>
          <Pluck />
        </div>
      </header>
      <section className="lit-bar">
        <BarMap lick={lick} bar={0} size={43} lit words={false} stops />
      </section>
      <p className="p lick-count-line">
        {count} of {licks.length} licks {count === 1 ? 'is' : 'are'} yours.
      </p>
      <NextTile next={{ ...next, hidesShape: false }} showing />
      <div className="grow" />
      <footer className="foot">
        <button className="btn orange" onClick={controls.doneForToday}>
          {from === 'today' ? 'Back to Today' : 'Back to Progress'}
        </button>
        <div className="pair">
          <button className="btn2 outline" onClick={controls.changeAnswer}>
            Change result
          </button>
          <button className="btn2 outline" onClick={controls.nextGo}>
            Play it again
          </button>
        </div>
      </footer>
    </main>
  );
}
