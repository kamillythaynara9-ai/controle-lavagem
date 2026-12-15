// Service worker: guarda o app no celular para abrir e funcionar sem internet.
// Ao publicar uma versão nova, troque o número da VERSAO (ver docs/MANUTENCAO.md).
const VERSAO = 'v1.0.0';
const CACHE_APP = `app-${VERSAO}`;
const CACHE_LEITOR = 'leitor-placa-v7'; // arquivos grandes do leitor; só muda se o Tesseract mudar

const APP = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/api.js', 'js/camera.js', 'js/config.js', 'js/fila.js', 'js/ocr.js', 'js/placa.js',
  'fonts/plus-jakarta-sans-latin-400-normal.woff2', 'fonts/plus-jakarta-sans-latin-600-normal.woff2',
  'fonts/plus-jakarta-sans-latin-700-normal.woff2', 'fonts/plus-jakarta-sans-latin-800-normal.woff2',
  'icons/icone-192.png', 'icons/icone-512.png', 'icons/icone-180.png',
];
const LEITOR = ['vendor/tesseract/tesseract.min.js', 'vendor/tesseract/worker.min.js', 'vendor/tesseract/lang/eng.traineddata.gz'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    await (await caches.open(CACHE_APP)).addAll(APP);
    await (await caches.open(CACHE_LEITOR)).addAll(LEITOR);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const nome of await caches.keys()) if (nome !== CACHE_APP && nome !== CACHE_LEITOR) await caches.delete(nome);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // planilha: sempre direto, nunca do cache
  if (url.pathname.includes('/vendor/')) { e.respondWith(primeiroCache(req, CACHE_LEITOR)); return; }
  e.respondWith(primeiroRede(req));
});

async function primeiroCache(req, nomeCache) {
  const cache = await caches.open(nomeCache);
  const achou = await cache.match(req, { ignoreSearch: true });
  if (achou) return achou;
  const resp = await fetch(req);
  if (resp.ok) cache.put(req, resp.clone());
  return resp;
}

// Tenta a versão nova pela internet por até 3 s; se não der, usa a guardada.
async function primeiroRede(req) {
  const cache = await caches.open(CACHE_APP);
  const rede = fetch(req).then((resp) => { if (resp.ok) cache.put(req, resp.clone()); return resp; });
  const tempo = new Promise((ok) => setTimeout(ok, 3000));
  try {
    const r = await Promise.race([rede, tempo.then(() => null)]);
    if (r) return r;
  } catch { /* sem internet */ }
  const guardada = await cache.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' && await cache.match('index.html'));
  if (guardada) return guardada;
  return rede;
}
