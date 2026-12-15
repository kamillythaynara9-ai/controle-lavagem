import assert from 'node:assert/strict';
import { test } from 'node:test';
import { limpar, padraoDaPlaca, formatarPlaca, candidatas, melhorPlaca, encaixar } from '../app/js/placa.js';

test('reconhece os dois padrões', () => {
  assert.equal(padraoDaPlaca('ABC1D23'), 'Mercosul');
  assert.equal(padraoDaPlaca('abc-1234'), 'Antiga');
  assert.equal(padraoDaPlaca('AB1234'), '');
  assert.equal(padraoDaPlaca('ABCD123'), '');
  assert.equal(padraoDaPlaca('=1+1'), '');
});
test('formata para mostrar', () => {
  assert.equal(formatarPlaca('abc1234'), 'ABC-1234');
  assert.equal(formatarPlaca('ABC1D23'), 'ABC1D23');
});
test('limpa acento e símbolos', () => assert.equal(limpar(' çab-1 2 '), 'CAB12'));
test('corrige confusões pela posição', () => {
  assert.deepEqual(encaixar('0BC1234'), { placa: 'OBC1234', custo: 1 });
  assert.deepEqual(encaixar('ABCI2O4'), { placa: 'ABC1204', custo: 2 });
  assert.equal(encaixar('ABC1D2X'), null);
});
test('acha a placa no meio do lixo (BRASIL, cidade)', () => {
  assert.equal(melhorPlaca([{ texto: 'BRASIL\nRIO1A23', confianca: 80 }]), 'RIO1A23');
  assert.equal(melhorPlaca([{ texto: 'SAO PAULO SP\nFKX-8I52', confianca: 70 }]), 'FKX8152');
  assert.equal(melhorPlaca([{ texto: 'BR ASIL\nQ BR\nBRA2E19', confianca: 60 }]), 'BRA2E19');
});
test('prefere leitura exata e repetida', () => {
  const r = melhorPlaca([
    { texto: 'ABC1D23', confianca: 50 },
    { texto: 'A8C1D23', confianca: 90 },
    { texto: 'ABC1D23', confianca: 60 },
  ]);
  assert.equal(r, 'ABC1D23');
});
test('nada lido = vazio', () => {
  assert.equal(melhorPlaca([{ texto: '', confianca: 0 }]), '');
  assert.equal(candidatas('XYZ').length, 0);
});
