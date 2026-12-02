// Axios API client.
// – Request interceptor attaches in-memory Bearer token.
// – Response interceptor handles 401 → silent refresh → single retry.
// – useAuth store is NOT imported here to avoid circular deps;
//   token helpers come from the store's exported singletons below.

import axios, {
  AxiosError,
  AxiosRequestConfig,
  InternalAxiosRequestConfig,
} from 'axios';

// ─── Token store (accessed without importing Zustand) ─────────────────────────
// The auth store calls setApiToken / clearApiToken after login/logout/refresh.

let _accessToken:  string | null = null;
let _refreshToken: string | null = null;

export function setApiToken(token: string | null): void {
  _accessToken = token;
}

export function getApiToken(): string | null {
  return _accessToken;
}

export function setRefreshToken(token: string | null): void {
  _refreshToken = token;
}

export function getRefreshToken(): string | null {
  return _refreshToken;
}

// ─── Error class ──────────────────────────────────────────────────────────────

export class ApiError extends Error {
  status:   number;
  code:     string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name    = 'ApiError';
    this.status  = status;
    this.code    = code;
    this.details = details;
  }
}

// ─── Friendly error messages ─────────────────────────────────────────────────
// Maps raw backend/Zod error codes to plain-English messages a user can act on.
// Anything we don't have a specific, trustworthy message for falls back to a
// generic "try again" — the real cause is always console.error'd separately
// so it's visible in devtools without ever being shown to the user raw.

interface ValidationDetail { path: string; message: string }

function friendlyMessage(status: number, code: string, raw: string, details?: unknown): string {
  if (status === 429) return 'Too many requests — please wait a moment and try again.';
  if (status === 0  ) return 'Could not reach the server. Please check your internet connection.';

  switch (code) {
    case 'VALIDATION_ERROR': {
      // Show the specific field error(s) — e.g. "Enter a valid phone number" —
      // instead of a vague generic line, so the user knows exactly what to fix.
      const list = Array.isArray(details) ? (details as ValidationDetail[]) : [];
      if (list.length > 0) {
        return list.map((d) => d.message).join(' ');
      }
      return 'Some information you entered is invalid. Please review your answers and try again.';
    }
    case 'CONFLICT':
    case 'CONFLICT_ERROR': // legacy alias — the backend sends CONFLICT
      // Conflict messages (e.g. "ABN already registered") are already human-readable.
      return raw;
    case 'NOT_FOUND':
      return 'We couldn\'t find what you were looking for. Please refresh the page and try again.';
    case 'UNAUTHORIZED':
      return 'Your session has expired. Please log in again.';
    case 'FORBIDDEN':
      // Forbidden messages are already human-readable and specific (e.g. "Complete
      // your profile before posting: Verify your phone number") — show them raw
      // instead of a generic line that hides the actual, fixable reason.
      return raw || 'You don\'t have permission to do that.';
    default:
      // Unknown/unexpected error shape — never show raw internals to the user.
      return status >= 500 || code === 'NETWORK_ERROR'
        ? 'Something went wrong. Please try again.'
        : raw;
  }
}

// ─── Axios instance ───────────────────────────────────────────────────────────

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';

export const http = axios.create({
  baseURL:         BASE_URL,
  withCredentials: true,          // sends HttpOnly refresh cookie on every request
  timeout:         Number(process.env.NEXT_PUBLIC_API_TIMEOUT_MS) || 15_000, // override only for slow remote dev databases
  headers: { 'Content-Type': 'application/json' },
});

// ─── Request interceptor — attach Bearer token ────────────────────────────────

