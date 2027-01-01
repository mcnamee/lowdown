import { useEffect, useLayoutEffect, useState } from 'react';
import { curriculum } from '../data/curriculum.ts';
import type { BoxId, KeyId, LickId, ShapeId } from '../data/types.ts';
import { kitLoader } from '../audio/kit.ts';
import { getShape } from '../music/neck.ts';
import { chooseLick } from '../progress/licks.ts';
import { chooseKey, chooseShape } from '../progress/practice.ts';
import { explain, isShowing, setShowing } from '../progress/rules.ts';
import { localDate } from '../progress/types.ts';
import { checkForUpdate } from '../pwa/offline.ts';
import { askToKeepStorage, isInstalled, keepScreenOn } from '../pwa/phone.ts';
import { ChangeKey, ChangeShape } from './Change.tsx';
import { FirstTime, ReadAgain, YourLick } from './HowThisWorks.tsx';
import { Install } from './Install.tsx';
import { LickPlaying, LickStill } from './Lick.tsx';
import { LickResult, LickSaved, LickWon } from './LickResult.tsx';
import { ChangeLick, OneLick } from './Licks.tsx';
import { SitsOnTheSix, WhatsChanged } from './NewShape.tsx';
import { OneShape } from './OneShape.tsx';
import type { Tab } from './parts.tsx';
import { Practice } from './Practice.tsx';
import { Result, Saved } from './Result.tsx';
import { Today } from './Today.tsx';
import { useLick } from './useLick.ts';
import { useProgress } from './useProgress.ts';
import { useSession } from './useSession.ts';
import { Won } from './Won.tsx';
import { YourProgress } from './YourProgress.tsx';

