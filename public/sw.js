self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

// Browsers require a fetch handler before they offer installation. Requests still go straight to the network.
self.addEventListener('fetch', () => {})
