import { useEffect, useRef, useState } from 'react';
import { curriculum } from '../data/curriculum.ts';
import { licks } from '../data/licks.ts';
import type { KeyId, Lick, LickId } from '../data/types.ts';
import { lickPositions } from '../music/lick.ts';
import { keyWithId } from '../music/neck.ts';
import { isStarted, isYours, lickWithId, stepFor, todaysLick, yourLicks } from '../progress/licks.ts';
import { bestLine, howMany, lickHowFar, lickListLine } from '../progress/lickWords.ts';
import { todaysPractice } from '../progress/practice.ts';
import { localDate, type LickStep, type Progress } from '../progress/types.ts';
import { BackSign, Tick } from './art.tsx';
import { BarMap, LickGlyph } from './BarMap.tsx';
import { LickNeck } from './LickNeck.tsx';
import { keep, type Tab } from './parts.tsx';

/** Your licks on Progress, Change lick, and one lick. */

/** Stops a line breaking inside "Bar 2 of 2" or "On now." */
const hold = (words: string) =>
  words.replace(/(Bar \d+ of \d+|On now|\d+ of \d+ days|\d+ BPM|Not started)/g, (part) => part.replaceAll(' ', '\u00a0'));

/** A lick and how far it has come. The whole row is the button. */
function LickRow({ p, lick, line, now, onPick }: { p: Progress; lick: Lick; line: string; now: boolean; onPick(): void }) {
  return (
    <button className="shape-row" data-now={now || undefined} aria-label={`${lick.name}. ${line.replace(/\.$/, '')}`} onClick={onPick}>
      <LickGlyph lick={lick} />
      <span>
        <b className="d">{lick.name}</b>
        <small>{hold(line)}</small>
      </span>
      {isYours(p, lick.id) && <Tick />}
    </button>
  );
}

const onNow = (p: Progress): LickId => todaysLick(curriculum, p, localDate()).lick;

/** On Progress: the finished ones, then the one on now. */
export function YourLicks({ p, onOpen, onAll }: { p: Progress; onOpen(lick: LickId): void; onAll(): void }) {
  const yours = yourLicks(p);
  const now = onNow(p);
  const all = yours.length === licks.length;
  const shown = licks.filter(({ id }) => isYours(p, id) || id === now);
  return (
    <>
      <header className="heading">
        <h2 className="d h1">Your licks</h2>
        <p className="p">
          {all ? `All ${howMany} licks are yours.` : "Play one Clean with drums only, on two days. Then it's yours."}
        </p>
      </header>
      <section className="tile green list">
        {shown.map((lick) => {
          const current = lick.id === now && !isYours(p, lick.id);
          const far = lickHowFar(p, lick.id);
          return (
            <LickRow
              key={lick.id}
              p={p}
              lick={lick}
              line={current && isStarted(p, lick.id) ? `${far}. On now.` : far}
              now={current}
              onPick={() => onOpen(lick.id)}
            />
          );
        })}
      </section>
      {yours.length === 0 && <p className="p">Finish a lick and it lives here.</p>}
      {!all && (
        <button className="btn2 outline" onClick={onAll}>
          See all {howMany} licks
        </button>
      )}
    </>
  );
}

interface ChangeLickProps {
  progress: Progress;
  /** From Progress, a row opens the lick instead of picking it. */
  from: Tab;
  onPick(lick: LickId): void;
  onBack(): void;
}

