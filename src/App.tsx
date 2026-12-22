import { useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { HabitForm } from './components/HabitForm';
import { Icon } from './components/Icon';
import { TaskForm } from './components/TaskForm';
import { cloudBackend, cloudConfigured, cloudInfo, localBackend, readCloudCache, supabase } from './lib/backend';
import { onNativeEvents, pushWidgetSnapshot, takeWidgetOps } from './lib/native';
import { todayKey } from './lib/date';
import { scheduleReminders } from './lib/reminders';
import { ExternalProvider } from './lib/external';
import { StoreProvider, useStore } from './lib/store';
import type { ItemKind } from './lib/types';
import { AuthView } from './views/AuthView';
import { DayView } from './views/DayView';
import { HabitsView } from './views/HabitsView';
import { CalendarView } from './views/CalendarView';
import { SettingsView } from './views/SettingsView';
import { StatsView } from './views/StatsView';

export type View = 'day' | 'month' | 'habits' | 'stats' | 'settings';
const NAV: [View, string, string][] = [
  ['day', 'Today', 'day'],
  ['month', 'Calendar', 'month'],
  ['habits', 'Habits', 'habits'],
  ['stats', 'Insights', 'insights'],
  ['settings', 'Settings', 'settings'],
];
const LOCAL_MODE_KEY = 'momentum:local-mode';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!cloudConfigured);
  const [localMode, setLocalMode] = useState(() => localStorage.getItem(LOCAL_MODE_KEY) === '1');

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'SIGNED_OUT') localStorage.removeItem('momentum:cloud-cache:v1');
      if (event === 'SIGNED_IN') {
        localStorage.removeItem(LOCAL_MODE_KEY);
        setLocalMode(false);
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id ?? null;
  const backend = useMemo(() => (userId && supabase ? cloudBackend(supabase) : localBackend()), [userId]);

  if (!authReady) return <div className="splash"><img src="/icon.svg" alt="" width={56} height={56} /></div>;
  if (cloudConfigured && !session && !localMode)
    return (
      <AuthView
        onSkip={() => {
          localStorage.setItem(LOCAL_MODE_KEY, '1');
          setLocalMode(true);
        }}
      />
    );

  return (
    <StoreProvider key={userId ?? 'local'} backend={backend} initial={userId ? readCloudCache() : null}>
      <ExternalProvider userKey={userId ?? 'local'}>
        <Shell email={session?.user.email ?? null} />
      </ExternalProvider>
    </StoreProvider>
  );
}

type Creating = { kind: ItemKind | 'habit' } | null;

