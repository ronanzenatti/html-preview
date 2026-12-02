import { mapRequest } from './map.js';
import { serveFile } from './serve.js';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  event.respondWith((async () => {
    let clientUrl = null;
    const id = event.clientId || event.resultingClientId;
    if (id) {
      const client = await self.clients.get(id);
      clientUrl = client ? client.url : null;
    }
    const info = mapRequest(req.url, clientUrl, self.location.origin);
    return info ? serveFile(info, req.url) : fetch(req);
  })());
});
