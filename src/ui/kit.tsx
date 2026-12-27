import { CheckIcon } from '@phosphor-icons/react/dist/csr/Check';
import { MinusIcon } from '@phosphor-icons/react/dist/csr/Minus';
import { PlusIcon } from '@phosphor-icons/react/dist/csr/Plus';
import { XIcon } from '@phosphor-icons/react/dist/csr/X';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Slot } from '@/store/schema';
import { hush, useStore } from '@/store/store';

/** A card: a title in plain words, a quiet readout or link beside it, then the content. */
export function Block({ title, aside, children, className = '', id, bare }: { title: ReactNode; aside?: ReactNode; children: ReactNode; className?: string; id?: string; /** no header at all; title is only read aloud */ bare?: boolean }) {
  return <section className={`block ${className}`} id={id} aria-label={bare && typeof title === 'string' ? title : undefined}>{!bare && <header><div className="block-t"><h2>{title}</h2></div>{aside && <div className="aside">{aside}</div>}</header>}{children}</section>;
}
export function PageHead({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return <div className="page-head"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{children && <div className="row wrap no-print">{children}</div>}</div>;
}
/** The round sticker used for every "done". */
export function Sticker({ on, half, slot, label, onToggle, size = 30 }: { on: boolean; half?: boolean; slot?: Slot; label: string; onToggle: () => void; size?: number }) {
  return <button type="button" role="checkbox" aria-checked={half ? 'mixed' : on} aria-label={label} data-slot={slot} className="sticker half" style={{ width: size, height: size }} onClick={onToggle}><CheckIcon size={size * 0.52} weight="bold" aria-hidden /></button>;
}
export function Seg<T extends string | number>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { v: T; label: ReactNode; title?: string }[]; label: string }) {
  return <div className="seg" role="group" aria-label={label}>{options.map((o) => <button type="button" key={String(o.v)} title={o.title} aria-pressed={o.v === value} onClick={() => onChange(o.v)}>{o.label}</button>)}</div>;
}
export function Chip({ on, onClick, children, slot }: { on?: boolean; onClick: () => void; children: ReactNode; slot?: Slot }) {
  return <button type="button" className="chip" aria-pressed={!!on} onClick={onClick}>{slot && <i className={`dot s${slot}`} />}{children}</button>;
}
export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}
/** Number box that keeps "" as undefined and never shows NaN. */
export function Num({ value, onChange, min, max, step = 'any', ...rest }: { value: number | undefined; onChange: (v: number | undefined) => void; min?: number; max?: number; step?: number | 'any'; placeholder?: string; id?: string; 'aria-label'?: string; className?: string }) {
  return <input {...rest} className={`input num ${rest.className ?? ''}`} type="number" inputMode="decimal" min={min} max={max} step={step} value={value ?? ''} onChange={(e) => { const n = e.target.valueAsNumber; onChange(Number.isFinite(n) ? n : undefined); }} />;
}
export function Stepper({ value, onChange, step = 1, min = 0, max = Infinity, label, show }: { value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; label: string; show?: ReactNode }) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v * 100) / 100)));
  return <div className="row" role="group" aria-label={label}><button type="button" className="btn icon" aria-label={`Less: ${label}`} disabled={value <= min} onClick={() => set(value - step)}><MinusIcon weight="bold" /></button><output className="num head" style={{ minWidth: '3ch', textAlign: 'center' }}>{show ?? value}</output><button type="button" className="btn icon go" aria-label={`More: ${label}`} disabled={value >= max} onClick={() => set(value + step)}><PlusIcon weight="bold" /></button></div>;
}
export function Bar({ value, max, slot, label }: { value: number; max: number; slot?: Slot; label: string }) {
  const p = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return <div className={`bar ${slot ? `s${slot}` : ''}`} role="progressbar" aria-label={label} aria-valuenow={Math.round(p)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${p}%` }} /></div>;
}
export function Blank({ children, action }: { children: ReactNode; action?: ReactNode }) { return <div className="blank"><p>{children}</p>{action}</div>; }

/** Drawer on desktop, bottom sheet on phones. Escape, backdrop click and the cross all close it. Mount it only while open. */
export function Sheet({ title, onClose, children, foot, onSubmit }: { title: string; onClose: () => void; children: ReactNode; foot?: ReactNode; onSubmit?: () => void }) {
  const ref = useRef<HTMLDialogElement>(null); const id = useId();
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  const Body = onSubmit ? 'form' : 'div';
  return <dialog ref={ref} className="sheet" aria-labelledby={id} onCancel={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); onClose(); } }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <Body className="sheet-in" onSubmit={onSubmit ? (e) => { e.preventDefault(); onSubmit(); } : undefined}>
      <div className="sheet-head"><h2 id={id}>{title}</h2><button type="button" className="btn icon bare" aria-label="Close" onClick={onClose}><XIcon size={20} weight="bold" /></button></div>
      <div className="sheet-body">{children}</div>{foot && <div className="sheet-foot">{foot}</div>}
    </Body></dialog>;
}
export function ToastHost() {
  const t = useStore((s) => s.toast);
  // An open sheet makes the rest of the page inert, so the toast has to live inside it to stay clickable.
  const [host, setHost] = useState<Element | null>(null); useEffect(() => setHost(t ? [...document.querySelectorAll('dialog[open]')].at(-1) ?? null : null), [t]);
  const box = <div aria-live="polite" role="status">{t && <div className="toast" key={t.id}><span>{t.text}</span>{t.undo && <button type="button" onClick={() => { t.undo!(); hush(); }}>Undo</button>}</div>}</div>;
  return host?.isConnected ? createPortal(box, host) : box;
}

/** A progress ring. `size` is in px of its own box; it scales with the box it sits in. */
export function Ring({ value, size = 160, width = 14, tone = 'fill', children, label }: { value: number; size?: number; width?: number; tone?: 'fill' | 'fill-2' | 'fill-3'; children?: ReactNode; label: string }) {
  const r = (size - width) / 2; const c = 2 * Math.PI * r; const v = Math.min(1, Math.max(0, value));
  return <div className="ring" role="img" aria-label={label} style={{ width: size, height: size }}><svg viewBox={`0 0 ${size} ${size}`} aria-hidden><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth={width} /><circle className={v > 0 ? 'ring-on' : ''} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`var(--${tone})`} strokeWidth={width} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v)} opacity={v > 0 ? 1 : 0} transform={`rotate(-90 ${size / 2} ${size / 2})`} /></svg>{children && <div className="ring-in">{children}</div>}</div>;
}
