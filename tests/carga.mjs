// Teste de carga e caos: vários celulares ao mesmo tempo mandando lavagens
// para o Codigo.gs DE VERDADE (rodando com a imitação do Google), com a internet
// caindo, respostas que se perdem, planilha ocupada e o limite de 30 execuções
// simultâneas do Google. No fim confere: nada perdido, nada duplicado.
//
// Uso: node tests/carga.mjs [celulares] [lavagensPorCelular]
import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import { iniciar } from './servidor-teste.mjs';
import { ambiente } from './imitacao-google.mjs';

// aba do mês (ou a antiga 'Lavagens', se nada foi gravado ainda)
const abaLavagens = (abas) => [...abas.values()].find((a) => /^\d\d - /.test(a.nome)) ?? abas.get('Lavagens');


const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const CELULARES = Number(process.argv[2] || 12);
const POR_CELULAR = Number(process.argv[3] || 40);
const PORTA = 8790;
// Limite de execuções ao mesmo tempo do Google (30). LIMITE=8 simula um pico bem pior.
const LIMITE = Number(process.env.LIMITE || 30);
const BASE = `http://localhost:${PORTA}/?planilha=https://script.google.com/macros/s/TESTE/exec`;

// ---------------------------------------------------------------- planilha imitada
const opcoes = { travaLivre: true };
const amb = ambiente(opcoes);
const sal = 'sal-carga';
for (let i = 1; i <= CELULARES; i++) {
  amb.func.appendRow([`Lavador ${String(i).padStart(2, '0')}`, 'SIM', amb.g.PIN_ESCONDIDO, new Date(), amb.g.hash_(sal + ':1234'), sal]);
}

const conta = { chamadas: 0, limite30: 0, derrubadas: 0, ocupado: 0, maxSimultaneas: 0 };
let emExecucao = 0;
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const sorte = (p) => Math.random() < p;

async function caos(corpo, fase, resposta) {
  if (fase === 'antes') {
    conta.chamadas++;
    if (emExecucao >= LIMITE) { conta.limite30++; return { status: 429, texto: '<html>Muitas execuções simultâneas</html>' }; }
    emExecucao++;
    conta.maxSimultaneas = Math.max(conta.maxSimultaneas, emExecucao);
    try {
      // Apps Script real: 0,3 a 1,5 s por gravação (foto no Drive + linha)
      await espera(corpo.acao === 'registrar' ? 300 + Math.random() * 1200 : 100 + Math.random() * 200);
    } finally { emExecucao--; }
    opcoes.travaLivre = !sorte(0.08); // 8%: planilha ocupada
    if (!opcoes.travaLivre && corpo.acao === 'registrar') conta.ocupado++;
    return null;
  }
  // 8%: gravou, mas a resposta se perdeu no caminho (internet caiu na volta)
  if (corpo.acao === 'registrar' && resposta?.ok && sorte(0.08)) { conta.derrubadas++; return 'derrubar'; }
  return null;
}

// O app só aceita endereço do Google; no teste, o navegador desvia para cá.
const servidor = await iniciar({ porta: PORTA, api: amb.post, caos });

// ---------------------------------------------------------------- celulares
const navegador = await chromium.launch();
const idsCriados = new Set();
const erros = [];

async function celular(n) {
  const nome = `Lavador ${String(n).padStart(2, '0')}`;
  const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route('https://script.google.com/**', async (rota) => {
    try {
      const r = await fetch(`http://localhost:${PORTA}/exec`, { method: 'POST', body: rota.request().postData() });
      await rota.fulfill({ status: r.status, body: await r.text(), headers: { 'Content-Type': r.headers.get('content-type') || 'text/plain', 'Access-Control-Allow-Origin': '*' } });
    } catch { await rota.abort('connectionreset'); }
  });
  const pagina = await ctx.newPage();
  pagina.on("pageerror", (e) => erros.push(`${nome}: ${e.message} @ ${(e.stack || "").split("\n").slice(1, 3).join(" ").trim()}`));
  await pagina.goto(BASE);
  // Com a planilha lotada a lista de nomes e o "Entrar" podem falhar: o app tenta a lista
  // sozinho e a pessoa toca em Entrar de novo (aqui repetimos como ela faria).
  await pagina.waitForSelector('#entrar-nome option:nth-child(2)', { state: 'attached', timeout: 120000 });
  for (let t = 0; t < 20 && !(await pagina.isVisible('#tela-nova')); t++) {
    await pagina.selectOption('#entrar-nome', nome);
    for (const d of '1234') await pagina.click(`#teclado button[data-n="${d}"]`);
    await pagina.click('#entrar-botao');
    await pagina.waitForSelector('#tela-nova:not([hidden])', { timeout: 5000 }).catch(() => {});
  }
  await pagina.waitForSelector('#tela-nova:not([hidden])', { timeout: 1000 });

  // Metade dos celulares com o app aberto em 2 abas (o envio não pode duplicar).
  const segunda = n % 2 === 0 ? await ctx.newPage() : null;
  if (segunda) await segunda.goto(BASE);

  // Grava as lavagens com a internet caindo e voltando no meio.
  for (let i = 0; i < POR_CELULAR; i++) {
    if (i % 7 === 3) await ctx.setOffline(true);
    if (i % 7 === 6) await ctx.setOffline(false);
    const id = crypto.randomUUID();
    idsCriados.add(id);
    const L = () => String.fromCharCode(65 + Math.floor(Math.random() * 26));
    const D = () => Math.floor(Math.random() * 10);
    const placa = `${L()}${L()}${L()}${D()}${L()}${D()}${D()}`;
    await pagina.evaluate(async ({ id, placa, nome }) => {
      const fila = await import('./js/fila.js');
      const c = document.createElement('canvas'); c.width = 800; c.height = 600;
      const g = c.getContext('2d');
      for (let k = 0; k < 400; k++) { g.fillStyle = `hsl(${k * 37 % 360},60%,50%)`; g.fillRect(Math.random() * 800, Math.random() * 600, 40, 40); }
      const foto = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.82));
      const m = document.createElement('canvas'); m.width = 300; m.height = 150; m.getContext('2d').drawImage(c, 0, 0, 300, 150);
      const mini = await new Promise((ok) => m.toBlob(ok, 'image/jpeg', 0.75));
      await fila.salvar({ id, placa, placaLida: placa, corrigida: false, criadoEm: new Date().toISOString(),
        lavagens: ['Lavagem simples'], obs: '', funcionario: nome, foto, mini });
      window.dispatchEvent(new Event('online'));
    }, { id, placa, nome });
  }
  await ctx.setOffline(false);
  return { ctx, pagina, segunda, nome };
}

