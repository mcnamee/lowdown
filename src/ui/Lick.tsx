import { useEffect, useState, type ReactNode } from 'react';
import type { BeatPosition } from '../audio/beat.ts';
import { kitLoader } from '../audio/kit.ts';
import { curriculum } from '../data/curriculum.ts';
import type { KeyId, Lick, LickNote } from '../data/types.ts';
import { chordAt, LICK_SLOTS_PER_BAR, lickPositions, ringsInto, type LickPosition } from '../music/lick.ts';
import { keyWithId } from '../music/neck.ts';
import { afterHearing, hasMovedKey, isStepDone } from '../progress/licks.ts';
import type { LickStep, Progress } from '../progress/types.ts';
import { BackSign, PlaySign, StepTick, StopSign } from './art.tsx';
import { BarMap } from './BarMap.tsx';
import { LickNeck } from './LickNeck.tsx';
import { Chord } from './Neck.tsx';
import { keep } from './parts.tsx';
import { WaitBar } from './Practice.tsx';
import { useBeatPosition } from './useBeat.ts';
import { slotsFor, useKit, type LickControls, type LickSession } from './useLick.ts';
import { useSettled } from './useSettled.ts';
import { isSmall } from './small.ts';

/** The still and moving screens of a lick, from docs/design/licks.md. */

interface ScreenProps {
  session: LickSession;
  controls: LickControls;
}

export const lickKeyLine = (lick: Lick, key: KeyId): string =>
  keep(`Key of ${keyWithId(curriculum, key).name}${lick.sitsOnTheSix ? ' · Sits on the 6' : ''}`);

const barsOf = (lick: Lick) => lick.bars.map((_, bar) => bar);
const chordWords = (lick: Lick, bar: number) => `${lick.bars[bar]!.chords.map(({ chord }) => chord).join(', then ')} chord`;
const inBar = (positions: readonly LickPosition[], bar: number) => positions.filter((note) => note.bar === bar);

/** Never broken inside "A string" or "fret 2". */
const where = ({ string, fret, finger }: LickPosition) => `${string}\u00a0string, fret\u00a0${fret}, ${finger}\u00a0finger.`;

const DO: Record<LickNote['play'], string> = {
  pluck: '',
  hammer: "Hammer. Tap the finger down. Don't play it again.",
  slide: "Slide. Keep pressing and move the finger. Don't play it again.",
  dead: "Touch the string, don't press.",
};
const TAP = 'Tap a note to hear it and see where it goes.';

/** Before each step. It waits as long as the player likes. */
export function LickStill({ session, controls, progress }: ScreenProps & { progress: Progress }) {
  const { lick, key, step, from, notesShown } = session;
  const settled = useSettled();
  const kit = useKitWait();
  const failed = kit === 'failed';
  const small = isSmall();
  const positions = lickPositions(curriculum, lick, key);
  const moved = step === 'drums' && !notesShown && hasMovedKey(progress, lick.id, key);
  const { title, line } = words(session, progress, small);
  const start = positions[0]!;

  return (
    <main className="screen dark lick" onClickCapture={settled}>
      <header className="how-top">
        <button className="btn2 back" onClick={controls.leave}>
          <BackSign />
          {from === 'today' ? 'Today' : 'Back'}
        </button>
        <span>
          <b>{lick.name}</b>
          {lickKeyLine(lick, key)}
        </span>
      </header>
      <Steps session={session} progress={progress} onOpen={controls.open} />
      <header className="say">
        <h1 className="d">{title}</h1>
        <p className="p">{failed ? "The sound didn't load. Check you're online, then try again." : line}</p>
      </header>
      {typeof step === 'number' ? (
        <PickANote key={step} lick={lick} bar={step} positions={inBar(positions, step)} onHear={controls.hear} />
      ) : (
        <>
          <section className={`page ${step === 'drums' ? 'blank' : ''}`}>
            {(moved ? [0] : [0, 1]).map((bar) => (
              <div key={bar}>
                <BarLine lick={lick} bar={bar} />
                <BarMap
                  lick={lick}
                  bar={bar}
                  size={step === 'drums' ? 34 : small ? 36 : step === 'bass' ? 38 : 42}
                  blank={step === 'drums' && !notesShown}
                  ringing={bar > 0}
                  words={!(small && (failed || session.heard || step === 'drums'))}
                  {...(step === 'drums' && !notesShown ? {} : { positions: inBar(positions, bar) })}
                />
              </div>
            ))}
          </section>
          {!session.heard && (
            <p className="where">
              Start: {start.label} at {where(start)}
            </p>
          )}
          {moved ? <LickNeck lick={lick} positions={positions} show="all" /> : <div className="grow" />}
        </>
      )}
      {step === 'drums' && (
        <button className="btn2 outline" onClick={controls.toggleNotes}>
          {notesShown ? (
            'Hide the notes'
          ) : (
            <span>
              Show the notes
              <small>This go won't count</small>
            </span>
          )}
        </button>
      )}
      <p className="unseen" role="status">
        {kit === 'loading' ? 'Loading the sound' : kit === 'arrived' ? 'Ready' : ''}
      </p>
      {kit === 'loading' ? (
        <Loading />
      ) : (
        // A fresh one when the sound arrives, so a stab at the panel can't press the button that replaces it.
        <Settling key={kit}>{failed ? <Failed session={session} controls={controls} /> : <Ready session={session} controls={controls} />}</Settling>
      )}
    </main>
  );
}

