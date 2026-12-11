import { Link } from 'react-router-dom';

/**
 * Ideiglenes helyőrző: a dashboard nézet még nem készült el,
 * a kezdőoldal „Kezdés” gombja ide navigál.
 */
export default function DashboardPage() {
  return (
    <main
      style={{
        height: '100%',
        display: 'grid',
        placeItems: 'center',
        background: 'radial-gradient(circle at center, var(--qm-bg-center), var(--qm-bg-deep))',
      }}
    >
      <div style={{ textAlign: 'center', letterSpacing: '0.12em' }}>
        <p style={{ fontSize: 13, color: 'var(--qm-text-muted)', margin: '0 0 8px' }}>DASHBOARD</p>
        <h1 style={{ fontSize: 22, fontWeight: 500, margin: '0 0 24px' }}>Hamarosan</h1>
        <Link to="/" style={{ color: '#38bdf8', fontSize: 12, textDecoration: 'none' }}>
          ← Vissza a kezdőoldalra
        </Link>
      </div>
    </main>
  );
}
