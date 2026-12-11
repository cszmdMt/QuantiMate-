import { useUserMode } from '../../app/providers/UserModeProvider.jsx';

/** Csak haladó módban látható részletek (kezdőknél opcionális helyettesítő tartalommal). */
export default function ExpertOnly({ children, fallback = null }) {
  const { isExpert } = useUserMode();
  return isExpert ? children : fallback;
}
