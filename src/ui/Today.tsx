import { useSyncExternalStore } from 'react';
import { curriculum } from '../data/curriculum.ts';
import { keyWithId, shapeWithId } from '../music/neck.ts';
import { isDone, stalled, stayWithShape, swapShape, todaysPractice } from '../progress/practice.ts';
import { setShowing } from '../progress/rules.ts';
import { labelFor, rowsFor } from '../progress/today.ts';
import { localDate } from '../progress/types.ts';
import type { BoxId } from '../data/types.ts';
import { getOfflineState, subscribeOffline } from '../pwa/offline.ts';
import { PlaySign, Wordmark } from './art.tsx';
import { Glyph, keep, Nav, NineMarks, OnTheSix, type Tab } from './parts.tsx';
import { useBackup } from './useBackup.tsx';
import type { ProgressStore } from './useProgress.ts';

interface TodayProps {
  store: ProgressStore;
  onStart(): void;
  onHow(): void;
  onSix(box: BoxId): void;
  onChange(what: 'key' | 'shape'): void;
  onTab(tab: Tab): void;
}

export function Today({ store, onStart, onHow, onSix, onChange, onTab }: TodayProps) {
  const { progress: p, status, change } = store;
  const { updateReady } = useSyncExternalStore(subscribeOffline, getOfflineState);
  const backup = useBackup(store);
  const date = localDate();
  const practice = todaysPractice(curriculum, p, date);
  const stall = status === 'ready' ? stalled(curriculum, p, date) : null;
  const unreadable = status === 'unreadable';
  const label = updateReady
    ? 'New version ready. It loads next time you open.'
    : labelFor(curriculum, p, practice, date);
  const start = isDone(curriculum, p, practice) ? 'Go again' : practice.goes.length > 0 ? 'Carry on' : 'Start';

  return (
    <main className="screen light">
      <header className="top">
        <Wordmark on="cream" />
        <button className="btn2 outline" onClick={onHow}>
          How this works
        </button>
      </header>
      <section className={`tile green today ${unreadable || stall || backup.busy ? 'told' : ''}`}>
        <header>
          <p>{label}</p>
          <h1 className="d">{keyWithId(curriculum, practice.key).name}</h1>
          <p>About 10 minutes</p>
        </header>
        <ol className="parts">
          {rowsFor(curriculum, p, practice).map(({ part, when, name, line, box, shape, onTheSix }) => (
            <li key={part}>
              <Glyph shape={shape} />
              <div>
                <p>
                  <small>{when}</small>
                  {shape && <NineMarks p={p} shape={shape} inLine />}
                </p>
                <b className="d">{name}</b>
                <p>
                  <span>{keep(line)}</span>
                  {onTheSix && box && <OnTheSix onOpen={() => onSix(box)} />}
                </p>
              </div>
            </li>
          ))}
        </ol>
        <button className="btn orange start" onClick={onStart} disabled={status === 'loading'}>
          <PlaySign />
          {start}
        </button>
      </section>
      {backup.panel}
      {backup.asking ? null : unreadable ? (
        <section className="tile purple told-tile" role="alert">
          <p>Your results didn't load.</p>
          <div className="pair">
            <button className="btn2" onClick={() => void store.reload()}>
              Try again
            </button>
            <button className="btn2" onClick={backup.choose}>
              Restore a backup
            </button>
          </div>
        </section>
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
      ) : (
        <div className="pair">
          <button className="btn2 purple" onClick={() => onChange('key')}>
            Change key
          </button>
          <button className="btn2 purple" onClick={() => onChange('shape')}>
            Change shape
          </button>
        </div>
      )}
      <Nav on="today" onTab={onTab} />
    </main>
  );
}
