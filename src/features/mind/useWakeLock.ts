import { useEffect } from 'react';

/** Keeps the screen on while `on`. Browsers drop the lock when hidden, so take it again on return. */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | undefined; let gone = false;
    const take = () => { if (!document.hidden) navigator.wakeLock.request('screen').then((l) => { if (gone) void l.release(); else lock = l; }, () => {}); };
    take(); document.addEventListener('visibilitychange', take);
    return () => { gone = true; document.removeEventListener('visibilitychange', take); void lock?.release(); };
  }, [on]);
}
