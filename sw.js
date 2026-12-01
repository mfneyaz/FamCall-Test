const CACHE_NAME = 'famcall-hud-v6';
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
  const callId = data.callId || '';
  const peerId = data.peerId || '';
  const targetUrl =
    data.url ||
    (callId
      ? `./index.html?incomingCall=${encodeURIComponent(callId)}&chat=${encodeURIComponent(peerId)}`
      : peerId
        ? `./index.html?chat=${encodeURIComponent(peerId)}`
        : './index.html');

  const options = {
    body: data.body || (isCall ? 'Incoming family call — tap to answer' : 'New encrypted message'),
    tag: data.tag || (callId ? `call-${callId}` : `chat-${peerId || 'general'}`),
    renotify: true,
    requireInteraction: isCall,
    vibrate: isCall ? [400, 150, 400, 150, 450, 150, 450] : [180, 90, 180],
    data: {
      url: targetUrl,
      callId,
      peerId,
      type: data.type || 'msg'
    },
    actions: isCall
      ? [
          { action: 'answer', title: 'Answer' },
          { action: 'decline', title: 'Decline' }
        ]
      : [{ action: 'open', title: 'Open Chat' }]
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

/* Notification Tap / Action Handler */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const action = event.action || '';
  const payload = { ...(event.notification.data || {}), action };
  let rawTarget = payload.url || './index.html';
  if (payload.callId && action) {
    const sep = rawTarget.includes('?') ? '&' : '?';
    rawTarget = `${rawTarget}${sep}callAction=${encodeURIComponent(action)}`;
  }
  const targetUrl = new URL(rawTarget, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsList) => {
      for (const client of clientsList) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          client.postMessage({ type: 'PUSH_OPEN', payload });
          if (action === 'decline') return;
          return client.focus();
        }
      }
      if (action === 'decline' && !payload.callId) return;
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
