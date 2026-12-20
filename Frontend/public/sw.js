// Shows pushes from the Relay server and opens the right page on a tap.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  const { title = 'Relay', body = '', url = '/' } = e.data ? e.data.json() : {};
  e.waitUntil(self.registration.showNotification(title, {
    body, icon: '/images/icon-192.png', badge: '/images/icon-192.png', data: { url },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const to = new URL(e.notification.data.url, self.location.origin);
  const url = to.origin === self.location.origin ? to.href : self.location.origin;
  e.waitUntil((async () => {
    // Only tabs this worker controls: the others refuse navigate().
    const [tab] = await self.clients.matchAll({ type: 'window' });
    if (tab) {
      await tab.focus();
      return tab.navigate(url);
    }
    return self.clients.openWindow(url);
  })());
});
