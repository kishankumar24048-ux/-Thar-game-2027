import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Capture browser PWA beforeinstallprompt before React mounts so it is never missed during splash screen
declare global {
  interface Window {
    __deferredPwaPrompt?: Event | null;
  }
}

window.addEventListener('beforeinstallprompt', (e: Event) => {
  e.preventDefault();
  window.__deferredPwaPrompt = e;
});

window.addEventListener('appinstalled', () => {
  window.__deferredPwaPrompt = null;
});

registerSW({immediate: true});

createRoot(document.getElementById('root')!).render(<App />);
