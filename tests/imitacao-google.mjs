// Imitação simples das peças do Google (planilha, Drive, propriedades, trava)
// para rodar o Codigo.gs de verdade fora do Google. Usada pelos testes.
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';

export function ambiente(opcoes = {}) {
  const abas = new Map();
  const arquivos = [];
  const props = new Map();
  const cache = new Map();
  const gatilhos = [];
  const pastasCriadas = [];
  const usuario = { email: opcoes.usuario ?? 'ders@gmail.com' };
  class Faixa {
    constructor(aba, r, c, nr = 1, nc = 1) { Object.assign(this, { aba, r, c, nr, nc }); }
    getDisplayValues() { return this.getValues().map((l) => l.map((x) => String(x))); }
    getValues() { return Array.from({ length: this.nr }, (_, i) => Array.from({ length: this.nc }, (_, j) => this.aba.celula(this.r + i, this.c + j))); }
    setValues(v) { v.forEach((l, i) => l.forEach((x, j) => this.aba.def(this.r + i, this.c + j, x))); return this; }
    setValue(x) { this.aba.def(this.r, this.c, x); return this; }
    getValue() { return this.aba.celula(this.r, this.c); }
    setNumberFormat() { return this; } setFontWeight() { return this; } setFontFamily() { return this; } setBackground() { return this; } setFontColor() { return this; } setDataValidation() { return this; }
    setRichTextValue(v) { this.aba.def(this.r, this.c, v); return this; }
    createTextFinder(t) { const self = this; return { matchEntireCell() { return this; }, findNext() { const i = self.getValues().findIndex((l) => l.some((x) => String(x) === t)); return i < 0 ? null : { getRow: () => self.r + i }; } }; }
  }
  class Aba {
    constructor(nome) { this.nome = nome; this.dados = []; }
    celula(r, c) { return (this.dados[r - 1] || [])[c - 1] ?? ''; }
    def(r, c, x) { (this.dados[r - 1] ||= [])[c - 1] = x; }
    getLastRow() { return this.dados.length; }
    getRange(a, b, c, d) { if (typeof a === 'string') return new Faixa(this, 1, 1); return new Faixa(this, a, b, c, d); }
    appendRow(l) { this.dados.push([...l]); }
    deleteRow(n) { this.dados.splice(n - 1, 1); }
    deleteColumn(i) { this.dados.forEach((l) => l.splice(i - 1, 1)); this.maxCol = (this.maxCol ?? 26) - 1; }
    getMaxColumns() { return this.maxCol ?? 26; } deleteColumns(i, n) { this.maxCol = (this.maxCol ?? 26) - n; }
    getName() { return this.nome; }
    hideSheet() { this.escondida = true; }
    getLastColumn() { return Math.max(0, ...this.dados.map((l) => l.length)); }
    setName(n) { if (abas.has(n)) throw new Error('Aba já existe: ' + n); abas.delete(this.nome); this.nome = n; abas.set(n, this); return this; }
    setRowHeight() {} setFrozenRows() {} setColumnWidth() {} getColumnWidth() { return 110; } hideColumns() {}
  }
  const ordem = []; // ordem das abas na planilha
  const ss = { getOwner: () => (opcoes.dono === null ? null : { getEmail: () => opcoes.dono ?? 'dono@cliente.com' }), getSheetByName: (n) => abas.get(n) || null,
    insertSheet: (n, i) => { if (abas.has(n)) throw new Error('Aba já existe: ' + n); const a = new Aba(n); abas.set(n, a); ordem.splice(i ?? ordem.length, 0, a); return a; },
    setSpreadsheetTimeZone() {}, setSpreadsheetLocale() {}, getSheets: () => [...ordem], deleteSheet() {} };
  const donos = { pasta1: 'ders@gmail.com' };
  const pasta = (nome, id = 'pasta1') => ({ nome, getId: () => id, getOwner: () => ({ getEmail: () => donos[id] }),
    getFoldersByName: () => ({ hasNext: () => false }), createFolder: (n) => pasta(n, id),
    searchFiles: (q) => { const fid = q.match(/"(.+)"/)[1]; const f = arquivos.filter((a) => a.nome.includes(fid)); return { hasNext: () => f.length > 0, next: () => f[0] }; },
    createFile: (blob) => { const a = { nome: blob.nome, bytes: blob.bytes, por: usuario.email, pasta: id, getUrl: () => 'https://drive/' + blob.nome }; arquivos.push(a); return a; } });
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
    LockService: { getScriptLock: () => ({ waitLock() {}, tryLock: () => opcoes.travaLivre !== false, releaseLock() {} }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (_, s) => [...crypto.createHash('sha256').update(s, 'utf8').digest()].map((b) => (b > 127 ? b - 256 : b)),
      getUuid: () => crypto.randomUUID(),
      base64Decode: (s) => [...Buffer.from(s, 'base64')],
      newBlob: (bytes, tipo, nome) => ({ bytes, tipo, nome }),
      formatDate: (d, _f, fmt) => fmt.replace('yyyy', d.getFullYear()).replace('MM', String(d.getMonth() + 1).padStart(2, '0')).replace('dd', String(d.getDate()).padStart(2, '0')).replace('HH', '10').replace('mm', '00'),
    },
    DriveApp: { getFolderById: (id) => { if (!donos[id]) throw new Error('não achou'); return pasta('raiz', id); },
      createFolder: (n) => { const id = 'pasta' + (Object.keys(donos).length + 1); donos[id] = usuario.email; pastasCriadas.push({ nome: n, por: usuario.email, id }); return pasta(n, id); } },
    Session: { getActiveUser: () => ({ getEmail: () => usuario.email }), getEffectiveUser: () => ({ getEmail: () => usuario.email }) },
    ScriptApp: { getProjectTriggers: () => [...gatilhos], deleteTrigger: (t) => gatilhos.splice(gatilhos.indexOf(t), 1),
      newTrigger: (f) => ({ timeBased() { return this; }, everyMinutes(m) { this.m = m; return this; }, create() { const t = { f, m: this.m, getHandlerFunction: () => f }; gatilhos.push(t); return t; } }) },
    HtmlService: { createHtmlOutput: (h) => ({ html: h, setTitle() { return this; }, addMetaTag() { return this; } }) },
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
  const abaMes = (d = new Date()) => abas.get(g.nomeAbaMes_(d));
  const abrirLink = (params = { ativar: '' }) => g.doGet({ parameter: params }).html;
  return { g, post, abas, arquivos, props, func, abaMes, ordem, gatilhos, pastasCriadas, usuario, abrirLink };
}

