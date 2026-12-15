// Testa o Codigo.gs fora do Google, com imitações simples das peças do Google
// (planilha, Drive, propriedades). Não substitui o teste na planilha de verdade.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';

function ambiente() {
  const abas = new Map();
  const arquivos = [];
  const props = new Map();
  const cache = new Map();
  class Faixa {
    constructor(aba, r, c, nr = 1, nc = 1) { Object.assign(this, { aba, r, c, nr, nc }); }
    getDisplayValues() { return this.getValues().map((l) => l.map((x) => String(x))); }
    getValues() { return Array.from({ length: this.nr }, (_, i) => Array.from({ length: this.nc }, (_, j) => this.aba.celula(this.r + i, this.c + j))); }
    setValues(v) { v.forEach((l, i) => l.forEach((x, j) => this.aba.def(this.r + i, this.c + j, x))); return this; }
    setValue(x) { this.aba.def(this.r, this.c, x); return this; }
    setNumberFormat() { return this; } setFontWeight() { return this; } setFontFamily() { return this; } setBackground() { return this; } setFontColor() { return this; } setDataValidation() { return this; }
    setRichTextValue(v) { this.aba.def(this.r, this.c, v); return this; }
    createTextFinder(t) { const self = this; return { matchEntireCell() { return this; }, findNext() { return self.getValues().flat().some((x) => String(x) === t) ? {} : null; } }; }
  }
  class Aba {
    constructor(nome) { this.nome = nome; this.dados = []; }
    celula(r, c) { return (this.dados[r - 1] || [])[c - 1] ?? ''; }
    def(r, c, x) { (this.dados[r - 1] ||= [])[c - 1] = x; }
    getLastRow() { return this.dados.length; }
    getRange(a, b, c, d) { if (typeof a === 'string') return new Faixa(this, 1, 1); return new Faixa(this, a, b, c, d); }
    appendRow(l) { this.dados.push([...l]); }
    deleteRow(n) { this.dados.splice(n - 1, 1); }
    setRowHeight() {} setFrozenRows() {} setColumnWidth() {} getColumnWidth() { return 110; } hideColumns() {}
  }
  const ss = { getSheetByName: (n) => abas.get(n) || null, insertSheet: (n) => { const a = new Aba(n); abas.set(n, a); return a; },
    setSpreadsheetTimeZone() {}, setSpreadsheetLocale() {}, getSheets: () => [...abas.values()], deleteSheet() {} };
  const pasta = (nome) => ({ nome, getId: () => 'pasta1', getFoldersByName: () => ({ hasNext: () => false }), createFolder: (n) => pasta(n),
    searchFiles: (q) => { const id = q.match(/"(.+)"/)[1]; const f = arquivos.filter((a) => a.nome.includes(id)); return { hasNext: () => f.length > 0, next: () => f[0] }; },
    createFile: (blob) => { const a = { nome: blob.nome, bytes: blob.bytes, getUrl: () => 'https://drive/' + blob.nome }; arquivos.push(a); return a; } });
  const g = {
    console,
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss, flush() {},
      newCellImage: () => ({ setSourceUrl() { return this; }, setAltTextTitle() { return this; }, build: () => ({ imagem: true }) }),
      newRichTextValue: () => ({ t: '', setText(t) { this.t = t; return this; }, setLinkUrl(u) { this.u = u; return this; }, build() { return { texto: this.t, link: this.u }; } }),
      newDataValidation: () => ({ requireValueInList() { return this; }, setAllowInvalid() { return this; }, build() { return {}; } }),
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v), deleteProperty: (k) => props.delete(k), getProperties: () => Object.fromEntries(props) }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) ?? null, put: (k, v) => cache.set(k, v), remove: (k) => cache.delete(k) }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (_, s) => [...crypto.createHash('sha256').update(s, 'utf8').digest()].map((b) => (b > 127 ? b - 256 : b)),
      getUuid: () => crypto.randomUUID(),
      base64Decode: (s) => [...Buffer.from(s, 'base64')],
      newBlob: (bytes, tipo, nome) => ({ bytes, tipo, nome }),
      formatDate: (d, _f, fmt) => fmt.replace('yyyy', d.getFullYear()).replace('MM', String(d.getMonth() + 1).padStart(2, '0')).replace('dd', String(d.getDate()).padStart(2, '0')).replace('HH', '10').replace('mm', '00'),
    },
    DriveApp: { getFolderById: () => pasta('raiz'), createFolder: (n) => pasta(n) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ texto: t, setMimeType() { return this; } }) },
  };
  vm.createContext(g);
  vm.runInContext(fs.readFileSync(new URL('../apps-script/Codigo.gs', import.meta.url), 'utf8'), g);
  // prepara as abas sem a parte de menu (que precisa da tela do Google)
  g.prepararAba_(g.ABA_LAVAGENS, g.CAB_LAVAGENS);
  const tipos = g.prepararAba_(g.ABA_TIPOS, g.CAB_TIPOS);
  g.TIPOS_EXEMPLO.forEach((t) => tipos.appendRow([t, 'SIM']));
  const func = g.prepararAba_(g.ABA_FUNC, g.CAB_FUNC);
  const sal = 'sal-teste';
  func.appendRow(['Carlos', 'SIM', g.PIN_ESCONDIDO, new Date(), g.hash_(sal + ':1234'), sal]);
  func.appendRow(['Bia', 'NÃO', g.PIN_ESCONDIDO, new Date(), g.hash_(sal + ':1111'), sal]);
  const post = (corpo) => JSON.parse(g.doPost({ postData: { contents: JSON.stringify(corpo) } }).texto);
  return { g, post, abas, arquivos, props, func };
}