function words({ step, heard, arrivedBy, timeUp, lick, notesShown }: LickSession, progress: Progress, small: boolean): { title: string; line: ReactNode } {
  const say = (title: string, line: ReactNode) => ({ title, line: timeUp ? "That's three minutes." : line });
  // Only the first two bars show on these screens, so say there are more.
  const four = lick.bars.length === 4;
  if (step === 'hear') {
    if (!heard) return say('Hear it', four ? 'Just listen. All four bars, twice through.' : 'Just listen. Watch where each note goes.');
    const next = afterHearing(progress, lick.id);
    const what = typeof next === 'number' ? `learn bar ${next + 1} on its own` : next === 'bass' ? 'play it with the bass' : 'play it with drums only';
    return say('That was the lick', `Next, ${what}.`);
  }
  if (step === 'bass') {
    if (arrivedBy === 'lastBar') return say('Play it with the bass', four ? "That's every bar. Now join all four up." : "That's every bar. Now join them up.");
    return say('Play it with the bass', four ? 'Play along. All four bars, twice through.' : 'Play along. It stops after eight bars.');
  }
  if (step === 'drums') {
    if (notesShown)
      return say('Drums only', small ? "The notes are showing, so it won't count." : `${four ? 'All four bars' : 'Your turn'}. The notes are showing, so this go won't count.`);
    if (arrivedBy === 'upToSpeed') return say('Drums only', four ? 'Up to speed. All four bars, without the bass.' : 'Up to speed. Now without the bass.');
    return say('Drums only', four ? 'All four bars. The numbers are hidden.' : 'Your turn. The numbers are hidden.');
  }
  const { hint, loopHint, notes } = lick.bars[step]!;
  const title = `Learn bar ${step + 1}`;
  if (step === 0)
    return say(
      title,
      <>
        <b>{lick.tip}</b>
        {!small && ` ${TAP}`}
      </>,
    );
  if (hint && loopHint) return say(title, `${hint} ${loopHint.replace(/\.$/, ' to go round again.')}${small ? '' : ' Tap a note to hear it.'}`);
  if (hint) return say(title, `${hint} Tap a note to hear it.`);
  const early = ringsInto(lick, step) && notes[0]!.slot >= 4;
  return say(title, early ? `Beat 1 is empty. Its note came early.${small ? '' : ` ${TAP}`}` : TAP);
}

/** The path. Every step can be opened, in any order. */
function Steps({ session, progress, onOpen }: { session: LickSession; progress: Progress; onOpen(step: LickStep): void }) {
  const { lick, step } = session;
  const all: { step: LickStep; name: string; full: string }[] = [
    { step: 'hear', name: 'Hear', full: 'Hear it' },
    ...barsOf(lick).map((bar) => ({ step: bar, name: `Bar ${bar + 1}`, full: `Learn bar ${bar + 1}` })),
    { step: 'bass', name: 'Bass', full: 'With the bass' },
    { step: 'drums', name: 'Drums', full: 'Drums only' },
  ];
  return (
    <nav className="lick-steps" aria-label="Steps">
      {all.map(({ step: one, name, full }) => {
        const here = one === step;
        const done = isStepDone(progress, lick.id, one);
        return (
          <button
            key={one}
            className={here ? 'at' : done ? 'did' : ''}
            aria-current={here ? 'step' : undefined}
            aria-label={`${full}${done ? ', done' : ''}`}
            onClick={() => !here && onOpen(one)}
          >
            {name}
            {done && !here && <StepTick />}
          </button>
        );
      })}
    </nav>
  );
}

