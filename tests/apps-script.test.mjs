// Testa o Codigo.gs fora do Google, com imitações simples das peças do Google
// (planilha, Drive, propriedades). Não substitui o teste na planilha de verdade.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

import { ambiente } from './imitacao-google.mjs';

// aba do mês (ou a antiga 'Lavagens', se nada foi gravado ainda)
const abaLavagens = (abas) => [...abas.values()].find((a) => /^\d\d - /.test(a.nome)) ?? abas.get('Lavagens');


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
  assert.equal(abaLavagens(abas).getLastRow(), 1);
});

test('registra, salva foto e não duplica o mesmo ID', () => {
  const { post, abas, arquivos } = ambiente();
  const { token } = post({ acao: 'entrar', nome: 'Carlos', pin: '1234' });
  const r = reg();
  assert.equal(post({ acao: 'registrar', token, registro: r }).ok, true);
  const dup = post({ acao: 'registrar', token, registro: r });
  assert.equal(dup.ok, true); assert.equal(dup.duplicado, true);
  const aba = abaLavagens(abas);
  assert.equal(aba.getLastRow(), 2);
  assert.equal(arquivos.length, 1);
  const linha = aba.dados[1];
  assert.equal(linha[1], 'ABC1D23'); assert.equal(linha.length, 12, 'sem a coluna Padrão'); assert.equal(linha[4], 'Lavagem completa');
  assert.equal(linha[5], 'Carlos'); assert.equal(linha[11], r.id); assert.deepEqual(linha[0], { imagem: true });
});

