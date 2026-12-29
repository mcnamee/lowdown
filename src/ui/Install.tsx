import { useSyncExternalStore } from 'react';
import { getOfflineState, saveForOffline, subscribeOffline } from '../pwa/offline.ts';
import { isIPhoneSafari } from '../pwa/phone.ts';
import { AddSign, AppIcon, ShareSign, Wordmark } from './art.tsx';

export function Install({ onSkip }: { onSkip(): void }) {
  const { saving } = useSyncExternalStore(subscribeOffline, getOfflineState);
  return (
    <main className="screen light">
      <section className="tile green intro">
        <Wordmark on="green" />
        <p className="p">Bass for Sunday. Shapes, numbers and a beat.</p>
      </section>
      <h1 className="d h1 put">Put it on your home screen.</h1>
      <p className="p">It works without internet there, and your progress stays put.</p>
      {isIPhoneSafari() ? (
        <ol className="tile sand steps">
          <li>
            <ShareSign />
            <p>Tap Share. Can't see it? Tap the three dots first.</p>
          </li>
          <li>
            <AddSign />
            <p>Tap Add to Home Screen, then Add.</p>
          </li>
          <li>
            <AppIcon />
            <p>Open lowdown from your home screen.</p>
          </li>
        </ol>
      ) : (
        <section className="tile sand steps">
          <p className="p">Open this page in Safari on your iPhone to install it.</p>
        </section>
      )}
      <div className="saving" role="status">
        {saving === 'saving' && 'Saving for offline. Keep this open.'}
        {saving === 'ready' && 'Ready for flight mode.'}
        {saving === 'failed' && (
          <>
            Couldn't save everything. Check your internet.
            <button className="btn2 outline" onClick={() => void saveForOffline()}>
              Try again
            </button>
          </>
        )}
      </div>
      <button className="btn2 outline" onClick={onSkip}>
        Use it in Safari for now
      </button>
    </main>
  );
}
