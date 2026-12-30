import { useCallback, useEffect, useRef, useState } from 'react';
import { explain } from '../progress/rules.ts';
import { noProgress, type Progress } from '../progress/types.ts';
import { UnreadableError } from '../storage/schema.ts';
import { loadProgress, replaceProgress, setAsideAndStartFresh, updateProgress } from '../storage/store.ts';

export type Change = (progress: Progress) => Progress;

export interface ProgressStore {
  progress: Progress;
  status: 'loading' | 'ready' | 'unreadable';
  /** A backup was put in place since the app opened. */
  restored: boolean;
  reload(): Promise<void>;
  /** For choices that can be made again. Shows at once and saves in the background. */
  change(change: Change): Progress;
  /** For results. Resolves only when the phone has saved it, and throws if it could not. */
  save(change: Change): Promise<Progress>;
  restore(progress: Progress): Promise<void>;
}

export function useProgress(): ProgressStore {
  const [progress, setProgress] = useState(noProgress);
  const [status, setStatus] = useState<ProgressStore['status']>('loading');
  const [restored, setRestored] = useState(false);
  // The newest progress, for two changes in the same tap.
  const latest = useRef(progress);
  const show = useCallback((next: Progress) => {
    latest.current = next;
    setProgress(next);
    return next;
  }, []);

  const reload = useCallback(async () => {
    try {
      show(await loadProgress());
      setStatus('ready');
    } catch {
      setStatus('unreadable');
    }
  }, [show]);
  useEffect(() => void reload(), [reload]);

  const change = useCallback(
    (change: Change) => {
      updateProgress(change).catch(() => {});
      return show(change(latest.current));
    },
    [show],
  );

  const save = useCallback(
    async (change: Change) => {
      let next: Progress;
      try {
        next = await updateProgress(change);
      } catch (error) {
        if (!(error instanceof UnreadableError)) throw error;
        // The player started anyway. Keep the old data to one side, and save from here on.
        await setAsideAndStartFresh();
        next = await updateProgress(() => change(latest.current));
      }
      setStatus('ready');
      return show(next);
    },
    [show],
  );

  const restore = useCallback(
    async (progress: Progress) => {
      // Reading How this works belongs to the player, not the file, so an old backup can't bring it back.
      show(await replaceProgress(explain(progress, ...latest.current.explained)));
      setStatus('ready');
      setRestored(true);
    },
    [show],
  );

  return { progress, status, restored, reload, change, save, restore };
}
