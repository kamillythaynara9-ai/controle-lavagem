// Leitura automática da placa (OCR) feita DENTRO do celular, com o Tesseract.
// Não manda a foto para nenhum serviço pago e funciona sem internet depois da
// primeira vez (os arquivos do leitor ficam guardados no aparelho).

import { melhorPlaca, candidatas } from './placa.js';

let leitor = null;

const caminho = (p) => new URL(p, document.baseURI).href;

export function prepararLeitor() {
  if (leitor) return leitor;
  leitor = (async () => {
    const T = window.Tesseract;
    if (!T) throw new Error('Leitor de placa não carregou');
    const w = await T.createWorker('eng', 1, {
      workerPath: caminho('vendor/tesseract/worker.min.js'),
      corePath: caminho('vendor/tesseract/core'),
      langPath: caminho('vendor/tesseract/lang'),
      gzip: true,
      workerBlobURL: false,
    });
    await w.setParameters({
      tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-',
      tessedit_pageseg_mode: '7', // uma linha de texto
      user_defined_dpi: '300',
    });
    return w;
  })();
  leitor.catch(() => { leitor = null; });
  return leitor;
}

/** Copia um pedaço (x, y, l, a em 0..1) da imagem para um canvas com altura fixa. */
export function recortar(fonte, x, y, l, a, altura = 160) {
  const fw = fonte.width, fh = fonte.height;
  const sx = Math.round(fw * x), sy = Math.round(fh * y);
  const sw = Math.round(fw * l), sh = Math.round(fh * a);
  const escala = altura / sh;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(sw * escala));
  c.height = altura;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(fonte, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c;
}

/** Cinza + contraste esticado. Se binarizar, vira preto e branco puro (limiar de Otsu). */
export function tratar(canvas, binarizar) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  const n = d.length / 4;
  const cinza = new Uint8ClampedArray(n);
  const hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) {
    const v = (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114) | 0;
    cinza[i] = v; hist[v]++;
  }
  // contraste: corta 1% dos extremos
  let acum = 0, min = 0, max = 255;
  for (let v = 0; v < 256; v++) { acum += hist[v]; if (acum > n * 0.01) { min = v; break; } }
  acum = 0;
  for (let v = 255; v >= 0; v--) { acum += hist[v]; if (acum > n * 0.01) { max = v; break; } }
  const faixa = Math.max(1, max - min);
  let limiar = 128;
  if (binarizar) {
    const h2 = new Uint32Array(256);
    for (let i = 0; i < n; i++) h2[Math.min(255, Math.max(0, ((cinza[i] - min) * 255 / faixa) | 0))]++;
    let soma = 0; for (let v = 0; v < 256; v++) soma += v * h2[v];
    let sB = 0, wB = 0, melhor = 0;
    for (let v = 0; v < 256; v++) {
      wB += h2[v]; if (!wB) continue;
      const wF = n - wB; if (!wF) break;
      sB += v * h2[v];
      const mB = sB / wB, mF = (soma - sB) / wF;
      const entre = wB * wF * (mB - mF) ** 2;
      if (entre > melhor) { melhor = entre; limiar = v; }
    }
  }
  let escuros = 0;
  for (let i = 0; i < n; i++) {
    let v = ((cinza[i] - min) * 255 / faixa) | 0;
    v = Math.min(255, Math.max(0, v));
    if (binarizar) { v = v > limiar ? 255 : 0; if (!v) escuros++; }
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
  }
  // Placa com letra clara em fundo escuro (ex.: táxi antigo): inverte para letra escura.
  if (binarizar && escuros > n * 0.6) {
    for (let i = 0; i < n; i++) d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255 - d[i * 4];
  }
  if (binarizar) {
    limparBordas(d, canvas.width, canvas.height);
    let restam = 0;
    for (let i = 0; i < n; i++) if (d[i * 4] === 0) restam++;
    if (restam < n * 0.01) return null; // sobrou nada para ler
  }
  ctx.putImageData(img, 0, 0);
  return comMargem(canvas);
}

