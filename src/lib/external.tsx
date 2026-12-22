import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { fetchGcal, loadIcalUrl, readGcalCache, saveIcalUrl, type ExternalEvent, type GcalCache } from './gcal';

type External = {
  /** Google events grouped by yyyy-mm-dd */
  byDate: Map<string, ExternalEvent[]>;
  connected: boolean;
  url: string | null;
  syncing: boolean;
  error: string | null;
  lastSync: number | null;
  count: number;
  syncNow: () => Promise<void>;
  setLink: (url: string | null) => Promise<void>;
};

const Ctx = createContext<External | null>(null);
const REFRESH_MS = 15 * 60 * 1000;

export function ExternalProvider({ userKey, children }: { userKey: string; children: ReactNode }) {
  const [url, setUrl] = useState<string | null>(null);
  const [cache, setCache] = useState<GcalCache | null>(() => readGcalCache());
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const urlRef = useRef<string | null>(null);
  urlRef.current = url;

  const run = useCallback(async (u: string | null) => {
    if (!u) return;
    setSyncing(true);
    try {
      setCache(await fetchGcal(u));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSyncing(false);
    }
  }, []);

  // Load the saved link, then refresh if the copy we have is old.
  useEffect(() => {
    let alive = true;
    loadIcalUrl().then((u) => {
      if (!alive) return;
      setUrl(u);
      const c = readGcalCache();
      if (u && (!c || Date.now() - c.fetchedAt > 5 * 60 * 1000)) run(u);
    });
    return () => {
      alive = false;
    };
  }, [userKey, run]);

  // Keep it fresh: every 15 minutes, and when the app comes back to the front.
  useEffect(() => {
    const tick = () => {
      const c = readGcalCache();
      if (urlRef.current && (!c || Date.now() - c.fetchedAt > REFRESH_MS)) run(urlRef.current);
    };
    const t = setInterval(tick, 60 * 1000);
    const onVis = () => document.visibilityState === 'visible' && tick();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [run]);

  const events = url ? (cache?.events ?? []) : [];
  const byDate = useMemo(() => {
    const m = new Map<string, ExternalEvent[]>();
    for (const e of events) m.set(e.date, [...(m.get(e.date) ?? []), e]);
    return m;
  }, [events]);

  const value: External = {
    byDate,
    connected: !!url,
    url,
    syncing,
    error,
    lastSync: url ? (cache?.fetchedAt ?? null) : null,
    count: events.length,
    syncNow: () => run(urlRef.current),
    setLink: async (u) => {
      await saveIcalUrl(u);
      setUrl(u);
      setError(null);
      if (u) await run(u);
      else setCache(null);
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useExternal() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useExternal outside ExternalProvider');
  return c;
}
