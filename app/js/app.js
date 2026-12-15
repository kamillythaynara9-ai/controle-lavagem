import { CONFIG } from './config.js';
import { chamar, urlPlanilha, lerUrlDoEndereco, ErroRede, ErroServidor } from './api.js';
import * as fila from './fila.js';
import { abrirCamera, fecharCamera, capturar, deArquivo, aplicarZoom, ZOOM_MAX } from './camera.js';
import { lerPlaca, prepararLeitor } from './ocr.js';
import { limpar, padraoDaPlaca, formatarPlaca } from './placa.js';

const VERSAO = '1.4.2';
const $ = (id) => document.getElementById(id);

const CHAVE_SESSAO = 'lavagem.sessao';
const CHAVE_TIPOS = 'lavagem.tipos';

let sessao = lerJson(CHAVE_SESSAO);
let tipos = lerJson(CHAVE_TIPOS) || [];
let atual = null; // lavagem sendo preenchida

function lerJson(chave) {
  try { return JSON.parse(localStorage.getItem(chave) || 'null'); } catch { return null; }
}

// ------------------------------------------------------------ avisos

let timerToast;
function avisar(texto, tipo = '') {
  const t = $('toast');
  t.textContent = texto;
  t.className = `toast visivel ${tipo}`;
  clearTimeout(timerToast);
  timerToast = setTimeout(() => { t.className = 'toast'; }, 3800);
}

// ------------------------------------------------------------ telas

function mostrarTela(id) {
  for (const t of document.querySelectorAll('.tela')) t.hidden = t.id !== id;
  for (const b of document.querySelectorAll('.abas button')) b.classList.toggle('ativa', b.dataset.tela === id);
  window.scrollTo(0, 0);
  if (id === 'tela-registros') desenharRegistros();
}

function entrouNoApp() {
  $('abas').hidden = false;
  $('situacao').hidden = false;
  $('conta-nome').textContent = sessao.nome;
  desenharTipos();
  mostrarTela('tela-nova');
  atualizarSituacao();
  sincronizar();
  atualizarTipos();
  prepararLeitor().catch(() => {}); // já deixa o leitor de placa carregando
}

// ------------------------------------------------------------ entrar

async function telaEntrar() {
  $('abas').hidden = true;
  $('situacao').hidden = true;
  mostrarTela('tela-entrar');
  esquecerPin();
  await carregarNomes();
}

let novaTentativaNomes;
async function carregarNomes() {
  clearTimeout(novaTentativaNomes);
  const sel = $('entrar-nome');
  if (!urlPlanilha()) {
    sel.innerHTML = '<option value="">App ainda não ligado à planilha</option>';
    $('entrar-dica').textContent = 'O responsável precisa terminar a instalação (docs/INSTALACAO.md).';
    return;
  }
  try {
    const r = await chamar('funcionarios');
    const escolhido = sel.value;
    sel.innerHTML = '<option value="">Escolha…</option>' +
      r.funcionarios.map((n) => `<option>${escapar(n)}</option>`).join('');
    if (r.funcionarios.includes(escolhido)) sel.value = escolhido;
    $('entrar-dica').textContent = r.funcionarios.length ? '' : 'Nenhum funcionário cadastrado ainda na planilha.';
  } catch (e) {
    sel.innerHTML = '<option value="">Sem conexão</option>';
    $('entrar-dica').textContent = 'Para entrar pela primeira vez precisa de internet. Tentando de novo sozinho…';
    // Internet fraca ou planilha ocupada: busca a lista de novo sozinho, sem apagar o que já foi digitado.
    novaTentativaNomes = setTimeout(() => { if (!$('tela-entrar').hidden) carregarNomes(); }, 5000);
  }
}

// PIN digitado num teclado próprio do app: não existe campo de senha, então
// o celular e o gerenciador de senhas não oferecem guardar nem preencher o PIN.
// Ele fica só na memória enquanto a pessoa digita e é apagado em seguida.
let pinDigitado = '';
function desenharPin() {
  [...$('pin-pontos').children].forEach((p, i) => p.classList.toggle('cheio', i < pinDigitado.length));
  $('pin-pontos').setAttribute('aria-label', `${pinDigitado.length} números digitados`);
}
function esquecerPin() { pinDigitado = ''; desenharPin(); }
$('teclado').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.n !== undefined) { if (pinDigitado.length < 6) pinDigitado += b.dataset.n; }
  else if (b.dataset.acao === 'apagar') pinDigitado = pinDigitado.slice(0, -1);
  else if (b.dataset.acao === 'limpar') pinDigitado = '';
  desenharPin();
});

