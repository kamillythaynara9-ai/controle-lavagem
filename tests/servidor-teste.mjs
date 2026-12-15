// Servidor só para testes: entrega o app com os mesmos cabeçalhos da Vercel e
// imita a planilha (/exec) seguindo o mesmo contrato do Apps Script.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const RAIZ = path.resolve(new URL('../app', import.meta.url).pathname);
const PORTA_PADRAO = Number(process.env.PORTA || 8787);
const vercel = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2', '.gz': 'application/gzip' };

export const estado = { linhas: [], sessoes: new Map(), tentativas: 0, derrubarProxima: false, recebidas: 0 };
const FUNC = { 'Carlos': '1234', 'Ana': '987654' };

function api(corpo) {
  switch (corpo.acao) {
    case 'funcionarios': return { ok: true, funcionarios: Object.keys(FUNC) };
    case 'entrar':
      if (FUNC[corpo.nome] !== corpo.pin) return { ok: false, erro: 'pin_errado', mensagem: 'Nome ou PIN não confere.' };
      { const t = crypto.randomBytes(40).toString('hex'); estado.sessoes.set(t, corpo.nome); return { ok: true, token: t, nome: corpo.nome, expira: Date.now() + 864e5 }; }
    case 'config':
      if (!estado.sessoes.has(corpo.token)) return { ok: false, erro: 'sessao', mensagem: 'Entre de novo.' };
      return { ok: true, tipos: ['Lavagem simples', 'Lavagem completa', 'Lavagem com cera', 'Higienização interna', 'Lavagem de motor'] };
    case 'registrar': {
      estado.recebidas++;
      if (!estado.sessoes.has(corpo.token)) return { ok: false, erro: 'sessao', mensagem: 'Entre de novo.' };
      const r = corpo.registro;
      if (!/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(r.placa)) return { ok: false, erro: 'dados_invalidos', mensagem: 'Placa inválida.' };
      if (estado.linhas.some((l) => l.id === r.id)) return { ok: true, duplicado: true };
      estado.linhas.push({ id: r.id, placa: r.placa, lavagens: r.lavagens, funcionario: r.funcionario, criadoEm: r.criadoEm,
        fotoBytes: Buffer.from(r.foto, 'base64').length, miniBytes: Buffer.from(r.mini, 'base64').length, placaLida: r.placaLida, corrigida: r.corrigida });
      return { ok: true };
    }
    case 'sair': estado.sessoes.delete(corpo.token); return { ok: true };
  }
  return { ok: false, erro: 'acao_invalida' };
}

/**
 * opcoes.api(corpo): troca a planilha imitada (ex.: o Codigo.gs de verdade, no teste de carga).
 * opcoes.caos(corpo): async; pode atrasar e devolver 'derrubar' | { status, texto } para simular falhas.
 */
export function iniciar(opcoes = {}) {
  const srv = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/exec' && req.method === 'POST') {
      let b = '';
      req.on('data', (c) => { b += c; });
      req.on('end', async () => {
        const corpo = JSON.parse(b);
        const caos = opcoes.caos ? await opcoes.caos(corpo, 'antes') : null;
        if (caos === 'derrubar') { req.socket.destroy(); return; }
        if (caos && caos.status) { res.writeHead(caos.status, { 'Content-Type': 'text/html' }); res.end(caos.texto || ''); return; }
        const resposta = (opcoes.api || api)(corpo);
        if (opcoes.caos && (await opcoes.caos(corpo, 'depois', resposta)) === 'derrubar') { req.socket.destroy(); return; }
        if (estado.derrubarProxima && JSON.parse(b).acao === 'registrar') {
          estado.derrubarProxima = false;
          req.socket.destroy(); // salvou, mas a resposta "se perdeu" (internet caiu)
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(resposta));
      });
      return;
    }
    if (url.pathname === '/estado') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(estado.linhas)); return; }
    let arq = path.join(RAIZ, decodeURIComponent(url.pathname));
    if (!arq.startsWith(RAIZ)) { res.writeHead(403); res.end(); return; }
    if (fs.existsSync(arq) && fs.statSync(arq).isDirectory()) arq = path.join(arq, 'index.html');
    if (!fs.existsSync(arq)) { res.writeHead(404); res.end(); return; }
    const cab = { 'Content-Type': TIPOS[path.extname(arq)] || 'application/octet-stream' };
    for (const h of vercel.headers[0].headers) cab[h.key] = h.value;
    // no teste a "planilha" mora no mesmo endereço, então 'self' já libera
    res.writeHead(200, cab);
    fs.createReadStream(arq).pipe(res);
  });
  return new Promise((ok) => srv.listen(opcoes.porta || PORTA_PADRAO, () => ok(srv)));
}

if (process.argv[1] === new URL(import.meta.url).pathname) iniciar().then(() => console.log(`http://localhost:${PORTA_PADRAO}`));
