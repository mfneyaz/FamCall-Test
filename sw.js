/* FamCall HUD — Service Worker (Web Push + Offline Shell) */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: 'FamCall HUD', body: event.data ? event.data.text() : 'New activity' };
  }

  const isCall = data.type === 'call' || !!data.urgent;
  const title = data.title || 'FamCall HUD';
  const options = {
    body: data.body || 'Tap to open FamCall HUD',
    icon: './icon-512.png',
    badge: './icon-512.png',
    tag: data.tag || (isCall ? 'famcall-call' : 'famcall-msg'),
    renotify: true,
    requireInteraction: isCall,
    vibrate: isCall ? [350, 140, 350, 140, 450] : [180, 80, 180],
    data: {
      url: data.url || './',
      peerId: data.peerId || '',
      groupId: data.groupId || '',
      type: data.type || 'msg'
    }
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const payload = event.notification.data || {};
  const targetUrl = new URL(payload.url || './', self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin)) {
          client.postMessage({ type: 'PUSH_OPEN', payload });
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