export function App() {
  const store = useProgress();
  const lick = useLick(store);
  const controls = useSession(store, lick.openToday);
  const { session } = controls;
  const { progress: p, status, change } = store;
  const [installing, setInstalling] = useState(() => !isInstalled());
  const [tab, setTab] = useState<Tab>('today');
  /** The shape open over Progress. Its key is null until the player steps along the neck. */
  const [open, setOpen] = useState<{ shape: ShapeId; key: KeyId | null } | null>(null);
  const [changing, setChanging] = useState<'key' | 'shape' | 'lick' | null>(null);
  /** The lick open over Progress. Its key is null until the player steps along the neck. */
  const [openLick, setOpenLick] = useState<{ lick: LickId; key: KeyId | null } | null>(null);
  /** All the licks, from Progress. */
  const [allLicks, setAllLicks] = useState(false);
  /** Sits on the 6, opened from a button. */
  const [six, setSix] = useState<BoxId | null>(null);
  /** How this works, opened from a button on Today or Paused. */
  const [reading, setReading] = useState(false);
  const [, redraw] = useState(0);
  const practising = session !== null || lick.session !== null;
  const songSaved = session?.stage === 'saved' && session.go.exercise === 'inASong';
  const loading = status === 'loading';
  /** This page is from before an update, and can't save. */
  const old = status === 'newer';

  // The splash is in the page itself. It goes in the same frame as the first real screen.
  useLayoutEffect(() => {
    const remove = () => document.getElementById('splash')?.remove();
    if (!loading) return remove();
    // Only if the phone never answers. Better a screen with a grey Start than a splash for ever.
    const stuck = setTimeout(remove, 4000);
    return () => clearTimeout(stuck);
  }, [loading]);

  // Nothing is playing, and the lick is next or not far off. Its recordings are ready by the time it opens.
  useEffect(() => {
    if (songSaved) void kitLoader.load();
  }, [songSaved]);
  useEffect(askToKeepStorage, []);
  useEffect(() => (practising ? keepScreenOn() : undefined), [practising]);
  useEffect(() => {
    // Coming back to the app: it may be a new day, and there may be a new version.
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || practising) return;
      redraw((n) => n + 1);
      checkForUpdate();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [practising]);

  if (reading) return <ReadAgain progress={p} go={session?.go ?? null} onClose={() => setReading(false)} />;
  const onHow = () => setReading(true);
  if (session) {
    const { stage, go, summary } = session;
    if (stage === 'how') return <FirstTime session={session} controls={controls} progress={p} />;
    if (stage === 'six')
      return <SitsOnTheSix box={go.box} first={!p.practice?.visit} done="I'm ready" onBack={controls.leave} onDone={controls.ready} />;
    if (stage === 'go') return <Practice session={session} controls={controls} onHow={onHow} />;
    if (stage === 'result') return <Result session={session} controls={controls} old={old} />;
    if (summary?.won) return <Won session={session} controls={controls} progress={p} />;
    const { id: shape } = getShape(curriculum, go.box);
    return (
      <Saved
        session={session}
        controls={controls}
        showing={isShowing(curriculum, p, shape)}
        onShowShape={() => change((p) => setShowing(curriculum, p, shape, true))}
      />
    );
  }
  if (lick.session) {
    const { stage, summary } = lick.session;
    const screen = { session: lick.session, controls: lick };
    if (stage === 'how') return <YourLick onBack={lick.leave} done="Show me the lick" onDone={lick.explained} />;
    if (stage === 'still') return <LickStill {...screen} progress={p} />;
    if (stage === 'playing') return <LickPlaying {...screen} />;
    if (stage === 'result') return <LickResult {...screen} old={old} />;
    return summary!.won ? <LickWon {...screen} progress={p} /> : <LickSaved {...screen} />;
  }
  if (installing) return <Install onSkip={() => setInstalling(false)} />;
  if (status === 'ready' && p.hadOldNames && !p.explained.includes('newNames'))
    return <WhatsChanged restored={store.restored} onDone={() => change((p) => explain(p, 'newNames'))} />;

  if (six && !old) {
    const close = () => setSix(null);
    return <SitsOnTheSix box={six} done={open ? 'Done' : 'Back to Today'} onBack={close} onDone={close} />;
  }
  if (changing && !old) {
    const back = () => setChanging(null);
    const pick = (choose: typeof chooseKey | typeof chooseLick) => (id: string) => {
      change((p) => choose(curriculum, p, localDate(), id));
      back();
    };
    if (changing === 'lick') return <ChangeLick progress={p} from="today" onPick={pick(chooseLick)} onBack={back} />;
    return changing === 'key' ? (
      <ChangeKey progress={p} onPick={pick(chooseKey)} onBack={back} />
    ) : (
      <ChangeShape progress={p} onPick={pick(chooseShape)} onBack={back} />
    );
  }
  const goTo = (next: Tab) => {
    setOpen(null);
    setOpenLick(null);
    setAllLicks(false);
    setTab(next);
  };
  if (open && !old)
    return (
      <OneShape
        store={store}
        shape={open.shape}
        chosenKey={open.key}
        onKey={(key) => setOpen({ ...open, key })}
        onBack={() => setOpen(null)}
        onSix={setSix}
        onPractise={(key) => {
          controls.practise(open.shape, key);
          goTo('today');
        }}
      />
    );
  if (openLick && !old)
    return (
      <OneLick
        key={openLick.lick}
        progress={p}
        lick={openLick.lick}
        chosenKey={openLick.key}
        onKey={(key) => setOpenLick({ ...openLick, key })}
        onBack={() => setOpenLick(null)}
        onOpen={(key, step) => lick.openOne(openLick.lick, key, step)}
      />
    );
  const showLick = (lick: LickId) => setOpenLick({ lick, key: null });
  if (allLicks && !old)
    return <ChangeLick progress={p} from="progress" onPick={showLick} onBack={() => setAllLicks(false)} />;
  if (tab === 'progress')
    return (
      <YourProgress
        store={store}
        onOpen={(shape) => setOpen({ shape, key: null })}
        onLick={showLick}
        onAllLicks={() => setAllLicks(true)}
        onTab={goTo}
      />
    );
  return <Today store={store} onStart={controls.begin} onOpen={controls.openRow} onHow={onHow} onSix={setSix} onChange={setChanging} onTab={goTo} />;
}
