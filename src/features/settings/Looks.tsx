import { CheckIcon } from '@phosphor-icons/react';
import { useEffect, type CSSProperties } from 'react';
import type { Settings } from '@/store/schema';
import { setSettings, useSettings } from '@/store/store';
import { useIsDark } from '@/theme/apply';
import { contrast } from '@/theme/color';
import { BODIES, headOf, bodyOf, HEADS, PAIRS } from '@/theme/fonts';
import { cssVars, paperFor, THEMES } from '@/theme/themes';
import { Block, Field, Seg } from '@/ui/kit';

/** Each look drawn as a small lit card, in its own colours. */
export function Looks({ value, onChange }: { value?: string; onChange?: (id: string) => void }) {
  const s = useSettings(); const dark = useIsDark(); const cur = value ?? s.theme; const set = onChange ?? ((theme: string) => setSettings({ theme }));
  return <div className="lk-papers" role="radiogroup" aria-label="Look">{THEMES.map((t) => { const on = cur === t.id; return <button type="button" key={t.id} role="radio" aria-checked={on} className="lk-paper" style={cssVars({ glow: t.glow, tint: t.tint ?? 0.05 }, dark) as CSSProperties} onClick={() => set(t.id)}>
    <svg viewBox="0 0 40 40" className="lk-ring" aria-hidden><circle cx="20" cy="20" r="15" fill="none" stroke="var(--track)" strokeWidth="5.5" /><circle cx="20" cy="20" r="15" fill="none" stroke="var(--fill)" strokeWidth="5.5" strokeLinecap="round" strokeDasharray="60 100" transform="rotate(-90 20 20)" /></svg>
    <span className="lk-pn">{t.name}</span>{on && <CheckIcon weight="bold" size={18} aria-hidden />}</button>; })}</div>;
}
export const ModeSeg = ({ value, onChange }: { value?: Settings['mode']; onChange?: (m: Settings['mode']) => void }) => { const s = useSettings(); return <Seg<Settings['mode']> label="Light or dark" value={value ?? s.mode} onChange={onChange ?? ((mode) => setSettings({ mode }))} options={[{ v: 'dark', label: 'Dark' }, { v: 'light', label: 'Light' }, { v: 'auto', label: 'Match device' }]} />; };

/** Five complete combinations. Numbers on cards stay in the text face when the heading face is a serif or a script. */
export function Pairs({ onPick }: { onPick?: () => void }) {
  const s = useSettings(); useEffect(() => { PAIRS.forEach((x) => { void headOf(x.head).load(); void bodyOf(x.body).load(); }); }, []);
  return <div className="lk-pairs" role="radiogroup" aria-label="Font combinations">{PAIRS.map((x) => { const h = headOf(x.head); const on = s.fontHead === x.head && s.fontBody === x.body; return <button type="button" key={x.id} role="radio" aria-checked={on} className="lk-pair" onClick={() => { setSettings({ fontHead: x.head, fontBody: x.body }); onPick?.(); }}><span style={{ fontFamily: h.stack, fontWeight: h.weight, fontStretch: h.stretch, letterSpacing: h.tracking, textTransform: h.caps ? 'uppercase' : 'none', fontSize: `${2.1 * h.size}rem` }}>A good year</span><small style={{ fontFamily: bodyOf(x.body).stack }}><b>{x.name}</b>{x.note}</small></button>; })}</div>;
}
export function Look() {
  const s = useSettings(); const dark = useIsDark(); const v = cssVars(paperFor(s), dark); const c = s.custom?.accent ?? paperFor(s).glow;
  useEffect(() => { [...HEADS, ...BODIES].forEach((f, i) => setTimeout(() => void f.load(), i * 40)); }, []); // previews only: fonts are fetched on this page, not on every visit
  return <>
    <Block title="Look" aside={<ModeSeg />}><Looks />
      <div className="lk-own"><div><h3>Or pick any colour</h3><p className="quiet small">Any colour works. Cards, lines and text are worked out from it, and text is nudged until it is easy to read: {contrast(v['--card'], v['--quiet']).toFixed(1)} to 1 for the quietest text right now. 4.5 is the usual minimum.</p></div>
        <label className="lk-col"><input type="color" aria-label="Your own colour" value={c.toLowerCase()} onChange={(e) => setSettings({ theme: 'custom', custom: { stock: '', accent: e.target.value } })} />{s.theme === 'custom' ? 'Yours' : 'Pick a colour'}</label></div></Block>
    <Block title="Lettering"><Pairs />
      <div className="field"><span>Or change only the headings</span><div className="lk-heads" role="radiogroup" aria-label="Heading font">{HEADS.map((h) => <button type="button" key={h.id} role="radio" aria-checked={s.fontHead === h.id} onClick={() => setSettings({ fontHead: h.id })} style={{ fontFamily: h.stack, fontWeight: h.weight, fontStretch: h.stretch, letterSpacing: h.tracking, textTransform: h.caps ? 'uppercase' : 'none', fontSize: `${1.35 * h.size}rem` }}>{h.name}</button>)}</div></div>
      <div className="lk-grid"><Field label="Text" hint="Always a sans serif, so small print stays easy to read."><select className="input" value={bodyOf(s.fontBody).id} onChange={(e) => setSettings({ fontBody: e.target.value })}>{BODIES.map((f) => <option key={f.id} value={f.id}>{f.name}, {f.note}</option>)}</select></Field>
        <div className="field"><span>Text size</span><Seg label="Text size" value={s.scale} onChange={(scale) => setSettings({ scale })} options={[{ v: 0.92, label: 'Small' }, { v: 1, label: 'Usual' }, { v: 1.12, label: 'Large' }, { v: 1.26, label: 'Largest' }]} /></div>
        <div className="field"><span>Corners</span><Seg<Settings['corners']> label="Corners" value={s.corners} onChange={(corners) => setSettings({ corners })} options={[{ v: 'square', label: 'Square' }, { v: 'soft', label: 'Soft' }, { v: 'round', label: 'Round' }]} /></div>
        <div className="field"><span>Spacing</span><Seg<Settings['density']> label="Spacing" value={s.density} onChange={(density) => setSettings({ density })} options={[{ v: 'roomy', label: 'Roomy' }, { v: 'tight', label: 'Tight' }]} /></div>
        <div className="field"><span>Movement</span><Seg<Settings['motion']> label="Movement" value={s.motion} onChange={(motion) => setSettings({ motion })} options={[{ v: 'full', label: 'Some' }, { v: 'calm', label: 'None' }]} /></div></div></Block></>;
}
