/** Small checks and requests to the phone. */

/** Opened from the home screen, not in a browser tab. */
export const isInstalled = (): boolean =>
  (navigator as { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;

/** iPhone Safari itself, not another iPhone browser. */
export const isIPhoneSafari = (ua = navigator.userAgent): boolean =>
  /iPhone/.test(ua) && /Version\/[\d.]+ .*Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|OPT\//.test(ua);

/** Asks the phone not to clear progress when it runs low on space. It may say no. */
export const askToKeepStorage = (): void => void navigator.storage?.persist?.().catch(() => false);

/** Keeps the screen on, where supported, until the returned function is called. */
export function keepScreenOn(): () => void {
  let lock: WakeLockSentinel | undefined;
  let wanted = true;
  const request = async () => {
    if (!wanted || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
    try {
      const got = await navigator.wakeLock?.request('screen');
      if (wanted) lock = got;
      else void got?.release();
    } catch {
      // Low Power Mode can refuse. The practice still works.
    }
  };
  // The phone drops the lock whenever the app is hidden.
  document.addEventListener('visibilitychange', request);
  void request();
  return () => {
    wanted = false;
    document.removeEventListener('visibilitychange', request);
    void lock?.release().catch(() => {});
  };
}
