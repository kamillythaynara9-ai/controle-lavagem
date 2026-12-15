// Fila de envio (offline-first).
//
// Toda lavagem é gravada PRIMEIRO no celular (IndexedDB, um banco de dados do
// navegador que não se apaga ao fechar o app). Só depois tentamos mandar para a
// planilha. Se a internet cair, o registro espera na fila e é reenviado sozinho.
// Cada registro tem um ID único; a planilha ignora um ID que já recebeu, então
// reenviar nunca duplica.

import { chamar, ErroRede, ErroServidor } from './api.js';

const BANCO = 'controle-lavagem';
const LOJA = 'registros';
let bancoAberto;

function abrir() {
  if (bancoAberto) return bancoAberto;
  bancoAberto = new Promise((ok, falha) => {
    const req = indexedDB.open(BANCO, 2);
    req.onupgradeneeded = (ev) => {
      const db = req.result;
      if (ev.oldVersion < 1) {
        const loja = db.createObjectStore(LOJA, { keyPath: 'id' });
        loja.createIndex('status', 'status');
        loja.createIndex('criadoEm', 'criadoEm');
      }
      // v2: sessão e endereço da planilha também no banco, para o envio em segundo plano (service worker)
      if (ev.oldVersion < 2) db.createObjectStore('config');
    };
    req.onsuccess = () => ok(req.result);
    req.onerror = () => falha(req.error);
  });
  return bancoAberto;
}

async function transacao(modo, fn) {
  const db = await abrir();
  return new Promise((ok, falha) => {
    const tx = db.transaction(LOJA, modo);
    const loja = tx.objectStore(LOJA);
    let resultado;
    Promise.resolve(fn(loja)).then((r) => { resultado = r; });
    tx.oncomplete = () => ok(resultado);
    tx.onerror = () => falha(tx.error);
    tx.onabort = () => falha(tx.error || new Error('Gravação cancelada'));
  });
}

const pedir = (req) => new Promise((ok, falha) => { req.onsuccess = () => ok(req.result); req.onerror = () => falha(req.error); });

/** Guarda (ou apaga, com null) o que o envio em segundo plano precisa: sessão e endereço da planilha. */
export async function guardarAcesso(acesso) {
  const db = await abrir();
  await new Promise((ok, falha) => {
    const tx = db.transaction('config', 'readwrite');
    if (acesso) tx.objectStore('config').put(acesso, 'acesso');
    else tx.objectStore('config').delete('acesso');
    tx.oncomplete = ok;
    tx.onerror = () => falha(tx.error);
  });
}

/**
 * Pede ao celular para mandar a fila sozinho quando a internet voltar, mesmo
 * com o app fechado (Background Sync: Chrome/Android; no iPhone envia ao abrir o app).
 */
export async function agendarEnvioNoFundo() {
  try {
    const reg = await navigator.serviceWorker?.ready;
    await reg?.sync?.register('enviar-lavagens');
  } catch { /* navegador sem suporte: o app envia quando estiver aberto */ }
}

/** Grava um registro novo. Só volta quando está gravado de verdade no celular. */
export function salvar(registro) {
  return transacao('readwrite', (loja) => { loja.add({ ...registro, status: 'pendente', tentativas: 0 }); });
}

export function listar() {
  return transacao('readonly', (loja) => pedir(loja.getAll()))
    .then((l) => l.sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)));
}

/** Conta pelo índice de status, sem carregar as fotos (rápido mesmo com milhares guardados). */
export function contarPendentes() {
  return transacao('readonly', async (loja) => {
    const i = loja.index('status');
    const [p, e] = await Promise.all([pedir(i.count('pendente')), pedir(i.count('erro'))]);
    return p + e;
  });
}

/** Só registros que ainda não foram para a planilha podem ser excluídos do celular. */
export async function excluirPendente(id) {
  return transacao('readwrite', async (loja) => {
    const r = await pedir(loja.get(id));
    if (r && r.status !== 'enviado') loja.delete(id);
  });
}

async function atualizar(id, mudancas) {
  return transacao('readwrite', async (loja) => {
    const r = await pedir(loja.get(id));
    if (r) loja.put({ ...r, ...mudancas });
  });
}

/** Apaga do celular os já enviados mais velhos que X dias (a planilha continua com tudo). */
export async function limparAntigos(dias) {
  const limite = new Date(Date.now() - dias * 864e5).toISOString();
  const todos = await listar();
  await transacao('readwrite', (loja) => {
    for (const r of todos) if (r.status === 'enviado' && r.criadoEm < limite) loja.delete(r.id);
  });
}

function blobParaBase64(blob) {
  return new Promise((ok, falha) => {
    const leitor = new FileReader();
    leitor.onload = () => ok(String(leitor.result).split(',')[1] || '');
    leitor.onerror = () => falha(leitor.error);
    leitor.readAsDataURL(blob);
  });
}

let enviando = null;

/**
 * Manda tudo que está pendente, um por vez, do mais antigo para o mais novo.
 * Devolve { enviados, faltam, motivo }.
 */
export function enviarPendentes(token) {
  if (enviando) return enviando;
  const rodar = async () => {
    const todos = (await listar()).filter((r) => r.status !== 'enviado').reverse();
    let enviados = 0;
    let motivo = '';
    for (const r of todos) {
      try {
        const registro = {
          id: r.id, placa: r.placa, placaLida: r.placaLida, corrigida: r.corrigida,
          criadoEm: r.criadoEm, lavagens: r.lavagens, obs: r.obs, funcionario: r.funcionario,
          foto: await blobParaBase64(r.foto), mini: r.mini ? await blobParaBase64(r.mini) : '',
        };
        await chamar('registrar', { token, registro }, { tempo: 90000 });
        // Enviado: a foto grande sai do celular para liberar espaço; a miniatura fica no histórico.
        await atualizar(r.id, { status: 'enviado', enviadoEm: new Date().toISOString(), foto: null, erro: '' });
        enviados++;
      } catch (e) {
        if (e instanceof ErroServidor && e.codigo === 'dados_invalidos') {
          // Problema neste registro (ex.: data do celular errada). Os outros seguem.
          await atualizar(r.id, { status: 'erro', erro: e.message, tentativas: (r.tentativas || 0) + 1 });
          continue;
        }
        await atualizar(r.id, { erro: e.message, tentativas: (r.tentativas || 0) + 1 });
        motivo = e instanceof ErroServidor ? e.codigo : 'rede';
        break; // sem internet ou sessão vencida: para e tenta depois
      }
    }
    return { enviados, faltam: await contarPendentes(), motivo };
  };
  // Se o app estiver aberto em duas abas, só uma envia de cada vez.
  const comTrava = navigator.locks
    ? navigator.locks.request('envio-lavagens', rodar)
    : rodar();
  enviando = comTrava.finally(() => { enviando = null; });
  return enviando;
}

export { ErroRede };