$('form-entrar').addEventListener('submit', async (e) => {
  e.preventDefault();
  const nome = $('entrar-nome').value;
  const pin = pinDigitado;
  $('entrar-erro').textContent = '';
  if (!nome) { $('entrar-erro').textContent = 'Escolha seu nome.'; return; }
  if (!/^\d{4,6}$/.test(pin)) { $('entrar-erro').textContent = 'O PIN tem de 4 a 6 números.'; return; }
  const botao = $('entrar-botao');
  botao.disabled = true; botao.textContent = 'Entrando…';
  try {
    const r = await chamar('entrar', { nome, pin });
    sessao = { token: r.token, nome: r.nome, expira: r.expira };
    localStorage.setItem(CHAVE_SESSAO, JSON.stringify(sessao));
    fila.guardarAcesso({ token: sessao.token, url: urlPlanilha() }).catch(() => {});
    esquecerPin();
    // Pede ao navegador para não apagar a fila offline quando faltar espaço.
    navigator.storage?.persist?.().catch(() => {});
    entrouNoApp();
  } catch (err) {
    esquecerPin();
    $('entrar-erro').textContent = err instanceof ErroRede ? 'Sem internet. Tente de novo.' : err.message;
  } finally {
    botao.disabled = false; botao.textContent = 'Entrar';
  }
});

// ------------------------------------------------------------ tipos de lavagem

function desenharTipos() {
  const caixa = $('opcoes-lavagem');
  const marcados = new Set([...caixa.querySelectorAll('input:checked')].map((i) => i.value));
  caixa.innerHTML = tipos.map((t, i) => `
    <label class="opcao"><input type="checkbox" name="lavagem" value="${escapar(t)}" id="tipo-${i}" ${marcados.has(t) ? 'checked' : ''}>
    <span>${escapar(t)}</span></label>`).join('');
  $('lavagem-vazia').hidden = tipos.length > 0;
}

async function atualizarTipos(avisarFim = false) {
  try {
    const r = await chamar('config', { token: sessao.token });
    tipos = r.tipos;
    localStorage.setItem(CHAVE_TIPOS, JSON.stringify(tipos));
    desenharTipos();
    if (avisarFim) avisar('Lista de lavagens atualizada.', 'ok');
  } catch (e) {
    if (e instanceof ErroServidor && e.codigo === 'sessao') return sessaoVenceu();
    if (avisarFim) avisar('Sem internet. Usando a última lista salva.');
  }
}

// ------------------------------------------------------------ foto e leitura

$('btn-fotografar').addEventListener('click', async () => {
  const cam = $('camera');
  cam.hidden = false;
  document.body.classList.add('sem-rolagem');
  try {
    const { zoomMin } = await abrirCamera($('video'));
    desenharZoom(zoomMin);
  } catch {
    fecharTelaCamera();
    // sem câmera ao vivo: abre a câmera normal do celular
    $('arquivo-foto').click();
  }
});

/** Zoom da câmera: botões 1x, 2x, 3x e pinça com dois dedos em cima da imagem. Lembra o último usado. */
let zoomAtual = 1;
function desenharZoom(min) {
  const caixa = $('zoom');
  const niveis = [1, 2, 3].filter((z) => z >= min && z <= ZOOM_MAX);
  caixa.hidden = false;
  caixa.innerHTML = niveis.map((z) => `<button type="button" data-zoom="${z}">${z}x</button>`).join('');
  definirZoom(Number(localStorage.getItem('lavagem.zoom')) || 1);
}

function definirZoom(z) {
  zoomAtual = Math.min(ZOOM_MAX, Math.max(1, z));
  aplicarZoom(zoomAtual);
  localStorage.setItem('lavagem.zoom', String(Math.round(zoomAtual * 10) / 10));
  for (const b of $('zoom').children) {
    const sim = Math.abs(Number(b.dataset.zoom) - zoomAtual) < 0.25;
    b.classList.toggle('ativo', sim);
    b.setAttribute('aria-pressed', String(sim));
  }
  $('zoom-valor').textContent = `${zoomAtual.toFixed(1).replace('.', ',')}x`;
}

$('zoom').addEventListener('click', (e) => {
  const z = Number(e.target.dataset?.zoom);
  if (z) definirZoom(z);
});

