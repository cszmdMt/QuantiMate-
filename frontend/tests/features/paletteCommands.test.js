import { describe, expect, it, vi } from 'vitest';
import { ROUTES } from '../../src/app/routes.js';
import { navigationCommands, settingsCommands, tickerCommands } from '../../src/features/palette/commands/paletteCommands.js';

describe('paletta-parancsok', () => {
  it('navigáció: minden oldalhoz parancs, a fürt és az aktív oldal jelölve', () => {
    const navigate = vi.fn();
    const commands = navigationCommands({ navigate, pathname: ROUTES.forecast });
    const forecast = commands.find((c) => c.hint === ROUTES.forecast);
    expect(forecast.active).toBe(true);
    expect(forecast.cluster).toBe('forecast');
    expect(commands.find((c) => c.hint === ROUTES.landing).cluster).toBeNull();
    forecast.execute();
    expect(navigate).toHaveBeenCalledWith(ROUTES.forecast);
  });

  it('ticker: váltás a kiválasztottra, dátum a súgóban', () => {
    const select = vi.fn();
    const commands = tickerCommands({ tickers: [{ ticker: 'NVDA', as_of: '2026-12-11' }, { ticker: 'AMD', as_of: null }], current: 'AMD', select });
    expect(commands.map((c) => [c.title, c.active, c.hint])).toEqual([
      ['Váltás: NVDA', false, '2026-12-11'],
      ['Váltás: AMD', true, 'még nincs előrejelzés'],
    ]);
    commands[0].execute();
    expect(select).toHaveBeenCalledWith('NVDA');
  });

  it('beállítások: mód-váltás és a vizuál-szintek, az aktuális jelölve', () => {
    const setPreference = vi.fn();
    const toggleMode = vi.fn();
    const commands = settingsCommands({ preference: 'auto', setPreference, isExpert: false, toggleMode });
    expect(commands[0].title).toBe('Haladó mód bekapcsolása');
    expect(commands.find((c) => c.id === 'quality:auto').active).toBe(true);
    commands.find((c) => c.id === 'quality:eco').execute();
    expect(setPreference).toHaveBeenCalledWith('eco');
    commands[0].execute();
    expect(toggleMode).toHaveBeenCalledOnce();
  });

  it('a bemutató újraindítása csak akkor parancs, ha a hívó megadja', () => {
    const base = { preference: 'auto', setPreference: vi.fn(), isExpert: true, toggleMode: vi.fn() };
    expect(settingsCommands(base).some((c) => c.id === 'tour:restart')).toBe(false);
    const restartTour = vi.fn();
    settingsCommands({ ...base, restartTour }).find((c) => c.id === 'tour:restart').execute();
    expect(restartTour).toHaveBeenCalledOnce();
  });
});
