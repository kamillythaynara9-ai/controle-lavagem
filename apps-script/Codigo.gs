/**
 * Controle de Lavagem: receptor da planilha (Google Apps Script).
 *
 * Este código fica DENTRO da Planilha Google (Extensões > Apps Script).
 * Ele recebe cada lavagem enviada pelo aplicativo, guarda a foto da placa
 * no Google Drive e escreve uma linha na aba do MÊS da lavagem
 * (ex.: "01 - Janeiro 2027"). A aba do mês é criada sozinha quando o mês vira.
 *
 * Segurança (resumo; detalhes em docs/SEGURANCA.md):
 * - Cada funcionário entra com nome + PIN. O PIN nunca fica guardado como
 *   está: guardamos só um "hash" (uma impressão digital que não volta a ser o PIN).
 * - Depois de 5 PINs errados, o nome fica bloqueado por 15 minutos.
 * - Toda lavagem enviada precisa de uma sessão válida, conferida AQUI no servidor.
 * - Cada lavagem tem um ID único: se chegar duas vezes (internet ruim), só entra uma.
 * - Textos que começam com = + - @ são gravados como texto (não viram fórmula).
 */

var ABA_LAVAGENS = 'Lavagens'; // aba antiga (antes de separar por mês)
var MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto',
  'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
var ABA_TIPOS = 'Tipos de lavagem';
var ABA_FUNC = 'Funcionários';
var FUSO = 'America/Sao_Paulo';

// Sem a coluna "Padrão" (16/12/2026: as placas são todas Mercosul, a dona pediu para tirar).
var CAB_LAVAGENS = ['Foto da placa', 'Placa', 'Data', 'Hora', 'Lavagem', 'Funcionário',
  'Observação', 'Placa lida pelo app', 'Corrigida à mão?', 'Foto (arquivo)', 'Recebido em', 'ID'];
var COL = { FOTO: 1, PLACA: 2, DATA: 3, HORA: 4, LAVAGEM: 5, FUNC: 6, OBS: 7,
  LIDA: 8, CORRIGIDA: 9, ARQUIVO: 10, RECEBIDO: 11, ID: 12 };

var CAB_FUNC = ['Nome', 'Ativo', 'PIN (digite aqui: ele se esconde sozinho)', 'Criado em', 'PIN protegido (não mexer)', 'Sal (não mexer)'];
var PIN_ESCONDIDO = '•••• protegido';
var CAB_TIPOS = ['Lavagem', 'Ativo'];
var TIPOS_EXEMPLO = ['Lavagem simples', 'Lavagem completa', 'Lavagem com cera',
  'Higienização interna', 'Lavagem de motor'];

var SESSAO_DIAS = 30;
var MAX_TENTATIVAS = 5;
var BLOQUEIO_SEG = 15 * 60;
var MAX_FOTO_BYTES = 4 * 1024 * 1024;
var MAX_MINI_BYTES = 150 * 1024;
var ABA_FILA_FOTOS = 'Fotos a guardar (não mexer)';
var TEXTO_GUARDANDO = 'Guardando no Drive…';
var PEDACO = 45000; // uma célula guarda até 50 mil letras: a foto vai em pedaços

// ---------------------------------------------------------------- entrada web

function doGet(e) {
  // Link de ativação (publicação "executar como: usuário que acessa o app"):
  // o DONO da planilha abre no celular, toca em Permitir e as fotos passam a ir
  // para o Drive dele. Ver docs/DRIVE-DO-CLIENTE.md.
  if (e && e.parameter && e.parameter.ativar !== undefined) return paginaAtivacao_();
  return json_({ ok: true, app: 'controle-lavagem', versao: 1 });
}

function doPost(e) {
  try {
    var corpo = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    switch (corpo.acao) {
      case 'funcionarios': return json_(acaoFuncionarios_());
      case 'entrar': return json_(acaoEntrar_(corpo));
      case 'config': return json_(acaoConfig_(corpo));
      case 'registrar': return json_(acaoRegistrar_(corpo));
      case 'sair': return json_(acaoSair_(corpo));
      default: return json_(erro_('acao_invalida', 'Ação desconhecida.'));
    }
  } catch (err) {
    // Só a mensagem do erro vai para o registro: nunca PIN, token ou foto.
    console.error('Falha no doPost: ' + (err && err.message));
    return json_(erro_('falha_servidor', 'A planilha não conseguiu salvar agora. O app vai tentar de novo.'));
  }
}

// ---------------------------------------------------------------- ações

function acaoFuncionarios_() {
  // A lista fica guardada 1 minuto (abre a tela de entrar mais rápido e aguenta
  // muitos celulares ao mesmo tempo). Mexeu na aba Funcionários, ela é refeita.
  var cache = CacheService.getScriptCache();
  var guardada = cache.get('lista_funcionarios');
  if (guardada) return { ok: true, funcionarios: JSON.parse(guardada) };
  protegerPinsNovos_();
  var nomes = lerFuncionarios_().filter(function (f) { return f.ativo && f.hash; })
    .map(function (f) { return f.nome; }).sort();
  cache.put('lista_funcionarios', JSON.stringify(nomes), 60);
  return { ok: true, funcionarios: nomes };
}