export function ChangeLick({ progress: p, from, onPick, onBack }: ChangeLickProps) {
  const now = onNow(p);
  const list = useRef<HTMLElement>(null);
  useEffect(() => {
    // The one on now, in the middle, unless it can be seen from the top.
    const screen = list.current!.closest('.screen')!;
    const row = list.current!.querySelector<HTMLElement>('[data-now]');
    if (!row) return;
    const end = row.offsetTop + row.offsetHeight;
    if (end > screen.clientHeight) screen.scrollTop = end - (screen.clientHeight + row.offsetHeight) / 2;
  }, []);
  return (
    <main className="screen light change-lick">
      <header className="fixed">
        <button className="btn2 back" onClick={onBack}>
          <BackSign />
          {from === 'today' ? 'Today' : 'Progress'}
        </button>
        <h1 className="d h1">{from === 'today' ? 'Change lick' : `All ${howMany} licks`}</h1>
      </header>
      <p className="p">{from === 'today' ? "Pick a lick. The others keep what you've done." : 'Open one to see it, hear it or play it.'}</p>
      <section className="tile green list big" ref={list}>
        {licks.map((lick) => (
          <LickRow
            key={lick.id}
            p={p}
            lick={lick}
            line={lickListLine(p, lick.id, lick.id === now)}
            now={lick.id === now}
            onPick={() => onPick(lick.id)}
          />
        ))}
      </section>
    </main>
  );
}

interface OneLickProps {
  progress: Progress;
  lick: LickId;
  /** The key on the neck, or null for today's. It is for this visit only. */
  chosenKey: KeyId | null;
  onKey(key: KeyId): void;
  onBack(): void;
  onOpen(key: KeyId, step: LickStep): void;
}

export function OneLick({ progress: p, lick: id, chosenKey, onKey, onBack, onOpen }: OneLickProps) {
  const lick = lickWithId(id);
  const [bar, setBar] = useState(0);
  // Worked out once, so the neck doesn't jump if the day changes while it is open.
  const [today] = useState(() => todaysPractice(curriculum, p, localDate()).key);
  const key = chosenKey ?? today;
  const positions = lickPositions(curriculum, lick, key);
  const step = (by: number) => {
    const { keys } = curriculum;
    const at = keys.findIndex((one) => one.id === key);
    onKey(keys[(at + by + keys.length) % keys.length]!.id);
  };
  return (
    <main className="screen light one-shape one-lick">
      <header className="shape-top">
        <button className="btn2 back" onClick={onBack}>
          <BackSign />
          Progress
        </button>
        <b>
          {lickHowFar(p, id)}
          {isYours(p, id) && <Tick on="light" />}
        </b>
      </header>
      <header className="heading">
        <h1 className="d h1">{lick.name}</h1>
        <p className="p">
          {lick.feel}. {lick.why}
        </p>
      </header>
      <section className="tile still-bars">
        <div className="bar-pick" role="group" aria-label="Bar">
          {lick.bars.map((_, i) => (
            <button key={i} aria-pressed={i === bar} onClick={() => setBar(i)}>
              Bar {i + 1}
            </button>
          ))}
        </div>
        <BarMap lick={lick} bar={bar} size={43} ringing={bar > 0} positions={positions.filter((note) => note.bar === bar)} />
      </section>
      <LickNeck lick={lick} positions={positions} bar={bar} show="all" />
      <div className="stepper">
        <button className="btn2 green" aria-label="One key lower" onClick={() => step(-1)}>
          <BackSign />
        </button>
        <div>
          <b className="d" aria-live="polite">
            {keep(`Key of ${keyWithId(curriculum, key).name}`)}
          </b>
          <small>{[key === today && "Today's key", lick.sitsOnTheSix && 'Sits on the 6'].filter(Boolean).join(' · ') || '\u00a0'}</small>
        </div>
        <button className="btn2 green flip" aria-label="One key higher" onClick={() => step(1)}>
          <BackSign />
        </button>
      </div>
      <p className="p best">{bestLine(p, id)}</p>
      <footer className="foot">
        <div className="pair">
          <button className="btn outlined" onClick={() => onOpen(key, 'hear')}>
            Hear it
          </button>
          <button className="btn orange" onClick={() => onOpen(key, stepFor(curriculum, p, localDate(), id, false))}>
            Play it
          </button>
        </div>
      </footer>
    </main>
  );
}