http.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = _accessToken;


  if (token) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${token}`;
  }

   
  return config;
});

// ─── Silent refresh ───────────────────────────────────────────────────────────

let _refreshing: Promise<string | null> | null = null;

// Distinguishes "the refresh token is genuinely dead" (server said so —
// safe and correct to force a re-login) from "we couldn't reach the server
// in time" (network hiccup / slow wake-from-idle — the session may still be
// fine, so don't boot the user out over it).
let _lastRefreshWasAuthRejected = false;

async function silentRefresh(): Promise<string | null> {
  if (_refreshing) return _refreshing;

  _refreshing = (async () => {
    _lastRefreshWasAuthRejected = false;
    try {
      const res = await axios.post<{ data: { accessToken: string; refreshToken?: string } }>(
        `${BASE_URL}/auth/refresh`,
        // Send token in body as fallback for cross-site cookie environments
        _refreshToken ? { refreshToken: _refreshToken } : {},
        { withCredentials: true, timeout: 15_000 },
      );
      const token = res.data?.data?.accessToken ?? null;
      if (token) setApiToken(token);
      const rt = res.data?.data?.refreshToken ?? null;
      if (rt) setRefreshToken(rt);
      return token;
    } catch (err) {
      // Only a real 401/403 from the server means the refresh token itself
      // is invalid/expired. A timeout or network error just means we don't
      // know yet — leave the user where they are so they can retry.
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      if (status === 401 || status === 403) {
        _lastRefreshWasAuthRejected = true;
        setApiToken(null);
      }
      return null;
    } finally {
      _refreshing = null;
    }
  })();

  return _refreshing;
}

// ─── Response interceptor — 401 retry ─────────────────────────────────────────

// Credential / OTP endpoints answer 401 for "wrong password" or "wrong code" — that
// is a login failure to show to the user, never an expired session. These must not
// go through refresh-and-retry (which would also re-send the login request).
// Authenticated /auth/* calls (switch-role, add role, send verification code) are
// ordinary calls and keep the silent refresh.
const AUTH_CALLS_WITH_BEARER = ['/auth/switch-role', '/auth/roles', '/auth/verify/request', '/auth/verify/resend'];
function isCredentialEndpoint(url?: string): boolean {
  if (!url) return false;
  const path = url.split('?')[0];
  return path.startsWith('/auth/') && !AUTH_CALLS_WITH_BEARER.includes(path);
}

http.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const original = error.config as AxiosRequestConfig & { _retry?: boolean };

    if (
      error.response?.status === 401 &&
      !original._retry &&
      !isCredentialEndpoint(original.url)
    ) {
      original._retry = true;

      // A stale connection after idle often fails once and works a moment
      // later, so retry the refresh silently a couple of times before
      // bothering the user with anything — most idle-timeout hiccups
      // resolve themselves here without the user ever seeing an error.
      let newToken: string | null = null;
      for (let attempt = 0; attempt < 3 && !newToken; attempt++) {
        if (attempt > 0) await new Promise((r) => setTimeout(r, 1000 * attempt));
        newToken = await silentRefresh();
        if (!newToken && _lastRefreshWasAuthRejected) break; // real auth failure — no point retrying
      }

      if (newToken) {
        original.headers = {
          ...(original.headers ?? {}),
          Authorization: `Bearer ${newToken}`,
        };
        return http(original);
      }
      // Only force a logout if the server actually rejected the refresh
      // token — a timeout/network error leaves the user on the current
      // page so they don't lose in-progress work over a slow connection.
      if (_lastRefreshWasAuthRejected && typeof window !== 'undefined') {
        window.location.href = '/login';
      }
    }

    // Normalise to ApiError
    const status = error.response?.status ?? 0;
    const data   = (error.response?.data as { error?: { code?: string; message?: string; details?: unknown } } | undefined)?.error;
    const code   = data?.code ?? 'NETWORK_ERROR';
    const raw    = data?.message ?? error.message;
    // Wrong password / wrong code: show the server's own message, not "session expired".
    const message = status === 401 && isCredentialEndpoint(error.config?.url)
      ? raw
      : friendlyMessage(status, code, raw, data?.details);

    // Field-level validation errors (bad phone/email/etc.) are expected and
    // already shown to the user verbatim above — no need to log those. Any
    // unexpected error (network failure, 500, unknown shape) gets logged in
    // full so it's visible in devtools even though the user only sees the
    // generic "try again" message.
    if (code !== 'VALIDATION_ERROR' && code !== 'CONFLICT' && code !== 'CONFLICT_ERROR' && !(status === 401 && isCredentialEndpoint(error.config?.url))) {
      console.error('[shiftify-api] request failed:', {
        url: error.config?.url,
        method: error.config?.method,
        status,
        code,
        message: raw,
        details: data?.details,
        error,
      });
    }

    throw new ApiError(status, code, message, data?.details);
  },
);

// ─── Typed helpers ────────────────────────────────────────────────────────────

type Envelope<T> = { data: T };

// Identical GETs that are in flight at the same moment share one network call (e.g. the header, a banner and the page all
// asking for /provider-org/branches, or React Strict Mode running an effect twice). Each caller still gets its own copy of the
// data. Any write clears the table so a refetch after a change is never answered by a request that started before it.
const inFlightGets = new Map<string, Promise<unknown>>();

// Double-click guard for every button in every role: an identical write (same method, URL, JSON body and user) that is still in
// flight is not sent again. The second caller waits for, and gets, the first call's result. Uploads (FormData/Blob) and calls with
// custom options are never shared, and once the call settles the next identical write goes through normally.
const inFlightWrites = new Map<string, Promise<unknown>>();

// Global busy lock: while any user-triggered write is running, <body data-writing> is set (after a short delay so quick calls do
// not flicker) and globals.css dims and disables the buttons in the page and in dialogs. Background calls are excluded.
let activeWrites = 0;
let writingTimer: ReturnType<typeof setTimeout> | undefined;
const BACKGROUND_WRITE = /\/(read|read-all|heartbeat|seen|presence)\/?(\?|$)/;
function trackWrite(url: string): () => void {
  if (typeof document === 'undefined' || BACKGROUND_WRITE.test(url)) return () => {};
  activeWrites += 1;
  if (activeWrites === 1) writingTimer = setTimeout(() => { document.body.dataset.writing = '1'; }, 120);
  let done = false;
  return () => {
    if (done) return;
    done = true;
    activeWrites -= 1;
    if (activeWrites <= 0) {
      activeWrites = 0;
      clearTimeout(writingTimer);
      delete document.body.dataset.writing;
    }
  };
}

function write<T>(method: 'post' | 'patch' | 'put' | 'delete', url: string, body?: unknown, config?: AxiosRequestConfig): Promise<T> {
  inFlightGets.clear();
  const send = () => {
    const release = trackWrite(url);
    const p = (method === 'delete'
      ? http.delete<Envelope<T>>(url, config)
      : http[method]<Envelope<T>>(url, body, config)).then((r) => r.data.data);
    p.then(release, release);
    return p;
  };
  const plainBody = body === undefined || body === null || (typeof body === 'object' && Object.getPrototypeOf(body) === Object.prototype) || Array.isArray(body);
  if (!plainBody || (config && Object.keys(config).length > 0)) return send();
  const key = `${method}|${getApiToken() ?? ''}|${url}|${body === undefined ? '' : JSON.stringify(body)}`;
  let shared = inFlightWrites.get(key) as Promise<T> | undefined;
  if (!shared) {
    shared = send();
    inFlightWrites.set(key, shared);
    const clear = () => { if (inFlightWrites.get(key) === shared) inFlightWrites.delete(key); };
    shared.then(clear, clear);
  }
  return shared.then((d) => (d !== null && typeof d === 'object' ? structuredClone(d) : d));
}

export const api = {
  get<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
    // Only plain GETs (optional params) are shared; anything with a signal, headers or other options goes straight through.
    const plain = !config || Object.keys(config).every((k) => k === "params");
    if (!plain) return http.get<Envelope<T>>(url, config).then((r) => r.data.data);
    const key = `${getApiToken() ?? ""}|${url}|${config?.params ? JSON.stringify(config.params) : ""}`;
    let shared = inFlightGets.get(key) as Promise<T> | undefined;
    if (!shared) {
      shared = http.get<Envelope<T>>(url, config).then((r) => r.data.data);
      inFlightGets.set(key, shared);
      const clear = () => { if (inFlightGets.get(key) === shared) inFlightGets.delete(key); };
      shared.then(clear, clear);
    }
    return shared.then((d) => (d !== null && typeof d === "object" ? structuredClone(d) : d));
  },
  post<T>(url: string, body?: unknown, config?: AxiosRequestConfig) {
    return write<T>('post', url, body, config);
  },
  patch<T>(url: string, body?: unknown, config?: AxiosRequestConfig) {
    return write<T>('patch', url, body, config);
  },
  delete<T>(url: string, config?: AxiosRequestConfig) {
    return write<T>('delete', url, undefined, config);
  },
  /** alias — some agent-written pages use api.del */
  del<T>(url: string, config?: AxiosRequestConfig) {
    return write<T>('delete', url, undefined, config);
  },
  /** alias — some agent-written pages use api.put */
  put<T>(url: string, body?: unknown, config?: AxiosRequestConfig) {
    return write<T>('put', url, body, config);
  },
};
