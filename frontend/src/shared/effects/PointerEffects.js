import { HUD_PANEL_SELECTOR } from './HudBootController.js';
import { isTiltable, magneticOffset, tiltFor } from './pointerMath.js';

const MAGNETIC_SELECTOR = '.qm-dash-button, .qm-quick__item, .qm-link-button, .qm-visual__toggle, .qm-magnetic';
const MAGNETIC_RADIUS = 90;

/**
 * Egyetlen, képkockánként összevont mutató-figyelő (Observer): a felületi
 * effektek feliratkoznak rá, így akárhány effekt is fut, csak egy eseménykezelő
 * és legfeljebb egy frissítés van képkockánként.
 */
export class PointerTracker {
  #listeners = new Set();
  #frame = 0;
  #last = null;
  #doc;

  constructor(doc = document) {
    this.#doc = doc;
  }

  subscribe(listener) {
    if (this.#listeners.size === 0) this.#attach();
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
      if (this.#listeners.size === 0) this.#detach();
    };
  }

  #onMove = (event) => {
    this.#last = { x: event.clientX, y: event.clientY, target: event.target };
    if (this.#frame) return;
    this.#frame = requestAnimationFrame(() => {
      this.#frame = 0;
      for (const listener of this.#listeners) listener.move(this.#last);
    });
  };

  #onLeave = () => {
    for (const listener of this.#listeners) listener.leave?.();
  };

  #attach() {
    this.#doc.addEventListener('pointermove', this.#onMove, { passive: true });
    this.#doc.documentElement.addEventListener('pointerleave', this.#onLeave);
  }

  #detach() {
    this.#doc.removeEventListener('pointermove', this.#onMove);
    this.#doc.documentElement.removeEventListener('pointerleave', this.#onLeave);
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
  }
}

/**
 * Kurzorkövető fény és enyhe döntés a HUD-paneleken: a kurzor alatti panel
 * megkapja a helyi koordinátákat (`--qm-mx`, `--qm-my`) a fényfolthoz és a
 * szélfényhez, a kisebb kártyák pedig a kurzor felé billennek.
 */
export class SurfaceLightController {
  #active = null;

  move({ x, y, target }) {
    const panel = target?.closest?.(HUD_PANEL_SELECTOR) ?? null;
    if (panel !== this.#active) {
      this.#release(this.#active);
      this.#active = panel;
    }
    if (!panel) return;
    const rect = panel.getBoundingClientRect();
    const localX = x - rect.left;
    const localY = y - rect.top;
    panel.style.setProperty('--qm-mx', `${Math.round(localX)}px`);
    panel.style.setProperty('--qm-my', `${Math.round(localY)}px`);
    panel.dataset.lit = 'on';
    if (isTiltable(rect.width)) {
      const { rotateX, rotateY } = tiltFor(localX, localY, rect.width, rect.height);
      panel.style.setProperty('--qm-tilt-x', `${rotateX}deg`);
      panel.style.setProperty('--qm-tilt-y', `${rotateY}deg`);
      panel.dataset.tilt = 'on';
    }
  }

  leave() {
    this.#release(this.#active);
    this.#active = null;
  }

  #release(panel) {
    if (!panel) return;
    panel.dataset.lit = 'off';
    panel.style.setProperty('--qm-tilt-x', '0deg');
    panel.style.setProperty('--qm-tilt-y', '0deg');
  }
}

/** Mágneses gombok: a hatósugáron belül a gomb néhány képpontot a kurzor felé mozdul. */
export class MagneticController {
  #engaged = new Set();
  #doc;

  constructor(doc = document) {
    this.#doc = doc;
  }

  move({ x, y }) {
    const next = new Set();
    for (const element of this.#candidates(x, y)) {
      const rect = element.getBoundingClientRect();
      const offset = magneticOffset(x - (rect.left + rect.width / 2), y - (rect.top + rect.height / 2), MAGNETIC_RADIUS);
      if (offset.x === 0 && offset.y === 0) continue;
      element.style.setProperty('--qm-magnet-x', `${offset.x}px`);
      element.style.setProperty('--qm-magnet-y', `${offset.y}px`);
      element.dataset.magnet = 'on';
      next.add(element);
    }
    for (const element of this.#engaged) if (!next.has(element)) this.#release(element);
    this.#engaged = next;
  }

  leave() {
    for (const element of this.#engaged) this.#release(element);
    this.#engaged.clear();
  }

  /** Csak a kurzor közelében lévő elemek (a nézetben lévők közül). */
  *#candidates(x, y) {
    for (const element of this.#doc.querySelectorAll(MAGNETIC_SELECTOR)) {
      const rect = element.getBoundingClientRect();
      if (x < rect.left - MAGNETIC_RADIUS || x > rect.right + MAGNETIC_RADIUS) continue;
      if (y < rect.top - MAGNETIC_RADIUS || y > rect.bottom + MAGNETIC_RADIUS) continue;
      yield element;
    }
  }

  #release(element) {
    element.style.setProperty('--qm-magnet-x', '0px');
    element.style.setProperty('--qm-magnet-y', '0px');
    element.dataset.magnet = 'off';
  }
}
