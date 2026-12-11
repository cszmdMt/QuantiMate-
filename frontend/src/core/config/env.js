/** A frontend futásidejű konfigurációja (Vite környezeti változókból). */
export const env = Object.freeze({
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL ?? '/api/v1',
  requestTimeoutMs: Number(import.meta.env.VITE_REQUEST_TIMEOUT_MS ?? 10000),
  healthPollMs: Number(import.meta.env.VITE_HEALTH_POLL_MS ?? 15000),
});
