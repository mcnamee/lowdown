import { useSyncExternalStore } from 'react';

const query = matchMedia('(prefers-reduced-motion: reduce)');
const subscribe = (listener: () => void) => {
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
};

/** The iPhone setting. Follows it if it changes while the app is open. */
export const useReduceMotion = (): boolean => useSyncExternalStore(subscribe, () => query.matches);
