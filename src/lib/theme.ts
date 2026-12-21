import { useEffect, useState } from 'react';

export type ThemePref = 'system' | 'light' | 'dark';
const KEY = 'momentum:theme';

export const getThemePref = (): ThemePref => (localStorage.getItem(KEY) as ThemePref) || 'system';
const mq = () => window.matchMedia('(prefers-color-scheme: dark)');
const resolve = (p: ThemePref) => (p === 'system' ? (mq().matches ? 'dark' : 'light') : p);

export function applyTheme(p: ThemePref) {
  localStorage.setItem(KEY, p);
  const r = resolve(p);
  document.documentElement.dataset.theme = r;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', r === 'dark' ? '#111110' : '#ecebe6');
  window.dispatchEvent(new Event('momentum-theme'));
}

/** Chart colours, stepped separately for light and dark surfaces (validated palette). */
const LIGHT = { s1: '#257de0', s2: '#f47230', grid: '#e7e7e7', axis: '#c2c2c2', text: '#666666', ref: '#666666', heat: ['#ebedf0', '#b6d5f8', '#6aabf1', '#257de0', '#1757ac'] };
const DARK = { s1: '#338ced', s2: '#e76624', grid: '#303030', axis: '#474747', text: '#9c9c9c', ref: '#9c9c9c', heat: ['#26252e', '#0e3d7e', '#1b64be', '#338ced', '#84b9f3'] };

export function useChartColors() {
  const get = () => (document.documentElement.dataset.theme === 'dark' ? DARK : LIGHT);
  const [c, setC] = useState(get);
  useEffect(() => {
    const h = () => setC(get());
    window.addEventListener('momentum-theme', h);
    const m = mq();
    m.addEventListener('change', h);
    return () => {
      window.removeEventListener('momentum-theme', h);
      m.removeEventListener('change', h);
    };
  }, []);
  return c;
}

export function watchSystemTheme() {
  mq().addEventListener('change', () => getThemePref() === 'system' && applyTheme('system'));
}
