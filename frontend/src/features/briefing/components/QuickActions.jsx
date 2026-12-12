import { Link } from 'react-router-dom';
import { ROUTES } from '../../../app/routes.js';

const ACTIONS = [
  { to: ROUTES.tools, title: 'Mekkora pozíciót vehetek?', text: 'Pozícióméret és stop-loss a vállalt kockázatodhoz.', accent: '#fbbf24' },
  { to: ROUTES.journal, title: 'Ügylet rögzítése', text: 'Naplózd a belépést, és kövesd a saját fegyelmedet.', accent: '#facc15' },
  { to: ROUTES.alerts, title: 'Értesíts, ha…', text: 'Turbulens piac, gyorsjelentés, drift — te döntöd el, mire figyeljünk.', accent: '#c084fc' },
];

/** Mit tehetsz most? Rövid utak a gyakorlati eszközökhöz. */
export default function QuickActions() {
  return (
    <section className="qm-quick" aria-label="Gyors műveletek">
      {ACTIONS.map((action) => (
        <Link key={action.to} to={action.to} viewTransition className="qm-quick__item" style={{ '--accent': action.accent }}>
          <strong>{action.title}</strong>
          <span>{action.text}</span>
          <i aria-hidden="true">→</i>
        </Link>
      ))}
    </section>
  );
}
