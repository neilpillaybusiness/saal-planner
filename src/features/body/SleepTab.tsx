import { add, inYear, clock, day3, dom, dow, duration, range, type ISO } from '@/lib/date';
import { useLogs, useSettings } from '@/store/store';
import { Blank, Block } from '@/ui/kit';
import { AXIS_SPAN, avgSleep, debt, fromAxis, meanTime, span, timeSpread } from './sleep';
import { SleepEditor } from './SleepEditor';

const pct = (o: number) => `${(o / AXIS_SPAN) * 100}%`;
/** Every three hours from 6pm to noon. */
const Hours = ({ h24 }: { h24: boolean }) => <div className="body-hours" aria-hidden>{[0, 3, 6, 9, 12, 15, 18].map((h) => <span key={h} style={{ left: pct(h * 60) }}>{clock(fromAxis(h * 60), h24)}</span>)}</div>;

export function SleepTab({ date }: { date: ISO }) {
  const s = useSettings(); const log = useLogs('sleep');
  const days = range(add(date, -13), 14).filter(inYear).reverse(); const nights = days.map((d) => log.get(d)).filter((n) => !!n);
  const beds = nights.map((n) => n.bed); const spread = timeSpread(beds);
  const week = debt(days.slice(0, 7).map((d) => log.get(d)), s.targets.sleep);
  const bed = s.targets.bed; const wake = s.targets.wake;
  const marks = [bed, wake].filter((t): t is number => t !== undefined).map((t) => span(t, t + 60)[0]);
  return (
    <div className="cols wide body-cols">
      <div>
        <Block title="The night before"><SleepEditor date={date} /></Block>
        <Block title="Last 14 nights">
          {!nights.length ? <Blank>Log a few nights and they stack here, so you can see how regular your times are.</Blank> : (
            <div>
              <ul className="body-nights">{days.map((d) => {
                const n = log.get(d); const [a, b] = n ? span(n.bed, n.wake) : [0, 0];
                return <li key={d} className={`body-nightrow ${d === date ? 'sel' : ''}`}><span>{day3(dow(d))} {dom(d)}</span>
                  <span className="lane" aria-hidden>{n && <b style={{ left: pct(a), width: pct(b - a) }} />}{marks.map((m, i) => <i key={i} style={{ left: pct(m) }} />)}</span>
                  <span className="num">{n ? duration((n.wake - n.bed + 1440) % 1440) : <span className="quiet">none</span>}<span className="sr">{n ? `, ${clock(n.bed, s.h24)} to ${clock(n.wake, s.h24)}` : ''}</span></span></li>;
              })}</ul>
              <div className="body-axis"><span /><Hours h24={s.h24} /><span /></div>
              <p className="quiet small">{marks.length ? `Dashed lines are your target times${bed !== undefined ? `, bed ${clock(bed, s.h24)}` : ''}${wake !== undefined ? `, up ${clock(wake, s.h24)}` : ''}.` : 'Set a target bed and wake time in Settings to see them as dashed lines.'}</p>
            </div>
          )}
        </Block>
      </div>
      <Block title="In numbers">
        {!nights.length ? <Blank>Your average and how much bedtime varies show after the first nights are logged.</Blank> : (
          <div className="stack">
            <div><p><span className="head num body-big">{duration(Math.round(avgSleep(nights)))}</span></p><p>average sleep</p><p className="quiet small">Total time from bed to up, divided by {nights.length} logged {nights.length === 1 ? 'night' : 'nights'} of the last 14.</p></div>
            <div>{nights.length > 1 ? <><p><span className="head num body-big">{spread}</span> <span className="fig quiet">min</span></p><p>how much bedtime varies, around {clock(meanTime(beds), s.h24)}</p><p className="quiet small">Standard deviation of bedtimes, each measured the short way round the clock, so 11:50pm and 12:10am are 20 minutes apart. Smaller means more regular.</p></> : <p className="quiet small">One more night shows how much your bedtime varies.</p>}</div>
            {week.logged > 0 && <p className="small">Last 7 days: {Math.abs(Math.round(week.mins)) < 15 ? 'on your target' : `${duration(Math.abs(week.mins))} ${week.mins > 0 ? 'under' : 'over'} your target`} of {s.targets.sleep} hours a night, added up over {week.logged} logged {week.logged === 1 ? 'night' : 'nights'}.</p>}
          </div>
        )}
      </Block>
    </div>
  );
}