const BarLine = ({ lick, bar, when = '' }: { lick: Lick; bar: number; when?: string }) => (
  <p>
    <span>
      Bar {bar + 1} of {lick.bars.length}
      {when}
    </span>
    <span>{chordWords(lick, bar)}</span>
  </p>
);

interface PickANoteProps {
  lick: Lick;
  bar: number;
  positions: LickPosition[];
  onHear(note: LickPosition): void;
}

/** One bar, still. Tap a note to hear it and see where it goes. */
function PickANote({ lick, bar, positions, onHear }: PickANoteProps) {
  const [at, setAt] = useState(0);
  const note = positions[at]!;
  const { play, label, slot, length } = note;
  const last = at === positions.length - 1;
  const more =
    DO[play] ||
    (slot + length > LICK_SLOTS_PER_BAR ? 'In the whole lick, it rings into the next bar.' : '') ||
    (last && lick.bars[bar]!.loopHint) ||
    '';
  return (
    <>
      <BarMap
        lick={lick}
        bar={bar}
        size={43}
        now={at}
        stops
        positions={positions}
        onPick={(place) => {
          setAt(place);
          onHear(positions[place]!);
        }}
      />
      <p className="where" aria-live="polite">
        <b>{play === 'dead' ? 'Dead note' : `note ${label}`}</b> {where(note)}
        {more && (
          <>
            <br />
            {more}
          </>
        )}
      </p>
      <LickNeck lick={lick} positions={positions} now={note} />
    </>
  );
}

/** Quiet for a moment, so a sound that is nearly ready doesn't flash a panel. */
const PATIENCE_MS = 300;

/** "ready" was there from the start, or near enough. "arrived" came after the panel had shown. */
function useKitWait(): 'ready' | 'arrived' | 'loading' | 'failed' {
  const { status } = useKit();
  const [slow, setSlow] = useState(false);
  const waiting = status === 'loading' || status === 'idle';
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setSlow(true), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [waiting]);
  if (status === 'failed') return 'failed';
  if (waiting) return slow ? 'loading' : 'ready';
  return slow ? 'arrived' : 'ready';
}

function Loading() {
  const kit = useKit();
  const loaded = kit.status === 'loading' ? kit.loaded : 0;
  return (
    <div className="btn wait" aria-hidden="true">
      Loading the sound
      <i>
        <u style={{ width: `${loaded * 100}%` }} />
      </i>
    </div>
  );
}

/** Ignores taps for a moment after it appears. */
function Settling({ children }: { children: ReactNode }) {
  const settled = useSettled();
  return (
    <div className="settling" onClickCapture={settled}>
      {children}
    </div>
  );
}

const Failed = ({ session, controls }: ScreenProps) => (
  <div className="go two">
    <button className="btn orange" onClick={() => void kitLoader.load()}>
      Try again
    </button>
    <button className="btn cream" onClick={controls.doneForToday}>
      {session.from === 'today' ? 'Done for today' : 'Back to Progress'}
    </button>
  </div>
);

const NO_SOUND = "Sound didn't start. Tap to try again.";

