import { PageHead } from '@/ui/kit';
import { href, useRoute } from '@/lib/route';
import { Bills } from './Bills';
import { Debts } from './Debts';
import { Month } from './Month';
import { Pots } from './Pots';
import './money.css';

const TABS = [{ id: 'month', name: 'Month', Page: Month }, { id: 'bills', name: 'Bills', Page: Bills }, { id: 'pots', name: 'Pots', Page: Pots }, { id: 'debts', name: 'Debts', Page: Debts }];

export default function Money() {
  const route = useRoute();
  const tab = TABS.find((t) => t.id === route[1]) ?? TABS[0];
  return <div className="page">
    <PageHead title="Money">
      <nav className="seg" aria-label="Money sections">{TABS.map((t) => <a key={t.id} href={href('money', t.id)} aria-current={t === tab ? 'page' : undefined}>{t.name}</a>)}</nav>
    </PageHead>
    <tab.Page />
    <p className="quiet tiny money-note">These are sums from what you type in, not financial advice.</p>
  </div>;
}
