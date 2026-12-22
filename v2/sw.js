// Zapisuje całą aplikację w przeglądarce, żeby działała bez sieci.
const MANIFEST = {"version":"52d8cc13d426","bytes":51669361,"assets":["app.js","calc.py","index.html","py/numpy-2.4.6-cp314-cp314-pyemscripten_2026_0_wasm32.whl","py/packaging-26.1-py3-none-any.whl","py/pandas-3.0.2-cp314-cp314-pyemscripten_2026_0_wasm32.whl","py/patsy-1.0.2-py2.py3-none-any.whl","py/pyodide-lock.json","py/pyodide.asm.mjs","py/pyodide.asm.wasm","py/pyodide.mjs","py/python_dateutil-2.9.0.post0-py2.py3-none-any.whl","py/python_stdlib.zip","py/pytz-2026.1.post1-py2.py3-none-any.whl","py/scipy-1.18.0-cp314-cp314-pyemscripten_2026_0_wasm32.whl","py/six-1.17.0-py2.py3-none-any.whl","py/statsmodels-0.14.6-cp314-cp314-pyemscripten_2026_0_wasm32.whl","style.css","worker.js"]};
const CACHE = `edge-probe-${MANIFEST.version}`;
// GitHub Pages nie pozwala ustawić nagłówków, a worker nie dziedziczy CSP z tagu meta strony.
// Dlatego politykę dokłada service worker.
const CSP = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self'; style-src 'self'; img-src 'self' data:";

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(MANIFEST.assets.map((name) => new Request(name, { cache: 'no-cache' })));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith('edge-probe-') && key !== CACHE) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  const name = url.pathname.slice(new URL(self.registration.scope).pathname.length) || 'index.html';
  if (url.origin !== self.location.origin || !MANIFEST.assets.includes(name)) return;
  event.respondWith(
    (async () => {
      const hit = await (await caches.open(CACHE)).match(name);
      if (!hit) return fetch(event.request);
      const headers = new Headers(hit.headers);
      headers.set('Content-Security-Policy', CSP);
      return new Response(hit.body, { status: hit.status, headers });
    })(),
  );
});
