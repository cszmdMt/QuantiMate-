import { describe, expect, it, vi } from 'vitest';
import { Command, CommandRegistry } from '../../src/core/commands/CommandRegistry.js';
import { fuzzyMatch } from '../../src/core/commands/fuzzyMatch.js';

const command = (id, title, extra = {}) => new Command({ id, title, section: 'Ugrás', run: vi.fn(), ...extra });

describe('fuzzy illesztés', () => {
  it('sorrendben illeszt, ékezet- és kisbetű-független', () => {
    expect(fuzzyMatch('riasztas', 'Riasztások')).not.toBeNull();
    expect(fuzzyMatch('rsz', 'Riasztások').indices).toEqual([0, 3, 4]);
    expect(fuzzyMatch('zr', 'Riasztások')).toBeNull();
  });

  it('a szó eleji és folytonos találat többet ér', () => {
    expect(fuzzyMatch('back', 'Backtest').score).toBeGreaterThan(fuzzyMatch('back', 'Feedback list').score);
  });
});

describe('parancs-nyilvántartás', () => {
  it('a parancs érvényes adatok nélkül nem jön létre, és végrehajtható', () => {
    expect(() => new Command({ id: 'x', title: '', run: () => {} })).toThrow();
    const c = command('a', 'Előrejelzés');
    c.execute();
    expect(c.run).toHaveBeenCalledOnce();
  });

  it('forrásonként regisztrál, cserél és értesít', () => {
    const registry = new CommandRegistry();
    const listener = vi.fn();
    registry.subscribe(listener);
    const off = registry.register('nav', [command('a', 'Előrejelzés')]);
    registry.register('ticker', [command('b', 'NVDA')]);
    expect(registry.all().map((c) => c.id)).toEqual(['a', 'b']);
    off();
    expect(registry.all().map((c) => c.id)).toEqual(['b']);
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it('egy régi leiratkozás nem törli a forrás újabb parancsait', () => {
    const registry = new CommandRegistry();
    const offOld = registry.register('nav', [command('a', 'Régi')]);
    registry.register('nav', [command('b', 'Új')]);
    offOld();
    expect(registry.all().map((c) => c.id)).toEqual(['b']);
  });

  it('keresés: cím-találat előrébb, kulcsszó is talál, üres lekérdezés mindent ad', () => {
    const registry = new CommandRegistry();
    registry.register('nav', [
      command('ledger', 'Napló', { keywords: ['ledger', 'hash'] }),
      command('backtest', 'Backtest'),
      command('alerts', 'Riasztások'),
    ]);
    expect(registry.search('').map((r) => r.command.id)).toEqual(['ledger', 'backtest', 'alerts']);
    expect(registry.search('hash')[0].command.id).toBe('ledger');
    expect(registry.search('back')[0].command.id).toBe('backtest');
    expect(registry.search('qqq')).toEqual([]);
    // a kulcsszavakon átívelő, szétszórt betűk nem adnak találatot
    expect(registry.search('gh').map((r) => r.command.id)).toEqual([]);
  });
});