/** Tudo que é preto e encosta na borda (moldura da placa, fundo) vira branco. As letras não encostam. */
function limparBordas(d, W, H) {
  const preto = (i) => d[i * 4] === 0;
  const pilha = [];
  const empurra = (i) => { if (preto(i)) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; pilha.push(i); } };
  for (let x = 0; x < W; x++) { empurra(x); empurra((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { empurra(y * W); empurra(y * W + W - 1); }
  while (pilha.length) {
    const i = pilha.pop();
    const x = i % W, y = (i / W) | 0;
    if (x > 0) empurra(i - 1);
    if (x < W - 1) empurra(i + 1);
    if (y > 0) empurra(i - W);
    if (y < H - 1) empurra(i + W);
  }
}

/** O leitor acerta mais quando o texto tem uma margem branca em volta. */
function comMargem(canvas) {
  const m = Math.round(canvas.height * 0.2);
  const c = document.createElement('canvas');
  c.width = canvas.width + m * 2;
  c.height = canvas.height + m * 2;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(canvas, m, m);
  return c;
}

/**
 * Acha a placa dentro do recorte: a maior mancha clara com formato de placa
 * (bem mais larga que alta). Também mede a inclinação dela (momentos da mancha).
 * Devolve { x, y, l, a, angulo } em pixels do recorte, ou null.
 */
export function localizar(fonte) {
  const LARG = 320;
  const esc = LARG / fonte.width;
  const W = LARG, H = Math.max(1, Math.round(fonte.height * esc));
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(fonte, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data;
  const n = W * H;
  const cinza = new Uint8Array(n);
  const hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) { const v = (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114) | 0; cinza[i] = v; hist[v]++; }
  let soma = 0; for (let v = 0; v < 256; v++) soma += v * hist[v];
  let sB = 0, wB = 0, melhor = 0, limiar = 128;
  for (let v = 0; v < 256; v++) {
    wB += hist[v]; if (!wB) continue;
    const wF = n - wB; if (!wF) break;
    sB += v * hist[v];
    const entre = wB * wF * (sB / wB - (soma - sB) / wF) ** 2;
    if (entre > melhor) { melhor = entre; limiar = v; }
  }
  const marca = new Int32Array(n).fill(-1);
  const pilha = new Int32Array(n);
  let melhorMancha = null;
  for (let i0 = 0; i0 < n; i0++) {
    if (marca[i0] !== -1 || cinza[i0] <= limiar) continue;
    let topo = 0; pilha[topo++] = i0; marca[i0] = i0;
    let area = 0, minX = W, minY = H, maxX = 0, maxY = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
    while (topo) {
      const i = pilha[--topo];
      const x = i % W, y = (i / W) | 0;
      area++; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y;
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      const viz = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1];
      for (const j of viz) if (j >= 0 && marca[j] === -1 && cinza[j] > limiar) { marca[j] = i0; pilha[topo++] = j; }
    }
    const l = maxX - minX + 1, a = maxY - minY + 1;
    // as letras escuras "furam" a parte branca, por isso aceitamos mancha bem vazada
    if (area < n * 0.03 || l / a < 1.6 || l / a > 7 || area / (l * a) < 0.25) continue;
    if (minX === 0 && maxX === W - 1 && minY === 0 && maxY === H - 1) continue; // fundo inteiro
    if (!melhorMancha || area > melhorMancha.area) {
      const mx = sx / area, my = sy / area;
      const mu20 = sxx / area - mx * mx, mu02 = syy / area - my * my, mu11 = sxy / area - mx * my;
      const angulo = 0.5 * Math.atan2(2 * mu11, mu20 - mu02) * 180 / Math.PI;
      melhorMancha = { area, x: minX / esc, y: minY / esc, l: l / esc, a: a / esc, angulo };
    }
  }
  return melhorMancha;
}

/** Recorta a placa achada, desentorta e devolve um canvas só com ela. */
export function placaAchada(fonte, m) {
  const folga = 0.06;
  const x = Math.max(0, m.x - m.l * folga), y = Math.max(0, m.y - m.a * folga);
  const l = Math.min(fonte.width - x, m.l * (1 + folga * 2)), a = Math.min(fonte.height - y, m.a * (1 + folga * 2));
  const c = document.createElement('canvas');
  c.width = Math.round(l); c.height = Math.round(a);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  const ang = Math.abs(m.angulo) <= 15 ? m.angulo : 0;
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate(-ang * Math.PI / 180);
  ctx.drawImage(fonte, x, y, l, a, -c.width / 2, -c.height / 2, c.width, c.height);
  // depois de desentortar, corta as pontas que entraram de fundo
  const cos = Math.cos(ang * Math.PI / 180), sen = Math.abs(Math.sin(ang * Math.PI / 180));
  const corteY = (c.width * sen) / 2 / cos;
  if (corteY > 0 && corteY < c.height * 0.3) {
    const c2 = document.createElement('canvas');
    c2.width = c.width; c2.height = Math.round(c.height - corteY * 2 + c.height * 0.1);
    c2.getContext('2d').drawImage(c, 0, corteY - c.height * 0.05, c.width, c2.height, 0, 0, c2.width, c2.height);
    return c2;
  }
  return c;
}

/**
 * Lê a placa a partir do recorte (a moldura da câmera ou o meio da foto).
 * Primeiro acha a placa e desentorta; depois tenta alguns tratamentos e
 * escolhe a leitura que melhor encaixa no formato de placa.
 * Devolve { placa, leituras }.
 */
export async function lerPlaca(recorte) {
  const w = await prepararLeitor();
  const m = localizar(recorte);
  const tentativas = [];
  if (m) {
    const p = placaAchada(recorte, m);
    // Mercosul: a mancha clara é a parte branca, abaixo da faixa azul. Antiga: a placa toda.
    tentativas.push(() => tratar(recortar(p, 0, 0, 1, 1, 150), true));
    tentativas.push(() => tratar(recortar(p, 0, 0, 1, 1, 150), false));
    tentativas.push(() => tratar(recortar(p, 0.02, 0.2, 0.96, 0.8, 150), true));
  }
  tentativas.push(
    () => tratar(recortar(recorte, 0.02, 0.25, 0.96, 0.7), true), // sem a faixa "BRASIL"/cidade
    () => tratar(recortar(recorte, 0, 0, 1, 1, 200), true), // a moldura inteira
    () => tratar(recortar(recorte, 0.02, 0.25, 0.96, 0.7), false),
  );
  const leituras = [];
  for (const fazer of tentativas) {
    const imagem = fazer();
    if (!imagem) continue;
    const { data } = await w.recognize(imagem);
    const leitura = { texto: data.text || '', confianca: data.confidence || 0 };
    leituras.push(leitura);
    const c = candidatas(leitura.texto, leitura.confianca)[0];
    // leitura limpa (sem trocar nenhuma letra) e com boa confiança: não precisa insistir
    if (c && c.custo === 0 && leitura.confianca >= 70) break;
  }
  return { placa: melhorPlaca(leituras), leituras };
}
