import { useCallback, useState } from 'react';

const supported = typeof window !== 'undefined' && 'Notification' in window;

/** A böngésző saját értesítési engedélye — csak a felhasználó kattintására kérjük. */
export function useBrowserNotifications() {
  const [permission, setPermission] = useState(supported ? Notification.permission : 'unsupported');

  const request = useCallback(async () => {
    if (!supported) return 'unsupported';
    const result = await Notification.requestPermission();
    setPermission(result);
    return result;
  }, []);

  const notify = useCallback((title, body) => {
    if (!supported || Notification.permission !== 'granted') return false;
    // eslint-disable-next-line no-new
    new Notification(title, { body, tag: `${title}:${body}` });
    return true;
  }, []);

  return { supported, permission, request, notify };
}
