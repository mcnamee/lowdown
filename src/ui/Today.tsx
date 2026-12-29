import { useSyncExternalStore } from 'react';
import { curriculum } from '../data/curriculum.ts';
import type { BoxId } from '../data/types.ts';
import { boxName, getBox } from '../music/neck.ts';
import { boxesWith, chooseBox, isDone, todaysPractice } from '../progress/practice.ts';
import { isMastered, isNewShape, isPlayed, isShowing, nextTempo, setShowing } from '../progress/rules.ts';
import { daysBetween, localDate, type Practice, type Progress } from '../progress/types.ts';
import { getOfflineState, subscribeOffline } from '../pwa/offline.ts';
import { PlaySign, Tick, Wordmark } from './art.tsx';
import { keep, Nav, type Tab } from './parts.tsx';
import { useBackup } from './useBackup.tsx';
import type { ProgressStore } from './useProgress.ts';

/** The one line under the box name. The first that applies wins. */
function noteFor(p: Progress, practice: Practice, date: string): string | null {
  const { box } = practice;
  if (isDone(curriculum, p, practice)) return 'Go again if you like.';
  if (isMastered(curriculum, p, box)) return 'Mastered. Back to keep it fresh.';
  if (p.lastPractised && daysBetween(p.lastPractised, date) >= 7) return 'Good to see you. Pick up where you left off.';
  if (isPlayed(p, box) || !isShowing(curriculum, p, box)) return null;
  if (isNewShape(curriculum, p, box)) return 'New shape. It starts showing.';
  return getBox(curriculum, box).openStringBox ? 'Open strings, new fingers. It starts showing.' : null;
}

interface TodayProps {
  store: ProgressStore;
  onStart(): void;
  onHow(): void;
  onTab(tab: Tab): void;
}

export function Today({ store, onStart, onHow, onTab }: TodayProps) {
  const { progress: p, status, change } = store;
  const { updateReady } = useSyncExternalStore(subscribeOffline, getOfflineState);
  const backup = useBackup(store);
  const date = localDate();
  const practice = todaysPractice(curriculum, p, date);
  const { box } = practice;
  const { shape, key } = getBox(curriculum, box);
  const showing = isShowing(curriculum, p, box);
  const done = isDone(curriculum, p, practice);
  const allMastered = boxesWith(curriculum, p, 'mastered').length === curriculum.boxes.length;
  const note = updateReady ? 'New version ready. It loads next time you open.' : noteFor(p, practice, date);
  const chooseKey = (id: string) => change((p) => chooseBox(curriculum, p, date, `${shape}:${id}` as BoxId));
  const chooseShowing = (on: boolean) => change((p) => setShowing(curriculum, p, box, on));

  return (
    <main className="screen light">
      <header className="top">
        <Wordmark on="cream" />
        <button className="btn2 outline" onClick={onHow}>
          How this works
        </button>
      </header>
      <section className="tile green today">
        <h1 className="d">{done ? 'Done for today.' : allMastered ? 'Keep it sharp.' : "Today's practice"}</h1>
        <div className="box-name">
          <p>{keep(boxName(curriculum, box))}</p>
          <p>About 10 minutes</p>
        </div>
        {status === 'unreadable' ? (
          <div className="trouble" role="alert">
            <p>Your results didn't load.</p>
            <div className="pair wide-second">
              <button className="btn2 outline" onClick={() => void store.reload()}>
                Try again
              </button>
              <button className="btn2 outline" onClick={backup.choose}>
                Restore a backup
              </button>
            </div>
          </div>
        ) : (
          note && (
            <p className="day-note">
              {note.startsWith('Mastered') && <Tick />}
              {note}
            </p>
          )
        )}
        {backup.panel}
        <dl className="tempos">
          {curriculum.exercises.map((e) => (
            <div key={e.id}>
              <dt>{e.name}</dt>
              <dd>{nextTempo(curriculum, p, box, e.id)} BPM</dd>
            </div>
          ))}
        </dl>
        <button className="btn orange start" onClick={onStart} disabled={status === 'loading'}>
          <PlaySign />
          Start
        </button>
      </section>
      <section className="tile purple choices">
        <div className="keys" role="group" aria-label="Key">
          {curriculum.keys.map(({ id, name }) => {
            const [letter, flat] = name.split(' ');
            return (
              <button key={id} aria-pressed={id === key} onClick={() => chooseKey(id)}>
                {letter}
                {flat && <small> {flat}</small>}
              </button>
            );
          })}
        </div>
        <div className="shape-choice" role="group" aria-label="Shape">
          <span>Shape</span>
          <button aria-pressed={!showing} onClick={() => chooseShowing(false)}>
            Hidden
          </button>
          <button aria-pressed={showing} onClick={() => chooseShowing(true)}>
            Showing
          </button>
        </div>
        {showing && <p className="small">Showing doesn't count towards mastered.</p>}
      </section>
      <Nav on="today" onTab={onTab} />
    </main>
  );
}