function acaoEntrar_(corpo) {
  var nome = String(corpo.nome || '').trim();
  var pin = String(corpo.pin || '');
  if (!nome || !/^\d{4,6}$/.test(pin)) return erro_('dados_invalidos', 'Escolha seu nome e digite o PIN (4 a 6 números).');

  protegerPinsNovos_();
  var cache = CacheService.getScriptCache();
  var chave = 'tent_' + hash_(nome.toLowerCase()).slice(0, 40);
  var tentativas = Number(cache.get(chave) || 0);
  if (tentativas >= MAX_TENTATIVAS) {
    return erro_('bloqueado', 'Muitas tentativas erradas. Espere 15 minutos ou peça ajuda ao responsável.');
  }

  var func = encontrarFuncionario_(nome);
  var certo = func && func.ativo && func.hash && iguais_(hash_(func.sal + ':' + pin), func.hash);
  if (!certo) {
    cache.put(chave, String(tentativas + 1), BLOQUEIO_SEG);
    return erro_('pin_errado', 'Nome ou PIN não confere.');
  }
  cache.remove(chave);

  limparSessoesVencidas_();
  var token = Utilities.getUuid() + Utilities.getUuid();
  var expira = Date.now() + SESSAO_DIAS * 24 * 3600 * 1000;
  PropertiesService.getScriptProperties().setProperty('sess_' + hash_(token),
    JSON.stringify({ nome: func.nome, exp: expira }));
  return { ok: true, token: token, nome: func.nome, expira: expira };
}

function acaoConfig_(corpo) {
  var sessao = sessao_(corpo.token);
  if (!sessao) return erro_('sessao', 'Entre de novo com seu nome e PIN.');
  return { ok: true, tipos: lerTipos_(true), nome: sessao.nome };
}

function acaoSair_(corpo) {
  if (corpo.token) PropertiesService.getScriptProperties().deleteProperty('sess_' + hash_(String(corpo.token)));
  return { ok: true };
}

function acaoRegistrar_(corpo) {
  var sessao = sessao_(corpo.token);
  if (!sessao) return erro_('sessao', 'Entre de novo com seu nome e PIN.');

  var r = validarRegistro_(corpo.registro);
  if (r.erro) return erro_('dados_invalidos', r.erro);
  r = r.registro;

  // Quem lavou é quem estava conectado no celular na hora do registro. Se a lavagem
  // foi enviada depois por OUTRA pessoa (ex.: ficou na fila e outro entrou no
  // celular), a planilha mostra os dois nomes, para ninguém lançar lavagem no
  // nome de outro sem aparecer. Nome que não existe na planilha vira quem enviou.
  var func = encontrarFuncionario_(r.funcionario);
  var nomeFunc = !func ? sessao.nome
    : func.nome === sessao.nome ? func.nome
    : func.nome + ' (enviado por ' + sessao.nome + ')';

  // Cada lavagem vai para a aba do mês em que foi FEITA (data do celular),
  // mesmo que chegue depois (ex.: ficou sem internet na virada do mês).
  var quando = new Date(r.criadoEm);
  var aba = abaDoMes_(quando, false);
  // Já chegou antes (reenvio)? Responde na hora, sem esperar a fila de gravação.
  if (aba && idJaExiste_(aba, r.id)) return { ok: true, duplicado: true, id: r.id };
  // Sem ativação: a foto vai para o Drive de quem publicou, ANTES da trava (é a
  // parte demorada, 1 a 3 s; assim vários celulares não esperam um ao outro).
  // Com a ativação do dono: a foto espera na aba escondida e o ajudante que roda
  // na conta do dono leva para o Drive dele em até 1 minuto.
  var driveDoDono = !!PropertiesService.getScriptProperties().getProperty('DRIVE_DO_DONO');
  var arquivo = driveDoDono ? null : salvarFoto_(r);

  var trava = LockService.getScriptLock();
  if (!trava.tryLock(25000)) {
    return erro_('ocupado', 'A planilha está recebendo muitas lavagens agora. O app tenta de novo sozinho.');
  }
  try {
    aba = abaDoMes_(quando, true);
    tirarColunaPadrao_(aba);
    garantirColunas_(aba);
    if (idJaExiste_(aba, r.id)) return { ok: true, duplicado: true, id: r.id };

    var linha = [
      '', r.placa, quando, quando, texto_(r.lavagens.join(' + ')), texto_(nomeFunc),
      texto_(r.obs), r.placaLida, r.corrigida ? 'Sim' : 'Não', '', new Date(), r.id
    ];
    var n = aba.getLastRow() + 1;
    aba.getRange(n, 1, 1, linha.length).setValues([linha]);
    aba.getRange(n, COL.DATA).setNumberFormat('dd/MM/yyyy');
    aba.getRange(n, COL.HORA).setNumberFormat('HH:mm');
    aba.getRange(n, COL.RECEBIDO).setNumberFormat('dd/MM/yyyy HH:mm:ss');
    if (arquivo) {
      aba.getRange(n, COL.ARQUIVO).setRichTextValue(
        SpreadsheetApp.newRichTextValue().setText('Abrir foto').setLinkUrl(arquivo.getUrl()).build());
    } else {
      aba.getRange(n, COL.ARQUIVO).setValue(TEXTO_GUARDANDO);
      porNaFilaDeFotos_(r, aba.getName());
    }
    colocarMiniatura_(aba, n, r);
    SpreadsheetApp.flush();
    return { ok: true, id: r.id };
  } finally {
    trava.releaseLock();
  }
}

