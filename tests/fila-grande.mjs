// Celular com MUITA coisa guardada: N lavagens esperando sem internet (dias offline).
// Mede: abrir a lista, gravar mais uma, e mandar tudo quando a internet volta.
// Uso: node tests/fila-grande.mjs [quantidade]
import { createRequire } from 'node:module';
import { iniciar, estado } from './servidor-teste.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const N = Number(process.argv[2] || 3000);
const srv = await iniciar({ porta: 8792 });
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
await ctx.addInitScript(() => localStorage.setItem('lavagem.urlPlanilha', location.origin + '/exec'));
const p = await ctx.newPage();
const erros = []; p.on('pageerror', (e) => erros.push(e.message));
await p.goto('http://localhost:8792/');
await p.waitForSelector('#entrar-nome option:nth-child(2)', { state: 'attached' });
await p.selectOption('#entrar-nome', 'Carlos');
for (const d of '1234') await p.click(`#teclado button[data-n="${d}"]`);
await p.click('#entrar-botao');
await p.waitForSelector('#tela-nova:not([hidden])');
await ctx.setOffline(true);

const t0 = Date.now();
await p.evaluate(async (N) => {
  const fila = await import('./js/fila.js');
  const c = document.createElement('canvas'); c.width = 1600; c.height = 1200;
  const g = c.getContext('2d');
  for (let k = 0; k < 3000; k++) { g.fillStyle = `hsl(${k * 37 % 360},60%,50%)`; g.fillRect(Math.random() * 1600, Math.random() * 1200, 30, 30); }
  const foto = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.82));
  const m = document.createElement('canvas'); m.width = 300; m.height = 150; m.getContext('2d').drawImage(c, 0, 0, 300, 150);
  const mini = await new Promise((ok) => m.toBlob(ok, 'image/jpeg', 0.75));
  window.__tamanhoFoto = foto.size;
  window.__salvas = 0;
  for (let i = 0; i < N; i++) {
    const L = () => String.fromCharCode(65 + (i * 7 + 3) % 26);
    await fila.salvar({ id: crypto.randomUUID(), placa: `ABC${i % 10}D${String(i % 100).padStart(2, '0')}`, placaLida: '', corrigida: false,
      criadoEm: new Date(Date.now() - (N - i) * 60000).toISOString(), lavagens: ['Lavagem simples'], obs: '', funcionario: 'Carlos',
      foto: new Blob([foto], { type: 'image/jpeg' }), mini }).catch((e) => { window.__erroQuota = e.name; });
    if (window.__erroQuota) break;
    window.__salvas++;
  }
}, N);
const tamanho = await p.evaluate(() => window.__tamanhoFoto);
const salvas = await p.evaluate(() => window.__salvas);
const quota = await p.evaluate(() => window.__erroQuota || '');
if (quota) console.log(`memória cheia depois de ${salvas} lavagens (${quota}) — neste navegador de teste o limite é pequeno`);
const Nreal = salvas;
const est = await p.evaluate(async () => (await navigator.storage.estimate()));
console.log(`gravadas ${Nreal} lavagens sem internet em ${((Date.now() - t0) / 1000).toFixed(1)} s · foto de ${(tamanho / 1024).toFixed(0)} KB · ` +
  `espaço usado ${(est.usage / 1048576).toFixed(0)} MB de ${(est.quota / 1048576).toFixed(0)} MB permitidos`);

let t = Date.now();
await p.click('[data-tela="tela-registros"]');
await p.waitForFunction(() => document.querySelectorAll('#lista li').length >= 150, null, { timeout: 120000 });
const tLista = Date.now() - t;
console.log(`abrir a lista de registros com ${Nreal}: ${(tLista / 1000).toFixed(2)} s`);

t = Date.now();
await p.evaluate(async () => { const fila = await import('./js/fila.js'); await fila.contarPendentes(); });
console.log(`contar pendentes: ${((Date.now() - t) / 1000).toFixed(2)} s`);

t = Date.now();
await ctx.setOffline(false);
await p.evaluate(() => window.dispatchEvent(new Event('online')));
const pend = () => p.evaluate(async () => (await import('./js/fila.js')).contarPendentes());
for (let k = 0; k < 600 && (await pend()) > 0; k++) {
  await new Promise((ok) => setTimeout(ok, 2000));
  if (k % 30 === 29) await p.evaluate(() => window.dispatchEvent(new Event('online'))); // como o "tenta de novo a cada minuto"
}
const tEnvio = (Date.now() - t) / 1000;
console.log(`internet voltou: ${estado.linhas.length} enviadas em ${tEnvio.toFixed(0)} s (planilha imitada, sem a demora do Google)`);
const unicos = new Set(estado.linhas.map((l) => l.id)).size;
console.log(`${unicos === Nreal && estado.linhas.length === Nreal ? 'PASSOU' : 'FALHOU'}  todas chegaram uma vez só (${unicos}/${Nreal})`);
const errosReais = erros.filter((e) => !/importScripts.*tesseract/.test(e));
console.log(`${errosReais.length ? 'FALHOU' : 'PASSOU'}  sem erro de programa ${errosReais.slice(0, 2).join(' | ')}`);
const depois = await p.evaluate(async () => (await navigator.storage.estimate()).usage);
console.log(`espaço depois de enviar (fotos grandes apagadas do celular): ${(depois / 1048576).toFixed(0)} MB`);
await b.close(); srv.close(); process.exit(0);