const inicio = Date.now();
const celulares = await Promise.all(Array.from({ length: CELULARES }, (_, i) => celular(i + 1)));
console.log(`gravadas ${idsCriados.size} lavagens em ${CELULARES} celulares (${((Date.now() - inicio) / 1000).toFixed(0)} s). Enviando...`);

// Espera todos esvaziarem a fila (o app reenvia sozinho; aqui só "cutucamos" como a internet voltando).
const pendentes = async () => (await Promise.all(celulares.map((c) => c.pagina.evaluate(async () => (await import('./js/fila.js')).contarPendentes())))).reduce((a, b) => a + b, 0);
let falta = await pendentes();
const limite = Date.now() + 10 * 60 * 1000;
while (falta > 0 && Date.now() < limite) {
  await Promise.all(celulares.flatMap((c) => [c.pagina, c.segunda].filter(Boolean)).map((p) => p.evaluate(() => window.dispatchEvent(new Event('online')))));
  await espera(3000);
  falta = await pendentes();
  process.stdout.write(`\r  faltam ${falta}   `);
}
const segundos = (Date.now() - inicio) / 1000;
console.log('');

// ---------------------------------------------------------------- conferência
const linhas = abaLavagens(amb.abas).dados.slice(1);
const ids = linhas.map((l) => l[11]);
const unicos = new Set(ids);
const perdidos = [...idsCriados].filter((id) => !unicos.has(id));
const fotos = amb.arquivos.length;

const resultados = [
  ['nenhuma lavagem perdida', perdidos.length === 0, `${perdidos.length} perdidas`],
  ['nenhuma linha duplicada', ids.length === unicos.size, `${ids.length} linhas, ${unicos.size} IDs`],
  ['todas chegaram na planilha', unicos.size === idsCriados.size, `${unicos.size}/${idsCriados.size}`],
  ['filas dos celulares vazias', falta === 0, `${falta} pendentes`],
  // O leitor de placa que começou a baixar com a internet caindo dá esse aviso e se recupera sozinho
  // (testado à parte: lê a placa normalmente quando a internet volta).
  ['sem erro de programa no app', erros.filter((e) => !/tesseract/.test(e)).length === 0,
    erros.filter((e) => !/tesseract/.test(e)).slice(0, 3).join(' | ')],
  ['fotos no Drive sem repetir', fotos === unicos.size, `${fotos} fotos para ${unicos.size} linhas`],
];
let falhou = 0;
for (const [nome, ok, det] of resultados) { if (!ok) falhou++; console.log(`${ok ? 'PASSOU' : 'FALHOU'}  ${nome}  ${det}`); }
console.log(`\n${idsCriados.size} lavagens, ${CELULARES} celulares, ${segundos.toFixed(0)} s no total ` +
  `(${(idsCriados.size / segundos * 60).toFixed(0)} por minuto).`);
console.log(`Chamadas: ${conta.chamadas} · recusadas pelo limite de ${LIMITE}: ${conta.limite30} · respostas perdidas: ${conta.derrubadas} · ` +
  `planilha ocupada: ${conta.ocupado} · máximo ao mesmo tempo: ${conta.maxSimultaneas}`);

await navegador.close();
servidor.close();
process.exit(falhou ? 1 : 0);