// ---------------------------------------------------------------- validação

function validarRegistro_(x) {
  if (!x || typeof x !== 'object') return { erro: 'Registro vazio.' };
  var id = String(x.id || '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return { erro: 'ID inválido.' };

  var placa = String(x.placa || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  var padrao = /^[A-Z]{3}[0-9][A-Z][0-9]{2}$/.test(placa) ? 'Mercosul'
    : /^[A-Z]{3}[0-9]{4}$/.test(placa) ? 'Antiga' : '';
  if (!padrao) return { erro: 'Placa inválida.' };

  var criado = new Date(String(x.criadoEm || ''));
  var agora = Date.now();
  if (isNaN(criado.getTime())) return { erro: 'Data inválida.' };
  // relógio do celular pode estar um pouco errado: aceitamos até 1 dia no futuro
  if (criado.getTime() > agora + 24 * 3600 * 1000) return { erro: 'Data no futuro. Confira a data do celular.' };
  if (criado.getTime() < agora - 90 * 24 * 3600 * 1000) return { erro: 'Registro com mais de 90 dias.' };

  var lavagens = Array.isArray(x.lavagens) ? x.lavagens : [];
  lavagens = lavagens.map(function (l) { return String(l).replace(/[\u0000-\u001f]/g, '').trim().slice(0, 60); })
    .filter(function (l) { return l; });
  if (!lavagens.length || lavagens.length > 10) return { erro: 'Escolha a lavagem.' };

  var foto = String(x.foto || '');
  var mini = String(x.mini || '');
  if (!/^[A-Za-z0-9+/=]+$/.test(foto) || foto.length * 0.75 > MAX_FOTO_BYTES) return { erro: 'Foto inválida ou grande demais.' };
  if (mini && (!/^[A-Za-z0-9+/=]+$/.test(mini) || mini.length * 0.75 > MAX_MINI_BYTES)) mini = '';

  return { registro: {
    id: id.toLowerCase(), placa: placa, padrao: padrao, criadoEm: criado.toISOString(),
    lavagens: lavagens,
    obs: String(x.obs || '').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').trim().slice(0, 300),
    placaLida: String(x.placaLida || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10),
    corrigida: !!x.corrigida,
    funcionario: String(x.funcionario || '').trim().slice(0, 60),
    foto: foto, mini: mini
  } };
}

// ---------------------------------------------------------------- sessão e funcionários

function sessao_(token) {
  if (!token || typeof token !== 'string' || token.length < 40) return null;
  var props = PropertiesService.getScriptProperties();
  var chave = 'sess_' + hash_(token);
  var bruto = props.getProperty(chave);
  if (!bruto) return null;
  var s = JSON.parse(bruto);
  if (s.exp < Date.now()) { props.deleteProperty(chave); return null; }
  var func = encontrarFuncionario_(s.nome);
  if (!func || !func.ativo) return null; // desativado ou excluído: perde o acesso na hora
  // Sessão deslizante: enquanto o app é usado, a validade volta a 30 dias.
  // Assim a conta fica conectada; só cai se ficar 30 dias sem uso ou se tocar em Sair.
  var dia = 24 * 60 * 60 * 1000;
  if (s.exp - Date.now() < 29 * dia) {
    s.exp = Date.now() + 30 * dia;
    props.setProperty(chave, JSON.stringify(s));
  }
  return s;
}

function limparSessoesVencidas_() {
  var props = PropertiesService.getScriptProperties();
  var todas = props.getProperties();
  Object.keys(todas).forEach(function (k) {
    if (k.indexOf('sess_') !== 0) return;
    try { if (JSON.parse(todas[k]).exp < Date.now()) props.deleteProperty(k); }
    catch (e) { props.deleteProperty(k); }
  });
}

function encerrarSessoesDe_(nome) {
  var props = PropertiesService.getScriptProperties();
  var todas = props.getProperties();
  Object.keys(todas).forEach(function (k) {
    if (k.indexOf('sess_') !== 0) return;
    try { if (JSON.parse(todas[k]).nome.toLowerCase() === nome.toLowerCase()) props.deleteProperty(k); }
    catch (e) { props.deleteProperty(k); }
  });
}

function lerFuncionarios_() {
  var aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_FUNC);
  if (!aba || aba.getLastRow() < 2) return [];
  return aba.getRange(2, 1, aba.getLastRow() - 1, 6).getValues().map(function (l, i) {
    return { linha: i + 2, nome: String(l[0]).trim(), ativo: sim_(l[1]), hash: String(l[4]), sal: String(l[5]) };
  }).filter(function (f) { return f.nome; });
}

function encontrarFuncionario_(nome) {
  var alvo = String(nome || '').trim().toLowerCase();
  if (!alvo) return null;
  var lista = lerFuncionarios_();
  for (var i = 0; i < lista.length; i++) if (lista[i].nome.toLowerCase() === alvo) return lista[i];
  return null;
}

function lerTipos_(soAtivos) {
  var aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_TIPOS);
  if (!aba || aba.getLastRow() < 2) return [];
  return aba.getRange(2, 1, aba.getLastRow() - 1, 2).getValues()
    .filter(function (l) { return String(l[0]).trim() && (!soAtivos || sim_(l[1])); })
    .map(function (l) { return String(l[0]).trim().slice(0, 60); });
}