const FOTO = Buffer.from('foto-jpeg-de-teste').toString('base64');
const reg = (x = {}) => ({ id: crypto.randomUUID(), placa: 'ABC1D23', placaLida: 'ABC1D23', corrigida: false,
  criadoEm: new Date().toISOString(), lavagens: ['Lavagem completa'], obs: '', funcionario: 'Carlos', foto: FOTO, mini: FOTO, ...x });

test('lista só funcionários ativos', () => {
  const { post } = ambiente();
  assert.deepEqual(post({ acao: 'funcionarios' }).funcionarios, ['Carlos']);
});

test('login: PIN certo entra, errado não, inativo não', () => {
  const { post } = ambiente();
  assert.equal(post({ acao: 'entrar', nome: 'carlos', pin: '1234' }).ok, true);
  assert.equal(post({ acao: 'entrar', nome: 'Carlos', pin: '9999' }).erro, 'pin_errado');
  assert.equal(post({ acao: 'entrar', nome: 'Bia', pin: '1111' }).erro, 'pin_errado');
  assert.equal(post({ acao: 'entrar', nome: 'Carlos', pin: '12a4' }).erro, 'dados_invalidos');
});

test('bloqueia depois de 5 PINs errados', () => {
  const { post } = ambiente();
  for (let i = 0; i < 5; i++) post({ acao: 'entrar', nome: 'Carlos', pin: '0000' });
  assert.equal(post({ acao: 'entrar', nome: 'Carlos', pin: '1234' }).erro, 'bloqueado');
});

test('o token não fica guardado como está (só o hash)', () => {
  const { post, props } = ambiente();
  const { token } = post({ acao: 'entrar', nome: 'Carlos', pin: '1234' });
  assert.ok(![...props.keys()].some((k) => k.includes(token)));
  assert.ok(![...props.values()].some((v) => String(v).includes(token)));
});

test('registrar sem sessão é recusado', () => {
  const { post, abas } = ambiente();
  assert.equal(post({ acao: 'registrar', token: 'x'.repeat(72), registro: reg() }).erro, 'sessao');
  assert.equal(abas.get('Lavagens').getLastRow(), 1);
});

test('registra, salva foto e não duplica o mesmo ID', () => {
  const { post, abas, arquivos } = ambiente();
  const { token } = post({ acao: 'entrar', nome: 'Carlos', pin: '1234' });
  const r = reg();
  assert.equal(post({ acao: 'registrar', token, registro: r }).ok, true);
  const dup = post({ acao: 'registrar', token, registro: r });
  assert.equal(dup.ok, true); assert.equal(dup.duplicado, true);
  const aba = abas.get('Lavagens');
  assert.equal(aba.getLastRow(), 2);
  assert.equal(arquivos.length, 1);
  const linha = aba.dados[1];
  assert.equal(linha[1], 'ABC1D23'); assert.equal(linha[2], 'Mercosul'); assert.equal(linha[5], 'Lavagem completa');
  assert.equal(linha[6], 'Carlos'); assert.equal(linha[12], r.id); assert.deepEqual(linha[0], { imagem: true });
});

