/* FamCall HUD Service Worker — Native Web Push & Offline Shell Cache */
const CACHE_NAME = 'famcall-hud-v5';
const SHELL_ASSETS = ['./', './index.html', './manifest.json'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== location.origin) return;

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});

/* Incoming Web Push Handler (Supports 1-to-1 Calls, Group Mesh Calls & Messages) */
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: 'FamCall HUD', body: event.data ? event.data.text() : 'New notification' };
  }

  const isCall = data.type === 'call' || !!data.callId || !!data.urgent;
  const title = data.title || 'FamCall HUD';
  const targetUrl =
    data.url ||
    (data.callId
      ? `./index.html?incomingCall=${encodeURIComponent(data.callId)}&chat=${encodeURIComponent(data.peerId || '')}`
      : data.peerId
        ? `./index.html?chat=${encodeURIComponent(data.peerId)}`
        : './index.html');

  const options = {
    body: data.body || (isCall ? 'Incoming family call — tap to answer' : 'New encrypted message'),
    tag: data.tag || (data.callId ? `call-${data.callId}` : `chat-${data.peerId || 'general'}`),
    renotify: true,
    requireInteraction: isCall,
    vibrate: isCall ? [400, 150, 400, 150, 450, 150, 450] : [180, 90, 180],
    data: {
      url: targetUrl,
      callId: data.callId || '',
      peerId: data.peerId || '',
      type: data.type || 'msg'
    },
    actions: isCall
      ? [
          { action: 'answer', title: 'Answer' },
          { action: 'dismiss', title: 'Dismiss' }
        ]
      : [{ action: 'open', title: 'Open Chat' }]
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

/* Notification Tap / Action Handler */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'dismiss') return;

  const payload = event.notification.data || {};
  const targetUrl = new URL(payload.url || './index.html', self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsList) => {
      for (const client of clientsList) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          client.postMessage({ type: 'PUSH_OPEN', payload });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