// ---------------------------------------------------------------- planilha e Drive

function idJaExiste_(aba, id) {
  if (aba.getLastRow() < 2) return false;
  return !!aba.getRange(2, COL.ID, aba.getLastRow() - 1, 1)
    .createTextFinder(id).matchEntireCell(true).findNext();
}

function pastaDasFotos_(quando) {
  var props = PropertiesService.getScriptProperties();
  var raiz;
  try { raiz = DriveApp.getFolderById(props.getProperty('PASTA_FOTOS')); }
  catch (e) {
    // Depois da ativação, a pasta é do dono. Outra conta (ex.: a DERS rodando
    // "Preparar a planilha") não pode criar uma pasta nova no Drive dela.
    var dono = props.getProperty('DRIVE_DO_DONO');
    if (dono && String(Session.getEffectiveUser().getEmail()).toLowerCase() !== dono) {
      throw new Error('A pasta de fotos é do dono da planilha; só a conta dele guarda fotos.');
    }
    raiz = DriveApp.createFolder('Controle de Lavagem · Fotos das placas');
    props.setProperty('PASTA_FOTOS', raiz.getId());
  }
  var mes = Utilities.formatDate(quando, FUSO, 'yyyy-MM');
  var sub = raiz.getFoldersByName(mes);
  return sub.hasNext() ? sub.next() : raiz.createFolder(mes);
}

function salvarFoto_(r) {
  var quando = new Date(r.criadoEm);
  var pasta = pastaDasFotos_(quando);
  // Se o envio anterior caiu depois de salvar a foto, reaproveita a mesma foto.
  var jaTem = pasta.searchFiles('title contains "' + r.id + '"');
  if (jaTem.hasNext()) return jaTem.next();
  var nome = r.placa + '_' + Utilities.formatDate(quando, FUSO, 'yyyy-MM-dd_HH-mm') + '_' + r.id + '.jpg';
  var blob = Utilities.newBlob(Utilities.base64Decode(r.foto), 'image/jpeg', nome);
  return pasta.createFile(blob); // fica privado: só a dona da planilha abre
}

function colocarMiniatura_(aba, n, r) {
  var celula = aba.getRange(n, COL.FOTO);
  if (r.mini) {
    try {
      var img = SpreadsheetApp.newCellImage()
        .setSourceUrl('data:image/jpeg;base64,' + r.mini)
        .setAltTextTitle('Placa ' + r.placa).build();
      celula.setValue(img);
      if (aba.getColumnWidth(COL.FOTO) < 140) aba.setColumnWidth(COL.FOTO, 140);
      aba.setRowHeight(n, 70); // todas as linhas com a mesma altura: miniaturas do mesmo tamanho
      return;
    } catch (e) {
      console.warn('Miniatura não entrou na célula: ' + e.message);
    }
  }
  celula.setValue('(ver "Abrir foto")');
}

// ---------------------------------------------------------------- menu da planilha

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Lava-rápido')
    .addItem('1. Preparar a planilha (só na primeira vez)', 'configurar')
    .addSeparator()
    .addItem('Adicionar funcionário', 'adicionarFuncionario')
    .addItem('Trocar PIN de funcionário', 'trocarPin')
    .addItem('Excluir funcionário', 'excluirFuncionario')
    .addSeparator()
    .addItem('Desconectar todos os celulares', 'desconectarTodos')
    .addToUi();
}

