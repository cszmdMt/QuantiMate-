import { fuzzyMatch } from './fuzzyMatch.js';

/**
 * Egy végrehajtható parancs (Command minta): azonosító, megjelenített cím,
 * szakasz, keresőszavak, és maga a művelet. Opcionálisan egy háttér-fürthöz
 * kötődik (`cluster`), amit a paletta a kijelöléskor felvillant.
 */
export class Command {
  /**
   * @param {{ id: string, title: string, section: string, run: () => void,
   *           keywords?: string[], hint?: string, cluster?: string|null, active?: boolean }} spec
   */
  constructor({ id, title, section, run, keywords = [], hint = '', cluster = null, active = false }) {
    if (!id || !title || typeof run !== 'function') throw new TypeError('A parancshoz azonosító, cím és futtatható művelet kell.');
    Object.assign(this, { id, title, section, keywords, hint, cluster, active });
    this.run = run;
    Object.freeze(this);
  }

  /** A címen kívüli keresőszövegek: a szakasz és a kulcsszavak, külön-külön. */
  get aliases() {
    return [this.section, ...this.keywords];
  }

  execute() {
    this.run();
  }
}

/**
 * Parancs-nyilvántartás (Registry + Observer): a komponensek forrásonként
 * regisztrálják a parancsaikat, a paletta keres köztük és feliratkozik a változásra.
 */
export class CommandRegistry {
  #sources = new Map();
  #listeners = new Set();
  #version = 0;

  /**
   * Egy forrás (pl. 'navigation') parancsainak cseréje.
   * @param {string} source
   * @param {Command[]} commands
   * @returns {() => void} a forrás eltávolítása
   */
  register(source, commands) {
    this.#sources.set(source, commands);
    this.#emit();
    return () => {
      if (this.#sources.get(source) !== commands) return;
      this.#sources.delete(source);
      this.#emit();
    };
  }

  get version() {
    return this.#version;
  }

  /** @returns {Command[]} */
  all() {
    return [...this.#sources.values()].flat();
  }

  /**
   * Keresés: üres lekérdezésnél minden parancs (forrás-sorrendben), különben
   * a fuzzy-pontszám szerint csökkenő sorrendben, kiemelési indexekkel.
   * @returns {{ command: Command, indices: number[] }[]}
   */
  search(query, limit = 12) {
    const commands = this.all();
    if (!query?.trim()) return commands.slice(0, limit).map((command) => ({ command, indices: [] }));
    return commands
      .map((command) => {
        const onTitle = fuzzyMatch(query, command.title);
        if (onTitle) return { command, score: onTitle.score + 2, indices: onTitle.indices };
        // Címen kívül csak egyetlen kulcsszón belüli illeszkedés számít (különben túl laza).
        const alias = command.aliases.map((text) => fuzzyMatch(query, text)).filter(Boolean).sort((a, b) => b.score - a.score)[0];
        return alias ? { command, score: alias.score, indices: [] } : null;
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(({ command, indices }) => ({ command, indices }));
  }

  subscribe(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  #emit() {
    this.#version += 1;
    for (const listener of this.#listeners) listener();
  }
}
