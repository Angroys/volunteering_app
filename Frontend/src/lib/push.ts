import { api } from './api';

/** Phone and browser notifications that arrive with Relay closed. */

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** iPhones only allow this once the site is on the Home Screen. */
export const needsHomeScreen = () =>
  // iPads say they are a Mac, but no Mac has a touch screen.
  (/iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) && !window.matchMedia('(display-mode: standalone)').matches;

const current = async () => {
  if (!supported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
};

export const pushIsOn = async () => !!(await current());

export const supportsPush = supported;

const save = (sub: PushSubscription) => {
  const { endpoint, keys } = sub.toJSON();
  return api('/me/push', { body: { endpoint, p256dh: keys!.p256dh, auth: keys!.auth } });
};

/** After sign-in: this device now belongs to whoever signed in. */
export async function syncPush() {
  const sub = await current();
  if (sub) await save(sub);
}

/** Throws with a message that can be shown. */
export async function enablePush() {
  if (!supported()) throw new Error(needsHomeScreen() ? 'Add Relay to your Home Screen first' : 'This browser has no notifications');
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Allow notifications in your browser first');
  const { key } = await api<{ key: string }>('/public/push_key');
  await navigator.serviceWorker.register('/sw.js');
  const reg = await navigator.serviceWorker.ready;
  const raw = atob(key.replace(/-/g, '+').replace(/_/g, '/'));
  let sub: PushSubscription;
  try {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0)),
    });
  } catch {
    throw new Error('Your browser couldn’t turn notifications on');
  }
  try {
    await save(sub);
  } catch (e) {
    await sub.unsubscribe().catch(() => {}); // otherwise the switch would show on
    throw e;
  }
}

export async function disablePush() {
  const sub = await current();
  if (!sub) return;
  // The server first: once the browser forgets the address we can't name it.
  try {
    await api('/me/push/off', { body: { endpoint: sub.endpoint } });
  } finally {
    await sub.unsubscribe();
  }
}
