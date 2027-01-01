import { curriculum } from '../data/curriculum.ts';
import type { LickId, ShapeId } from '../data/types.ts';
import { getExercise } from '../music/neck.ts';
import { todaysPractice } from '../progress/practice.ts';
import { isMastered } from '../progress/rules.ts';
import { localDate } from '../progress/types.ts';
import { KeyRing } from './KeyRing.tsx';
import { YourLicks } from './Licks.tsx';
import { Nav, ShapeRow, type Tab } from './parts.tsx';
import { NotLoaded, notLoaded, useBackup } from './useBackup.tsx';
import type { ProgressStore } from './useProgress.ts';

interface YourProgressProps {
  store: ProgressStore;
  onOpen(shape: ShapeId): void;
  onLick(lick: LickId): void;
  onAllLicks(): void;
  onTab(tab: Tab): void;
}

export function YourProgress({ store, onOpen, onLick, onAllLicks, onTab }: YourProgressProps) {
  const { progress: p, status } = store;
  const backup = useBackup(store);
  const today = todaysPractice(curriculum, p, localDate());
  const allYours = curriculum.shapes.every(({ id }) => isMastered(curriculum, p, id));
  const unreadable = notLoaded(store);
  const { targetTempo } = getExercise(curriculum, curriculum.fillsKey);

  return (
    <main className="screen light">
      <header className="heading">
        <h1 className="d h1">{allYours ? 'All six are yours.' : 'Your shapes'}</h1>
        {!unreadable && (
          <p className="p">
            {allYours
              ? 'Keep them sharp.'
              : 'Play three exercises Clean, in three keys, on three days. Then the shape is yours in all 12.'}
          </p>
        )}
      </header>
      {!unreadable && (
        <>
          <section className="tile green list">
            {curriculum.shapes.map(({ id }) => (
              <ShapeRow key={id} p={p} shape={id} onNow={p.goCount > 0 && id === today.shape} onPick={() => onOpen(id)} />
            ))}
          </section>
          <YourLicks p={p} onOpen={onLick} onAll={onAllLicks} />
          <section className="tile sand ring-tile">
            <h2 className="d">Your keys</h2>
            <KeyRing filled={p.filledKeys} today={today.key} />
            <p className="p">
              {p.filledKeys.length === curriculum.keys.length
                ? 'The Major scale is yours anywhere on the neck.'
                : `To fill one, play the Major scale, Any order, Clean at ${targetTempo} BPM.`}
            </p>
          </section>
        </>
      )}
      {!unreadable && <div className="grow" />}
      {backup.panel}
      {backup.asking ? null : unreadable ? (
        <NotLoaded store={store} onRestore={backup.choose} />
      ) : (
        <div className="pair">
          <button className="btn2 outline" onClick={backup.save} disabled={status !== 'ready'}>
            Save backup
          </button>
          <button className="btn2 outline" onClick={backup.choose}>
            Restore
          </button>
        </div>
      )}
      {unreadable && <div className="grow" />}
      <Nav on="progress" onTab={onTab} />
    </main>
  );
}
