// Service worker: guarda o app no celular para abrir e funcionar sem internet.
// Ao publicar uma versão nova, troque o número da VERSAO (ver docs/MANUTENCAO.md).
const VERSAO = 'v1.6.0';
const CACHE_APP = `app-${VERSAO}`;
const CACHE_LEITOR = 'leitor-placa-v7'; // arquivos grandes do leitor; só muda se o Tesseract mudar

const APP = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'tema.js',
  'js/app.js', 'js/api.js', 'js/camera.js', 'js/config.js', 'js/fila.js', 'js/ocr.js', 'js/placa.js',
  'fonts/plus-jakarta-sans-latin-400-normal.woff2', 'fonts/plus-jakarta-sans-latin-600-normal.woff2',
  'fonts/plus-jakarta-sans-latin-700-normal.woff2', 'fonts/plus-jakarta-sans-latin-800-normal.woff2',
  'icons/icone-192.png', 'icons/icone-512.png', 'icons/icone-180.png',
  'icons/logo-clara.webp', 'icons/logo-escura.webp',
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

// ------------------------------------------------------------ envio em segundo plano
// Quando a internet volta, o Android acorda este código mesmo com o app fechado
// e ele manda a fila. Mesmo contrato e mesmo ID: a planilha nunca duplica.
self.addEventListener('sync', (e) => {
  // Mesma trava do app aberto: o app e o fundo nunca mandam a fila ao mesmo tempo.
  if (e.tag === 'enviar-lavagens') {
    e.waitUntil(self.navigator.locks ? self.navigator.locks.request('envio-lavagens', enviarDoFundo) : enviarDoFundo());
  }
});

function abrirBanco() {
  return new Promise((ok, falha) => {
    const req = indexedDB.open('controle-lavagem', 2);
    req.onupgradeneeded = (ev) => {
      const db = req.result;
      if (ev.oldVersion < 1) {
        const loja = db.createObjectStore('registros', { keyPath: 'id' });
        loja.createIndex('status', 'status');
        loja.createIndex('criadoEm', 'criadoEm');
      }
      if (ev.oldVersion < 2) db.createObjectStore('config');
    };
    req.onsuccess = () => ok(req.result);
    req.onerror = () => falha(req.error);
  });
}

function pedido(db, loja, modo, fazer) {
  return new Promise((ok, falha) => {
    const tx = db.transaction(loja, modo);
    const req = fazer(tx.objectStore(loja));
    tx.oncomplete = () => ok(req?.result);
    tx.onerror = () => falha(tx.error);
  });
}

async function paraBase64(blob) {
  if (!blob) return '';
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function enviarDoFundo() {
  const db = await abrirBanco();
  const acesso = await pedido(db, 'config', 'readonly', (l) => l.get('acesso'));
  if (!acesso?.token || !acesso?.url) return;
  const todos = (await pedido(db, 'registros', 'readonly', (l) => l.getAll()))
    .filter((r) => r.status !== 'enviado')
    .sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
  for (const r of todos) {
    const registro = {
      id: r.id, placa: r.placa, placaLida: r.placaLida, corrigida: r.corrigida, criadoEm: r.criadoEm,
      lavagens: r.lavagens, obs: r.obs, funcionario: r.funcionario,
      foto: await paraBase64(r.foto), mini: await paraBase64(r.mini),
    };
    const resp = await fetch(acesso.url, { // sem internet: dá erro e o Android tenta de novo depois
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ acao: 'registrar', token: acesso.token, registro }), redirect: 'follow',
    });
    const json = await resp.json();
    if (json.ok) {
      const atual = await pedido(db, 'registros', 'readonly', (l) => l.get(r.id));
      if (atual) await pedido(db, 'registros', 'readwrite', (l) => l.put({ ...atual, status: 'enviado', enviadoEm: new Date().toISOString(), foto: null, erro: '' }));
    } else if (json.erro === 'dados_invalidos') {
      const atual = await pedido(db, 'registros', 'readonly', (l) => l.get(r.id));
      if (atual) await pedido(db, 'registros', 'readwrite', (l) => l.put({ ...atual, status: 'erro', erro: json.mensagem }));
    } else if (json.erro === 'sessao') {
      return; // precisa entrar de novo; a fila espera o app abrir
    } else {
      throw new Error(json.mensagem || 'falha'); // planilha ocupada: tenta de novo depois
    }
  }
}
