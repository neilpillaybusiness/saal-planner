import { add, inYear, clock, fromHHMM, hhmm, range, type ISO } from '@/lib/date';
import { setLog, useLog, useLogs, useSettings } from '@/store/store';
import { Block, Stepper } from '@/ui/kit';
import { AddMeal } from './AddMeal';
import { Columns } from './Columns';
import { MealList } from './MealList';
import { Picker } from './Picker';
import { wrap } from './sleep';
import { Templates } from './Templates';
import { vol } from './units';
import { WaterControls } from './water';

function Caffeine({ date }: { date: ISO }) {
  const s = useSettings(); const log = useLog(date, 'caffeine'); const cups = log?.cups ?? 0;
  const bed = s.targets.bed ?? 23 * 60;
  const gap = log?.last === undefined ? undefined : wrap(bed - log.last);
  const hours = gap === undefined ? 0 : Math.round(gap / 30) / 2;
  const line = !cups || gap === undefined ? 'Add the time of your last cup to see how it sits against bedtime.'
    : gap > 720 ? `Your last cup was after your usual bedtime of ${clock(bed, s.h24)}, so it may well affect that night.`
    : gap >= 480 ? `That is about ${hours} hours before your usual bedtime of ${clock(bed, s.h24)}, which leaves most people enough room.`
    : `That is about ${hours} hours before your usual bedtime of ${clock(bed, s.h24)}. Caffeine can linger, so some people sleep worse with less than 8 hours.`;
  return (
    <Block title="Caffeine">
      <div className="stack">
        <div className="row wrap">
          <Stepper label="cups of tea or coffee" value={cups} max={20} onChange={(n) => setLog(date, 'caffeine', { cups: n })} />
          <label className="body-inline small">Last cup at <input className="input body-time" type="time" value={log?.last === undefined ? '' : hhmm(log.last)} onChange={(e) => setLog(date, 'caffeine', { cups: Math.max(1, cups), last: e.target.value ? fromHHMM(e.target.value) : undefined })} /></label>
        </div>
        <p className="quiet small">{line}</p>
      </div>
    </Block>
  );
}

export function WaterFoodTab({ date }: { date: ISO }) {
  const s = useSettings(); const water = useLogs('water');
  const days = range(add(date, -13), 14).filter(inYear); const logged = days.filter((d) => water.get(d)?.ml);
  const hit = logged.filter((d) => water.get(d)!.ml >= s.targets.water).length;
  return (
    <div className="cols two body-cols">
      <div>
        <Block title="Water">
          <div className="stack">
            <WaterControls date={date} full />
            {logged.length ? <div><Columns days={days} selected={date} target={s.targets.water} value={(d) => water.get(d)?.ml ?? 0} label={`Water over 14 days: logged on ${logged.length}, target of ${vol(s.targets.water, s.units)} reached on ${hit}.`} /><p className="quiet small">Last 14 days. The dashed line is your target; reached on {hit} of {logged.length} logged days.</p></div> : <p className="quiet small">The last 14 days will appear here as you log them.</p>}
          </div>
        </Block>
        <Caffeine date={date} />
        <Templates date={date} />
      </div>
      <div>
        <Block title="Meals"><div className="stack"><AddMeal date={date} /><MealList date={date} /></div></Block>
        <Picker date={date} />
      </div>
    </div>
  );
}
