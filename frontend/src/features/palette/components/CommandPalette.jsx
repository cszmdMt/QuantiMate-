import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuality } from '../../../app/providers/QualityProvider.jsx';
import { useScene } from '../../../app/providers/SceneProvider.jsx';
import { useTicker } from '../../../app/providers/TickerProvider.jsx';
import { useUserMode } from '../../../app/providers/UserModeProvider.jsx';
import { CommandRegistry } from '../../../core/commands/CommandRegistry.js';
import { playSound } from '../../../shared/sound/soundEngine.js';
import { firstRunTour } from '../../tour/tourSteps.js';
import { navigationCommands, settingsCommands, tickerCommands } from '../commands/paletteCommands.js';
import './CommandPalette.css';

/** Ctrl+K / ⌘K, illetve „/” (ha nem szövegmezőben gépelünk) nyitja a palettát. */
function isOpenShortcut(event) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') return true;
  const typing = event.target instanceof HTMLElement && (event.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName));
  return event.key === '/' && !typing && !event.ctrlKey && !event.metaKey && !event.altKey;
}

/** A cím, a találati betűk kiemelésével. */
function Highlighted({ text, indices }) {
  if (!indices.length) return text;
  const marks = new Set(indices);
  return [...text].map((char, i) => (marks.has(i) ? <mark key={i}>{char}</mark> : <span key={i}>{char}</span>));
}

/**
 * Globális parancspaletta. A parancsok forrásonként a `CommandRegistry`-be
 * kerülnek; a kijelölt navigációs parancs fürtje a háttérben felvillan.
 */
export default function CommandPalette() {
  const registry = useMemo(() => new CommandRegistry(), []);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { ticker, tickers, select } = useTicker();
  const { preference, setPreference } = useQuality();
  const { isExpert, toggle } = useUserMode();
  const { scene } = useScene();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef(null);
  const restoreFocus = useRef(null);
  const listId = useId();

  const go = useCallback((path) => navigate(path, { viewTransition: true }), [navigate]);
  const restartTour = useCallback(() => window.setTimeout(() => firstRunTour.start(), 120), []);
  useEffect(() => registry.register('navigation', navigationCommands({ navigate: go, pathname })), [registry, go, pathname]);
  useEffect(() => registry.register('ticker', tickerCommands({ tickers, current: ticker, select })), [registry, tickers, ticker, select]);
  useEffect(
    () => registry.register('settings', settingsCommands({ preference, setPreference, isExpert, toggleMode: toggle, restartTour })),
    [registry, preference, setPreference, isExpert, toggle, restartTour],
  );

  const version = useSyncExternalStore(
    (listener) => registry.subscribe(listener),
    () => registry.version,
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const results = useMemo(() => registry.search(query, 14), [registry, query, version]);
  const selected = results[Math.min(cursor, results.length - 1)]?.command ?? null;

  const close = useCallback(() => {
    setOpen(false);
    setQuery('');
    setCursor(0);
    scene?.previewCluster(null);
    restoreFocus.current?.focus?.();
  }, [scene]);

  useEffect(() => {
    const onKey = (event) => {
      if (!isOpenShortcut(event)) return;
      event.preventDefault();
      setOpen((current) => {
        if (!current) {
          restoreFocus.current = document.activeElement;
          playSound('tick');
        }
        return !current;
      });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.focus();
    else scene?.previewCluster(null);
  }, [open, scene]);

  // A kijelölt parancs fürtje a háttérben felvillan (navigációnál).
  useEffect(() => {
    if (open) scene?.previewCluster(selected?.cluster ?? null);
  }, [open, scene, selected]);

  const run = (command) => {
    playSound('confirm');
    close();
    command.execute();
  };

  const onKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setCursor((value) => (results.length ? (value + 1) % results.length : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setCursor((value) => (results.length ? (value - 1 + results.length) % results.length : 0));
    } else if (event.key === 'Enter' && selected) {
      event.preventDefault();
      run(selected);
    }
  };

  if (!open) {
    return (
      <button type="button" className="qm-palette-hint qm-magnetic" onClick={() => setOpen(true)} aria-label="Parancspaletta megnyitása (Ctrl+K)">
        <kbd>Ctrl</kbd>
        <kbd>K</kbd>
        <span>parancsok</span>
      </button>
    );
  }

  let lastSection = null;
  return (
    <div className="qm-palette" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <div className="qm-palette__panel" role="dialog" aria-modal="true" aria-label="Parancspaletta">
        <span className="qm-hud-frame" aria-hidden="true" />
        <div className="qm-palette__search">
          <span className="qm-palette__prompt" aria-hidden="true">›</span>
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setCursor(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Ugrás oldalra, ticker-váltás, beállítás…"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={selected ? `${listId}-${selected.id}` : undefined}
            spellCheck={false}
            autoComplete="off"
          />
          <kbd>Esc</kbd>
        </div>
        <ul id={listId} className="qm-palette__list" role="listbox" aria-label="Parancsok">
          {results.length === 0 && <li className="qm-palette__empty">Nincs ilyen parancs.</li>}
          {results.map(({ command, indices }, index) => {
            const header = command.section !== lastSection ? command.section : null;
            lastSection = command.section;
            return [
              header && (
                <li key={`section-${header}`} className="qm-palette__section" role="presentation">
                  {header}
                </li>
              ),
              <li
                key={command.id}
                id={`${listId}-${command.id}`}
                role="option"
                aria-selected={command === selected}
                data-active={command.active}
                className="qm-palette__item"
                style={{ '--i': index }}
                onMouseEnter={() => setCursor(index)}
                onClick={() => run(command)}
              >
                <span className="qm-palette__title">
                  <Highlighted text={command.title} indices={indices} />
                </span>
                {command.active && <span className="qm-palette__badge">aktív</span>}
                {command.hint && <span className="qm-palette__hint">{command.hint}</span>}
              </li>,
            ];
          })}
        </ul>
        <footer className="qm-palette__footer">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> választás
          </span>
          <span>
            <kbd>Enter</kbd> futtatás
          </span>
          <span>a kijelölt oldal fürtje a háttérben felvillan</span>
        </footer>
      </div>
    </div>
  );
}
