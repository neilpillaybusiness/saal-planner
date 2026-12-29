import { exportAll, flush, say, setSettings, useSettings, useStore } from '@/store/store';
import { today } from '@/lib/date';
import { Seg } from '@/ui/kit';
import { download } from '@/lib/download';

export const EVERY = 15; const DAY = 86_400_000; const SEEN = 'saal-first-seen';
/** When the 15 days are counted from before there has been a backup: the first time this browser opened the planner. */
const firstSeen = () => { let t = Number(localStorage.getItem(SEEN)); if (!t) { t = Date.now(); localStorage.setItem(SEEN, String(t)); } return t; };
export function backUp(text = 'Backup saved to your downloads') { download(`planner-${today()}.json`, exportAll()); setSettings({ backup: { ...mode(), last: Date.now() } }); void flush(); say(text); } // saved at once, so closing the page now does not ask again
const mode = () => ({ how: 'remind' as const, ...useStore.getState().data.settings.me?.backup });
export function useBackup() {
  const s = useSettings(); const how = s.backup?.how ?? 'remind'; const last = s.backup?.last; const since = last ?? firstSeen();
  return { how, last, due: how !== 'off' && !!s.onboarded && localStorage.getItem('saal-sample') === null && Date.now() - since >= EVERY * DAY };
}
/** How backups happen. The buttons to make one or bring one back are next to it, and work at any time. */
export function Backups() {
  const { how, last } = useBackup();
  return <div className="stack st-backup"><div className="field"><span>A backup every {EVERY} days</span><Seg label={`A backup every ${EVERY} days`} value={how} onChange={(v) => setSettings({ backup: { last, how: v } })} options={[{ v: 'auto', label: 'Automatic' }, { v: 'remind', label: 'Remind me' }, { v: 'off', label: 'Off' }]} /></div>
    <p className="quiet small">{how === 'auto' ? 'On a computer, the file goes to your downloads by itself when you open the planner. A phone asks you first.' : how === 'remind' ? 'A note at the top of the planner tells you when it is time.' : 'Nothing will remind you.'} {last ? `Last backup: ${new Date(last).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}.` : 'No backup yet.'}</p></div>;
}
