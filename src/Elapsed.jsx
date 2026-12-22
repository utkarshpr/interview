import { useEffect, useState } from 'react';

// Only this text redraws each second, not the whole app.
export function Elapsed({ since, hours = false }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!since) return undefined;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [since]);
  const total = since ? Math.max(0, Math.floor((now - since) / 1000)) : 0;
  const pad = (value) => String(value).padStart(2, '0');
  return hours ? `${pad(Math.floor(total / 3600))}:${pad(Math.floor(total % 3600 / 60))}:${pad(total % 60)}` : `${Math.floor(total / 60)}:${pad(total % 60)}`;
}
