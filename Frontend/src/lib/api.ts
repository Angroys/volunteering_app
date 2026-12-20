import { hasPhrase } from '../i18n/tr';
import { supabase } from './supabase';

const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '/api';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Messages written for people have a phrase. The rest are for developers, so only the status counts. */
const readable = (status: number, detail: unknown) => {
  if (typeof detail === 'string' && hasPhrase(detail)) return detail;
  if (Array.isArray(detail)) return 'Check the values you entered';
  if (status === 401) return 'Your session has ended. Sign in again.';
  if (status === 403) return 'not allowed';
  if (status === 404) return 'not found';
  if (status === 413) return 'That’s too large to send';
  if (status === 429) return 'Too many tries. Wait a few minutes and try again.';
  return status >= 500 ? 'The server had a problem' : 'That didn’t work. Try again in a minute.';
};

interface Options {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  form?: FormData;
  /** Bytes, sent as they are. */
  raw?: Blob;
}

async function request(path: string, { method, body, form, raw }: Options = {}): Promise<Response> {
  const { data } = await supabase.auth.getSession();
  const headers: Record<string, string> = {};
  if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (raw) headers['Content-Type'] = 'application/octet-stream';

  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method: method ?? (body !== undefined || form ? 'POST' : 'GET'),
      headers,
      body: raw ?? form ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
  } catch {
    throw new ApiError(0, 'Can’t reach the server');
  }
  if (!res.ok) {
    const detail = await res.json().then((j) => j.detail).catch(() => null);
    throw new ApiError(res.status, readable(res.status, detail));
  }
  return res;
}

export const api = async <T = unknown>(path: string, opts?: Options): Promise<T> =>
  (await request(path, opts)).json();

/** Uploaded photos live on the API; the built-in ones ship with the app. */
export const imageUrl = (path: string) => (path.startsWith('/public/') ? BASE + path : path);

export const apiText = async (path: string): Promise<string> => (await request(path)).text();
