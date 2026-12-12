/**
 * HUD-indulás: a megjelenő üvegpanelek nem egyszerre, egyszerűen tűnnek fel,
 * hanem lépcsőzetesen „bootolnak”: előbb a keretvonaluk rajzolódik ki, aztán
 * megtelnek üveggel, végül beúszik a tartalmuk (a látvány a HudBoot.css-ben van).
 *
 * A vezérlő keretrendszer-független: egy gyökérelemen figyeli (MutationObserver)
 * az új paneleket — az adatok betöltése után megjelenők is bootolnak —, és
 * mindegyikhez hozzáad egy díszítő keret-elemet (HUD-sarkok, ezek maradnak).
 */

/** A HUD-panelnek számító elemek (az AppLayout.css üveg-listájával összhangban). */
export const HUD_PANEL_SELECTOR = [
  '.qm-brief-hero',
  '.qm-range',
  '.qm-band',
  '.qm-scoreboard',
  '.qm-endpoint--empty',
  '.qm-horizon',
  '.qm-metric',
  '.qm-ledger-card',
  '.qm-ledger__panel',
  '.qm-forecast__chart',
  '.qm-backtest__chart',
  '.qm-tool',
  '.qm-trust',
  '.qm-why',
  '.qm-flow',
  '.qm-data-stage',
].join(', ');

const STAGGER_MS = 70;
const MAX_DELAY_MS = 700;
/** Ennyi szünet után induló új panelcsoport újra az elejéről lépcsőz. */
const GROUP_GAP_MS = 500;
/** A teljes boot-sor hossza egy panelen (a CSS időzítéseinek összege, kis ráhagyással). */
const BOOT_TOTAL_MS = 1100;

export class HudBootController {
  #root;
  #selector;
  #observer = null;
  #seen = new WeakSet();
  #groupStart = 0;
  #groupIndex = 0;
  #now;

  /**
   * @param {HTMLElement} root
   * @param {{ selector?: string, now?: () => number }} [options]
   */
  constructor(root, { selector = HUD_PANEL_SELECTOR, now = () => performance.now() } = {}) {
    this.#root = root;
    this.#selector = selector;
    this.#now = now;
  }

  start() {
    this.#scan(this.#root);
    this.#observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node.nodeType === 1) this.#scan(node);
        }
      }
    });
    this.#observer.observe(this.#root, { childList: true, subtree: true });
    return this;
  }

  stop() {
    this.#observer?.disconnect();
    this.#observer = null;
  }

  #scan(node) {
    const panels = node.matches?.(this.#selector) ? [node] : [];
    panels.push(...(node.querySelectorAll?.(this.#selector) ?? []));
    for (const panel of panels) this.#boot(panel);
  }

  /** A soron következő késleltetés: egy csoporton belül lépcsőz, szünet után újrakezd. */
  nextDelay() {
    const now = this.#now();
    if (now - this.#groupStart > GROUP_GAP_MS) {
      this.#groupStart = now;
      this.#groupIndex = 0;
    }
    const delay = Math.min(MAX_DELAY_MS, this.#groupIndex * STAGGER_MS);
    this.#groupIndex += 1;
    return delay;
  }

  #boot(panel) {
    if (this.#seen.has(panel)) return;
    this.#seen.add(panel);
    // Panelen belüli panel (pl. kártya a kártyában) nem bootol külön.
    if (panel.parentElement?.closest(this.#selector)) return;

    const delay = this.nextDelay();
    panel.style.setProperty('--qm-boot-delay', `${delay}ms`);
    if (getComputedStyle(panel).position === 'static') panel.style.position = 'relative';
    if (!panel.querySelector(':scope > .qm-hud-frame')) {
      const frame = panel.ownerDocument.createElement('span');
      frame.className = 'qm-hud-frame';
      frame.setAttribute('aria-hidden', 'true');
      panel.appendChild(frame);
    }
    panel.dataset.boot = 'on';
    // A boot vége: a panel saját animációjának vége, vagy (ha az ki van kapcsolva,
    // pl. takarékos szinten) a biztonsági időzítő — utána a gyerekek saját animációi futnak.
    const finish = () => {
      window.clearTimeout(timer);
      panel.removeEventListener('animationend', onEnd);
      if (panel.dataset.boot === 'on') panel.dataset.boot = 'done';
    };
    const onEnd = (event) => {
      if (event.target === panel) finish();
    };
    const timer = window.setTimeout(finish, delay + BOOT_TOTAL_MS);
    panel.addEventListener('animationend', onEnd);
  }
}
