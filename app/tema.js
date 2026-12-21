/* Botão sol/lua DERS (21/12/2026).
   Uso: <script src="tema.js"></script> no <head>, DEPOIS dos <link> de CSS.
   - Sem escolha salva, o site segue o aparelho (modo escuro automático, como sempre).
   - O botão troca claro/escuro e guarda a escolha neste aparelho (localStorage).
   - Funciona com o CSS que já existe: liga ou desliga os blocos
     @media (prefers-color-scheme: dark) do próprio site. Não precisa reescrever o CSS.
   - Onde o botão fica: um botão em cada elemento com [data-tema-lugar] (ex.: no menu,
     no topo de cada tela); sem nenhum, um botão pequeno fixo no canto inferior esquerdo.
   - Site em React/Vue: o próprio site desenha o botão (<button class="ders-tema">, com os dois
     ícones .ders-sol e .ders-lua) e chama window.dersTema.trocar(); use <html data-tema-sem-solto>
     para o script não criar o botão solto. O script mantém data-mostra e aria-label do botão.
   - Site que abre sempre num tema (ex.: caixa escuro): <html data-tema-padrao="escuro">. */
(function () {
  var raiz = document.documentElement;
  var chave = 'ders-tema:' + location.host;
  var escuroAparelho = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  var REGRA = /prefers-color-scheme\s*:\s*dark/i, REGRA_CLARO = /prefers-color-scheme\s*:\s*light/i;

  function escolhido() {
    var s = null; try { s = localStorage.getItem(chave); } catch (e) {}
    if (s === 'claro' || s === 'escuro') return s;
    var p = raiz.getAttribute('data-tema-padrao');
    if (p === 'claro' || p === 'escuro') return p;
    return null; /* segue o aparelho */
  }
  function efetivo() {
    var e = escolhido();
    return e || (escuroAparelho && escuroAparelho.matches ? 'escuro' : 'claro');
  }

  /* Recalcula o texto da media a partir do original, parte por parte (vírgulas).
     Parte com a condição contrária à escolha vira "not all" (desligada);
     a condição escolhida vira "(min-width: 0px)" (sempre verdadeira). */
  var DARK = /\(\s*prefers-color-scheme\s*:\s*dark\s*\)/ig, LIGHT = /\(\s*prefers-color-scheme\s*:\s*light\s*\)/ig;
  function novaMedia(orig, forcar) {
    if (!forcar) return orig;
    return orig.split(',').map(function (parte) {
      var temD = REGRA.test(parte), temL = REGRA_CLARO.test(parte);
      if (!temD && !temL) return parte;
      if (/^\s*not\b/i.test(parte)) { /* "not (prefers-color-scheme: dark)" */
        var semNot = parte.replace(/^\s*not\s*/i, '');
        var verdadeira = temD ? forcar === 'escuro' : forcar === 'claro';
        return verdadeira ? 'not all' : semNot.replace(DARK, '(min-width: 0px)').replace(LIGHT, '(min-width: 0px)');
      }
      if ((temD && forcar === 'claro') || (temL && forcar === 'escuro')) return 'not all';
      return parte.replace(DARK, '(min-width: 0px)').replace(LIGHT, '(min-width: 0px)');
    }).join(',');
  }
  function ajustarMedia(m, orig, forcar) {
    var n = novaMedia(orig, forcar);
    if (m.mediaText !== n) m.mediaText = n;
  }
  function percorrer(regras, forcar) {
    for (var i = 0; i < regras.length; i++) {
      var r = regras[i];
      if (r.media && r.cssRules) {
        if (r.__dersMedia === undefined) r.__dersMedia = r.media.mediaText;
        if (REGRA.test(r.__dersMedia) || REGRA_CLARO.test(r.__dersMedia)) {
          ajustarMedia(r.media, r.__dersMedia, forcar);
        }
      }
      if (r.cssRules) { try { percorrer(r.cssRules, forcar); } catch (e) {} }
      if (r.styleSheet) { try { percorrer(r.styleSheet.cssRules, forcar); } catch (e) {} }
    }
  }
  function aplicarCss(forcar) {
    var folhas = document.styleSheets;
    for (var i = 0; i < folhas.length; i++) {
      var f = folhas[i], regras = null;
      try { regras = f.cssRules; } catch (e) { continue; } /* CSS de outro domínio: ignora */
      if (f.ownerNode && f.ownerNode.__dersMedia === undefined) f.ownerNode.__dersMedia = f.media.mediaText;
      if (f.ownerNode && (REGRA.test(f.ownerNode.__dersMedia) || REGRA_CLARO.test(f.ownerNode.__dersMedia))) ajustarMedia(f.media, f.ownerNode.__dersMedia, forcar);
      if (regras) percorrer(regras, forcar);
    }
    /* <picture><source media="(prefers-color-scheme: dark)"> (logo branca etc.) e <meta name="theme-color" media=...> */
    var fontes = document.querySelectorAll('source[media],meta[name="theme-color"][media]');
    for (var j = 0; j < fontes.length; j++) {
      var s = fontes[j];
      if (!s.hasAttribute('data-tema-media')) s.setAttribute('data-tema-media', s.getAttribute('media'));
      var o = s.getAttribute('data-tema-media');
      if (!REGRA.test(o) && !REGRA_CLARO.test(o)) continue;
      var n = novaMedia(o, forcar);
      if (s.getAttribute('media') !== n) s.setAttribute('media', n);
    }
  }

  function aplicar() {
    var forcar = escolhido(), t = efetivo();
    aplicarCss(forcar);
    raiz.setAttribute('data-tema', t);           /* para CSS extra: [data-tema="escuro"] ... */
    raiz.style.colorScheme = t === 'escuro' ? 'dark' : 'light';
    var bs = document.querySelectorAll('.ders-tema');
    for (var k = 0; k < bs.length; k++) {
      bs[k].setAttribute('aria-label', t === 'escuro' ? 'Mudar para o tema claro' : 'Mudar para o tema escuro');
      bs[k].setAttribute('title', t === 'escuro' ? 'Tema claro' : 'Tema escuro');
      bs[k].setAttribute('data-mostra', t === 'escuro' ? 'sol' : 'lua');
    }
  }

  var ESTILO = '' +
    '.ders-tema{-webkit-appearance:none;appearance:none;display:inline-grid;place-items:center;width:34px;height:34px;padding:0;margin:0;border-radius:50%;border:1px solid currentColor;border-color:color-mix(in srgb,currentColor 22%,transparent);background:transparent;color:inherit;opacity:.72;cursor:pointer;transition:opacity .2s,transform .2s;-webkit-tap-highlight-color:transparent;flex:0 0 auto;line-height:0}' +
    '.ders-tema:hover{opacity:1}.ders-tema:active{transform:scale(.92)}' +
    '.ders-tema:focus-visible{outline:2px solid currentColor;outline-offset:2px;opacity:1}' +
    '.ders-tema svg{width:17px;height:17px;display:block}' +
    '.ders-tema[data-mostra="lua"] .ders-sol,.ders-tema[data-mostra="sol"] .ders-lua{display:none}' +
    '.ders-tema.ders-tema-solto{position:fixed;left:14px;bottom:14px;z-index:900;color:#222;background:rgba(255,255,255,.72);border-color:rgba(0,0,0,.12);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);box-shadow:0 2px 10px rgba(0,0,0,.08);left:max(14px,env(safe-area-inset-left));bottom:max(14px,env(safe-area-inset-bottom))}' +
    'html[data-tema="escuro"] .ders-tema.ders-tema-solto{color:#eee;background:rgba(20,20,22,.6);border-color:rgba(255,255,255,.14)}' +
    '@media print{.ders-tema{display:none}}';

  var ICONES = '<svg class="ders-sol" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>' +
    '<svg class="ders-lua" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.6A8 8 0 1 1 9.4 4a6.4 6.4 0 0 0 10.6 10.6Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';

  function criarBotao() {
    if (NOVO) return;
    /* Estilo do botão: folha construída pelo script (funciona mesmo com CSP sem 'unsafe-inline');
       navegador antigo usa <style>. */
    var feito = false;
    try {
      if (window.CSSStyleSheet && 'replaceSync' in CSSStyleSheet.prototype && 'adoptedStyleSheets' in document) {
        var folha = new CSSStyleSheet(); folha.replaceSync(ESTILO);
        document.adoptedStyleSheets = document.adoptedStyleSheets.concat([folha]); feito = true;
      }
    } catch (e) {}
    if (!feito) { var st = document.createElement('style'); st.id = 'ders-tema-estilo'; st.textContent = ESTILO; document.head.appendChild(st); }
    NOVO = function () {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'ders-tema'; b.innerHTML = ICONES;
      b.addEventListener('click', trocar);
      return b;
    };
    montar();
    /* Telas desenhadas por JavaScript (app, sistema): monta o botão quando um lugar novo aparece. */
    if (window.MutationObserver) new MutationObserver(montar).observe(document.body, { childList: true, subtree: true });
  }
  var NOVO = null;
  function trocar() {
    var n = efetivo() === 'escuro' ? 'claro' : 'escuro';
    try { localStorage.setItem(chave, n); } catch (e) {}
    aplicar();
  }
  function montar() {
    if (!NOVO) return;
    /* Um botão em cada [data-tema-lugar] (ex.: no topo de cada tela); sem nenhum, um botão solto no canto. */
    var lugares = document.querySelectorAll('[data-tema-lugar]'), mudou = false;
    for (var i = 0; i < lugares.length; i++) if (!lugares[i].querySelector('.ders-tema')) { lugares[i].appendChild(NOVO()); mudou = true; }
    var solto = document.querySelector('.ders-tema-solto');
    if (!lugares.length && !solto && !raiz.hasAttribute('data-tema-sem-solto')) { var b = NOVO(); b.className += ' ders-tema-solto'; document.body.appendChild(b); mudou = true; }
    if (lugares.length && solto) solto.parentNode.removeChild(solto);
    if (!document.getElementById('ders-tema')) { var p1 = document.querySelector('.ders-tema'); if (p1) p1.id = 'ders-tema'; }
    if (mudou) aplicar();
  }

  aplicar();                                   /* já no <head>: sem piscar */
  document.addEventListener('DOMContentLoaded', function () { criarBotao(); aplicar(); });
  window.addEventListener('load', aplicar);    /* CSS que chegou depois */
  if (escuroAparelho && escuroAparelho.addEventListener) escuroAparelho.addEventListener('change', function () { if (!escolhido()) aplicar(); });
  window.dersTema = { aplicar: aplicar, atual: efetivo, trocar: trocar };
})();
