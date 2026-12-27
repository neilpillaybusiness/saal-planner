import { href, useRoute } from '@/lib/route';
import { PageHead } from '@/ui/kit';
import { ClientsTab } from './ClientsTab';
import { ContentTab } from './ContentTab';
import { NumbersTab } from './NumbersTab';
import './work.css';

const TABS = [{ id: 'content', name: 'Content', Page: ContentTab }, { id: 'clients', name: 'Clients', Page: ClientsTab }, { id: 'numbers', name: 'Numbers', Page: NumbersTab }];

export default function Work() {
  const route = useRoute();
  const tab = TABS.find((t) => t.id === route[1]) ?? TABS[0];
  return <div className="page">
    <PageHead title="Work">
      <nav className="seg" aria-label="Work sections">{TABS.map((t) => <a key={t.id} href={href('work', t.id)} aria-current={t === tab ? 'page' : undefined}>{t.name}</a>)}</nav>
    </PageHead>
    <tab.Page />
  </div>;
}
