import { useEffect, useLayoutEffect, useState } from 'react';
import { curriculum } from '../data/curriculum.ts';
import type { BoxId } from '../data/types.ts';
import { isShowing, setShowing } from '../progress/rules.ts';
import { checkForUpdate } from '../pwa/offline.ts';
import { askToKeepStorage, isInstalled, keepScreenOn } from '../pwa/phone.ts';
import { Grid, OneBox } from './Grid.tsx';
import { FirstTime, ReadAgain } from './HowThisWorks.tsx';
import { Install } from './Install.tsx';
import type { Tab } from './parts.tsx';
import { Practice } from './Practice.tsx';
import { Result, Saved } from './Result.tsx';
import { Today } from './Today.tsx';
import { useProgress } from './useProgress.ts';
import { useSession } from './useSession.ts';

export function App() {
  const store = useProgress();
  const controls = useSession(store);
  const { session, begin } = controls;
  const [installing, setInstalling] = useState(() => !isInstalled());
  const [tab, setTab] = useState<Tab>('today');
  const [box, setBox] = useState<BoxId | null>(null);
  /** How this works, opened from a button on Today or Paused. */
  const [reading, setReading] = useState(false);
  const [, redraw] = useState(0);
  const practising = session !== null;
  const loading = store.status === 'loading';

  // The splash is in the page itself. It goes in the same frame as the first real screen.
  useLayoutEffect(() => {
    const remove = () => document.getElementById('splash')?.remove();
    if (!loading) return remove();
    // Only if the phone never answers. Better a screen with a grey Start than a splash for ever.
    const stuck = setTimeout(remove, 4000);
    return () => clearTimeout(stuck);
  }, [loading]);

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

  if (reading) return <ReadAgain progress={store.progress} go={session?.go ?? null} onClose={() => setReading(false)} />;
  const onHow = () => setReading(true);
  if (session) {
    if (session.stage === 'how') return <FirstTime session={session} controls={controls} progress={store.progress} />;
    if (session.stage === 'go') return <Practice session={session} controls={controls} onHow={onHow} />;
    if (session.stage === 'result') return <Result session={session} controls={controls} />;
    return (
      <Saved
        session={session}
        controls={controls}
        showing={isShowing(curriculum, store.progress, session.go.box)}
        onShowShape={() => store.change((p) => setShowing(curriculum, p, session.go.box, true))}
      />
    );
  }
  if (installing) return <Install onSkip={() => setInstalling(false)} />;

  const goTo = (next: Tab) => {
    setBox(null);
    setTab(next);
  };
  if (box)
    return (
      <OneBox
        store={store}
        box={box}
        onBack={() => setBox(null)}
        onPractise={() => {
          begin(box);
          goTo('today');
        }}
      />
    );
  if (tab === 'grid') return <Grid store={store} onOpen={setBox} onTab={goTo} />;
  return <Today store={store} onStart={() => begin()} onHow={onHow} onTab={goTo} />;
}
