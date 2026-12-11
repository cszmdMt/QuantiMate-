/**
 * Egyszerű, keretrendszer-független közzététel/feliratkozás (Observer minta).
 * A `subscribe` a leiratkozó függvényt adja vissza, így a hívó oldal
 * (például egy React effect) egyetlen hívással takaríthat.
 */
export class EventBus {
  #handlers = new Map();

  subscribe(type, handler) {
    if (!this.#handlers.has(type)) this.#handlers.set(type, new Set());
    this.#handlers.get(type).add(handler);
    return () => this.unsubscribe(type, handler);
  }

  unsubscribe(type, handler) {
    const set = this.#handlers.get(type);
    if (!set) return;
    set.delete(handler);
    if (set.size === 0) this.#handlers.delete(type);
  }

  publish(type, payload) {
    const set = this.#handlers.get(type);
    if (!set) return;
    for (const handler of [...set]) {
      try {
        handler(payload);
      } catch (error) {
        console.error(`[EventBus] Hiba a(z) "${type}" esemény kezelőjében:`, error);
      }
    }
  }

  clear() {
    this.#handlers.clear();
  }
}
