import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { applyTheme, getThemePref, watchSystemTheme } from './lib/theme';
import '@fontsource-variable/inter';
import './styles.css';

applyTheme(getThemePref());
watchSystemTheme();
registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
