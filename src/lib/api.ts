let inMemoryToken: string | null = null;
let demoModeActive = false;
let guestTokenRequest: Promise<string> | null = null;

const GUEST_MODE_KEY = 'vellum_demo_mode';
const GUEST_TOKEN_KEY = 'vellum_guest_token';

export function setApiAuthToken(token: string | null) {
  inMemoryToken = token;
}

/** Guest mode: the visitor uses a private workspace without signing in. */
export function setDemoWorkspaceActive(active: boolean) {
  demoModeActive = active;
  try {
    if (active) {
      sessionStorage.setItem(GUEST_MODE_KEY, '1');
    } else {
      sessionStorage.removeItem(GUEST_MODE_KEY);
    }
  } catch {
    // ignore storage restriction
  }
}

export function isDemoWorkspaceActive(): boolean {
  if (demoModeActive) return true;
  try {
    return sessionStorage.getItem(GUEST_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

function readStoredGuestToken(): string | null {
  try {
    return localStorage.getItem(GUEST_TOKEN_KEY);
  } catch {
    return null;
  }
}

function forgetGuestToken() {
  guestTokenRequest = null;
  try {
    localStorage.removeItem(GUEST_TOKEN_KEY);
  } catch {
    // ignore storage restriction
  }
}

/**
 * Returns this browser's guest workspace token, creating one on first use.
 * The token is signed by the server, so guests can only ever reach their own work.
 */
async function ensureGuestToken(): Promise<string> {
  const stored = readStoredGuestToken();
  if (stored) return stored;
  if (!guestTokenRequest) {
    guestTokenRequest = fetch('/api/guest/session', { method: 'POST' })
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!res.ok || typeof body?.token !== 'string') {
          throw new Error(body?.error || 'Could not open a guest workspace. Please try again.');
        }
        try {
          localStorage.setItem(GUEST_TOKEN_KEY, body.token);
        } catch {
          // storage blocked: the token lives for this page only
        }
        return body.token as string;
      })
      .catch((err) => {
        guestTokenRequest = null;
        throw err;
      });
  }
  return guestTokenRequest;
}

function getLocalDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function buildHeaders(options: RequestInit, jsonByDefault: boolean): Promise<{ headers: Headers; usedGuest: boolean }> {
  const headers = new Headers(options.headers || {});
  if (jsonByDefault && !headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('x-client-date', getLocalDateString());

  let usedGuest = false;
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  } else if (isDemoWorkspaceActive()) {
    headers.set('x-guest-token', await ensureGuestToken());
    usedGuest = true;
  }
  return { headers, usedGuest };
}

/** Sends a request; if a stored guest token was rejected, gets a fresh one and retries once. */
async function send(url: string, options: RequestInit, jsonByDefault: boolean): Promise<Response> {
  const first = await buildHeaders(options, jsonByDefault);
  const res = await fetch(url, { ...options, headers: first.headers });
  if (res.status === 401 && first.usedGuest) {
    const body = await res.clone().json().catch(() => null);
    if (body?.code !== 'guest_invalid') return res;
    forgetGuestToken();
    const retry = await buildHeaders(options, jsonByDefault);
    return fetch(url, { ...options, headers: retry.headers });
  }
  return res;
}

export async function apiFetch<T = any>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await send(url, options, true);

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    if (contentType.includes('application/json')) {
      const errJson = await res.json().catch(() => null);
      if (errJson?.error) message = errJson.error;
    }
    throw new Error(message);
  }

  if (contentType.includes('application/json')) {
    return res.json() as Promise<T>;
  }
  return res as unknown as T;
}

export async function apiDownloadBlob(url: string, options: RequestInit = {}): Promise<Blob> {
  const res = await send(url, options, Boolean(options.body));
  if (!res.ok) {
    const errJson = await res.json().catch(() => null);
    throw new Error(errJson?.error || `Export failed (${res.status})`);
  }
  return res.blob();
}
