import { memo, useEffect, useRef } from 'react';
import type { BeatPosition, BeatState } from '../audio/beat.ts';
import { curriculum } from '../data/curriculum.ts';
import { momentAt, SLOTS_PER_BAR, type Cue, type Go } from '../music/go.ts';
import { getExercise, getKey, getShape, rootLines, sitsOnTheSix, whereItSits } from '../music/neck.ts';
import { PauseSign, PlaySign } from './art.tsx';
import { BigDot, Chord, Dot, Neck } from './Neck.tsx';
import { beat, useBeatPosition, useBeatState } from './useBeat.ts';
import { keep } from './parts.tsx';
import type { Session, SessionControls } from './useSession.ts';
import { useReduceMotion } from './useReduceMotion.ts';
import { useSettled } from './useSettled.ts';

/** One go, from Get set to the last beat. The beat decides which of the three screens shows. */
export function Practice({ session, controls, onHow }: { session: Session; controls: SessionControls; onHow(): void }) {
  const state = useBeatState();
  const position = useBeatPosition();
  if (state.status === 'paused') return <Paused session={session} controls={controls} state={state} onHow={onHow} />;
  // Just after the last beat there is no position. Hold the last picture until the result screen.
  const at = position ?? { phase: 'playing', slot: session.go.slots - 1, from: 0 };
  if (at.from === 0 && at.phase !== 'playing') return <GetSet session={session} controls={controls} at={at} />;
  return <Playing session={session} at={at} />;
}

const labelOf = (go: Go, place: number) => getShape(curriculum, go.box).notes[place]!.label;

/** The key, and what the hand needs to know about it. Never a button here, as a stray tap would lose the go. */
const keyLine = (go: Go): string => {
  const sits = sitsOnTheSix(getShape(curriculum, go.box)) ? ' · Sits on the 6' : '';
  return keep(`Key of ${getKey(curriculum, go.box).name}${sits}`);
};

/** Two lines over a go: the shape and tempo, then the key and whether the shape is up. */
const Bar = ({ go, shown, big = false }: { go: Go; shown: boolean; big?: boolean }) => (
  <header className={`bar ${big ? 'big' : ''}`}>
    <b>{getShape(curriculum, go.box).name}</b>
    <b>{go.tempo} BPM</b>
    <span>{keyLine(go)}</span>
    <i className="pill">{shown ? 'Showing' : 'Hidden'}</i>
  </header>
);

const PauseButton = memo(() => (
  <button className="btn cream" onClick={() => beat.pause()}>
    <PauseSign />
    Pause
  </button>
));

function GetSet({ session, controls, at }: { session: Session; controls: SessionControls; at: BeatPosition }) {
  const { go, visible, shown } = session;
  const count = at.phase === 'countIn' ? Math.floor((at.slot + SLOTS_PER_BAR) / 2) : -1;
  const { name, instruction } = getExercise(curriculum, go.exercise);
  const chords = getShape(curriculum, go.box).patterns.find((p) => p.id === go.pattern)?.chords;
  const roots = go.pattern ? rootLines(curriculum, go.box, go.pattern) : [];
  return (
    <main className="screen dark">
      <Bar go={go} shown={shown} big />
      <section className={`tile purple get-set ${roots.length > 0 ? 'more' : ''} ${visible ? 'shown' : ''}`}>
        <div>
          <p className="label">Get set</p>
          <h1 className="d">{name}</h1>
        </div>
        {go.exercise === 'anyStart' && (
          <div className="first">
            <p className="label">Start on</p>
            <BigDot label={labelOf(go, go.cues[0]!.place)} mode="now" />
          </div>
        )}
        {go.exercise === 'inASong' && chords && (
          <div className="chords">
            {chords.map((chord, i) => (
              <div key={i}>
                <Chord number={chord} />
              </div>
            ))}
          </div>
        )}
        <p className="p instruction">{instruction}</p>
        {roots.length > 0 && (
          <p className="p roots">
            {roots.map((line) => (
              <span key={line}>{line} </span>
            ))}
          </p>
        )}
        <p className="p where">{whereItSits(curriculum, go.box)}.</p>
      </section>
      <Neck box={go.box} show={visible ? 'all' : 'rest'} />
      <button className="btn2 outline" onClick={controls.toggleOnGetSet}>
        {visible ? (
          <span>
            Hide the shape
            <small>This go won't count towards mastered</small>
          </span>
        ) : (
          'Show the shape'
        )}
      </button>
      <div className="count big" aria-hidden="true">
        {[1, 2, 3, 4].map((n, i) => (
          <span key={n} className={i === count ? 'on' : ''}>
            {n}
          </span>
        ))}
      </div>
      <PauseButton />
      <WaitBar wait={session.wait} />
    </main>
  );
}