test('texto que parece fórmula vira texto', () => {
  const { post, abas } = ambiente();
  const { token } = post({ acao: 'entrar', nome: 'Carlos', pin: '1234' });
  post({ acao: 'registrar', token, registro: reg({ obs: '=IMPORTXML("http://x")', lavagens: ['+cmd'] }) });
  const l = abas.get('Lavagens').dados[1];
  assert.equal(l[7], "'=IMPORTXML(\"http://x\")"); assert.equal(l[5], "'+cmd");
});

test('recusa placa, data e foto inválidas', () => {
  const { post } = ambiente();
  const { token } = post({ acao: 'entrar', nome: 'Carlos', pin: '1234' });
  assert.equal(post({ acao: 'registrar', token, registro: reg({ placa: 'AB12' }) }).erro, 'dados_invalidos');
  assert.equal(post({ acao: 'registrar', token, registro: reg({ criadoEm: new Date(Date.now() + 3 * 864e5).toISOString() }) }).erro, 'dados_invalidos');
  assert.equal(post({ acao: 'registrar', token, registro: reg({ foto: '<script>' }) }).erro, 'dados_invalidos');
  assert.equal(post({ acao: 'registrar', token, registro: reg({ lavagens: [] }) }).erro, 'dados_invalidos');
  assert.equal(post({ acao: 'registrar', token, registro: reg({ id: '1; DROP' }) }).erro, 'dados_invalidos');
});

test('funcionário desativado perde o acesso na hora', () => {
  const { post, func } = ambiente();
  const { token } = post({ acao: 'entrar', nome: 'Carlos', pin: '1234' });
  func.dados[1][1] = 'NÃO';
  assert.equal(post({ acao: 'registrar', token, registro: reg() }).erro, 'sessao');
});

test('sair encerra a sessão', () => {
  const { post } = ambiente();
  const { token } = post({ acao: 'entrar', nome: 'Carlos', pin: '1234' });
  post({ acao: 'sair', token });
  assert.equal(post({ acao: 'config', token }).erro, 'sessao');
});

test('config devolve só lavagens ativas', () => {
  const { post, abas } = ambiente();
  abas.get('Tipos de lavagem').dados[1][1] = 'NÃO';
  const { token } = post({ acao: 'entrar', nome: 'Carlos', pin: '1234' });
  assert.deepEqual(post({ acao: 'config', token }).tipos, ['Lavagem completa', 'Lavagem com cera', 'Higienização interna', 'Lavagem de motor']);
});

test('PIN digitado na planilha (pelo celular) vira hash e some', () => {
  const { post, func, g } = ambiente();
  func.appendRow(['Duda', '', '4321', '', '', '']);
  func.appendRow(['Edu', 'SIM', '12ab', '', '', '']);
  assert.deepEqual(post({ acao: 'funcionarios' }).funcionarios.sort(), ['Carlos', 'Duda']);
  const duda = func.dados[3];
  assert.equal(duda[2], g.PIN_ESCONDIDO); assert.equal(duda[1], 'SIM'); assert.ok(duda[4].length === 64);
  assert.ok(!JSON.stringify(func.dados).includes('4321'));
  assert.equal(func.dados[4][2], 'PIN inválido: use 4 a 6 números');
  assert.equal(post({ acao: 'entrar', nome: 'Duda', pin: '4321' }).ok, true);
});

test('erro inesperado não vaza detalhes', () => {
  const { g } = ambiente();
  const r = JSON.parse(g.doPost({ postData: { contents: '{quebrado' } }).texto);
  assert.equal(r.erro, 'falha_servidor');
});

test('sessão deslizante: usar o app renova a validade para 30 dias', () => {
  const { post, props } = ambiente();
  const { token } = post({ acao: 'entrar', nome: 'Carlos', pin: '1234' });
  const chave = [...props.keys()].find((k) => k.startsWith('sess_'));
  const dia = 24 * 60 * 60 * 1000;
  // Faz de conta que já se passaram 20 dias desde o login.
  const s = JSON.parse(props.get(chave)); s.exp = Date.now() + 10 * dia; props.set(chave, JSON.stringify(s));
  assert.equal(post({ acao: 'registrar', token, registro: reg() }).ok, true);
  const depois = JSON.parse(props.get(chave)).exp;
  assert.ok(depois > Date.now() + 29 * dia, 'validade renovada');
  // Vencida (30 dias sem uso) não volta.
  const v = JSON.parse(props.get(chave)); v.exp = Date.now() - 1000; props.set(chave, JSON.stringify(v));
  assert.equal(post({ acao: 'registrar', token, registro: reg() }).erro, 'sessao');
});
