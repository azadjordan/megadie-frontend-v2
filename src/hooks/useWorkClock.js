import { useEffect, useState } from 'react';

// Expire saved worker information even if the tab sleeps or goes offline.
export default function useWorkClock(deadline) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = deadline ? setTimeout(tick, Math.max(0, Math.min(2147483647, +new Date(deadline) - Date.now() + 5))) : null;
    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', tick);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [deadline]);
  return now;
}