/** Fills while Get set waits, so the count-in is no surprise. */
export function WaitBar({ wait }: { wait: number }) {
  const bar = useRef<HTMLElement>(null);
  const calm = useReduceMotion();
  useEffect(() => {
    let frame = 0;
    const look = () => {
      const gone = beat.waited();
      // With Reduce Motion on, one step a second.
      // It can leave the screen a frame before this stops.
      if (bar.current) bar.current.style.width = `${(calm ? Math.floor(gone * wait) / wait : gone) * 100}%`;
      frame = requestAnimationFrame(look);
    };
    frame = requestAnimationFrame(look);
    return () => cancelAnimationFrame(frame);
  }, [wait, calm]);
  return (
    <div className="time-left" aria-hidden="true">
      <i ref={bar} style={{ width: 0 }} />
    </div>
  );
}

export const COUNT = ['1', '&', '2', '&', '3', '&', '4', '&'];

/** The count, with a bar under it for each note as wide as the note is long. Before slot 0, nothing is lit. */
export function Count({ go, slot }: { go: Go; slot: number }) {
  const at = slot < 0 ? -1 : slot % SLOTS_PER_BAR;
  const start = Math.max(0, slot - at);
  const notes = go.notes.filter((n) => n.slot >= start && n.slot < start + SLOTS_PER_BAR);
  return (
    <div className="count" aria-hidden="true">
      <div className="cells">
        {COUNT.map((label, i) => (
          <span key={i} className={i === at ? 'on' : ''}>
            {label}
          </span>
        ))}
      </div>
      <div className="hits">
        {notes.map(({ slot: noteSlot, length }) => (
          <b
            key={noteSlot}
            className={noteSlot <= slot && slot < noteSlot + length ? 'on' : ''}
            style={{ gridColumn: `${noteSlot - start + 1} / span ${length}` }}
          />
        ))}
      </div>
    </div>
  );
}

function Playing({ session, at }: { session: Session; at: BeatPosition }) {
  const { go, visible, shown } = session;
  // Counting in after a pause: hold the bar that is about to start, and light only the count.
  const countingIn = at.slot < at.from;
  const { now, next, playing } = momentAt(go, Math.max(at.slot, at.from));
  const song = go.exercise === 'inASong';
  const nextOnNeck = next?.place ?? null;
  return (
    <main className="screen dark playing">
      <Bar go={go} shown={shown} />
      {song ? (
        <SongTiles go={go} now={now} next={next} hidden={!visible} step={countingIn ? 0 : at.slot - now.slot} />
      ) : (
        <NoteTiles go={go} now={now} next={next} hidden={!visible} bar={countingIn ? null : barOf(at.slot - now.slot)} />
      )}
      {countingIn ? <CountIn slot={at.slot} waiting={at.phase === 'waiting'} /> : <Count go={go} slot={at.slot} />}
      {visible && (
        <Neck
          box={go.box}
          show="play"
          // Any order keeps the note lit through its gap, so the hand can find it.
          now={countingIn ? now.place : go.exercise === 'anyOrder' ? now.place : (playing?.place ?? null)}
          next={nextOnNeck}
        />
      )}
      <PauseButton />
      <div className="time-left" aria-hidden="true">
        <i style={{ width: `${(Math.max(at.slot, at.from) / go.slots) * 100}%` }} />
      </div>
    </main>
  );
}

/** Fills the same space as the count, so nothing moves when the go comes back in. */
const CountIn = ({ slot, waiting }: { slot: number; waiting: boolean }) => {
  const at = ((slot % SLOTS_PER_BAR) + SLOTS_PER_BAR) % SLOTS_PER_BAR;
  return (
    <div className="count" aria-hidden="true">
      <div className="cells">
        {COUNT.map((label, i) => (
          <span key={i} className={!waiting && i === at - (at % 2) ? 'on' : ''}>
            {i % 2 ? '' : label}
          </span>
        ))}
      </div>
      <div className="hits" />
    </div>
  );
};

/** Which bar of a run, from 0. */
export const barOf = (step: number): number => Math.floor(step / SLOTS_PER_BAR);

interface Tiles {
  go: Go;
  now: Cue;
  next: Cue | null;
  hidden: boolean;
}

