/** Fetch wrapper shared by all API modules: timeout, typed errors, bounded retry with backoff. */
export class ApiError extends Error {
  /** @param {'offline'|'timeout'|'network'|'rateLimit'|'server'|'badRequest'|'parse'} code */
  constructor(code, detail = '') {
    super(detail || code);
    this.name = 'ApiError';
    this.code = code;
  }
}

export const isAbort = (e) => e?.name === 'AbortError';

const MAX_RETRY_WAIT = 8000;
const RETRYABLE = new Set(['network', 'timeout', 'rateLimit', 'server']);

const sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(id);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    const id = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, ms);
    if (signal?.aborted) abort();
    else signal?.addEventListener('abort', abort, { once: true });
  });

/** Retry-After may be seconds or an HTTP date. */
export function parseRetryAfter(value, now = Date.now()) {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, date - now);
}

async function attempt(url, signal, timeout) {
  const signals = [AbortSignal.timeout(timeout)];
  if (signal) signals.push(signal);
  let response;
  let body;
  try {
    response = await fetch(url, { signal: AbortSignal.any(signals) });
    body = await response.text();
  } catch (e) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (e?.name === 'TimeoutError') throw new ApiError('timeout');
    throw new ApiError(globalThis.navigator?.onLine === false ? 'offline' : 'network', e?.message);
  }
  if (response.status === 429) {
    throw Object.assign(new ApiError('rateLimit'), { retryAfter: parseRetryAfter(response.headers.get('Retry-After')) });
  }
  if (response.status >= 500) throw new ApiError('server', `HTTP ${response.status}`);
  if (!response.ok) throw new ApiError('badRequest', `HTTP ${response.status}`);
  try {
    return JSON.parse(body);
  } catch {
    throw new ApiError('parse');
  }
}

export async function fetchJson(url, { signal, timeout = 12000, retries = 2, backoff = 700 } = {}) {
  for (let i = 0; ; i++) {
    try {
      return await attempt(url, signal, timeout);
    } catch (e) {
      if (!(e instanceof ApiError) || !RETRYABLE.has(e.code) || i >= retries) throw e;
      const wait = e.retryAfter ?? backoff * 2 ** i + Math.random() * 250;
      // A long Retry-After is respected by giving up, not by hammering the server sooner.
      if (wait > MAX_RETRY_WAIT) throw e;
      await sleep(wait, signal);
    }
  }
}
