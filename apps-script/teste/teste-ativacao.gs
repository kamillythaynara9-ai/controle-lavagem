/**
 * TESTE do fluxo "fotos no Drive do dono" (16/12/2026). Só para aprender o
 * passo a passo; não usar com dados reais (não tem login).
 *
 * Link A (Executar como: Eu, Qualquer pessoa): o app de teste manda foto + nome.
 * Link B (Executar como: Usuário que acessa, Qualquer pessoa com Conta do Google)
 *   + "?ativar" no fim: o DONO da planilha abre e toca em Permitir. Daí em diante
 *   as fotos vão para o Drive dele (um ajudante de 1 em 1 minuto na conta dele).
 */
var ABA = 'Fotos';
var FILA = 'Fila (não mexer)';
var PEDACO = 45000;

function doGet(e) {
  if (e && e.parameter && e.parameter.ativar !== undefined) return pagina_(ativar_());
  return saida_({ ok: true, teste: true });
}

function doPost(e) {
  try {
    var c = JSON.parse(e.postData.contents);
    var nome = String(c.nome || '').replace(/^[=+\-@]/, "'").slice(0, 60);
    var foto = String(c.foto || '');
    if (!nome || !/^[A-Za-z0-9+/=]+$/.test(foto) || foto.length > 4000000) return saida_({ ok: false, erro: 'Dados inválidos' });
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var props = PropertiesService.getScriptProperties();
    var aba = ss.getSheetByName(ABA) || ss.insertSheet(ABA, 0);
    if (aba.getLastRow() === 0) aba.appendRow(['Data e hora', 'Nome', 'Foto', 'ID']);
    var id = Utilities.getUuid();
    var trava = LockService.getScriptLock();
    trava.waitLock(25000);
    try {
      if (props.getProperty('DRIVE_DO_DONO')) {
        aba.appendRow([new Date(), nome, 'Guardando no Drive…', id]);
        var fila = ss.getSheetByName(FILA);
        if (!fila) { fila = ss.insertSheet(FILA); fila.hideSheet(); }
        var partes = [];
        for (var i = 0; i < foto.length; i += PEDACO) partes.push("'" + foto.slice(i, i + PEDACO));
        fila.appendRow([id, partes.length].concat(partes));
        props.setProperty('PENDENTES', '1');
        return saida_({ ok: true, onde: 'fila (vai para o Drive do dono em até 1 minuto)' });
      }
      var arq = pasta_().createFile(Utilities.newBlob(Utilities.base64Decode(foto), 'image/jpeg', id + '.jpg'));
      aba.appendRow([new Date(), nome, '', id]);
      link_(aba, aba.getLastRow(), arq.getUrl());
      return saida_({ ok: true, onde: 'Drive de quem publicou o link A' });
    } finally { trava.releaseLock(); }
  } catch (err) {
    console.error(err && err.message);
    return saida_({ ok: false, erro: 'Falha na planilha' });
  }
}

/** Ajudante: roda de 1 em 1 minuto NA CONTA DO DONO. */
function guardarFotosPendentes() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('PENDENTES') !== '1') return;
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var fila = ss.getSheetByName(FILA), aba = ss.getSheetByName(ABA);
  if (!fila || fila.getLastRow() < 1) { props.setProperty('PENDENTES', '0'); return; }
  var linhas = fila.getRange(1, 1, fila.getLastRow(), fila.getLastColumn()).getValues();
  var feitos = {};
  linhas.forEach(function (l) {
    try {
      var foto = l.slice(2, 2 + Number(l[1])).map(function (p) { return String(p).replace(/^'/, ''); }).join('');
      var arq = pasta_().createFile(Utilities.newBlob(Utilities.base64Decode(foto), 'image/jpeg', l[0] + '.jpg'));
      var achou = aba.getRange(1, 4, aba.getLastRow(), 1).createTextFinder(String(l[0])).matchEntireCell(true).findNext();
      if (achou) link_(aba, achou.getRow(), arq.getUrl());
      feitos[l[0]] = true;
    } catch (err) { console.error('Foto ' + l[0] + ': ' + (err && err.message)); }
  });
  var trava = LockService.getScriptLock();
  trava.waitLock(30000);
  try {
    var ids = fila.getRange(1, 1, fila.getLastRow(), 1).getValues();
    for (var k = ids.length - 1; k >= 0; k--) if (feitos[ids[k][0]]) fila.deleteRow(k + 1);
    if (fila.getLastRow() < 1) props.setProperty('PENDENTES', '0');
  } finally { trava.releaseLock(); }
}

function ativar_() {
  var email = String(Session.getActiveUser().getEmail() || '').toLowerCase();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var dono = ss.getOwner() ? String(ss.getOwner().getEmail()).toLowerCase() : '';
  if (!email || email !== dono) return ['Só o dono da planilha pode ativar', 'Abra o link com a conta do Google que é dona da planilha.'];
  var props = PropertiesService.getScriptProperties();
  var pasta = null;
  try { pasta = DriveApp.getFolderById(props.getProperty('PASTA')); if (String(pasta.getOwner().getEmail()).toLowerCase() !== dono) pasta = null; }
  catch (e) { pasta = null; }
  if (!pasta) { pasta = DriveApp.createFolder('Teste · Fotos do app'); props.setProperty('PASTA', pasta.getId()); }
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'guardarFotosPendentes') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('guardarFotosPendentes').timeBased().everyMinutes(1).create();
  props.setProperty('DRIVE_DO_DONO', dono);
  return ['Pronto, ativado!', 'As fotos do app agora ficam no seu Google Drive, na pasta "Teste · Fotos do app". Pode fechar esta página.'];
}

function pasta_() {
  var props = PropertiesService.getScriptProperties();
  try { return DriveApp.getFolderById(props.getProperty('PASTA')); }
  catch (e) {
    var p = DriveApp.createFolder('Teste · Fotos do app');
    props.setProperty('PASTA', p.getId());
    return p;
  }
}

function link_(aba, n, url) {
  aba.getRange(n, 3).setRichTextValue(SpreadsheetApp.newRichTextValue().setText('Abrir foto').setLinkUrl(url).build());
}

function pagina_(t) {
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  return HtmlService.createHtmlOutput('<div style="font-family:sans-serif;max-width:480px;margin:40px auto;padding:0 20px">' +
    '<h1>' + esc(t[0]) + '</h1><p style="font-size:17px">' + esc(t[1]) + '</p></div>')
    .setTitle('Ativar fotos no Drive').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function saida_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
