import { supabase } from './supabase';

const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '/api';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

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
    throw new ApiError(
      res.status,
      typeof detail === 'string' && detail ? detail : Array.isArray(detail) ? 'Check the values you entered' : 'The server had a problem'
    );
  }
  return res;
}

export const api = async <T = unknown>(path: string, opts?: Options): Promise<T> =>
  (await request(path, opts)).json();

/** Uploaded photos live on the API; the built-in ones ship with the app. */
export const imageUrl = (path: string) => (path.startsWith('/public/') ? BASE + path : path);

export const apiText = async (path: string): Promise<string> => (await request(path)).text();
