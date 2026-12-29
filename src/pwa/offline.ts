/** Saving the app for offline use, and updating it without getting in the way of a practice. */

export interface OfflineState {
  saving: 'saving' | 'ready' | 'failed' | 'unsupported';
  updateReady: boolean;
}

let state: OfflineState = { saving: 'serviceWorker' in navigator ? 'saving' : 'unsupported', updateReady: false };
const listeners = new Set<() => void>();

export const getOfflineState = (): OfflineState => state;
export const subscribeOffline = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

function set(change: Partial<OfflineState>): void {
  state = { ...state, ...change };
  for (const listener of listeners) listener();
}

const TRIED = 'lowdown-update-tried';

/**
 * If a new version is waiting, switches to it and reloads. Call once, before the first screen is
 * drawn. This is the only place the app ever reloads itself, so an update can't stop a go.
 */
export async function switchToWaitingUpdate(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  const waiting = (await navigator.serviceWorker.getRegistration())?.waiting;
  // One try for each launch, so a stuck update can't loop.
  if (!waiting || !navigator.serviceWorker.controller || sessionStorage.getItem(TRIED)) {
    sessionStorage.removeItem(TRIED);
    return;
  }
  sessionStorage.setItem(TRIED, '1');
  const switched = new Promise<boolean>((resolve) => {
    navigator.serviceWorker.addEventListener('controllerchange', () => resolve(true), { once: true });
    setTimeout(() => resolve(false), 3000);
  });
  waiting.postMessage('activate');
  if (await switched) {
    location.reload();
    await new Promise(() => {});
  }
}

function watch(registration: ServiceWorkerRegistration): void {
  const check = () => {
    set({
      saving: registration.active || registration.waiting ? 'ready' : registration.installing ? 'saving' : 'failed',
      updateReady: Boolean(registration.waiting && registration.active),
    });
  };
  const follow = () => registration.installing?.addEventListener('statechange', check);
  registration.addEventListener('updatefound', () => {
    follow();
    check();
  });
  follow();
  check();
}

let started: ServiceWorkerRegistration | null = null;

/** Saves the app for offline use. Call again to retry. */
export async function saveForOffline(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  set({ saving: 'saving' });
  try {
    const base = import.meta.env.BASE_URL;
    const registration = await navigator.serviceWorker.register(`${base}sw.js`, { scope: base, updateViaCache: 'none' });
    if (registration === started) await registration.update();
    started = registration;
    watch(registration);
  } catch {
    // Offline with the app already saved is fine.
    const saved = await navigator.serviceWorker.getRegistration();
    set({ saving: saved?.active ? 'ready' : 'failed' });
  }
}

/** Looks for a new version. It downloads in the background and waits for the next launch. */
export const checkForUpdate = (): void => void started?.update().catch(() => {});
