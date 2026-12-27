import { href, useRoute } from '@/lib/route';
import { PageHead } from '@/ui/kit';
import { Review } from './Review';
import { Wheel } from './Wheel';
import { YearGoals } from './YearGoals';
import './goals.css';

export default function Goals() {
  const review = useRoute()[1] === 'review';
  const nav = (
    <nav className="seg" aria-label="Goals pages">
      <a href={href('goals')} aria-current={review ? undefined : 'page'}>Goals and wheel</a>
      <a href={href('goals', 'review')} aria-current={review ? 'page' : undefined}>Weekly review</a>
    </nav>
  );
  return (
    <div className="page">
      {review ? <>
        <PageHead title="Weekly review" sub="Four short steps. Skip anything you do not want to answer.">{nav}</PageHead>
        <Review />
      </> : <><YearGoals nav={nav} /><Wheel /></>}
    </div>
  );
}