function Shell({ email }: { email: string | null }) {
  const params = new URLSearchParams(window.location.search);
  const legacy: Record<string, View> = { today: 'day', calendar: 'month', day: 'day', month: 'month' };
  const initialView = (legacy[params.get('view') ?? ''] ?? params.get('view')) as View | null;
  const [view, setView] = useState<View>(initialView && NAV.some(([v]) => v === initialView) ? initialView : 'day');
  const [date, setDate] = useState(todayKey());
  const [creating, setCreating] = useState<Creating>(params.get('add') === 'task' ? { kind: 'task' } : null);
  const [menu, setMenu] = useState(false);
  const { data, toast, loading, backend, reload } = useStore();
  const dataRef = useRef(data);
  dataRef.current = data;
  const [, setToday] = useState(todayKey());
  const menuRef = useRef<HTMLDivElement>(null);

  // Keep "today" correct across midnight.
  useEffect(() => {
    const t = setInterval(() => {
      const k = todayKey();
      setToday((prev) => {
        if (prev !== k) setDate((d) => (d === prev ? k : d));
        return k;
      });
    }, 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => scheduleReminders(data.tasks), [data.tasks]);

  // Android app: keep the home-screen widget up to date.
  useEffect(() => {
    if (!loading) pushWidgetSnapshot(data, backend.kind, cloudInfo);
  }, [data, loading, backend]);

  // Android app: apply ticks made on the widget, and handle its + button.
  useEffect(() => {
    const applyWidgetOps = async () => {
      const ops = await takeWidgetOps();
      for (const op of ops) {
        try {
          if (op.type === 'habit' && op.date) await backend.setLog(op.id, op.date, op.done);
          else {
            const t = dataRef.current.tasks.find((x) => x.id === op.id);
            if (t) await backend.saveTask({ ...t, done: op.done });
          }
        } catch {
          /* will retry on next resume */
        }
      }
      await reload();
    };
    applyWidgetOps();
    return onNativeEvents({
      resume: applyWidgetOps,
      url: (u) => {
        setView('day');
        setDate(todayKey());
        if (u.includes('new')) setCreating({ kind: 'task' });
      },
    });
  }, [backend, reload]);
  useEffect(() => {
    if (params.toString()) window.history.replaceState(null, '', window.location.pathname);
  }, []); // eslint-disable-line
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => !menuRef.current?.contains(e.target as Node) && setMenu(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menu]);

  const go = (v: View) => {
    setView(v);
    window.scrollTo({ top: 0 });
  };
  const createMenu = (
    <div className="menu" role="menu">
      <button role="menuitem" onClick={() => { setCreating({ kind: 'task' }); setMenu(false); }}><Icon name="check" /> Task</button>
      <button role="menuitem" onClick={() => { setCreating({ kind: 'event' }); setMenu(false); }}><Icon name="clock" /> Event</button>
      <button role="menuitem" onClick={() => { setCreating({ kind: 'habit' }); setMenu(false); }}><Icon name="habits" /> Habit</button>
    </div>
  );

  return (
    <div className="app">
      <aside className="rail">
        <div className="rail-logo"><img src="/icon.svg" alt="Momentum" width={36} height={36} /></div>
        <div className="create-wrap" ref={menuRef}>
          <button className="rail-new" onClick={() => setMenu(!menu)} aria-haspopup="menu" aria-expanded={menu} aria-label="New" title="New">
            <Icon name="plus" size={20} />
          </button>
          {menu && createMenu}
        </div>
        <nav className="rail-nav">
          {NAV.filter(([v]) => v !== 'settings').map(([v, label, icon]) => (
            <button key={v} className={`rail-item${view === v ? ' on' : ''}`} onClick={() => go(v)} title={label} aria-label={label}>
              <Icon name={icon} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="rail-end">
          <button className={`rail-item${view === 'settings' ? ' on' : ''}`} onClick={() => go('settings')} title="Settings" aria-label="Settings">
            <Icon name="settings" />
            <span>Settings</span>
          </button>
          {email && <span className="avatar" title={email}>{email[0].toUpperCase()}</span>}
        </div>
      </aside>

      <main className={`main${view === 'month' ? ' wide' : ''}`}>
        {loading && !data.habits.length && !data.tasks.length ? (
          <div className="loading">Loading…</div>
        ) : view === 'day' ? (
          <DayView key="day" date={date} setDate={setDate} />
        ) : view === 'month' ? (
          <CalendarView date={date} setDate={setDate} />
        ) : view === 'habits' ? (
          <HabitsView />
        ) : view === 'stats' ? (
          <StatsView />
        ) : (
          <SettingsView email={email} />
        )}
      </main>

      <div className="fab-wrap">
        {menu && <div className="fab-menu">{createMenu}</div>}
        <button className="fab" onClick={() => setMenu(!menu)} aria-label="Create"><Icon name="plus" size={26} /></button>
      </div>

      <nav className="bottombar">
        {NAV.map(([v, label, icon]) => (
          <button key={v} className={`tab${view === v ? ' on' : ''}`} onClick={() => go(v)}>
            <span className="tab-icon"><Icon name={icon} size={22} /></span>
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {creating?.kind === 'habit' && <HabitForm onClose={() => setCreating(null)} />}
      {creating && creating.kind !== 'habit' && <TaskForm date={date} kind={creating.kind} onClose={() => setCreating(null)} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
