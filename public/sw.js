'use strict';
// Service worker do backoffice: mostra as notificações push de pedidos novos
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (ev) => ev.waitUntil(self.clients.claim()));

self.addEventListener('push', (ev) => {
  let d = {};
  try { d = ev.data ? ev.data.json() : {}; } catch { d = { corpo: ev.data && ev.data.text() }; }
  ev.waitUntil(self.registration.showNotification(d.titulo || 'Prime Sushi', {
    body: d.corpo || 'Há novidades nos pedidos.',
    tag: d.etiqueta || 'primesushi',
    renotify: true,
    requireInteraction: true,
    icon: 'marca/icone-192.png',
    badge: 'marca/icone-192.png',
    data: { url: d.url || 'admin.html' },
  }));
});

self.addEventListener('notificationclick', (ev) => {
  ev.notification.close();
  const alvo = new URL(ev.notification.data && ev.notification.data.url || 'admin.html', self.registration.scope).href;
  ev.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((janelas) => {
    for (const j of janelas) if (j.url.split('#')[0] === alvo) return j.focus();
    return self.clients.openWindow(alvo);
  }));
});
