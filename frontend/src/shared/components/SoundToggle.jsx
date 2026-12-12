import { useSound } from '../sound/soundEngine.js';

/** Hang be/ki a látványbeállítások menüjében (WebAudio nélkül nem jelenik meg). */
export default function SoundToggle() {
  const { enabled, setEnabled, supported } = useSound();
  if (!supported) return null;
  return (
    <fieldset className="qm-visual__group">
      <legend>HANG</legend>
      <label className="qm-visual__option" data-active={enabled}>
        <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
        <span className="qm-visual__label">{enabled ? 'BEKAPCSOLVA' : 'KIKAPCSOLVA'}</span>
        <span className="qm-visual__hint">Halk, szintetizált jelzőhangok: oldalváltás, riasztás, parancsok.</span>
      </label>
    </fieldset>
  );
}