function configurar() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone(FUSO);
  ss.setSpreadsheetLocale('pt_BR');

  abaDoMes_(new Date(), true);

  var tipos = prepararAba_(ABA_TIPOS, CAB_TIPOS);
  if (tipos.getLastRow() < 2) {
    tipos.getRange(2, 1, TIPOS_EXEMPLO.length, 2)
      .setValues(TIPOS_EXEMPLO.map(function (t) { return [t, 'SIM']; }));
  }
  tipos.setColumnWidth(1, 260);
  regraSimNao_(tipos.getRange('B2:B'));

  var func = prepararAba_(ABA_FUNC, CAB_FUNC);
  func.setColumnWidth(1, 220);
  func.setColumnWidth(3, 260);
  regraSimNao_(func.getRange('B2:B'));
  func.getRange('C2:C').setNumberFormat('@'); // texto: não perde o zero do começo do PIN
  func.hideColumns(5, 2);

  var padrao = ss.getSheetByName('Página1') || ss.getSheetByName('Sheet1');
  if (padrao && padrao.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(padrao);

  if (!PropertiesService.getScriptProperties().getProperty('DRIVE_DO_DONO')) pastaDasFotos_(new Date());
  avisar_('Planilha pronta.\n\nAgora, na aba "Funcionários", escreva o nome, SIM e o PIN de cada lavador ' +
    '(o PIN se esconde sozinho). E troque os exemplos da aba "Tipos de lavagem" pelas lavagens de verdade.');
}

/**
 * Cadastro pelo celular: na aba Funcionários a dona escreve o PIN na coluna C.
 * Aqui ele vira hash (colunas escondidas) e a coluna C fica só com "•••• protegido".
 * Roda sozinho ao editar a planilha, ao entrar no app e pode ser executado no editor.
 */
function protegerPinsNovos_() {
  var aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_FUNC);
  if (!aba || aba.getLastRow() < 2) return 0;
  var n = aba.getLastRow() - 1;
  var faixa = aba.getRange(2, 1, n, 6);
  var valores = faixa.getValues();
  var exibidos = aba.getRange(2, 3, n, 1).getDisplayValues();
  var mudou = 0;
  for (var i = 0; i < n; i++) {
    var pin = String(exibidos[i][0]).trim();
    if (!pin || pin === PIN_ESCONDIDO) continue;
    if (!String(valores[i][0]).trim()) continue;
    if (!/^\d{4,6}$/.test(pin)) { valores[i][2] = 'PIN inválido: use 4 a 6 números'; mudou++; continue; }
    var sal = Utilities.getUuid();
    valores[i][2] = PIN_ESCONDIDO;
    valores[i][4] = hash_(sal + ':' + pin);
    valores[i][5] = sal;
    if (!String(valores[i][1]).trim()) valores[i][1] = 'SIM';
    if (!valores[i][3]) valores[i][3] = new Date();
    encerrarSessoesDe_(String(valores[i][0]).trim()); // PIN novo: quem estava conectado entra de novo
    mudou++;
  }
  if (mudou) faixa.setValues(valores);
  return mudou;
}

function protegerPins() {
  var n = protegerPinsNovos_();
  avisar_(n ? n + ' PIN(s) protegido(s).' : 'Nenhum PIN novo para proteger.');
}

function onEdit(e) {
  try {
    if (e && e.range && e.range.getSheet().getName() === ABA_FUNC) {
      protegerPinsNovos_();
      CacheService.getScriptCache().remove('lista_funcionarios');
    }
  } catch (err) {
    console.error('Falha ao proteger PIN: ' + err.message);
  }
}

function avisar_(msg) {
  // Aviso que some sozinho (não trava a execução esperando um "OK" que ninguém vê no celular).
  console.log(msg);
  try { SpreadsheetApp.getActiveSpreadsheet().toast(msg, 'Lava-rápido', 15); } catch (e) { /* sem planilha aberta */ }
}

function adicionarFuncionario() {
  var ui = SpreadsheetApp.getUi();
  var nome = perguntar_('Nome do funcionário (como vai aparecer no app):');
  if (!nome) return;
  if (nome.length > 60) { ui.alert('Nome muito comprido.'); return; }
  if (encontrarFuncionario_(nome)) { ui.alert('Já existe um funcionário com esse nome.'); return; }
  var pin = pedirPin_('PIN de ' + nome + ' (4 a 6 números). Passe para ele em particular:');
  if (!pin) return;
  var sal = Utilities.getUuid();
  aba_(ABA_FUNC).appendRow([texto_(nome), 'SIM', PIN_ESCONDIDO, new Date(), hash_(sal + ':' + pin), sal]);
  ui.alert(nome + ' foi adicionado. Ele já pode entrar no app.');
}