/** The buttons, once the sound is here. */
function Ready({ session, controls }: ScreenProps) {
  const { step, heard, tempo, timeUp, noSound, lick } = session;
  const { min, max, step: by } = curriculum.tempo;
  if (timeUp)
    return (
      <div className="go two">
        <button className="btn orange" onClick={controls.doneForToday}>
          Done for today
        </button>
        <button className="btn cream" onClick={controls.keepGoing}>
          Keep going
        </button>
      </div>
    );
  if (step === 'hear') {
    const { startTempo, targetTempo } = lick;
    if (heard)
      return (
        <>
          <button className="btn orange" onClick={controls.learnIt}>
            Learn it
          </button>
          <div className="pair">
            <button className="btn2 outline" onClick={() => controls.play(targetTempo)}>
              Hear it again
            </button>
            <button className="btn2 outline" onClick={() => controls.play(startTempo)}>
              Hear it slowly
            </button>
          </div>
        </>
      );
    if (noSound)
      return (
        <button className="btn orange no-sound" onClick={() => controls.play()}>
          {NO_SOUND}
        </button>
      );
    return (
      <div className="go two">
        <Go label="Hear it" tempo={targetTempo} onPlay={() => controls.play(targetTempo)} />
        <button className="btn cream" onClick={() => controls.play(startTempo)}>
          <span>
            Slowly
            <small>{startTempo} BPM</small>
          </span>
        </button>
      </div>
    );
  }
  return (
    <div className="go">
      <button className="btn cream" disabled={tempo <= min} onClick={() => controls.setTempo(Math.max(min, tempo - by))}>
        Slower
      </button>
      {noSound ? (
        <button className="btn orange no-sound" onClick={() => controls.play()}>
          {NO_SOUND}
        </button>
      ) : (
        <Go label={typeof step === 'number' ? 'Loop it' : 'Play it'} tempo={tempo} onPlay={() => controls.play()} />
      )}
      <button className="btn cream" disabled={tempo >= max} onClick={() => controls.setTempo(Math.min(max, tempo + by))}>
        Faster
      </button>
    </div>
  );
}

const Go = ({ label, tempo, onPlay }: { label: string; tempo: number; onPlay(): void }) => (
  <button className="btn orange" onClick={onPlay}>
    <PlaySign />
    <span>
      {label}
      <small>{tempo} BPM</small>
    </span>
  </button>
);

/** The moving screen, from the four quiet seconds to the last beat. The beat decides what is lit. */
export function LickPlaying({ session, controls }: ScreenProps) {
  const { lick, key, step, tempo, notesShown } = session;
  const settled = useSettled();
  const slots = slotsFor(session);
  // Just after the last beat there is no position. Hold the last picture until the next screen.
  const at = useBeatPosition() ?? { phase: 'playing' as const, slot: slots === Infinity ? 0 : slots - 1, from: 0 };
  const positions = lickPositions(curriculum, lick, key);
  const pill = typeof step === 'number' ? `Bar ${step + 1} of ${lick.bars.length}` : { hear: 'Just listen', bass: 'Bass on', drums: 'Drums only' }[step];
  const blank = step === 'drums' && !notesShown;
  const views = { lick, positions, at, last: slots / LICK_SLOTS_PER_BAR - 1 };
  return (
    <main className="screen dark lick playing" onClickCapture={settled}>
      <header className="bar">
        <b>{lick.name}</b>
        <b>{tempo} BPM</b>
        <span>{lickKeyLine(lick, key)}</span>
        <i className="pill">{pill}</i>
      </header>
      {typeof step === 'number' ? <Looping {...views} bar={step} /> : blank ? <RhythmOnly {...views} /> : <TwoBars {...views} />}
      {typeof step === 'number' ? (
        <div className="pair big">
          <StopButton onStop={controls.stop} />
          <button className="btn purple" disabled={at.phase !== 'playing'} onClick={controls.gotIt}>
            Got it
          </button>
        </div>
      ) : (
        <>
          <StopButton onStop={controls.stop} />
          <div className="time-left" aria-hidden="true">
            <i style={{ width: `${(Math.max(at.slot, 0) / slots) * 100}%` }} />
          </div>
        </>
      )}
    </main>
  );
}

const StopButton = ({ onStop }: { onStop(): void }) => (
  <button className="btn cream" onClick={onStop}>
    <StopSign />
    Stop
  </button>
);

/** 1 2 3 4, with the line that fills while the hands get back to the bass. */
function CountIn({ at }: { at: BeatPosition }) {
  const beat = at.phase === 'countIn' ? (at.slot + LICK_SLOTS_PER_BAR) >> 2 : -1;
  return (
    <div className="lick-count" aria-hidden="true">
      <div className="count big">
        {[1, 2, 3, 4].map((n, i) => (
          <span key={n} className={i === beat ? 'on' : ''}>
            {n}
          </span>
        ))}
      </div>
      <WaitBar wait={4} />
    </div>
  );
}

interface ViewProps {
  lick: Lick;
  positions: LickPosition[];
  at: BeatPosition;
  /** The last bar of the go, counting every bar from 0. */
  last: number;
}

