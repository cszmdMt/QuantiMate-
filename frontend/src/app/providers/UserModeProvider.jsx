import { createContext, useCallback, useContext, useMemo, useState } from 'react';

const STORAGE_KEY = 'qm.userMode';
export const USER_MODES = Object.freeze({ beginner: 'beginner', expert: 'expert' });

function readStoredMode() {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === USER_MODES.expert ? USER_MODES.expert : USER_MODES.beginner;
  } catch {
    return USER_MODES.beginner;
  }
}

const UserModeContext = createContext({ mode: USER_MODES.beginner, isExpert: false, toggle: () => {} });

/**
 * Kezdő / haladó nézet. Kezdő módban a felület elrejti a részleteket, és
 * minden szakkifejezés mellett magyarázatot ad. A választás a böngészőben marad.
 */
export function UserModeProvider({ children }) {
  const [mode, setMode] = useState(readStoredMode);

  const toggle = useCallback(() => {
    setMode((current) => {
      const next = current === USER_MODES.expert ? USER_MODES.beginner : USER_MODES.expert;
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // privát ablakban a tárolás tilos lehet — a választás ilyenkor csak erre a munkamenetre szól
      }
      return next;
    });
  }, []);

  const value = useMemo(() => ({ mode, isExpert: mode === USER_MODES.expert, toggle }), [mode, toggle]);
  return <UserModeContext.Provider value={value}>{children}</UserModeContext.Provider>;
}

export function useUserMode() {
  return useContext(UserModeContext);
}
