// Teste de ponta a ponta no Chromium (Playwright), simulando um celular.
// Uso: node tests/e2e.mjs [ocr|fluxo|telas|tudo]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs';
import path from 'node:path';
import { iniciar, estado } from './servidor-teste.mjs';

const BASE = 'http://localhost:8787/';
const modo = process.argv[2] || 'tudo';
const FOTOS = process.env.FOTOS_DIR || 'tests/fotos';
const SAIDA = 'tests/saida';
fs.mkdirSync(SAIDA, { recursive: true });
// vídeo falso da câmera (precisa do ffmpeg instalado)
if (!fs.existsSync(`${SAIDA}/camera.y4m`)) {
  const { execFileSync } = await import('node:child_process');
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-loop', '1', '-i', 'tests/camera-cena.jpg', '-t', '2', '-vf', 'fps=10', '-pix_fmt', 'yuv420p', `${SAIDA}/camera.y4m`]);
}
const srv = await iniciar();
const resultado = [];
const ok = (nome, passou, extra = '') => { resultado.push({ nome, passou, extra }); console.log(`${passou ? 'PASSOU' : 'FALHOU'}  ${nome} ${extra}`); };

async function novoCelular(browser, opcoes = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true,
    permissions: ['camera'], ...opcoes });
  await ctx.addInitScript(() => localStorage.setItem('lavagem.urlPlanilha', location.origin + '/exec'));
  const page = await ctx.newPage();
  page.erros = [];
  page.on('pageerror', (e) => page.erros.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.erros.push(m.text()); });
  page.on('dialog', (d) => d.accept());
  return { ctx, page };
}

async function digitarPin(page, pin) {
  for (const n of pin) await page.click(`#teclado button[data-n="${n}"]`);
}

async function entrar(page, nome = 'Carlos', pin = '1234') {
  await page.goto(BASE);
  await page.waitForSelector('#entrar-nome option:nth-child(2)', { state: 'attached' });
  await page.selectOption('#entrar-nome', nome);
  await digitarPin(page, pin);
  await page.click('#entrar-botao');
  await page.waitForSelector('#tela-nova:not([hidden])');
  await page.waitForSelector('#opcoes-lavagem .opcao', { state: 'attached' });
}

async function fotoDeArquivo(page, arquivo) {
  const antes = await page.getAttribute('#previa-mini', 'src');
  await page.setInputFiles('#arquivo-foto', arquivo);
  // espera a foto NOVA aparecer (cada foto tem um endereço novo)
  await page.waitForFunction((a) => document.getElementById('previa-mini').getAttribute('src') !== a, antes, { timeout: 15000 });
  await page.waitForSelector('#lendo', { state: 'hidden', timeout: 90000 });
  return page.inputValue('#placa');
}

async function registrar(page, arquivo, tipo = 'Lavagem completa', placaManual) {
  const lida = await fotoDeArquivo(page, arquivo);
  if (placaManual) await page.fill('#placa', placaManual);
  await page.click(`#opcoes-lavagem label:has-text("${tipo}")`);
  await page.click('#btn-salvar');
  await page.waitForSelector('#passo-foto:not([hidden])');
  return lida;
}

const browser = await chromium.launch({ args: [
  '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
  `--use-file-for-fake-video-capture=${path.resolve('tests/saida/camera.y4m')}`,
] });