// Pinça (dois dedos) só dentro da câmera: abre os dedos = aproxima.
{
  const dedos = new Map();
  let inicio = null;
  const distancia = () => { const [a, b] = [...dedos.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const cam = $('camera');
  cam.addEventListener('pointerdown', (e) => {
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (dedos.size === 2) inicio = { d: distancia(), z: zoomAtual };
  });
  cam.addEventListener('pointermove', (e) => {
    if (!dedos.has(e.pointerId)) return;
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (dedos.size === 2 && inicio?.d > 0) definirZoom(inicio.z * (distancia() / inicio.d));
  });
  const solta = (e) => { dedos.delete(e.pointerId); if (dedos.size < 2) inicio = null; };
  cam.addEventListener('pointerup', solta);
  cam.addEventListener('pointercancel', solta);
}
// iPhone: o Safari ignora "user-scalable=no"; isto impede o zoom de pinça da página.
document.addEventListener('gesturestart', (e) => e.preventDefault());

function fecharTelaCamera() {
  fecharCamera($('video'));
  $('camera').hidden = true;
  document.body.classList.remove('sem-rolagem');
}

$('btn-cancelar-camera').addEventListener('click', fecharTelaCamera);

$('btn-capturar').addEventListener('click', async () => {
  try {
    const foto = await capturar($('video'), $('moldura'));
    fecharTelaCamera();
    novaFoto(foto);
  } catch (e) {
    avisar(e.message || 'Não consegui tirar a foto.', 'erro');
  }
});

$('arquivo-foto').addEventListener('change', async (e) => {
  const arq = e.target.files?.[0];
  e.target.value = '';
  if (!arq) return;
  try { novaFoto(await deArquivo(arq)); } catch { avisar('Não consegui abrir essa foto.', 'erro'); }
});

$('btn-refazer').addEventListener('click', () => $('btn-fotografar').click());

async function novaFoto(foto) {
  const agora = new Date();
  if (atual?.miniUrl) URL.revokeObjectURL(atual.miniUrl);
  atual = { ...foto, criadoEm: agora.toISOString(), placaLida: '', miniUrl: URL.createObjectURL(foto.mini) };
  $('previa-mini').src = atual.miniUrl;
  $('mostra-data').textContent = agora.toLocaleDateString('pt-BR');
  $('mostra-hora').textContent = agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  $('passo-foto').hidden = true;
  $('form-lavagem').hidden = false;
  $('lavagem-erro').textContent = '';
  $('aviso-repetida').hidden = true;
  const campo = $('placa');
  campo.value = '';
  campo.classList.remove('lida');
  $('lendo').hidden = false;
  $('placa-dica').textContent = 'Lendo a placa…';
  const esta = atual;
  try {
    const { placa } = await lerPlaca(foto.recorte);
    if (esta !== atual) return; // tirou outra foto no meio
    esta.placaLida = placa;
    if (!campo.value) campo.value = formatarPlaca(placa);
    campo.classList.toggle('lida', !!placa);
    $('placa-dica').textContent = placa
      ? 'Confira a placa. Se estiver errada, corrija.'
      : 'Não consegui ler. Digite a placa.';
  } catch {
    if (esta === atual) $('placa-dica').textContent = 'Leitor indisponível agora. Digite a placa.';
  } finally {
    if (esta === atual) $('lendo').hidden = true;
    validarPlaca();
  }
}

// Campo da placa: só letras e números (o hífen é colocado sozinho na placa antiga).
$('placa').addEventListener('input', (e) => {
  const campo = e.target;
  const v = limpar(campo.value).slice(0, 7);
  campo.value = v.length === 7 ? formatarPlaca(v) : v;
  campo.classList.remove('lida');
  validarPlaca();
});

async function validarPlaca() {
  const p = limpar($('placa').value);
  const padrao = padraoDaPlaca(p);
  $('placa').setAttribute('aria-invalid', p.length === 7 && !padrao ? 'true' : 'false');
  if (p.length === 7 && !padrao) $('placa-dica').textContent = 'Placa fora do padrão (ABC1234 ou ABC1D23).';
  else if (padrao) $('placa-dica').textContent = `Placa ${padrao === 'Mercosul' ? 'Mercosul' : 'modelo antigo'}. Confira antes de salvar.`;
  // aviso de placa repetida
  const aviso = $('aviso-repetida');
  aviso.hidden = true;
  if (!padrao) return;
  const limite = Date.now() - CONFIG.MINUTOS_REPETIDA * 60000;
  const recente = (await fila.listar()).find((r) => r.placa === p && Date.parse(r.criadoEm) > limite);
  if (recente && limpar($('placa').value) === p) {
    const hora = new Date(recente.criadoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    aviso.textContent = `Atenção: essa placa já foi registrada hoje às ${hora}. Salve só se for outra lavagem.`;
    aviso.hidden = false;
  }
}

$('form-lavagem').addEventListener('submit', async (e) => {
  e.preventDefault();
  const erro = $('lavagem-erro');
  erro.textContent = '';
  if (!atual) { erro.textContent = 'Tire a foto da placa primeiro.'; return; }
  const placa = limpar($('placa').value);
  if (!padraoDaPlaca(placa)) { erro.textContent = 'Confira a placa: ABC1234 ou ABC1D23.'; $('placa').focus(); return; }
  const lavagens = [...document.querySelectorAll('#opcoes-lavagem input:checked')].map((i) => i.value);
  if (!lavagens.length) { erro.textContent = 'Escolha a lavagem.'; return; }
  const botao = $('btn-salvar');
  botao.disabled = true;
  const registro = {
    id: crypto.randomUUID(),
    criadoEm: atual.criadoEm,
    placa,
    placaLida: atual.placaLida,
    corrigida: !!atual.placaLida && atual.placaLida !== placa,
    lavagens,
    obs: $('obs').value.trim().slice(0, 300),
    funcionario: sessao.nome,
    foto: atual.foto,
    mini: atual.mini,
  };
  try {
    let memoriaCheia = false;
    try {
      await fila.salvar(registro);
    } catch (e) {
      if (e?.name !== 'QuotaExceededError' || !registro.mini) throw e;
      // Memória do celular cheia (muitos dias sem internet): guarda só a foto pequena
      // da placa, que já serve de prova, para a lavagem não se perder.
      memoriaCheia = true;
      await fila.salvar({ ...registro, foto: registro.mini, obs: (registro.obs + ' [só foto pequena: celular sem espaço]').trim() });
    }
    avisar(memoriaCheia
      ? `Lavagem ${formatarPlaca(placa)} salva, mas a memória do celular está cheia. Ligue a internet para enviar o que está guardado.`
      : `Lavagem ${formatarPlaca(placa)} salva.`, memoriaCheia ? 'erro' : 'ok');
    fila.agendarEnvioNoFundo();
    limparFormulario();
    atualizarSituacao();
    sincronizar();
  } catch (err) {
    erro.textContent = err?.name === 'QuotaExceededError'
      ? 'A memória do celular está cheia. Ligue a internet para enviar as lavagens guardadas e tente de novo.'
      : 'Não consegui salvar no celular. Tente de novo.';
  } finally {
    botao.disabled = false;
  }
});

function limparFormulario() {
  if (atual?.miniUrl) URL.revokeObjectURL(atual.miniUrl);
  atual = null;
  $('form-lavagem').reset();
  $('form-lavagem').hidden = true;
  $('passo-foto').hidden = false;
  $('aviso-repetida').hidden = true;
  window.scrollTo(0, 0);
}

// ------------------------------------------------------------ envio e situação

async function atualizarSituacao() {
  const faltam = await fila.contarPendentes();
  const online = navigator.onLine;
  const s = $('situacao');
  s.classList.toggle('offline', !online);
  s.classList.toggle('pendente', online && faltam > 0);
  $('situacao-texto').textContent = !online
    ? (faltam ? `Sem internet · ${faltam} na fila` : 'Sem internet')
    : (faltam ? `Enviando ${faltam}…` : 'Enviado');
  const c = $('contador');
  c.hidden = !faltam;
  c.textContent = faltam;
}

async function sincronizar(manual = false) {
  if (!sessao) return;
  if (!navigator.onLine) { if (manual) avisar('Sem internet. As lavagens ficam guardadas e vão sozinhas depois.'); return; }
  const r = await fila.enviarPendentes(sessao.token);
  await atualizarSituacao();
  if (!$('tela-registros').hidden) desenharRegistros();
  if (r.motivo === 'sessao') return sessaoVenceu();
  if (manual) {
    if (!r.faltam) avisar('Tudo enviado para a planilha.', 'ok');
    else if (r.motivo === 'rede') avisar('Internet fraca. Tento de novo em instantes.');
  }
  await fila.limparAntigos(CONFIG.DIAS_HISTORICO);
}

function sessaoVenceu() {
  // As lavagens da fila NÃO são apagadas; vão assim que alguém entrar de novo.
  sessao = null;
  localStorage.removeItem(CHAVE_SESSAO);
  fila.guardarAcesso(null).catch(() => {});
  avisar('Sua sessão terminou. Entre de novo; nada foi perdido.', 'erro');
  telaEntrar();
}

$('btn-enviar').addEventListener('click', () => sincronizar(true));
$('situacao').addEventListener('click', () => mostrarTela('tela-registros'));
window.addEventListener('online', () => { atualizarSituacao(); sincronizar(); });
window.addEventListener('offline', () => { atualizarSituacao(); fila.agendarEnvioNoFundo(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) sincronizar(); });
setInterval(() => sincronizar(), 60000);

// ------------------------------------------------------------ registros

const NOMES_STATUS = { enviado: 'Na planilha', pendente: 'Na fila', erro: 'Com problema' };

async function desenharRegistros() {
  const lista = await fila.listar();
  const faltam = lista.filter((r) => r.status !== 'enviado').length;
  const hoje = new Date().toDateString();
  const deHoje = lista.filter((r) => new Date(r.criadoEm).toDateString() === hoje).length;
  $('resumo-texto').textContent = `${deHoje} lavage${deHoje === 1 ? 'm' : 'ns'} hoje neste celular · ` +
    (faltam ? `${faltam} aguardando envio` : 'tudo na planilha');
  $('btn-enviar').hidden = !faltam;
  const ul = $('lista');
  for (const img of ul.querySelectorAll('img')) URL.revokeObjectURL(img.src);
  ul.innerHTML = lista.length ? '' : '<li class="vazio">Nenhuma lavagem registrada neste celular ainda.</li>';
  // Mostra só as mais recentes: com milhares guardadas a tela ficaria lenta no celular.
  const MOSTRAR = 150;
  for (const r of lista.slice(0, MOSTRAR)) {
    const li = document.createElement('li');
    li.className = `item ${r.status}`;
    const quando = new Date(r.criadoEm);
    li.innerHTML = `
      ${r.mini ? `<img alt="" src="${URL.createObjectURL(r.mini)}">` : '<span class="sem-foto"></span>'}
      <div class="info">
        <strong class="placa-texto">${escapar(formatarPlaca(r.placa))}</strong>
        <span>${escapar(r.lavagens.join(' + '))}</span>
        <span class="suave">${quando.toLocaleDateString('pt-BR')} ${quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · ${escapar(r.funcionario)}</span>
        ${r.status === 'erro' && r.erro ? `<span class="erro">${escapar(r.erro)}</span>` : ''}
      </div>
      <div class="lado">
        <span class="selo">${NOMES_STATUS[r.status] || r.status}</span>
        ${r.status !== 'enviado' ? `<button type="button" class="link perigo" data-excluir="${r.id}">Excluir</button>` : ''}
      </div>`;
    ul.appendChild(li);
  }
  if (lista.length > MOSTRAR) {
    const li = document.createElement('li');
    li.className = 'vazio';
    li.textContent = `Mostrando as ${MOSTRAR} mais recentes de ${lista.length}. Todas estão na planilha ou na fila.`;
    ul.appendChild(li);
  }
}

$('lista').addEventListener('click', async (e) => {
  const id = e.target.dataset?.excluir;
  if (!id) return;
  if (!confirm('Excluir esta lavagem? Ela ainda não foi para a planilha e será apagada deste celular.')) return;
  await fila.excluirPendente(id);
  desenharRegistros();
  atualizarSituacao();
});

// ------------------------------------------------------------ conta

$('btn-atualizar').addEventListener('click', () => atualizarTipos(true));

$('btn-sair').addEventListener('click', async () => {
  const faltam = await fila.contarPendentes();
  const msg = faltam
    ? `Ainda há ${faltam} lavage${faltam === 1 ? 'm' : 'ns'} esperando internet. Elas NÃO serão apagadas e vão assim que alguém entrar neste celular. Sair mesmo?`
    : 'Sair deste celular?';
  if (!confirm(msg)) return;
  if (navigator.onLine) await sincronizar();
  chamar('sair', { token: sessao?.token }).catch(() => {});
  fila.guardarAcesso(null).catch(() => {});
  sessao = null;
  localStorage.removeItem(CHAVE_SESSAO);
  telaEntrar();
});

// ------------------------------------------------------------ abas e início

for (const b of document.querySelectorAll('.abas button')) {
  b.addEventListener('click', () => mostrarTela(b.dataset.tela));
}

function escapar(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function iniciar() {
  lerUrlDoEndereco();
  document.title = CONFIG.NOME_APP;
  $('nome-app').textContent = CONFIG.NOME_APP;
  $('versao').textContent = VERSAO;
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  // A conta fica conectada até a pessoa tocar em "Sair". Quem decide se a
  // sessão ainda vale é a planilha (servidor), que renova a validade a cada uso.
  if (sessao?.token) {
    fila.guardarAcesso({ token: sessao.token, url: urlPlanilha() }).catch(() => {});
    entrouNoApp();
  }
  else { sessao = null; telaEntrar(); }
}

iniciar();
