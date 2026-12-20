import { api, ApiError } from './api';

// Vercel refuses request bodies over 4.5 MB, so bigger imports go up in parts
// and the server joins them.
const PART = 4 * 1024 * 1024;
export const MAX_FILE = 20 * 1024 * 1024;
// The server deletes parts after a day. An older upload may have lost its first ones.
const KEEP_MS = 12 * 60 * 60_000;

interface Upload { id: string; started: number; sent: number; running?: Promise<string> }

// The preview, the import and any retry use the same upload.
const uploads = new WeakMap<File, Upload>();
const removed = new WeakSet<File>();

/** Deletes the parts already on the server: they hold personal data. */
function drop(file: File) {
  const up = uploads.get(file);
  if (!up) return;
  uploads.delete(file);
  Promise.resolve(up.running).catch(() => {})
    .then(() => api(`/organizer/uploads/${up.id}`, { method: 'DELETE' }))
    .catch(() => {}); // the server clears them after a day anyway
}

/** The person took these files out of the import. */
export const removeUploads = (files: File[]) => files.forEach((f) => { removed.add(f); drop(f); });

async function send(file: File, up: Upload): Promise<string> {
  for (; up.sent * PART < file.size; up.sent++) {
    if (removed.has(file)) throw new Error('This file was removed');
    await api(`/organizer/uploads/${up.id}/${up.sent}`, { method: 'PUT', raw: file.slice(up.sent * PART, (up.sent + 1) * PART) });
  }
  return up.id;
}

function upload(file: File): Promise<string> {
  let up = uploads.get(file);
  if (!up || (!up.running && Date.now() - up.started > KEEP_MS)) {
    drop(file);
    up = { id: crypto.randomUUID(), started: Date.now(), sent: 0 };
    uploads.set(file, up);
  }
  const mine = up;
  return (mine.running ??= send(file, mine).finally(() => { mine.running = undefined; }));
}

async function filesForm(files: File[]): Promise<FormData> {
  const form = new FormData();
  if (files.reduce((n, f) => n + f.size, 0) <= PART) {
    files.forEach((f) => form.append('files', f));
    return form;
  }
  const refs = [];
  for (const f of files) refs.push({ id: await upload(f), name: f.name });
  form.append('uploads', JSON.stringify(refs));
  return form;
}

/** Sends the files with these fields. Files that expired on the server go up once more. */
export async function postFiles<T>(path: string, files: File[], fields: Record<string, string> = {}): Promise<T> {
  let used: (Upload | undefined)[] = [];
  const post = async () => {
    const form = await filesForm(files);
    used = files.map((f) => uploads.get(f));
    Object.entries(fields).forEach(([k, v]) => form.append(k, v));
    return api<T>(path, { form });
  };
  try {
    return await post();
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 410) || files.some((f) => removed.has(f))) throw e;
    files.forEach((f, i) => { if (uploads.get(f) === used[i]) drop(f); });
    return post();
  }
}
