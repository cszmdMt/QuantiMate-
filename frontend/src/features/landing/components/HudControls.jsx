/** Jobb felső vezérlők: HUD ki/be, animáció szüneteltetése, nézet visszaállítása. */
export default function HudControls({ hudVisible, paused, focused, onToggleHud, onTogglePause, onReset }) {
  return (
    <div className="qm-controls">
      {hudVisible && focused && (
        <button type="button" className="qm-chip" onClick={onReset}>
          RESET
        </button>
      )}
      {hudVisible && (
        <button type="button" className="qm-chip" aria-pressed={paused} onClick={onTogglePause}>
          {paused ? 'RESUME' : 'PAUSE'}
        </button>
      )}
      <button type="button" className="qm-chip" aria-pressed={!hudVisible} onClick={onToggleHud}>
        {hudVisible ? 'HUD' : 'SHOW HUD'}
      </button>
    </div>
  );
}
