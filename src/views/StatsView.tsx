import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Area, AreaChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from 'recharts';
import { addDays, addKey, dayMonth, fromKey, rangeKeys, shortDay, startOfWeek, toKey, todayKey, WEEKDAY_LABELS } from '../lib/date';
import { bestStreak, currentStreak, dayStats, habitRate, type DayStats } from '../lib/stats';
import { useStore } from '../lib/store';
import { useChartColors } from '../lib/theme';

type Range = 7 | 30 | 90;
const RANGES: [Range, string][] = [[7, 'Week'], [30, 'Month'], [90, '3 Months']];
const pctNum = (v: number | null) => (v == null ? null : Math.round(v * 100));
const sumRate = (done: number, total: number) => (total ? done / total : null);

function ChartTip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number | null; color: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tip">
      <div className="chart-tip-title">{label}</div>
      {payload.map((p) => (
        <div key={p.name} className="chart-tip-row">
          <i style={{ background: p.color }} />
          <span>{p.name}</span>
          <b>{p.value == null ? '–' : `${p.value}%`}</b>
        </div>
      ))}
    </div>
  );
}

export function StatsView() {
  const { data, logs } = useStore();
  const c = useChartColors();
  const [range, setRange] = useState<Range>(7);
  const [table, setTable] = useState(false);
  const today = todayKey();
  // Totals use finished days only (up to yesterday): today's unticked items aren't misses yet.
  const end = addKey(today, -1);
  const from = addKey(end, -(range - 1));
  const chartFrom = addKey(today, -(range - 1));

  const chartDays: DayStats[] = useMemo(() => rangeKeys(chartFrom, today).map((k) => dayStats(data, logs, k)), [data, logs, chartFrom, today]);
  const days: DayStats[] = useMemo(() => rangeKeys(from, end).map((k) => dayStats(data, logs, k)), [data, logs, from, end]);

  const totals = days.reduce(
    (a, d) => ({ hd: a.hd + d.habitsDone, hn: a.hn + d.habitsDue, td: a.td + d.tasksDone, tn: a.tn + d.tasksTotal, perfect: a.perfect + (d.score === 1 ? 1 : 0) }),
    { hd: 0, hn: 0, td: 0, tn: 0, perfect: 0 },
  );
  const overall = sumRate(totals.hd + totals.td, totals.hn + totals.tn);

  // Previous period for the delta
  const prev = rangeKeys(addKey(from, -range), addKey(from, -1)).map((k) => dayStats(data, logs, k));
  const prevDone = prev.reduce((a, d) => a + d.habitsDone + d.tasksDone, 0);
  const prevTotal = prev.reduce((a, d) => a + d.habitsDue + d.tasksTotal, 0);
  const prevRate = sumRate(prevDone, prevTotal);
  const delta = overall != null && prevRate != null ? Math.round((overall - prevRate) * 100) : null;

  const habits = data.habits.filter((h) => !h.archived);
  const bestActive = habits.reduce((m, h) => Math.max(m, currentStreak(h, logs)), 0);
  const longestEver = habits.reduce((m, h) => Math.max(m, bestStreak(h, logs)), 0);

  // Daily score series
  const daily = chartDays.map((d) => ({ label: range === 7 ? shortDay(d.date) : dayMonth(d.date), date: d.date, Score: d.date === today && d.habitsDone + d.tasksDone === 0 ? null : pctNum(d.score) }));

  // Habits vs tasks: per day for a week, per week otherwise
  const split = useMemo(() => {
    if (range === 7) return chartDays.map((d) => ({ label: shortDay(d.date), Habits: pctNum(d.habitRate), 'Tasks': pctNum(d.taskRate) }));
    const buckets = new Map<string, DayStats[]>();
    for (const d of chartDays) {
      const wk = toKey(startOfWeek(fromKey(d.date)));
      buckets.set(wk, [...(buckets.get(wk) ?? []), d]);
    }
    return [...buckets.entries()].map(([wk, ds]) => ({
      label: `Wk of ${dayMonth(wk < chartFrom ? chartFrom : wk)}`,
      Habits: pctNum(sumRate(ds.reduce((a, d) => a + d.habitsDone, 0), ds.reduce((a, d) => a + d.habitsDue, 0))),
      'Tasks': pctNum(sumRate(ds.reduce((a, d) => a + d.tasksDone, 0), ds.reduce((a, d) => a + d.tasksTotal, 0))),
    }));
  }, [chartDays, range, chartFrom]);

  // Per-habit consistency
  const perHabit = habits
    .map((h) => ({ h, rate: habitRate(h, logs, from, end), streak: currentStreak(h, logs) }))
    .filter((x) => x.rate != null)
    .sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0));

  // Weekday pattern (always last 12 weeks for a stable picture)
  const weekdayData = useMemo(() => {
    const ks = rangeKeys(addKey(today, -84), addKey(today, -1));
    const acc = Array.from({ length: 7 }, () => ({ done: 0, due: 0 }));
    for (const k of ks) {
      const s = dayStats(data, logs, k);
      const w = fromKey(k).getDay();
      acc[w].done += s.habitsDone + s.tasksDone;
      acc[w].due += s.habitsDue + s.tasksTotal;
    }
    return [1, 2, 3, 4, 5, 6, 0].map((w) => ({ label: WEEKDAY_LABELS[w], Completion: pctNum(sumRate(acc[w].done, acc[w].due)) }));
  }, [data, logs, today]);
  const bestDay = weekdayData.reduce((b, d) => ((d.Completion ?? -1) > (b.Completion ?? -1) ? d : b), weekdayData[0]);

  // Heatmap: last 26 weeks, Monday-first columns
  const heat = useMemo(() => {
    const start = startOfWeek(addDays(fromKey(today), -7 * 25));
    return Array.from({ length: 26 }, (_, w) =>
      Array.from({ length: 7 }, (_, d) => {
        const k = toKey(addDays(start, w * 7 + d));
        return k > today ? null : dayStats(data, logs, k);
      }),
    );
  }, [data, logs, today]);
  const heatLevel = (s: DayStats | null) => (s == null || s.score == null ? 0 : s.score === 0 ? 0 : s.score < 0.34 ? 1 : s.score < 0.67 ? 2 : s.score < 1 ? 3 : 4);

  if (!data.habits.length && !data.tasks.length) {
    return (
      <div className="view page">
        <div className="page-head"><h1>Insights</h1></div>
        <div className="panel empty-panel">
          <p><b>No data yet</b></p>
          <p className="muted">Add habits and tasks and mark them complete. Your daily, weekly and monthly progress will appear here.</p>
        </div>
      </div>
    );
  }

  const axis = { stroke: c.axis, tick: { fill: c.text, fontSize: 12 }, tickLine: false };
  const yAxis = <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tickFormatter={(v) => `${v}%`} width={40} axisLine={false} tick={{ fill: c.text, fontSize: 12 }} tickLine={false} />;
  const grid = <CartesianGrid vertical={false} stroke={c.grid} />;
  const tip = <Tooltip content={<ChartTip />} cursor={{ fill: c.grid, fillOpacity: 0.35 }} />;
  const avgScore = overall == null ? null : Math.round(overall * 100);

  return (
    <div className="view page">
      <div className="page-head">
        <h1>Insights</h1>
        <div className="seg" role="tablist">
          {RANGES.map(([r, l]) => (
            <button key={r} className={range === r ? 'on' : ''} onClick={() => setRange(r)} role="tab" aria-selected={range === r}>
              {l}
            </button>
          ))}
        </div>
      </div>

      <p className="muted small range-note">Totals cover the last {range} finished days — today is still in progress.</p>
      <div className="tiles">
        <div className="tile hero-tile panel">
          <span className="tile-label">Overall completion</span>
          <span className="tile-hero">{avgScore == null ? '–' : `${avgScore}%`}</span>
          {delta != null && (
            <span className={`delta ${delta >= 0 ? 'up' : 'down'}`}>
              {delta >= 0 ? '▲' : '▼'} {Math.abs(delta)} pts vs previous {range === 7 ? 'week' : range === 30 ? 'month' : '3 months'}
            </span>
          )}
        </div>
        <div className="tile panel">
          <span className="tile-label">Habits completed</span>
          <span className="tile-value">{totals.hd}<small>/{totals.hn}</small></span>
        </div>
        <div className="tile panel">
          <span className="tile-label">Tasks completed</span>
          <span className="tile-value">{totals.td}<small>/{totals.tn}</small></span>
        </div>
        <div className="tile panel">
          <span className="tile-label">Perfect days</span>
          <span className="tile-value">{totals.perfect}<small> days</small></span>
        </div>
        <div className="tile panel">
          <span className="tile-label">Best active streak</span>
          <span className="tile-value">{bestActive}<small> days</small></span>
          <span className="tile-sub muted">Longest ever: {longestEver}</span>
        </div>
      </div>

      <section className="panel chart-card">
        <div className="card-head">
          <div>
            <h3>Daily progress</h3>
            <p className="muted small">Share of habits and tasks completed each day</p>
          </div>
          <button className="btn ghost sm" onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show table'}</button>
        </div>
        {table ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Date</th><th>Habits</th><th>Tasks</th><th>Score</th></tr></thead>
              <tbody>
                {[...chartDays].reverse().map((d) => (
                  <tr key={d.date}><td>{dayMonth(d.date)} {shortDay(d.date)}</td><td>{d.habitsDone}/{d.habitsDue}</td><td>{d.tasksDone}/{d.tasksTotal}</td><td>{d.score == null ? '–' : `${Math.round(d.score * 100)}%`}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={220}>
            {range === 7 ? (
              <BarChart data={daily} margin={{ top: 16, right: 8, left: 0, bottom: 0 }}>
                {grid}
                <XAxis dataKey="label" {...axis} />
                {yAxis}
                {tip}
                <Bar dataKey="Score" name="Completion" fill={c.s1} radius={[4, 4, 0, 0]} maxBarSize={24} label={{ position: 'top', fill: c.text, fontSize: 11, formatter: (v: unknown) => (v == null ? '' : `${v}%`) }} />
              </BarChart>
            ) : (
              <AreaChart data={daily} margin={{ top: 16, right: 8, left: 0, bottom: 0 }}>
                {grid}
                <XAxis dataKey="label" {...axis} interval="preserveStartEnd" minTickGap={24} />
                {yAxis}
                <Tooltip content={<ChartTip />} cursor={{ stroke: c.axis, strokeWidth: 1 }} />
                {avgScore != null && <ReferenceLine y={avgScore} stroke={c.ref} strokeDasharray="6 4" strokeWidth={1.5} label={{ value: `Avg ${avgScore}%`, position: 'insideTopRight', fill: c.text, fontSize: 11 }} />}
                <Area type="monotone" dataKey="Score" name="Completion" stroke={c.s1} strokeWidth={2} fill={c.s1} fillOpacity={0.1} connectNulls dot={false} activeDot={{ r: 5, stroke: 'var(--surface)', strokeWidth: 2 }} />
              </AreaChart>
            )}
          </ResponsiveContainer>
        )}
      </section>

      <div className="chart-row">
        <section className="panel chart-card">
          <div className="card-head">
            <div>
              <h3>Habits vs tasks</h3>
              <p className="muted small">{range === 7 ? 'Completion each day' : 'Completion each week'}</p>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={split} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2}>
              {grid}
              <XAxis dataKey="label" {...axis} interval="preserveStartEnd" tickFormatter={(v: string) => v.replace('Wk of ', '')} />
              {yAxis}
              {tip}
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: c.text }} />
              <Bar dataKey="Habits" fill={c.s1} radius={[4, 4, 0, 0]} maxBarSize={18} />
              <Bar dataKey="Tasks" fill={c.s2} radius={[4, 4, 0, 0]} maxBarSize={18} />
            </BarChart>
          </ResponsiveContainer>
        </section>

        <section className="panel chart-card">
          <div className="card-head">
            <div>
              <h3>Best day of the week</h3>
              <p className="muted small">
                Last 12 weeks{bestDay?.Completion != null ? ` · you're strongest on ${bestDay.label}` : ''}
              </p>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={weekdayData} margin={{ top: 16, right: 8, left: 0, bottom: 0 }}>
              {grid}
              <XAxis dataKey="label" {...axis} />
              {yAxis}
              {tip}
              <Bar dataKey="Completion" fill={c.s1} radius={[4, 4, 0, 0]} maxBarSize={24} />
            </BarChart>
          </ResponsiveContainer>
        </section>
      </div>

      <section className="panel">
        <div className="card-head">
          <div>
            <h3>Habit consistency</h3>
            <p className="muted small">Share of scheduled days each habit was done</p>
          </div>
        </div>
        {perHabit.length === 0 ? (
          <p className="muted small pad">No habits scheduled in this period.</p>
        ) : (
          <ul className="hbars">
            {perHabit.map(({ h, rate, streak }) => (
              <li key={h.id} title={`${h.name}: ${Math.round((rate ?? 0) * 100)}% · ${streak}-day streak`}>
                <span className="hbar-label"><i className="swatch-dot" style={{ background: h.color }} />{h.name}</span>
                <span className="hbar-track"><span className="hbar-fill" style={{ width: `${Math.max(2, (rate ?? 0) * 100)}%` }} /></span>
                <span className="hbar-val">{Math.round((rate ?? 0) * 100)}%</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <div className="card-head">
          <div>
            <h3>Last 6 months</h3>
            <p className="muted small">Each square is a day — stronger colour means more got done</p>
          </div>
        </div>
        <div className="heatmap" role="img" aria-label="Daily completion over the last 6 months">
          {['Mon', '', 'Wed', '', 'Fri', '', 'Sun'].map((l, i) => (
            <span key={`l${i}`} className="heat-day muted">{l}</span>
          ))}
          {heat.flatMap((col, w) =>
            col.map((s, d) => (
              <span
                key={`${w}-${d}`}
                className={`heat-cell${s == null ? ' none' : ''}`}
                style={s ? { background: c.heat[heatLevel(s)] } : undefined}
                title={s ? `${dayMonth(s.date)}: ${s.score == null ? 'nothing planned' : `${Math.round(s.score * 100)}% (${s.habitsDone + s.tasksDone}/${s.habitsDue + s.tasksTotal})`}` : ''}
              />
            )),
          )}
        </div>
        <div className="heat-legend muted small">
          Less {c.heat.map((h) => <span key={h} className="heat-cell" style={{ background: h }} />)} More
        </div>
      </section>
    </div>
  );
}
