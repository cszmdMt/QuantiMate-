import { useEffect, useId, useRef, useState } from 'react';
import { useQuality } from '../../app/providers/QualityProvider.jsx';
import { QUALITY_ORDER, qualityProfile } from '../../core/quality/QualityProfiles.js';
import './VisualSettingsMenu.css';

const DESCRIPTIONS = Object.freeze({
  auto: 'A gép teljesítménye szerint, akadozáskor magától visszalép.',
  ultra: 'Minden effekt: ragyogás, fénytörés, filmszemcse.',
  normal: 'Ragyogás és áttűnések, fénytörés nélkül.',
  eco: 'Takarékos: egyszerű üveg, nyugodtabb háttér.',
});

/**
 * Látványbeállítások a fejlécben: minőségi szint (automatikus vagy kézi), és
 * a `children` helyén további kapcsolók (pl. hang).
 */
export default function VisualSettingsMenu({ children = null }) {
  const { preference, tier, settings, reducedMotion, setPreference } = useQuality();
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      if (event.type === 'keydown' && event.key !== 'Escape') return;
      if (event.type === 'pointerdown' && rootRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', close);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', close);
    };
  }, [open]);

  const options = [
    { value: 'auto', label: `AUTO · ${qualityProfile(settings.detectedTier).label}` },
    ...QUALITY_ORDER.map((value) => ({ value, label: qualityProfile(value).label })),
  ];

  return (
    <div className="qm-visual" ref={rootRef}>
      <button
        type="button"
        className="qm-visual__toggle"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        title="Látványbeállítások"
      >
        <i aria-hidden="true" data-tier={tier} />
        VIZUÁL
      </button>
      {open && (
        <div className="qm-visual__panel" id={panelId} role="dialog" aria-label="Látványbeállítások">
          <fieldset className="qm-visual__group">
            <legend>MINŐSÉG</legend>
            {options.map((option) => (
              <label key={option.value} className="qm-visual__option" data-active={preference === option.value}>
                <input
                  type="radio"
                  name={`${panelId}-quality`}
                  value={option.value}
                  checked={preference === option.value}
                  onChange={() => setPreference(option.value)}
                />
                <span className="qm-visual__label">{option.label}</span>
                <span className="qm-visual__hint">{DESCRIPTIONS[option.value]}</span>
              </label>
            ))}
          </fieldset>
          {reducedMotion && (
            <p className="qm-visual__note">A rendszer csökkentett mozgást kér: az áttűnések visszafogottak.</p>
          )}
          {children}
        </div>
      )}
    </div>
  );
}
