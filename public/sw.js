/* Service worker de NoteSnap : rend l'app utilisable hors connexion pour ce qui a déjà été chargé.
   Aucune donnée d'élève ne passe par ici : seulement les fichiers de l'application. */
const VERSION = 'notesnap-v1'
const SHELL = ['/', '/manifest.webmanifest', '/favicon.svg', '/icons/icon-192.png', '/icons/icon-512.png']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

async function put(request, response) {
  if (response.ok && response.type === 'basic') {
    const cache = await caches.open(VERSION)
    await cache.put(request, response.clone())
  }
  return response
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  // Fonctions serveur : jamais en cache, sinon « IA disponible ? » garderait une ancienne réponse.
  if (url.pathname.startsWith('/api/')) return

  // Pages : le réseau d'abord (version à jour), sinon l'application déjà en cache.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => put('/', response))
        .catch(async () => (await caches.match('/')) ?? Response.error()),
    )
    return
  }

  // Fichiers à nom unique (assets hachés, moteur OCR, polices) : le cache d'abord, ils ne changent pas.
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/ocr/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.match(request).then((hit) => hit ?? fetch(request).then((response) => put(request, response))),
    )
    return
  }

  // Le reste (exemple, manifeste) : le cache tout de suite, mis à jour en arrière-plan.
  event.respondWith(
    caches.match(request).then((hit) => {
      const network = fetch(request).then((response) => put(request, response)).catch(() => hit)
      return hit ?? network
    }),
  )
})
