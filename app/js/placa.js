// Regras da placa brasileira. Sem dependência de navegador: roda também nos testes (Node).
//
// Padrão antigo:   ABC1234  (3 letras + 4 números)
// Padrão Mercosul: ABC1D23  (3 letras + número + letra + 2 números)
//
// O leitor (OCR) confunde letras e números parecidos (O e 0, I e 1, B e 8...).
// Como sabemos o que cada posição da placa pode ter, corrigimos pela posição.

const PARA_LETRA = { 0: 'O', 1: 'I', 2: 'Z', 4: 'A', 5: 'S', 6: 'G', 7: 'T', 8: 'B' };
const PARA_NUMERO = { O: '0', Q: '0', D: '0', U: '0', I: '1', L: '1', J: '1', T: '7', Z: '2', S: '5', B: '8', G: '6', A: '4' };

const E_LETRA = (c) => c >= 'A' && c <= 'Z';
const E_NUMERO = (c) => c >= '0' && c <= '9';

export const REGEX_ANTIGA = /^[A-Z]{3}[0-9]{4}$/;
export const REGEX_MERCOSUL = /^[A-Z]{3}[0-9][A-Z][0-9]{2}$/;

/** Tira tudo que não é letra ou número e deixa maiúsculo. */
export function limpar(texto) {
  return String(texto || '')
    .toUpperCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Z0-9]/g, '');
}

/** 'Mercosul', 'Antiga' ou '' (inválida). */
export function padraoDaPlaca(placa) {
  const p = limpar(placa);
  if (REGEX_MERCOSUL.test(p)) return 'Mercosul';
  if (REGEX_ANTIGA.test(p)) return 'Antiga';
  return '';
}

export function placaValida(placa) {
  return padraoDaPlaca(placa) !== '';
}

/** Para mostrar na tela: antiga com hífen (ABC-1234), Mercosul sem (ABC1D23). */
export function formatarPlaca(placa) {
  const p = limpar(placa);
  if (REGEX_ANTIGA.test(p)) return `${p.slice(0, 3)}-${p.slice(3)}`;
  return p;
}

function comoLetra(c) {
  if (E_LETRA(c)) return { c, custo: 0 };
  if (c in PARA_LETRA) return { c: PARA_LETRA[c], custo: 1 };
  return null;
}

function comoNumero(c) {
  if (E_NUMERO(c)) return { c, custo: 0 };
  if (c in PARA_NUMERO) return { c: PARA_NUMERO[c], custo: 1 };
  return null;
}

/**
 * Tenta encaixar 7 caracteres no formato de placa.
 * Devolve { placa, custo } (custo = quantas trocas foram feitas) ou null.
 */
export function encaixar(sete, forcarAntiga = false) {
  if (sete.length !== 7) return null;
  let custo = 0;
  const saida = [];
  for (let i = 0; i < 7; i++) {
    const c = sete[i];
    let r;
    if (i <= 2) r = comoLetra(c);
    else if (i === 4) {
      // letra = Mercosul, número = antiga. Com hífen na foto, só pode ser antiga.
      if (forcarAntiga) r = comoNumero(c);
      else r = E_LETRA(c) || E_NUMERO(c) ? { c, custo: 0 } : null;
    }
    else r = comoNumero(c);
    if (!r) return null;
    custo += r.custo;
    saida.push(r.c);
  }
  return { placa: saida.join(''), custo };
}

/**
 * Recebe o texto lido pelo OCR (pode ter várias linhas e lixo, como "BRASIL"
 * ou o nome da cidade) e devolve as placas possíveis, da mais provável para a menos.
 */
export function candidatas(texto, confianca = 0) {
  const linhas = String(texto || '').toUpperCase().split(/\n+/);
  // também tenta tudo junto, caso o OCR quebre a placa em duas linhas
  const juntas = linhas.length > 1 ? linhas.join('') : '';
  const achadas = new Map();
  for (const linha of [...linhas, juntas]) {
    const penalidade = linha === juntas && juntas ? 6 : 0;
    const l = limpar(linha);
    // hífen depois de 3 letras é sinal de placa antiga (a Mercosul não tem hífen)
    const temHifen = /[A-Z0-9]{3}\s*[-–]\s*[A-Z0-9]/.test(linha);
    for (let i = 0; i + 7 <= l.length; i++) {
      const r = encaixar(l.slice(i, i + 7), temHifen);
      if (!r) continue;
      // placa do tamanho exato da linha vale mais que um pedaço de linha maior
      const sobra = l.length - 7;
      const nota = r.custo * 10 + sobra + penalidade - confianca / 100;
      const anterior = achadas.get(r.placa);
      if (!anterior || nota < anterior.nota) achadas.set(r.placa, { placa: r.placa, custo: r.custo, nota });
    }
  }
  return [...achadas.values()].sort((a, b) => a.nota - b.nota);
}

/** A melhor placa de uma lista de leituras [{texto, confianca}], ou ''. */
export function melhorPlaca(leituras) {
  const todas = [];
  for (const l of leituras) todas.push(...candidatas(l.texto, l.confianca));
  if (!todas.length) return '';
  // a mesma placa lida em mais de uma tentativa ganha pontos
  const votos = new Map();
  for (const c of todas) {
    const v = votos.get(c.placa) || { placa: c.placa, nota: c.nota, votos: 0 };
    v.votos++;
    v.nota = Math.min(v.nota, c.nota);
    votos.set(c.placa, v);
  }
  const pontos = (v) => v.nota - v.votos * 3;
  return [...votos.values()].sort((a, b) => pontos(a) - pontos(b))[0].placa;
}
