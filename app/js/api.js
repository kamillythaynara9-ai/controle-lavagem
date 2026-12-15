import { CONFIG } from './config.js';

const CHAVE_URL = 'lavagem.urlPlanilha';

/** Endereço da planilha: o do config.js ou o que foi salvo com ?planilha= */
export function urlPlanilha() {
  return localStorage.getItem(CHAVE_URL) || CONFIG.URL_PLANILHA;
}

/** Aceita ?planilha=https://script.google.com/macros/s/.../exec uma vez e guarda. */
export function lerUrlDoEndereco() {
  const p = new URLSearchParams(location.search).get('planilha');
  if (!p) return;
  if (/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(p)) localStorage.setItem(CHAVE_URL, p);
  history.replaceState(null, '', location.pathname);
}

export class ErroRede extends Error {}
export class ErroServidor extends Error {
  constructor(codigo, mensagem) { super(mensagem || codigo); this.codigo = codigo; }
}

/**
 * Chama a planilha. Usa text/plain para o navegador não precisar de uma
 * "pergunta prévia" (preflight) que o Apps Script não responde.
 */
export async function chamar(acao, dados = {}, { tempo = 60000 } = {}) {
  const url = urlPlanilha();
  if (!url) throw new ErroServidor('sem_url', 'O app ainda não foi ligado à planilha.');
  if (!navigator.onLine) throw new ErroRede('Sem internet');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), tempo);
  let resp;
  try {
    resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ acao, ...dados }),
      redirect: 'follow',
      signal: ctrl.signal,
      cache: 'no-store',
    });
  } catch (e) {
    throw new ErroRede(e.name === 'AbortError' ? 'Demorou demais' : 'Sem conexão com a planilha');
  } finally {
    clearTimeout(timer);
  }
  if (!resp.ok) throw new ErroRede(`Planilha respondeu ${resp.status}`);
  let json;
  try { json = await resp.json(); } catch { throw new ErroRede('Resposta inesperada da planilha'); }
  if (!json.ok) {
    if (json.erro === 'falha_servidor' || json.erro === 'ocupado') throw new ErroRede(json.mensagem); // tenta de novo depois
    throw new ErroServidor(json.erro, json.mensagem);
  }
  return json;
}
