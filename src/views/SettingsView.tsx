import { useEffect, useState } from 'react';
import { cloudConfigured, readLocal, supabase, writeLocal } from '../lib/backend';
import { isNative, nativeNotificationsOn, requestNativeNotifications } from '../lib/native';
import { notificationsOn, notificationsSupported, scheduleReminders } from '../lib/reminders';
import { useStore } from '../lib/store';
import { applyTheme, getThemePref, type ThemePref } from '../lib/theme';
import type { AppData } from '../lib/types';
import { useExternal } from '../lib/external';
import { looksLikeIcalUrl } from '../lib/gcal';

function GoogleCalendarSection() {
  const g = useExternal();
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const ago = (t: number | null) => {
    if (!t) return 'never';
    const m = Math.round((Date.now() - t) / 60000);
    return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
  };

  const connect = async () => {
    if (!looksLikeIcalUrl(link)) {
      setMsg('That doesn’t look like a Google Calendar iCal address. It starts with https://calendar.google.com/calendar/ical/ and ends in .ics');
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      await g.setLink(link.trim());
      setLink('');
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel">
      <h3>Google Calendar</h3>
      {g.connected ? (
        <>
          <p>Your Google Calendar events show on <b>Today</b> and <b>Calendar</b> (read-only). They don’t count towards your daily score.</p>
          <div className="gcal-status">
            <span className="g-dot" />
            <span>{g.syncing ? 'Syncing…' : `${g.count} events · last synced ${ago(g.lastSync)}`}</span>
            <button className="btn outline sm" disabled={g.syncing} onClick={() => g.syncNow()}>Sync now</button>
            <button className="btn text sm danger" onClick={() => g.setLink(null)}>Disconnect</button>
          </div>
          {g.error && <p className="gcal-err">Last sync failed: {g.error}</p>}
          <p className="muted small">Google updates this feed on its own schedule, so new events can take from a few minutes to a few hours to appear.</p>
        </>
      ) : (
        <>
          <p className="muted">Show your Google Calendar events in Momentum. You’ll need your calendar’s private address (do this on a computer):</p>
          <ol className="gcal-steps">
            <li>Open <b>calendar.google.com</b> → ⚙ <b>Settings</b>.</li>
            <li>On the left, under <b>Settings for my calendars</b>, click your calendar.</li>
            <li>Scroll to <b>Integrate calendar</b> and copy <b>Secret address in iCal format</b>.</li>
            <li>Paste it below. Keep it private: anyone with it can see your events.</li>
          </ol>
          <div className="gcal-form">
            <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" aria-label="Google Calendar secret iCal address" />
            <button className="btn filled" disabled={busy || !link.trim()} onClick={connect}>{busy ? 'Connecting…' : 'Connect'}</button>
          </div>
          {(msg || g.error) && <p className="gcal-err">{msg || g.error}</p>}
        </>
      )}
    </section>
  );
}

type InstallEvent = Event & { prompt: () => Promise<void> };
let deferredInstall: InstallEvent | null = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstall = e as InstallEvent;
});

