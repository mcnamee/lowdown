import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './fonts/fonts.css';
import { saveForOffline, switchToWaitingUpdate } from './pwa/offline.ts';
import { App } from './ui/App.tsx';
import './ui/styles.css';
import './ui/licks.css';
import { keepUpright } from './ui/upright.ts';

keepUpright();

/** Numbers would jump if the fonts landed after the first drawing. Never wait long for them. */
const fonts = Promise.race([
  Promise.all([document.fonts.load('700 40px DynaPuff'), document.fonts.load('600 18px Outfit')]),
  new Promise((resolve) => setTimeout(resolve, 2000)),
]);

if (import.meta.env.PROD) await switchToWaitingUpdate().catch(() => {});
await fonts.catch(() => {});
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
if (import.meta.env.PROD) void saveForOffline();
