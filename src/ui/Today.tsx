import { useSyncExternalStore } from 'react';
import { curriculum } from '../data/curriculum.ts';
import { keyWithId, shapeWithId } from '../music/neck.ts';
import { isDone, stalled, stayWithShape, swapShape, todaysPractice, type Part } from '../progress/practice.ts';
import { setShowing } from '../progress/rules.ts';
import { lickIsNext, lickWithId, stalledLick, stayWithLick, swapLick } from '../progress/licks.ts';
import { lickRow } from '../progress/lickWords.ts';
import { labelFor, rowsFor } from '../progress/today.ts';
import { localDate } from '../progress/types.ts';
import type { BoxId } from '../data/types.ts';
import { getOfflineState, subscribeOffline } from '../pwa/offline.ts';
import { BackSign, PlaySign, Tick, Wordmark } from './art.tsx';
import { LickGlyph } from './BarMap.tsx';
import { Glyph, keep, Nav, NineMarks, OnTheSix, type Tab } from './parts.tsx';
import { NotLoaded, notLoaded, useBackup } from './useBackup.tsx';
import type { ProgressStore } from './useProgress.ts';

interface TodayProps {
  store: ProgressStore;
  onStart(): void;
  /** One part of the practice was tapped. */
  onOpen(part: Part | 'lick'): void;
  onHow(): void;
  onSix(box: BoxId): void;
  onChange(what: 'key' | 'shape' | 'lick'): void;
  onTab(tab: Tab): void;
}

export function Today({ store, onStart, onOpen, onHow, onSix, onChange, onTab }: TodayProps) {
  const { progress: p, status, change } = store;
  const { updateReady } = useSyncExternalStore(subscribeOffline, getOfflineState);
  const backup = useBackup(store);
  const date = localDate();
  const practice = todaysPractice(curriculum, p, date);
  const stall = status === 'ready' ? stalled(curriculum, p, date) : null;
  const lickStall = status === 'ready' && !stall ? stalledLick(curriculum, p, date) : null;
  const lick = lickRow(curriculum, p, practice);
  const unreadable = notLoaded(store);
  const told = unreadable || stall || lickStall || backup.busy;
  const label = updateReady
    ? 'New version ready. It loads next time you open.'
    : labelFor(curriculum, p, practice, date);
  const done = isDone(curriculum, p, practice);
  const start = lickIsNext(curriculum, p, date) ? 'Carry on' : done ? 'Go again' : practice.goes.length > 0 ? 'Carry on' : 'Start';

  const cantPlay = status === 'loading' || status === 'newer';
  /** Covers the whole row. The label and line are read out with it. */
  const opens = (part: Part | 'lick', name: string) => (
    <button className="opens" aria-label={`Open ${name}`} aria-describedby={`row-${part}`} onClick={() => onOpen(part)} disabled={cantPlay}>
      <BackSign />
    </button>
  );

  return (
    <main className="screen light">
      <header className="top">
        <Wordmark on="cream" />
        <button className="btn2 outline" onClick={onHow}>
          How this works
        </button>
      </header>
      <section className={`tile green today ${told ? 'told' : ''} ${label === "Today's key" ? 'short' : ''}`}>
        <header>
          <p>{label}</p>
          <h1 className="d">{keyWithId(curriculum, practice.key).name}</h1>
          {!done && <p className="how-long">About 13 minutes</p>}
        </header>
        <ol className="parts">
          {rowsFor(curriculum, p, practice).map(({ part, when, name, line, box, shape, onTheSix, marked }) => (
            <li key={part}>
              {opens(part, name)}
              <Glyph shape={shape} />
              <div id={`row-${part}`}>
                <p>
                  <small>{when}</small>
                  {shape && marked && <NineMarks p={p} shape={shape} inLine />}
                </p>
                <b className="d">{name}</b>
                <p>
                  <span>{keep(line)}</span>
                  {onTheSix && box && <OnTheSix onOpen={() => onSix(box)} />}
                </p>
              </div>
            </li>
          ))}
          <li>
            {opens('lick', lick.name)}
            <LickGlyph lick={lickWithId(lick.lick)} />
            <div id="row-lick">
              <p>
                <small>{lick.when}</small>
                {lick.tick && <Tick />}
              </p>
              <b className="d">{lick.name}</b>
              <p>
                <span>{keep(lick.line)}</span>
              </p>
            </div>
          </li>
        </ol>
        <button className="btn orange start" onClick={onStart} disabled={cantPlay}>
          <PlaySign />
          {start}
        </button>
      </section>
      {backup.panel}
      {backup.asking ? null : unreadable ? (
        <NotLoaded store={store} onRestore={backup.choose} />
      ) : stall ? (
        <section className="tile purple told-tile" role="status">
          <p>
            {keep(shapeWithId(curriculum, stall.shape).name)}: no progress for a few days.{' '}
            {stall.other ? 'Try another shape for a bit?' : 'Want to see the shape?'}
          </p>
          {stall.other ? (
            <div className="pair">
              <button className="btn2" onClick={() => change((p) => swapShape(curriculum, p, date, stall))}>
                Try {shapeWithId(curriculum, stall.other).name}
              </button>
              <button className="btn2" onClick={() => change(stayWithShape)}>
                Stay with this one
              </button>
            </div>
          ) : (
            <div className="pair">
              <button
                className="btn2"
                onClick={() => change((p) => stayWithShape(setShowing(curriculum, p, stall.shape, true)))}
              >
                Show the shape
              </button>
              <button className="btn2" onClick={() => change(stayWithShape)}>
                Keep it hidden
              </button>
            </div>
          )}
        </section>
      ) : lickStall ? (
        <section className="tile purple told-tile" role="status">
          <p>{keep(lickWithId(lickStall.lick).name)}: no progress for a few days. Try another lick for a bit?</p>
          <div className="pair">
            <button className="btn2" onClick={() => change((p) => swapLick(curriculum, p, date, lickStall))}>
              Try {lickWithId(lickStall.other).name}
            </button>
            <button className="btn2" onClick={() => change((p) => stayWithLick(p, lickStall.lick))}>
              Stay with this one
            </button>
          </div>
        </section>
      ) : (
        <div className="change">
          <b aria-hidden="true">Change</b>
          {(['key', 'shape', 'lick'] as const).map((what) => (
            <button key={what} className="btn2 purple" aria-label={`Change ${what}`} onClick={() => onChange(what)}>
              {what[0]!.toUpperCase() + what.slice(1)}
            </button>
          ))}
        </div>
      )}
      <Nav on="today" onTab={onTab} />
    </main>
  );
}
