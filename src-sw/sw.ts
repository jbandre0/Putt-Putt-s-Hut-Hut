/// <reference lib="webworker" />
// Service worker: caches the app itself so it opens with no signal. Data is
// not cached here; the app keeps its own saved copy (src/data/offline.ts).
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'

declare let self: ServiceWorkerGlobalScope

cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)

// Every page of the app is index.html (hash routes), served from the cache.
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')))

// The "Reload" button in the app asks the waiting worker to take over.
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') void self.skipWaiting()
})
