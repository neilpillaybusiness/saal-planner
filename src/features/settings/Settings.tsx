import { NAV } from '@/App';
import { BRAND } from '@/brand';
import { fromHHMM, hhmm } from '@/lib/date';
import { go, href, useRoute } from '@/lib/route';
import { CURRENCIES } from '@/lib/money';
import { isOn } from '@/lib/sections';
import { setSettings, setTargets, useSettings } from '@/store/store';
import { Block, Field, Num, PageHead, Seg } from '@/ui/kit';
import { Connection } from '../assistant/Connect';
import { Account, YourData } from './Account';
import { Updates } from './Updates';
import { Look } from './Looks';
import './settings.css';

const TABS = [['look', 'Look'], ['planner', 'Planner'], ['assistant', 'Assistant'], ['account', 'Account and data'], ['updates', 'Updates']] as const;
const OZ = 29.5735;
export default function Settings() {
  const [, tab = 'look'] = useRoute(); const s = useSettings(); const t = s.targets; const metric = s.units === 'metric';
  return <div className="page st"><PageHead title="Look and settings"><div className="seg">{TABS.map(([id, name]) => <a key={id} href={href('settings', id)} aria-current={tab === id ? 'page' : undefined}>{name}</a>)}</div></PageHead>
    {tab === 'look' && <Look />}
    {tab === 'planner' && <div className="cols two"><div><Block title="You" aside={<button type="button" className="btn" onClick={() => go('welcome')}>Run setup again</button>}><div className="lk-grid"><Field label="Planner name"><input className="input" value={s.title ?? ''} placeholder={s.name ? `${s.name}’s planner` : 'My planner'} onChange={(e) => setSettings({ title: e.target.value || undefined })} /></Field><Field label="Your name"><input className="input" autoComplete="given-name" value={s.name} onChange={(e) => setSettings({ name: e.target.value })} /></Field>
      <Field label="Currency"><select className="input" value={s.currency} onChange={(e) => setSettings({ currency: e.target.value })}>{[...new Set([s.currency, ...CURRENCIES])].map((c) => <option key={c} value={c}>{c}: {new Intl.DisplayNames(['en'], { type: 'currency' }).of(c)}</option>)}</select></Field>
      <Field label="Usual income in a month" hint="Used until this month's income is in the ledger."><Num value={s.income} min={0} onChange={(income) => setSettings({ income })} /></Field>
      <div className="field"><span>Week starts on</span><Seg label="Week starts on" value={s.weekStart} onChange={(weekStart) => setSettings({ weekStart })} options={[{ v: 1, label: 'Monday' }, { v: 0, label: 'Sunday' }, { v: 6, label: 'Saturday' }]} /></div>
      <div className="field"><span>Clock</span><Seg label="Clock" value={s.h24 ? 24 : 12} onChange={(v) => setSettings({ h24: v === 24 })} options={[{ v: 12, label: '6:30pm' }, { v: 24, label: '18:30' }]} /></div>
      <div className="field"><span>Units</span><Seg label="Units" value={s.units} onChange={(units) => setSettings({ units })} options={[{ v: 'metric', label: 'Litres and kilos' }, { v: 'imperial', label: 'Ounces and pounds' }]} /></div></div></Block>
      <Block title="Sections" aside="Hidden sections keep their data"><ul className="lines">{NAV.filter((n) => !n.fixed).map((n) => <li key={n.id}><label className="row grow"><input type="checkbox" checked={!s.off.includes(n.id)} onChange={(e) => setSettings({ off: e.target.checked ? s.off.filter((x) => x !== n.id) : [...s.off, n.id] })} /><n.icon size={20} aria-hidden />{n.name}</label></li>)}<li><label className="row grow"><input type="checkbox" checked={!!s.cycle?.on} onChange={(e) => setSettings({ cycle: { length: 28, period: 5, ...s.cycle, on: e.target.checked } })} />Cycle tracking <span className="quiet small">stays on this device, never synced</span></label></li></ul></Block></div>
      <Block title="Daily targets" aside={isOn(s, 'plans') && <a href={href('plans')}>Work them out for me</a>}><div className="lk-grid">
        <Field label={`Water, ${metric ? 'ml' : 'fl oz'} a day`}><Num value={metric ? t.water : Math.round(t.water / OZ)} min={1} onChange={(v) => v && setTargets({ water: metric ? v : Math.round(v * OZ) })} /></Field><Field label="Sleep, hours" hint="Time asleep, so a little less than time in bed."><Num value={t.sleep} min={3} max={14} step={0.25} onChange={(v) => v && setTargets({ sleep: v })} /></Field>
        <Field label="Bedtime"><input className="input" type="time" value={t.bed === undefined ? '' : hhmm(t.bed)} onChange={(e) => setTargets({ bed: e.target.value ? fromHHMM(e.target.value) : undefined })} /></Field><Field label="Wake up"><input className="input" type="time" value={t.wake === undefined ? '' : hhmm(t.wake)} onChange={(e) => setTargets({ wake: e.target.value ? fromHHMM(e.target.value) : undefined })} /></Field>
        <Field label="Steps a day"><Num value={t.steps} min={0} step={500} onChange={(v) => v !== undefined && setTargets({ steps: v })} /></Field><Field label="Workouts a week"><Num value={t.workouts} min={0} max={14} step={1} onChange={(v) => v !== undefined && setTargets({ workouts: v })} /></Field>
        <Field label="Reading, minutes a day"><Num value={t.read} min={0} onChange={(v) => v !== undefined && setTargets({ read: v })} /></Field><Field label="Meditation, minutes"><Num value={t.sit} min={0} onChange={(v) => v !== undefined && setTargets({ sit: v })} /></Field>
        <Field label="Protein, grams" hint="Leave empty to hide it."><Num value={t.protein} min={0} onChange={(protein) => setTargets({ protein })} /></Field><Field label="Calories" hint="Leave empty to hide them."><Num value={t.kcal} min={0} onChange={(kcal) => setTargets({ kcal })} /></Field></div></Block></div>}
    {tab === 'assistant' && <Block title="Planning assistant" aside="Optional"><p className="st-text">With your own key, Claude, Gemini, ChatGPT or another AI can help you set goals and plan a month or the year. It asks first, shows a preview, and cannot add, change or delete anything itself. Only you can, by pressing Add.</p><Connection /></Block>}
    {tab === 'account' && <><Account /><YourData /><Block title={`About ${BRAND.name}`}><p className="st-text">{BRAND.name} is {BRAND.meaning}. It is free, open source, has no ads and no tracking. Setup, targets and Plan finder use formulas and rules that show their working, with no AI. The assistant is separate, and off unless you add your own key. It is not medical, financial or legal advice.</p><p className="quiet small">Keyboard: N to add or find, T for today, Y year, M month, W week.</p></Block></>}
    {tab === 'updates' && <Updates />}
  </div>;
}
