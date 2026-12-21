import { Agenda } from '../components/Agenda';
import { Icon } from '../components/Icon';
import { ProgressBar } from '../components/ui';
import { addDays, addKey, fromKey, relativeLabel, shortDay, startOfWeek, toKey, todayKey } from '../lib/date';
import { dayStats } from '../lib/stats';
import { useStore } from '../lib/store';

export function DayView({ date, setDate }: { date: string; setDate: (k: string) => void }) {
  const { data, logs } = useStore();
  const today = todayKey();
  const s = dayStats(data, logs, date);
  const d = fromKey(date);
  const total = s.habitsDue + s.tasksTotal;
  const done = s.habitsDone + s.tasksDone;
  const week = Array.from({ length: 7 }, (_, i) => toKey(addDays(startOfWeek(d), i)));
  const rel = relativeLabel(date);

  return (
    <div className="view page day-view">
      <header className="day-hero">
        <div className="day-hero-date">
          <span className="big-num">{String(d.getDate()).padStart(2, '0')}</span>
          <div className="day-hero-text">
            <span className="big-dow">{shortDay(date)}</span>
            <span className="day-hero-month">
              {d.toLocaleString(undefined, { month: 'long' })} <span className="muted-year">{d.getFullYear()}</span>
            </span>
            {['Today', 'Yesterday', 'Tomorrow'].includes(rel) && <span className="day-tag">{rel}</span>}
          </div>
        </div>
        <div className="head-tools">
          {date !== today && <button className="btn outline sm" onClick={() => setDate(today)}>Today</button>}
          <button className="icon-btn" onClick={() => setDate(addKey(date, -1))} aria-label="Previous day"><Icon name="left" /></button>
          <button className="icon-btn" onClick={() => setDate(addKey(date, 1))} aria-label="Next day"><Icon name="right" /></button>
        </div>
      </header>

      <nav className="week-strip" aria-label="Pick a day">
        {week.map((k) => {
          const ws = dayStats(data, logs, k);
          return (
            <button key={k} className={`wday${k === date ? ' on' : ''}${k === today ? ' today' : ''}`} onClick={() => setDate(k)}>
              <span className="wday-name">{shortDay(k)}</span>
              <span className="wday-num">{fromKey(k).getDate()}</span>
              <span className="wday-bar"><span style={{ width: `${k > today || ws.score == null ? 0 : ws.score * 100}%` }} /></span>
            </button>
          );
        })}
      </nav>

      <section className="summary">
        <div className="summary-line">
          {total === 0 ? (
            <span className="muted">Nothing scheduled for this day</span>
          ) : (
            <>
              <span><b>{done}</b> of {total} completed</span>
              <span className="pct">{Math.round((s.score ?? 0) * 100)}%</span>
            </>
          )}
        </div>
        <ProgressBar value={s.score} />
        <div className="summary-stats">
          <span>Habits <b>{s.habitsDone}/{s.habitsDue}</b></span>
          <span>Tasks & events <b>{s.tasksDone}/{s.tasksTotal}</b></span>
        </div>
      </section>

      <Agenda key={date} date={date} />
    </div>
  );
}