export function SettingsView({ email }: { email: string | null }) {
  const { data, backend, reload, showToast } = useStore();
  const [theme, setTheme] = useState<ThemePref>(getThemePref());
  const [notif, setNotif] = useState(notificationsOn());
  const [canInstall, setCanInstall] = useState(!!deferredInstall);
  const [busy, setBusy] = useState(false);
  const local = readLocal();
  const hasLocal = backend.kind === 'cloud' && (local.habits.length > 0 || local.tasks.length > 0);

  useEffect(() => {
    if (isNative) nativeNotificationsOn().then(setNotif);
  }, []);

  useEffect(() => {
    const h = () => setCanInstall(true);
    window.addEventListener('beforeinstallprompt', h);
    return () => window.removeEventListener('beforeinstallprompt', h);
  }, []);

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `momentum-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };

  const importData = async (d: AppData) => {
    setBusy(true);
    try {
      for (const h of d.habits) await backend.saveHabit(h);
      for (const l of d.logs) await backend.setLog(l.habitId, l.date, true);
      for (const t of d.tasks) await backend.saveTask(t);
      await reload();
      showToast(`Imported ${d.habits.length} habits, ${d.tasks.length} tasks/events`);
      return true;
    } catch (e) {
      showToast(`Import failed: ${(e as Error).message}`);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const importJson = (file: File) => {
    file.text().then((txt) => {
      try {
        const d = JSON.parse(txt) as AppData;
        if (!Array.isArray(d.habits) || !Array.isArray(d.tasks) || !Array.isArray(d.logs)) throw new Error('Not a Momentum backup');
        importData(d);
      } catch (e) {
        showToast((e as Error).message);
      }
    });
  };

  return (
    <div className="view page settings">
      <div className="page-head"><h1>Settings</h1></div>

      <section className="panel">
        <h3>Sync</h3>
        {backend.kind === 'cloud' ? (
          <>
            <p>Synced to your account <b>{email}</b>. Changes show up instantly on your phone and laptop.</p>
            {hasLocal && (
              <div className="callout">
                This device also has data saved from before you signed in ({local.habits.length} habits, {local.tasks.length} tasks).
                <div className="row-actions">
                  <button
                    className="btn filled sm"
                    disabled={busy}
                    onClick={async () => {
                      if (await importData(local)) writeLocal({ habits: [], logs: [], tasks: [] });
                    }}
                  >
                    Move it to my account
                  </button>
                </div>
              </div>
            )}
            <button className="btn outline" onClick={() => supabase?.auth.signOut()}>Sign out</button>
          </>
        ) : (
          <>
            <p>Your data is saved <b>on this device only</b>.</p>
            {!cloudConfigured && (
              <p className="muted small">To sync between your phone and laptop, connect a free Supabase database — see the README's "Turn on sync" steps.</p>
            )}
            {cloudConfigured && <p className="muted small">Sign in from the start screen to sync.</p>}
          </>
        )}
      </section>

      <GoogleCalendarSection />

      <section className="panel">
        <h3>Appearance</h3>
        <div className="seg">
          {(['system', 'light', 'dark'] as ThemePref[]).map((t) => (
            <button key={t} className={theme === t ? 'on' : ''} onClick={() => { setTheme(t); applyTheme(t); }}>
              {t === 'system' ? 'System' : t === 'light' ? 'Light' : 'Dark'}
            </button>
          ))}
        </div>
      </section>

      <section className="panel">
        <h3>Reminders</h3>
        {!isNative && !notificationsSupported() ? (
          <p className="muted">This browser doesn't support notifications. Install the app to get reminders.</p>
        ) : notif ? (
          <p>Reminders are on. {isNative ? "You'll get a notification before timed tasks and events, even when the app is closed." : "You'll get a notification before timed tasks and events while the app is open or running in the background."}</p>
        ) : (
          <>
            <p className="muted">Get a notification before events and timed tasks.</p>
            <button
              className="btn filled"
              onClick={async () => {
                const granted = isNative ? await requestNativeNotifications() : (await Notification.requestPermission()) === 'granted';
                setNotif(granted);
                if (granted) scheduleReminders(data.tasks);
                else showToast('Notifications were blocked. Allow them in your browser settings.');
              }}
            >
              Turn on reminders
            </button>
          </>
        )}
      </section>

      {!isNative && <section className="panel">
        <h3>Install on your phone & laptop</h3>
        {canInstall ? (
          <button className="btn filled" onClick={() => deferredInstall?.prompt()}>Install Momentum</button>
        ) : (
          <p className="muted small">
            <b>Android (Chrome):</b> ⋮ menu → <i>Add to Home screen</i> → Install.<br />
            <b>Laptop (Chrome/Edge):</b> the install icon at the right of the address bar.
            <br />Long-press the app icon on Android for quick shortcuts: <i>Add task, Today, Calendar, Progress</i>.
          </p>
        )}
      </section>}

      <section className="panel">
        <h3>Backup</h3>
        <div className="row-actions">
          <button className="btn outline" onClick={exportJson}>Export backup</button>
          <label className="btn outline">
            Import backup
            <input type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} />
          </label>
        </div>
      </section>
      <p className="muted small center">Momentum · {backend.kind === 'cloud' ? 'Cloud sync' : 'Local mode'}</p>
    </div>
  );
}

