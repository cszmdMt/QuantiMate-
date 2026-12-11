import { ApiError, NetworkError } from '../errors/AppError.js';

/**
 * Egységes HTTP kliens: alap-URL, időtúllépés, JSON-feldolgozás és a
 * backend `{"error": {"code", "message"}}` hibaformátumának kezelése.
 */
export class HttpClient {
  #baseUrl;
  #timeoutMs;
  #fetch;

  constructor({ baseUrl, timeoutMs = 10000, fetchImpl = globalThis.fetch.bind(globalThis) }) {
    this.#baseUrl = baseUrl.replace(/\/$/, '');
    this.#timeoutMs = timeoutMs;
    this.#fetch = fetchImpl;
  }

  async get(path, { signal } = {}) {
    return this.#request('GET', path, { signal });
  }

  async post(path, body, { signal } = {}) {
    return this.#request('POST', path, { signal, body });
  }

  async patch(path, body, { signal } = {}) {
    return this.#request('PATCH', path, { signal, body });
  }

  async delete(path, { signal } = {}) {
    return this.#request('DELETE', path, { signal });
  }

  async #request(method, path, { signal, body }) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(new DOMException('Timeout', 'TimeoutError')), this.#timeoutMs);
    const abortFromCaller = () => controller.abort(signal.reason);
    signal?.addEventListener('abort', abortFromCaller, { once: true });

    let response;
    try {
      response = await this.#fetch(`${this.#baseUrl}${path}`, {
        method,
        headers: body === undefined ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new NetworkError('A backend nem érhető el.', { cause: error });
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', abortFromCaller);
    }

    const payload = await this.#parseBody(response);
    if (!response.ok) {
      // A Vite proxy 5xx-et ad, ha a backend nem fut: ezt hálózati hibaként kezeljük.
      if (response.status >= 502 && response.status <= 504 && !payload?.error) {
        throw new NetworkError('A backend nem érhető el.');
      }
      throw new ApiError(payload?.error?.message ?? `HTTP ${response.status}`, {
        status: response.status,
        code: payload?.error?.code,
      });
    }
    return payload;
  }

  async #parseBody(response) {
    const text = await response.text();
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch (error) {
      if (!response.ok) return null;
      throw new ApiError('Érvénytelen JSON válasz.', { status: response.status, cause: error });
    }
  }
}
