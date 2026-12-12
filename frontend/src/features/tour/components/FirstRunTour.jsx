import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { playSound } from '../../../shared/sound/soundEngine.js';
import { firstRunTour } from '../tourSteps.js';
import './FirstRunTour.css';

const AUTO_START_MS = 1800;
const PADDING = 8;
const CARD_WIDTH = 340;
const GAP = 14;

function useTour(tour) {
  useSyncExternalStore(
    (listener) => tour.subscribe(listener),
    () => `${tour.state}:${tour.index}`,
  );
  return tour;
}

/** A célelem téglalapja (követi a görgetést és az átméretezést). */
function useTargetRect(selector, active) {
  const [rect, setRect] = useState(null);
  useLayoutEffect(() => {
    if (!active || !selector) {
      setRect(null);
      return undefined;
    }
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const element = document.querySelector(selector);
        if (!element) return setRect(null);
        const box = element.getBoundingClientRect();
        setRect({ top: box.top - PADDING, left: box.left - PADDING, width: box.width + PADDING * 2, height: box.height + PADDING * 2 });
      });
    };
    document.querySelector(selector)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [selector, active]);
  return rect;
}

/** A kártya helye: a cél alatt, ha nem fér, fölötte; vízszintesen a képernyőn belül. */
function cardPosition(rect) {
  if (!rect) return { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' };
  const width = Math.min(CARD_WIDTH, window.innerWidth - 24);
  const left = Math.max(12, Math.min(window.innerWidth - width - 12, rect.left + rect.width / 2 - width / 2));
  const below = rect.top + rect.height + GAP;
  const fitsBelow = below + 200 < window.innerHeight;
  return fitsBelow ? { top: below, left, width } : { top: Math.max(12, rect.top - GAP), left, width, transform: 'translateY(-100%)' };
}

/**
 * Első indításos bemutató: reflektorfény a felület kulcselemein, lépésenkénti
 * kártyával. Magától csak egyszer indul; Esc kihagyja, a nyilak léptetnek.
 */
export default function FirstRunTour() {
  const tour = useTour(firstRunTour);
  const step = tour.step;
  const rect = useTargetRect(step?.target ?? null, Boolean(step));
  const cardRef = useRef(null);

  useEffect(() => {
    const id = window.setTimeout(() => tour.autoStart(), AUTO_START_MS);
    return () => window.clearTimeout(id);
  }, [tour]);

  useEffect(() => {
    if (!step) return undefined;
    playSound('tick');
    cardRef.current?.focus({ preventScroll: true });
    const onKey = (event) => {
      if (event.key === 'Escape') tour.finish();
      else if (event.key === 'ArrowRight') tour.next();
      else if (event.key === 'ArrowLeft') tour.back();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, tour]);

  if (!step) return null;
  return createPortal(
    <div className="qm-tour" data-centered={!rect}>
      {rect ? (
        <div className="qm-tour__spotlight" style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height }} aria-hidden="true" />
      ) : (
        <div className="qm-tour__veil" aria-hidden="true" />
      )}
      <section
        ref={cardRef}
        key={step.id}
        className="qm-tour__card"
        style={cardPosition(rect)}
        role="dialog"
        aria-modal="true"
        aria-labelledby="qm-tour-title"
        aria-describedby="qm-tour-text"
        tabIndex={-1}
      >
        <span className="qm-hud-frame" aria-hidden="true" />
        <header>
          <span className="qm-tour__count">
            {String(tour.index + 1).padStart(2, '0')} / {String(tour.total).padStart(2, '0')}
          </span>
          <button type="button" className="qm-tour__skip" onClick={() => tour.finish()}>
            Kihagyás
          </button>
        </header>
        <h2 id="qm-tour-title">{step.title}</h2>
        <p id="qm-tour-text">{step.text}</p>
        <footer>
          <button type="button" onClick={() => tour.back()} disabled={tour.isFirst}>
            Vissza
          </button>
          <button type="button" className="qm-tour__next" onClick={() => tour.next()}>
            {tour.isLast ? 'Kész' : 'Tovább'}
          </button>
        </footer>
      </section>
    </div>,
    document.body,
  );
}
