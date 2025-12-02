const CACHE_NAME = 'clientes-planificador-v1';
const OFFLINE_URL = '/index.html';

const PRECACHE = [
  '/',
  '/index.html',
  '/manifest.json',

  //* CSS locales
  '/css/style.css',
  '/css/bootstrap5.min.css',

  //* JS locales
  '/js/app.js',
  '/js/jquery-3.7.1.min.js',
  '/js/jquery-ui.min.js',


];

// INSTALACIÓN — Guarda en caché los archivos definidos
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('Precaching...');
      return cache.addAll(PRECACHE);
    })
  );
  self.skipWaiting();
});

// ACTIVACIÓN — Limpia cachés antiguas
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            console.log('Eliminando caché vieja:', key);
            return caches.delete(key);
          }
        })
      )
    )
  );
  self.clients.claim();
});

// FETCH — Estrategia network-first con fallback a caché
self.addEventListener('fetch', (event) => {
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        // Respuesta válida → guardar en caché
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, clone);
        });
        return response;
      })
      .catch(() => {
        // Si falla la red → buscar en caché
        return caches.match(event.request).then((cached) => {
          return cached || caches.match(OFFLINE_URL);
        });
      })
  );
});
