import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { initAppUpdater } from './core/appUpdater';
import './index.css';

if (typeof window !== 'undefined') {
  initAppUpdater();
}

createRoot(document.getElementById('root')!).render(<App />);