function trocarPin() {
  var ui = SpreadsheetApp.getUi();
  var func = encontrarFuncionario_(perguntar_('Nome do funcionário:'));
  if (!func) { ui.alert('Funcionário não encontrado.'); return; }
  var pin = pedirPin_('Novo PIN de ' + func.nome + ' (4 a 6 números):');
  if (!pin) return;
  var sal = Utilities.getUuid();
  aba_(ABA_FUNC).getRange(func.linha, 5, 1, 2).setValues([[hash_(sal + ':' + pin), sal]]);
  encerrarSessoesDe_(func.nome);
  ui.alert('PIN trocado. ' + func.nome + ' precisa entrar de novo no app com o PIN novo.');
}

function excluirFuncionario() {
  var ui = SpreadsheetApp.getUi();
  var func = encontrarFuncionario_(perguntar_('Nome do funcionário a excluir:'));
  if (!func) { ui.alert('Funcionário não encontrado.'); return; }
  var ok = ui.alert('Excluir ' + func.nome + '?',
    'Ele perde o acesso ao app na hora. As lavagens que ele já registrou continuam na planilha.',
    ui.ButtonSet.YES_NO);
  if (ok !== ui.Button.YES) return;
  aba_(ABA_FUNC).deleteRow(func.linha);
  encerrarSessoesDe_(func.nome);
  ui.alert(func.nome + ' foi excluído.');
}

function desconectarTodos() {
  var ui = SpreadsheetApp.getUi();
  var ok = ui.alert('Desconectar todos os celulares?',
    'Todos vão precisar entrar de novo com nome e PIN. Lavagens guardadas nos celulares não se perdem.',
    ui.ButtonSet.YES_NO);
  if (ok !== ui.Button.YES) return;
  var props = PropertiesService.getScriptProperties();
  Object.keys(props.getProperties()).forEach(function (k) { if (k.indexOf('sess_') === 0) props.deleteProperty(k); });
  ui.alert('Pronto. Todos foram desconectados.');
}

// ---------------------------------------------------------------- ajudantes

function prepararAba_(nome, cabecalho) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var aba = ss.getSheetByName(nome) || ss.insertSheet(nome);
  if (aba.getLastRow() === 0) aba.getRange(1, 1, 1, cabecalho.length).setValues([cabecalho]);
  aba.getRange(1, 1, 1, cabecalho.length).setFontWeight('bold').setBackground('#0b5d7a').setFontColor('#ffffff');
  aba.setFrozenRows(1);
  return aba;
}

// ---------------------------------------------------------------- abas por mês

function nomeAbaMes_(quando) {
  var m = Number(Utilities.formatDate(quando, FUSO, 'MM'));
  return (m < 10 ? '0' : '') + m + ' - ' + MESES[m - 1] + ' ' + Utilities.formatDate(quando, FUSO, 'yyyy');
}

// "12 - Dezembro 2026" -> 202612 (para pôr as abas em ordem, inclusive na virada do ano)
function chaveAbaMes_(nome) {
  var x = /^(\d{2}) - \S+ (\d{4})$/.exec(nome);
  return x ? Number(x[2]) * 100 + Number(x[1]) : null;
}

/**
 * Aba do mês da lavagem. Com criar = true, cria a aba (com cabeçalho e formato)
 * se ainda não existir, na ordem dos meses, antes das abas de configuração.
 * Chame com criar = true só dentro da trava, para não criar a mesma aba duas vezes.
 */
function abaDoMes_(quando, criar) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var nome = nomeAbaMes_(quando);
  var aba = ss.getSheetByName(nome);
  if (aba || !criar) return aba;
  aba = separarAbaAntiga_(nome);
  if (aba) return aba;
  var chave = chaveAbaMes_(nome);
  var antes = ss.getSheets().filter(function (a) {
    var k = chaveAbaMes_(a.getName());
    return k !== null && k < chave;
  }).length;
  aba = ss.insertSheet(nome, antes);
  formatarAbaLavagens_(aba);
  return aba;
}

/**
 * A aba antiga "Lavagens" (de antes da separação por mês) vira a aba do mês
 * dela, só renomeando: nada é apagado nem copiado. Se ela tiver lavagens de
 * meses diferentes, fica como está (ninguém mexe sem a dona pedir).
 * Devolve a aba se ela virou justamente a aba procurada.
 */
function separarAbaAntiga_(nomeProcurado) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var antiga = ss.getSheetByName(ABA_LAVAGENS);
  if (!antiga) return null;
  tirarColunaPadrao_(antiga);
  var nomes = {};
  if (antiga.getLastRow() >= 2) {
    antiga.getRange(2, COL.DATA, antiga.getLastRow() - 1, 1).getValues().forEach(function (l) {
      if (Object.prototype.toString.call(l[0]) === '[object Date]' && !isNaN(l[0])) nomes[nomeAbaMes_(l[0])] = true;
    });
  }
  var meses = Object.keys(nomes);
  if (meses.length > 1) return null;
  var novo = meses.length ? meses[0] : nomeProcurado;
  if (ss.getSheetByName(novo)) return null;
  antiga.setName(novo);
  return novo === nomeProcurado ? antiga : null;
}

