import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';
import { ensureNetworkListeners } from './services/offlineStorage.ts';

ensureNetworkListeners();

registerSW({
  immediate: true,
  onOfflineReady() {
    // Assets cached for fast offline & low-connectivity Rwanda POS startup
  },
});

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
