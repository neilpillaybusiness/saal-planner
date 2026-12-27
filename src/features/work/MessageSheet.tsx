import { say } from '@/store/store';
import type { Deal } from '@/store/schema';
import { Sheet } from '@/ui/kit';
import { isOpen, suggested, TEMPLATES } from './work.logic';

export function MessageSheet({ deal, quiet, onClose }: { deal: Deal; quiet: number; onClose: () => void }) {
  const best = isOpen(deal) ? suggested(deal.stage, quiet) : TEMPLATES[0];
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); say('Message copied'); onClose(); }
    catch { say('The browser would not copy. Select the text and copy it by hand.'); }
  };
  return <Sheet title={`Message ${deal.name}`} onClose={onClose}>
    <p className="quiet small">{quiet === 0 ? 'Touched today.' : `${quiet} ${quiet === 1 ? 'day' : 'days'} quiet.`} The one that fits is first.</p>
    <ul className="work-msgs">{[best, ...TEMPLATES.filter((t) => t !== best).sort((a, b) => Number(b.stage === best.stage) - Number(a.stage === best.stage))].map((t) => <li key={t.id}>
      <h3>{t.label}</h3><p>{t.text(deal.name)}</p>
      <button type="button" className={`btn ${t === best ? 'main' : ''}`} onClick={() => void copy(t.text(deal.name))}>Copy<span className="sr"> {t.label}</span></button>
    </li>)}</ul>
  </Sheet>;
}