/**
 * Abas feitas antes de 16/12/2026 têm a coluna C "Padrão" (Mercosul/Antiga).
 * Ela sai sozinha na primeira lavagem que chegar, para as colunas baterem
 * com o código novo. Só apaga se o título da coluna C for mesmo "Padrão".
 */
function tirarColunaPadrao_(aba) {
  if (aba.getMaxColumns() >= 3 && aba.getRange(1, 3).getValue() === 'Padrão') aba.deleteColumn(3);
}

function formatarAbaLavagens_(aba) {
  aba.getRange(1, 1, 1, CAB_LAVAGENS.length).setValues([CAB_LAVAGENS])
    .setFontWeight('bold').setBackground('#0b5d7a').setFontColor('#ffffff');
  aba.setFrozenRows(1);
  [140, 100, 95, 60, 220, 130, 220, 120, 110, 100, 150, 120]
    .forEach(function (w, i) { aba.setColumnWidth(i + 1, w); });
  aba.getRange('B:B').setFontWeight('bold').setFontFamily('Roboto Mono');
}

/**
 * A Planilha Google aguenta até 10 milhões de células no arquivo inteiro,
 * contando as colunas vazias. A aba nova vem com 26 colunas e só usamos 12:
 * apagar as 14 vazias dobra quantas lavagens cabem (de ~380 mil para ~760 mil).
 * Só apaga se estiverem vazias de verdade. Vale para cada aba de mês.
 */
function garantirColunas_(aba) {
  var max = aba.getMaxColumns(), usadas = CAB_LAVAGENS.length;
  if (max > usadas) {
    var extras = aba.getRange(1, usadas + 1, Math.max(aba.getLastRow(), 1), max - usadas).getValues();
    var vazias = extras.every(function (l) { return l.every(function (c) { return c === '' || c === null; }); });
    if (!vazias) return; // tem algo escrito lá: não mexe
    aba.deleteColumns(usadas + 1, max - usadas);
  }
}

function aba_(nome) {
  var aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nome);
  if (!aba) throw new Error('Aba "' + nome + '" não existe. Rode Lava-rápido > Preparar a planilha.');
  return aba;
}

function regraSimNao_(intervalo) {
  intervalo.setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInList(['SIM', 'NÃO'], true).setAllowInvalid(false).build());
}

