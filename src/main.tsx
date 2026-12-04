import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { CafeKiosk } from './pages/CafeKiosk';
import { MexicanKiosk } from './pages/MexicanKiosk';

function RootRouter() {
  const [path, setPath] = useState(() => window.location.pathname);

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = (next: '/' | '/cafe' | '/mexican') => {
    if (window.location.pathname !== next) {
      window.history.pushState({}, '', next);
      setPath(next);
    }
  };

  if (path.startsWith('/cafe')) {
    document.title = 'Jevtore Café | Voice Drinks Kiosk';
    return <CafeKiosk onNavigate={navigate} />;
  }

  if (path.startsWith('/mexican')) {
    document.title = 'Jevtore Cantina | Mexican Restaurant Voice Kiosk';
    return <MexicanKiosk onNavigate={navigate} />;
  }

  document.title = 'Jevtore Burgers | Real-Time Voice Ordering with Jev';
  return <App onNavigate={navigate} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootRouter />
  </StrictMode>,
);
