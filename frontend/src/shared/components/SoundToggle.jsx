import { SOUND_CATEGORIES, playSound, useSound } from '../sound/soundEngine.js';

/**
 * Hangbeállítások a látványmenüben (WebAudio nélkül nem jelenik meg): főkapcsoló,
 * és bekapcsolt hangnál közös hangerő meg csoportonkénti kapcsolók.
 */
export default function SoundToggle() {
  const { enabled, volume, categories, supported, available, setEnabled, setVolume, setCategory } = useSound();
  if (!supported) return null;
  const percent = Math.round(volume * 100);
  return (
    <fieldset className="qm-visual__group">
      <legend>HANG</legend>
      <label className="qm-visual__option" data-active={enabled}>
        <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
        <span className="qm-visual__label">{enabled ? 'BEKAPCSOLVA' : 'KIKAPCSOLVA'}</span>
        <span className="qm-visual__hint">Halk, szintetizált jelzőhangok: oldalváltás, riasztás, parancsok.</span>
      </label>
      {enabled && (
        <>
          <label className="qm-visual__volume">
            <span className="qm-visual__label">HANGERŐ</span>
            <output className="qm-visual__value">{percent}%</output>
            <input
              type="range"
              min="0"
              max="100"
              step="5"
              value={percent}
              aria-valuetext={`${percent} százalék`}
              onChange={(event) => setVolume(Number(event.target.value) / 100)}
              onPointerUp={() => playSound('tick')}
              onKeyUp={() => playSound('tick')}
            />
          </label>
          {Object.entries(SOUND_CATEGORIES)
            .filter(([id]) => available(id))
            .map(([id, spec]) => (
            <label key={id} className="qm-visual__option" data-active={categories[id]}>
              <input type="checkbox" checked={categories[id]} onChange={(event) => setCategory(id, event.target.checked)} />
              <span className="qm-visual__label">{spec.label}</span>
              <span className="qm-visual__hint">{spec.hint}</span>
            </label>
          ))}
        </>
      )}
    </fieldset>
  );
}
