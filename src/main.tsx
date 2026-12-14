import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Two-Tier Demo Key Quota Handling (Google Maps Platform Compliance)
if (typeof window !== 'undefined') {
  const notifyQuotaExceeded = (reason: string) => {
    window.dispatchEvent(
      new CustomEvent('gmp-quota-exceeded', { detail: { reason } })
    );
  };

  (window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
    notifyQuotaExceeded('gm_authFailure');
  };

  const origError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    origError(...args);
    const joined = args.map((a) => String(a ?? '')).join(' ');
    if (
      joined.includes('OverQuotaMapError') ||
      joined.includes('RESOURCE_EXHAUSTED')
    ) {
      notifyQuotaExceeded('OverQuotaMapError');
    }
  };
}

createRoot(document.getElementById('root')!).render(<App />);