test('texto que parece fórmula vira texto', () => {
  const { post, abas } = ambiente();
  const { token } = post({ acao: 'entrar', nome: 'Carlos', pin: '1234' });
  post({ acao: 'registrar', token, registro: reg({ obs: '=IMPORTXML("http://x")', lavagens: ['+cmd'] }) });
  const l = abaLavagens(abas).dados[1];
  assert.equal(l[6], "'=IMPORTXML(\"http://x\")"); assert.equal(l[4], "'+cmd");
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

test('planilha ocupada: responde "ocupado" sem gravar (o app tenta de novo)', () => {
  const { post, abas, g } = ambiente({ travaLivre: false });
  const { token } = post({ acao: 'entrar', nome: 'Carlos', pin: '1234' });
  assert.equal(post({ acao: 'registrar', token, registro: reg() }).erro, 'ocupado');
  assert.equal(abaLavagens(abas).getLastRow(), 1);
});

test('apaga as 14 colunas vazias da aba Lavagens (cabe o dobro de lavagens)', () => {
  const { post, abas } = ambiente();
  const { token } = post({ acao: 'entrar', nome: 'Carlos', pin: '1234' });
  post({ acao: 'registrar', token, registro: reg() });
  assert.equal(abaLavagens(abas).getMaxColumns(), 12);
});

test('lavagem no nome de outro funcionário aparece com quem enviou de verdade', () => {
  const { post, abas, func, g } = ambiente();
  func.appendRow(['Ana', 'SIM', g.PIN_ESCONDIDO, new Date(), g.hash_('s:1111'), 's']);
  const { token } = post({ acao: 'entrar', nome: 'Carlos', pin: '1234' });
  post({ acao: 'registrar', token, registro: reg({ funcionario: 'Ana' }) });
  post({ acao: 'registrar', token, registro: reg({ funcionario: 'Inventado' }) });
  post({ acao: 'registrar', token, registro: reg({ funcionario: '<script>alert(1)</script>' }) });
  const d = abaLavagens(abas).dados;
  assert.equal(d[1][5], 'Ana (enviado por Carlos)');
  assert.equal(d[2][5], 'Carlos');
  assert.equal(d[3][5], 'Carlos');
});

test('dados maliciosos: script, fórmula, texto gigante e tipos errados não quebram nada', () => {
  const { post, abas } = ambiente();
  const { token } = post({ acao: 'entrar', nome: 'Carlos', pin: '1234' });
  const r1 = post({ acao: 'registrar', token, registro: reg({ obs: '=IMPORTXML("http://mal")' + 'x'.repeat(5000), lavagens: ['<img src=x onerror=alert(1)>'] }) });
  assert.equal(r1.ok, true);
  const linha = abaLavagens(abas).dados[1];
  assert.ok(String(linha[6]).length <= 302 && !String(linha[6]).startsWith('='), 'obs cortada e sem fórmula');
  for (const ruim of [null, 5, 'texto', [], { id: 'x' }, reg({ placa: '' }), reg({ lavagens: 'Lavagem' }), reg({ foto: 'não é base64!' }),
    reg({ criadoEm: '2020-01-01' }), reg({ criadoEm: '3000-01-01' }), reg({ id: '../../etc' })]) {
    const r = post({ acao: 'registrar', token, registro: ruim });
    assert.equal(r.ok, false, JSON.stringify(ruim).slice(0, 60));
  }
  assert.equal(post({ acao: 'registrar', token: { $ne: null }, registro: reg() }).erro, 'sessao');
  assert.equal(post({ acao: 'entrar', nome: 'Carlos', pin: { length: 4 } }).ok, false);
  assert.equal(post({ acao: '__proto__' }).erro, 'acao_invalida');
  assert.equal(abaLavagens(abas).getLastRow(), 2);
});

test('separa por mês: aba antiga vira a do mês, mês novo cria aba nova na ordem certa', () => {
  const { g, post, abas, ordem } = ambiente();
  const { token } = post({ acao: 'entrar', nome: 'Carlos', pin: '1234' });
  const agora = new Date();
  const mesPassado = new Date(agora.getFullYear(), agora.getMonth() - 1, 15, 12);
  // aba antiga "Lavagens" com uma lavagem do mês passado (como na planilha real)
  const antiga = abas.get('Lavagens');
  antiga.dados[0].splice(2, 0, 'Padrão'); // aba antiga ainda com a coluna C "Padrão"
  antiga.appendRow(['img', 'AAA1A11', 'Mercosul', mesPassado, mesPassado, 'Simples', 'Carlos', '', '', 'Não', '', mesPassado, 'id-antigo']);
  const r = reg();
  assert.equal(post({ acao: 'registrar', token, registro: r }).ok, true);
  const nomePassado = g.nomeAbaMes_(mesPassado), nomeAtual = g.nomeAbaMes_(agora);
  assert.ok(!abas.has('Lavagens'), 'aba antiga foi renomeada');
  assert.equal(abas.get(nomePassado).dados[1][11], 'id-antigo', 'dados antigos intactos na aba do mês deles');
  assert.equal(abas.get(nomePassado).dados[0][2], 'Data', 'coluna Padrão saiu da aba antiga');
  assert.equal(abas.get(nomePassado).dados[1][1], 'AAA1A11');
  assert.equal(abas.get(nomeAtual).dados[1][11], r.id, 'lavagem nova na aba do mês atual');
  assert.equal(abas.get(nomeAtual).dados[0][1], 'Placa', 'aba nova com cabeçalho');
  assert.equal(abas.get(nomeAtual).getMaxColumns(), 12);
  const nomes = ordem.map((a) => a.nome);
  assert.ok(nomes.indexOf(nomePassado) < nomes.indexOf(nomeAtual), 'meses em ordem');
  // reenvio não duplica
  assert.equal(post({ acao: 'registrar', token, registro: r }).duplicado, true);
  assert.equal(abas.get(nomeAtual).getLastRow(), 2);
});

test('lavagem do mês passado que chega atrasada vai para a aba do mês dela', () => {
  const { g, post, abas } = ambiente();
  const { token } = post({ acao: 'entrar', nome: 'Carlos', pin: '1234' });
  const agora = new Date();
  assert.equal(post({ acao: 'registrar', token, registro: reg() }).ok, true);
  const antes = new Date(agora.getFullYear(), agora.getMonth() - 1, 28, 12);
  const r = reg({ criadoEm: antes.toISOString() });
  assert.equal(post({ acao: 'registrar', token, registro: r }).ok, true);
  assert.equal(abas.get(g.nomeAbaMes_(antes)).dados[1][11], r.id);
  assert.equal(abas.get(g.nomeAbaMes_(agora)).getLastRow(), 2);
});

test('nome e ordem das abas na virada do ano', () => {
  const { g } = ambiente();
  assert.equal(g.nomeAbaMes_(new Date(2027, 0, 10, 12)), '01 - Janeiro 2027');
  assert.equal(g.nomeAbaMes_(new Date(2026, 11, 10, 12)), '12 - Dezembro 2026');
  assert.ok(g.chaveAbaMes_('12 - Dezembro 2026') < g.chaveAbaMes_('01 - Janeiro 2027'));
  assert.equal(g.chaveAbaMes_('Funcionários'), null);
});