try {
  if (modo === 'ocr' || modo === 'tudo') {
    const { ctx, page } = await novoCelular(browser);
    await entrar(page);
    let acertos = 0;
    const arquivos = fs.readdirSync(FOTOS).filter((f) => f.endsWith('.jpg')).sort();
    for (const f of arquivos) {
      const esperado = f.replace(/^\d+_|\.jpg$/g, '');
      const t0 = Date.now();
      const lida = (await fotoDeArquivo(page, path.join(FOTOS, f))).replace('-', '');
      const certo = lida === esperado;
      if (certo) acertos++;
      console.log(`   ${f}: leu "${lida}" ${certo ? 'certo' : 'ERRADO'} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    }
    ok('leitura automática nas fotos de teste', acertos >= Math.ceil(arquivos.length * 0.7), `${acertos}/${arquivos.length}`);
    ok('sem erros no console (OCR)', page.erros.length === 0, page.erros.join(' | '));
    await ctx.close();
  }

  if (modo === 'camera' || modo === 'tudo') {
    const { ctx, page } = await novoCelular(browser);
    await entrar(page);
    await page.click('#btn-fotografar');
    await page.waitForFunction(() => document.getElementById('video').videoWidth > 0, null, { timeout: 15000 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${SAIDA}/camera.png` });
    const botoesZoom = await page.$$eval('#zoom button', bs => bs.map(b => b.textContent.trim()));
    const visivel = await page.$eval('#zoom', z => !z.hidden);
    if (visivel) {
      await page.click('#zoom button:last-child');
      const z3 = await page.evaluate(() => [document.getElementById('zoom-valor').textContent, getComputedStyle(document.getElementById('video')).transform]);
      ok('zoom vai até 3x (botões e zoom digital)', botoesZoom.at(-1) === '3x' && z3[0].startsWith('3') && z3[1] !== 'none', `${botoesZoom.join(' ')} · ${z3[0]} · ${z3[1]}`);
      await page.click('#zoom button:first-child');
    } else ok('zoom vai até 3x (botões e zoom digital)', false, 'botões de zoom escondidos');
    const viewport = await page.$eval('meta[name=viewport]', m => m.content);
    ok('pinça não aumenta o app inteiro', /user-scalable=no/.test(viewport) && /maximum-scale=1/.test(viewport));
    await page.click('#btn-capturar');
    await page.waitForSelector('#form-lavagem:not([hidden])');
    await page.waitForFunction(() => document.getElementById('lendo').hidden && document.getElementById('placa-dica').textContent !== 'Lendo a placa…', null, { timeout: 90000 });
    const lida = (await page.inputValue('#placa')).replace('-', '');
    ok('câmera ao vivo + moldura lê a placa', lida === 'RIO2A18', `leu "${lida}"`);
    await ctx.close();
  }

  if (modo === 'fluxo' || modo === 'tudo') {
    estado.linhas.length = 0;
    const { ctx, page } = await novoCelular(browser);
    await entrar(page);
    // 1) online: salva e vai para a planilha
    await registrar(page, `${FOTOS}/00_RIO2A18.jpg`);
    await page.waitForFunction(() => document.getElementById('situacao-texto').textContent === 'Enviado', null, { timeout: 20000 });
    ok('online: lavagem chega na planilha', estado.linhas.length === 1 && estado.linhas[0].placa === 'RIO2A18',
      JSON.stringify(estado.linhas.map((l) => [l.placa, l.lavagens, l.funcionario, l.fotoBytes, l.miniBytes])));

    // 2) sem internet: guarda na fila, nada sai
    await ctx.setOffline(true);
    await registrar(page, `${FOTOS}/02_FKX8152.jpg`, 'Lavagem simples');
    await registrar(page, `${FOTOS}/03_QOP4E90.jpg`, 'Lavagem com cera');
    const txt = await page.textContent('#situacao-texto');
    ok('sem internet: 2 ficam na fila', txt.includes('2 na fila') && estado.linhas.length === 1, txt);

    // 3) fecha e abre o app SEM internet (queda de luz / celular reiniciado)
    await page.reload();
    await page.waitForSelector('#tela-nova:not([hidden])');
    const txt2 = await page.textContent('#situacao-texto');
    ok('app abre sem internet e a fila continua lá', txt2.includes('2 na fila'), txt2);
    await page.screenshot({ path: `${SAIDA}/offline-depois-de-reabrir.png` });

    // 4) internet volta: envia sozinho, sem duplicar
    await ctx.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await page.waitForFunction(() => document.getElementById('situacao-texto').textContent === 'Enviado', null, { timeout: 30000 });
    ok('internet volta: envia tudo sozinho', estado.linhas.length === 3, `${estado.linhas.length} linhas`);

    // 5) a resposta se perde no caminho (planilha salvou, celular não soube) -> reenvio não duplica
    estado.derrubarProxima = true;
    await registrar(page, `${FOTOS}/05_PNB7C44.jpg`);
    await page.waitForTimeout(1500);
    const antes = estado.linhas.length;
    await page.click('[data-tela="tela-registros"]');
    await page.click('#btn-enviar').catch(() => {});
    await page.waitForFunction(() => document.getElementById('situacao-texto').textContent === 'Enviado', null, { timeout: 30000 });
    const pnb = estado.linhas.filter((l) => l.placa === 'PNB7C44').length;
    ok('resposta perdida + reenvio = sem duplicar', antes === 4 && pnb === 1 && estado.linhas.length === 4, `linhas=${estado.linhas.length}, PNB7C44=${pnb}`);

    // 6) correção manual da placa é registrada
    await page.click('[data-tela="tela-nova"]');
    await registrar(page, `${FOTOS}/06_DEF1G06.jpg`, 'Lavagem de motor', 'XYZ9K88');
    await page.waitForFunction(() => document.getElementById('situacao-texto').textContent === 'Enviado', null, { timeout: 30000 });
    const ult = estado.linhas.at(-1);
    ok('placa corrigida à mão vai marcada', ult.placa === 'XYZ9K88' && ult.corrigida === true, JSON.stringify({ placa: ult.placa, lida: ult.placaLida, corrigida: ult.corrigida }));

    // 7) campo da placa não aceita símbolos; placa fora do padrão não salva
    await fotoDeArquivo(page, `${FOTOS}/07_MKL5509.jpg`);
    await page.fill('#placa', '');
    await page.type('#placa', 'ab@#c12345');
    const v = await page.inputValue('#placa');
    ok('campo da placa só aceita letras e números', v === 'ABC-1234', v);
    await page.fill('#placa', 'AB12345');
    await page.click('#opcoes-lavagem label:has-text("Lavagem simples")');
    await page.click('#btn-salvar');
    const erroTxt = await page.textContent('#lavagem-erro');
    ok('placa fora do padrão não é salva', /Confira a placa/.test(erroTxt), erroTxt);
    // 8) aviso de placa repetida
    await page.fill('#placa', 'RIO2A18');
    await page.waitForSelector('#aviso-repetida:not([hidden])');
    ok('avisa placa repetida', true);
    await page.screenshot({ path: `${SAIDA}/aviso-repetida.png`, fullPage: true });

    // 9) PIN errado
    const { ctx: c2, page: p2 } = await novoCelular(browser);
    await p2.goto(BASE);
    await p2.waitForSelector('#entrar-nome option:nth-child(2)', { state: 'attached' });
    await p2.selectOption('#entrar-nome', 'Ana');
    ok('não existe campo de senha (celular não oferece guardar o PIN)',
      (await p2.locator('input[type=password], input[autocomplete*=password]').count()) === 0);
    await digitarPin(p2, '0000');
    await p2.click('#entrar-botao');
    await p2.waitForFunction(() => document.getElementById('entrar-erro').textContent.length > 0);
    ok('PIN errado não entra', await p2.isVisible('#tela-entrar'), await p2.textContent('#entrar-erro'));
    ok('PIN some da tela depois de errar', (await p2.locator('#pin-pontos .cheio').count()) === 0);
    await digitarPin(p2, '1234567');
    ok('PIN aceita no máximo 6 números', (await p2.locator('#pin-pontos .cheio').count()) === 6);
    await p2.click('#teclado [data-acao="apagar"]');
    ok('botão apagar tira um número', (await p2.locator('#pin-pontos .cheio').count()) === 5);
    const salvoNoCelular = await p2.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage));
    ok('PIN não fica guardado no celular', !/123456|12345/.test(salvoNoCelular));
    await c2.close();

    // 10b) memória do celular cheia: a lavagem não se perde (fica com a foto pequena)
    {
      const antes = estado.linhas.length;
      await page.evaluate(() => {
        const original = IDBObjectStore.prototype.add;
        IDBObjectStore.prototype.add = function (v, ...r) {
          if (v && v.foto && v.mini && v.foto !== v.mini) throw new DOMException('cheio', 'QuotaExceededError');
          return original.call(this, v, ...r);
        };
      });
      await page.evaluate(() => { window.__avisos = []; new MutationObserver(() => window.__avisos.push(document.getElementById('toast').textContent))
        .observe(document.getElementById('toast'), { childList: true, characterData: true, subtree: true }); });
      await registrar(page, 'tests/fotos/07_MKL5509.jpg', 'Lavagem de motor', 'MKL5509');
      await page.waitForFunction(() => window.__avisos.some((t) => t.includes('memória')), null, { timeout: 10000 }).catch(() => {});
      const aviso = (await page.evaluate(() => window.__avisos)).find((t) => t.includes('memória')) || '';
      await page.waitForFunction((a) => fetch('/estado').then((r) => r.json()).then((l) => l.length > a), antes, { timeout: 30000, polling: 1000 }).catch(() => {});
      const linhas = await (await fetch('http://localhost:8787/estado')).json();
      const ultima = linhas[linhas.length - 1] || {};
      ok('memória cheia: salva com a foto pequena e avisa', linhas.length === antes + 1 && ultima.placa === 'MKL5509' && /memória/.test(aviso),
        `${aviso} · linhas ${antes}→${linhas.length}`);
    }

    // 10) conta continua conectada ao fechar e abrir o app de novo
    const p3 = await ctx.newPage();
    await page.close();
    await p3.goto(BASE);
    await p3.waitForSelector('#tela-nova:not([hidden])', { timeout: 10000 }).catch(() => {});
    ok('conta continua conectada depois de fechar o app', await p3.isVisible('#tela-nova'));
    ok('sem erros no console (fluxo)', page.erros.length === 0, page.erros.join(' | '));
    await ctx.close();
  }

  if (modo === 'fundo' || modo === 'tudo') {
    // Envio em segundo plano: salva sem internet, FECHA o app, internet volta e o
    // service worker manda sozinho (simulamos o "acordar" do Android via CDP).
    estado.linhas.length = 0;
    const { ctx, page } = await novoCelular(browser);
    await entrar(page);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await ctx.setOffline(true);
    await registrar(page, `${FOTOS}/04_GHJ3021.jpg`, 'Lavagem simples');
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('ServiceWorker.enable');
    const reg = await new Promise((ok) => cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => { if (e.registrations[0]) ok(e.registrations[0]); }));
    await page.goto('about:blank'); // app fechado
    await ctx.setOffline(false);
    await cdp.send('ServiceWorker.dispatchSyncEvent', { origin: BASE.slice(0, -1), registrationId: reg.registrationId, tag: 'enviar-lavagens', lastChance: false });
    for (let i = 0; i < 30 && !estado.linhas.length; i++) await new Promise((r) => setTimeout(r, 500));
    ok('app fechado: service worker envia sozinho quando a internet volta', estado.linhas.length === 1 && estado.linhas[0].placa === 'GHJ3021' && estado.linhas[0].fotoBytes > 1000, `${estado.linhas.length} linha(s)`);
    await page.goto(BASE);
    await page.waitForSelector('#tela-nova:not([hidden])');
    await page.waitForFunction(() => document.getElementById('situacao-texto').textContent === 'Enviado', null, { timeout: 20000 });
    ok('ao abrir de novo, nada duplicado e nada pendente', estado.linhas.length === 1, `${estado.linhas.length} linha(s)`);
    await ctx.close();
  }

  if (modo === 'telas' || modo === 'tudo') {
    for (const tema of ['light', 'dark']) for (const [w, h] of [[390, 844], [360, 780]]) {
      const { ctx, page } = await novoCelular(browser, { colorScheme: tema, viewport: { width: w, height: h } });
      await page.goto(BASE);
      await page.waitForSelector('#entrar-nome option:nth-child(2)', { state: 'attached' });
      await page.screenshot({ path: `${SAIDA}/${tema}-${w}-1-entrar.png` });
      await entrar(page);
      await page.screenshot({ path: `${SAIDA}/${tema}-${w}-2-inicio.png` });
      await fotoDeArquivo(page, `${FOTOS}/00_RIO2A18.jpg`);
      await page.click('#opcoes-lavagem label:has-text("Lavagem completa")');
      await page.screenshot({ path: `${SAIDA}/${tema}-${w}-3-preenchida.png`, fullPage: true });
      const largura = await page.evaluate(() => document.documentElement.scrollWidth);
      ok(`sem rolagem lateral ${tema} ${w}px`, largura <= w, `${largura}`);
      const pequenos = await page.evaluate(() => [...document.querySelectorAll('button, label.botao, .opcao span, input:not([type=checkbox]), select')]
        .filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44).map((e) => e.id || e.className));
      ok(`toques com 44 px ou mais ${tema} ${w}px`, pequenos.length === 0, pequenos.join(','));
      await page.click('#btn-salvar');
      await page.click('[data-tela="tela-registros"]');
      await page.waitForSelector('.item');
      await page.screenshot({ path: `${SAIDA}/${tema}-${w}-4-registros.png` });
      await page.click('[data-tela="tela-conta"]');
      await page.screenshot({ path: `${SAIDA}/${tema}-${w}-5-conta.png` });
      await ctx.close();
    }
  }
} finally {
  await browser.close();
  srv.close();
  fs.writeFileSync(`${SAIDA}/resultado.json`, JSON.stringify(resultado, null, 2));
  const falhas = resultado.filter((r) => !r.passou).length;
  console.log(`\n${resultado.length - falhas} passaram, ${falhas} falharam`);
  process.exitCode = falhas ? 1 : 0;
}