/** Where a go is up to. `count` is the bars gone, `slot` is in the bar, and `place` is the last note to start in it. */
function placeAt({ phase, slot }: BeatPosition, notesIn: (count: number) => readonly LickPosition[]) {
  if (phase !== 'playing') return { count: 0, slot: -1, place: -1 };
  const count = Math.floor(slot / LICK_SLOTS_PER_BAR);
  const inside = slot % LICK_SLOTS_PER_BAR;
  return { count, slot: inside, place: notesIn(count).findLastIndex((note) => note.slot <= inside) };
}

function Looping({ lick, positions, at, bar }: ViewProps & { bar: number }) {
  const notes = inBar(positions, bar);
  const { count, slot, place } = placeAt(at, () => notes);
  // The turn-around: after the last note comes the first.
  const next = (place + 1) % notes.length;
  const now = place >= 0 ? notes[place]! : count > 0 ? notes.at(-1)! : null;
  return (
    <>
      {at.phase === 'playing' ? <p className="cue d">Listen, then join in.</p> : <CountIn at={at} />}
      <BarMap lick={lick} bar={bar} size={43} now={place} next={next} slot={slot} stops />
      <LickNeck lick={lick} positions={notes} now={now} next={notes[next]!} />
    </>
  );
}

/** Two bars up. A bar never moves while it plays: the other one changes to what is coming. */
function TwoBars({ lick, positions, at, last }: ViewProps) {
  const bars = lick.bars.length;
  const { count, slot, place } = placeAt(at, (count) => inBar(positions, count % bars));
  const playing = at.phase === 'playing';
  const size = isSmall() ? 36 : 40;
  const bar = count % bars;
  const other = (bar + 1) % bars;
  const notes = inBar(positions, bar);
  const coming = place + 1 < notes.length ? notes[place + 1]! : count < last ? inBar(positions, other)[0]! : null;
  const now = place >= 0 ? notes[place]! : count > 0 ? inBar(positions, (count - 1) % bars).at(-1)! : null;
  return (
    <>
      <section className="page">
        {(bar % 2 ? [other, bar] : [bar, other]).map((shown, row) => {
          const current = shown === bar;
          // The count takes the second bar's place, so the neck keeps its size and nothing moves.
          if (!playing && !current)
            return (
              <div key={row} className="count-here">
                <CountIn at={at} />
                <div aria-hidden="true">
                  <BarLine lick={lick} bar={shown} />
                  <BarMap lick={lick} bar={shown} size={size} words={false} />
                </div>
              </div>
            );
          /** Which bar of the go this one is, now or when it comes round. */
          const turn = current ? count : count + 1;
          return (
            <div key={row} className={current && playing ? 'current' : ''}>
              <BarLine lick={lick} bar={shown} when={!playing ? '' : current ? ': now' : count < last ? ': next' : ''} />
              <BarMap
                lick={lick}
                bar={shown}
                size={size}
                now={current ? place : -1}
                next={coming?.bar === shown ? inBar(positions, shown).indexOf(coming) : -1}
                slot={current ? slot : -1}
                words={false}
                ringing={turn > 0}
                stops={turn === last}
              />
            </div>
          );
        })}
      </section>
      <LickNeck lick={lick} positions={positions} bar={bar} now={now} next={coming} />
    </>
  );
}

/** Drums only: the chord, and the bar with its numbers hidden. */
function RhythmOnly({ lick, positions, at, last }: ViewProps) {
  const bars = lick.bars.length;
  const { count, slot, place } = placeAt(at, (count) => inBar(positions, count % bars));
  const playing = at.phase === 'playing';
  const bar = count % bars;
  const chord = chordAt(lick, bar, Math.max(0, slot));
  const over = count === last && lick.bars[bar]!.chords.every((change) => change.slot <= slot);
  return (
    <>
      <section className="now hid lick-chords">
        <div className="sq-now">
          <span className="lab">Now</span>
          <Chord number={chord.now} />
        </div>
        <div className="sq-next">
          <span className="lab">Next</span>
          {over ? <b className="d end">End</b> : <Chord number={chord.next} />}
        </div>
      </section>
      {playing ? (
        <p className="cue d">
          Bar {bar + 1} of {bars}
        </p>
      ) : (
        <CountIn at={at} />
      )}
      <BarMap lick={lick} bar={bar} size={44} now={place} next={playing ? -1 : 0} slot={slot} words={false} blank ringing={count > 0} stops={count === last} />
    </>
  );
}