function perguntar_(texto) {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt(texto, ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return '';
  return r.getResponseText().trim();
}

function pedirPin_(texto) {
  var pin = perguntar_(texto);
  if (!pin) return '';
  if (!/^\d{4,6}$/.test(pin)) { SpreadsheetApp.getUi().alert('O PIN precisa ter de 4 a 6 números.'); return ''; }
  return pin;
}

function sim_(v) {
  var s = String(v).trim().toUpperCase();
  return s === 'SIM' || s === 'S' || s === 'TRUE' || s === 'VERDADEIRO';
}

function texto_(s) {
  s = String(s == null ? '' : s);
  return /^[=+\-@]/.test(s) ? "'" + s : s; // impede que um texto vire fórmula
}

function hash_(s) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function iguais_(a, b) {
  if (a.length !== b.length) return false;
  var d = 0;
  for (var i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function erro_(codigo, mensagem) { return { ok: false, erro: codigo, mensagem: mensagem }; }

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}


// ---------------------------------------------------------------- fotos no Drive do dono

/*
 * Por que assim: no Gmail comum, todo arquivo é de quem o cria. Os envios dos
 * lavadores rodam na conta de quem publicou o app (a DERS). Para a foto ser do
 * DONO da planilha (o cliente), quem cria o arquivo tem que ser a conta dele.
 * O link de ativação faz o dono autorizar um "ajudante" (gatilho de 1 em 1
 * minuto) que roda na conta dele: ele pega as fotos da aba escondida, guarda
 * no Drive do dono e põe o link "Abrir foto" na linha da lavagem.
 */

function porNaFilaDeFotos_(r, nomeAba) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var fila = ss.getSheetByName(ABA_FILA_FOTOS);
  if (!fila) {
    fila = ss.insertSheet(ABA_FILA_FOTOS);
    fila.hideSheet();
  }
  var partes = [];
  // O apóstrofo faz a planilha guardar como texto (um pedaço começando com + ou = viraria conta).
  for (var i = 0; i < r.foto.length; i += PEDACO) partes.push("'" + r.foto.slice(i, i + PEDACO));
  // ID, aba, placa, data, nº de pedaços, pedaços...
  fila.appendRow([r.id, nomeAba, r.placa, r.criadoEm, partes.length].concat(partes));
  PropertiesService.getScriptProperties().setProperty('FOTOS_PENDENTES', '1');
}

/** Roda sozinho de 1 em 1 minuto NA CONTA DO DONO (criado pelo link de ativação). */
function guardarFotosPendentes() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('FOTOS_PENDENTES') !== '1') return; // nada a fazer: sai na hora
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var fila = ss.getSheetByName(ABA_FILA_FOTOS);
  if (!fila || fila.getLastRow() < 1) { props.setProperty('FOTOS_PENDENTES', '0'); return; }

  var inicio = Date.now();
  var linhas = fila.getRange(1, 1, fila.getLastRow(), fila.getLastColumn()).getValues();
  var feitos = {};
  for (var i = 0; i < linhas.length && Date.now() - inicio < 4 * 60 * 1000; i++) {
    var l = linhas[i], id = String(l[0]);
    if (!id) continue;
    try {
      var foto = l.slice(5, 5 + Number(l[4])).map(function (p) { return String(p).replace(/^'/, ''); }).join('');
      var arq = salvarFoto_({ id: id, placa: String(l[2]), criadoEm: new Date(l[3]).toISOString(), foto: foto });
      ligarFoto_(String(l[1]), id, arq.getUrl());
      feitos[id] = true;
    } catch (err) {
      // fica na fila e tenta de novo no próximo minuto
      console.error('Foto ' + id + ' não foi guardada: ' + (err && err.message));
    }
  }

  // Tira da fila só o que foi guardado (de baixo para cima, dentro da trava,
  // porque o app pode estar pondo foto nova na fila ao mesmo tempo).
  var trava = LockService.getScriptLock();
  trava.waitLock(30000);
  try {
    var ids = fila.getLastRow() ? fila.getRange(1, 1, fila.getLastRow(), 1).getValues() : [];
    for (var k = ids.length - 1; k >= 0; k--) if (feitos[String(ids[k][0])]) fila.deleteRow(k + 1);
    if (fila.getLastRow() < 1) props.setProperty('FOTOS_PENDENTES', '0');
  } finally {
    trava.releaseLock();
  }
}

function ligarFoto_(nomeAba, id, url) {
  var aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nomeAba);
  if (!aba || aba.getLastRow() < 2) return;
  var achou = aba.getRange(2, COL.ID, aba.getLastRow() - 1, 1)
    .createTextFinder(id).matchEntireCell(true).findNext();
  if (!achou) return;
  aba.getRange(achou.getRow(), COL.ARQUIVO).setRichTextValue(
    SpreadsheetApp.newRichTextValue().setText('Abrir foto').setLinkUrl(url).build());
}

function paginaAtivacao_() {
  var r;
  try { r = ativarDriveDoDono_(); }
  catch (err) {
    console.error('Ativação falhou: ' + (err && err.message));
    r = { titulo: 'Não deu certo', texto: 'Tente abrir o link de novo. Se continuar, avise quem instalou o app.' };
  }
  var esc = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var html = '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"></head>' +
    '<body style="font-family:system-ui,sans-serif;max-width:480px;margin:40px auto;padding:0 20px;color:#1b252b">' +
    '<h1 style="font-size:24px">' + esc(r.titulo) + '</h1><p style="font-size:17px;line-height:1.5">' + esc(r.texto) + '</p></body></html>';
  return HtmlService.createHtmlOutput(html).setTitle('Fotos no seu Drive')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Roda na conta de quem abriu o link. Só o dono da planilha pode ativar. */
function ativarDriveDoDono_() {
  var email = String(Session.getActiveUser().getEmail() || '').toLowerCase();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var dono = ss.getOwner() ? String(ss.getOwner().getEmail()).toLowerCase() : '';
  if (!email || !dono || email !== dono) {
    return { titulo: 'Só o dono da planilha pode ativar',
      texto: 'Abra este link entrando com a conta do Google que é dona da planilha.' };
  }
  var props = PropertiesService.getScriptProperties();
  var trava = LockService.getScriptLock();
  trava.waitLock(30000);
  try {
    var pasta = null;
    try {
      pasta = DriveApp.getFolderById(props.getProperty('PASTA_FOTOS'));
      if (String(pasta.getOwner().getEmail()).toLowerCase() !== dono) pasta = null; // pasta de outra conta (ex.: da DERS)
    } catch (e) { pasta = null; }
    if (!pasta) {
      pasta = DriveApp.createFolder('Controle de Lavagem · Fotos das placas');
      props.setProperty('PASTA_FOTOS', pasta.getId());
    }
    // um ajudante só (abrir o link de novo não cria outro)
    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (t.getHandlerFunction() === 'guardarFotosPendentes') ScriptApp.deleteTrigger(t);
    });
    ScriptApp.newTrigger('guardarFotosPendentes').timeBased().everyMinutes(1).create();
    props.setProperty('DRIVE_DO_DONO', dono);
  } finally {
    trava.releaseLock();
  }
  return { titulo: 'Pronto, ativado!',
    texto: 'A partir de agora as fotos do app ficam no seu Google Drive, na pasta "Controle de Lavagem · Fotos das placas". ' +
      'Pode fechar esta página.' };
}
