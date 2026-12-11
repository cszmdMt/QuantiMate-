import { useEffect, useState } from 'react';

function format(date) {
  return date.toLocaleTimeString('en-GB', { hour12: false });
}

/** Másodpercenként frissülő, HH:MM:SS formátumú helyi idő. */
export function useClock() {
  const [time, setTime] = useState(() => format(new Date()));
  useEffect(() => {
    const id = window.setInterval(() => setTime(format(new Date())), 1000);
    return () => window.clearInterval(id);
  }, []);
  return time;
}