interface NoteTilesProps extends Tiles {
  /** Any start only: which bar of the run is playing. */
  bar?: number | null;
  /** The demo's tiles have less height. */
  short?: boolean;
}

export const NoteTiles = memo(function NoteTiles({ go, now, next, hidden, bar = null, short = false }: NoteTilesProps) {
  const starts = go.exercise === 'anyStart';
  return (
    <section className={`now ${hidden ? 'hid' : ''}`}>
      <div className="ink">
        <span className="lab">{starts ? 'Start on' : 'Now'}</span>
        <BigDot label={labelOf(go, now.place)} mode="now" shift={hidden ? [0, 0] : starts ? [2, 1.5] : [4, 3]} room={starts && !hidden ? 10 : 0} />
        {starts && (
          <span className="two-bars" aria-hidden="true">
            <i className={bar !== null ? 'on' : ''} />
            <i className={bar === 1 ? 'on' : ''} />
          </span>
        )}
      </div>
      <div className="ink">
        <span className="lab">{starts ? 'Then' : 'Next'}</span>
        {next ? (
          <BigDot label={labelOf(go, next.place)} mode="next" shift={hidden ? [0, 0] : [1, 7]} corner={short} />
        ) : (
          <b className="d end">End</b>
        )}
      </div>
    </section>
  );
});

export function SongTiles({ go, now, next, hidden, step }: Tiles & { step: number }) {
  return (
    <section className={`now song ${hidden ? 'hid' : ''}`}>
      <div className="sq-now">
        <span className="lab">Now</span>
        <Chord number={now.chord!} />
      </div>
      <div className="ink walk">
        <span className="lab">
          {now.walk ? 'Walk' : hidden ? 'No walk' : <>No<br />walk</>}
        </span>
        {now.walk && (
          <svg className="fill" viewBox={hidden ? '-31 -31 124 62' : '-31 -31 62 124'} aria-hidden="true">
            <Dot label={labelOf(go, now.walk[0])} mode={step === 6 ? 'now' : 'wait'} />
            <g transform={hidden ? 'translate(62 0)' : 'translate(0 62)'}>
              <Dot label={labelOf(go, now.walk[1])} mode={step === 7 ? 'now' : 'wait'} />
            </g>
          </svg>
        )}
      </div>
      <div className="sq-next">
        <span className="lab">Next</span>
        {next ? <Chord number={next.chord!} /> : <b className="d end">End</b>}
      </div>
    </section>
  );
}

interface PausedProps {
  session: Session;
  controls: SessionControls;
  state: BeatState;
  onHow(): void;
}

function Paused({ session, controls, state, onHow }: PausedProps) {
  const { go, visible, shown, opened } = session;
  const settled = useSettled();
  const { min, max, step } = curriculum.tempo;
  const noSound = state.status === 'paused' && state.by === 'noSound';
  const [shape, effect] = !visible
    ? ['Show the shape', "This go won't count towards mastered"]
    : opened
      ? ['Hide it again', "This go won't count towards mastered"]
      : ['Hide the shape', 'Counts from the next go'];
  return (
    <main className="screen dark paused" onClickCapture={settled}>
      <Bar go={go} shown={shown} />
      <h1 className="d">Paused.</h1>
      {opened && <Neck box={go.box} show="all" />}
      <button className={`btn orange carry-on ${noSound ? 'long' : ''}`} onClick={controls.carryOn}>
        {noSound ? (
          "Sound didn't start. Tap to try again."
        ) : (
          <>
            <PlaySign />
            Carry on
          </>
        )}
      </button>
      <div className="tile moss tempo">
        <button className="btn cream" disabled={go.tempo <= min} onClick={() => controls.setTempo(go.tempo - step)}>
          Slower
        </button>
        <p>
          <b className="d">{go.tempo}</b>
          BPM
        </p>
        <button className="btn cream" disabled={go.tempo >= max} onClick={() => controls.setTempo(go.tempo + step)}>
          Faster
        </button>
      </div>
      <button className="btn2 purple show-shape" onClick={controls.toggleOnPaused}>
        <b className="d">{shape}</b>
        <span>{effect}</span>
      </button>
      <button className="btn2 outline" onClick={onHow}>
        How this works
      </button>
      <div className="pair">
        <button className="btn2 outline" onClick={controls.startAgain}>
          Start again
        </button>
        <button className="btn2 outline" onClick={controls.leave}>
          Finish here
        </button>
      </div>
      <p className="hint">No sound? Check silent mode and volume.</p>
    </main>
  );
}
