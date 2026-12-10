/* =========================================================
   Explicar no ChatGPT: um botão pequeno ("explicar ↗") no fim de
   cada parágrafo do estudo. Ao tocar, abre o ChatGPT (no navegador
   ou no app dele) com um pedido já escrito: explicar de forma
   simples e didática o que aquele trecho diz e dar o contexto,
   com o nome do app, da lição e da parte em que o trecho está.

   Vale para os parágrafos dos blocos de estudo (.texto) da tela de
   leitura (#tela). Fica fora da conversa com o professor (.fala) e
   de linhas curtas. O botão tem a classe "nao-ler", então o 🔊 não
   o lê. Não guarda nada e não toca em aulas ou progresso.

   Este arquivo é o mesmo nos apps do Claude (colado no HTML) e nos
   APKs (assets/explicar.js). Não depende do resto da página.
   ========================================================= */
window.ExplicarTrecho = (function () {
    'use strict';

    var MIN = 60;          // parágrafos mais curtos que isso ficam sem botão
    var MAX = 1800;        // trecho levado ao pedido, no máximo
    var MARCA = 'data-explicar';

    function limpo(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

    function nomeDoApp() {
        return limpo(document.title) || 'de estudo';
    }

    /* Texto do parágrafo sem o próprio botão. */
    function textoDe(p) {
        var c = p.cloneNode(true);
        var bts = c.querySelectorAll('.explicar-bt');
        for (var i = 0; i < bts.length; i++) bts[i].parentNode.removeChild(bts[i]);
        return limpo(c.textContent);
    }

    /* Último título (h1–h4) que vem antes do parágrafo na tela. */
    function secaoDe(p) {
        var tela = document.getElementById('tela');
        if (!tela) return '';
        var hs = tela.querySelectorAll('h1,h2,h3,h4');
        var achado = '';
        for (var i = 0; i < hs.length; i++) {
            if (hs[i].compareDocumentPosition(p) & 4) achado = limpo(hs[i].textContent);
        }
        return achado;
    }

    function pedido(p) {
        var app = nomeDoApp();
        var tituloEl = document.getElementById('titulo');
        var licao = tituloEl ? limpo(tituloEl.textContent) : '';
        if (licao === app) licao = '';
        var secao = secaoDe(p);
        if (secao === licao) secao = '';
        var trecho = textoDe(p);
        if (trecho.length > MAX) trecho = trecho.slice(0, MAX).replace(/\s+\S*$/, '') + '…';

        var linhas = ['Estou estudando no app "' + app + '".'];
        if (licao) linhas.push('Lição: "' + licao + '".');
        if (secao) linhas.push('Parte: "' + secao + '".');
        linhas.push('');
        linhas.push('Explique de forma simples e bem didática, como um bom professor explicaria a um iniciante, ' +
            'o que este trecho está dizendo. Depois dê o contexto: de onde vem essa ideia, quem são as pessoas, ' +
            'obras ou acontecimentos citados e por que isso importa no assunto da lição. ' +
            'Use exemplos do dia a dia e termine com um resumo curto.');
        linhas.push('');
        linhas.push('Trecho:');
        linhas.push('"' + trecho + '"');
        return linhas.join('\n');
    }

    function link(p) {
        return 'https://chatgpt.com/?q=' + encodeURIComponent(pedido(p));
    }

    function serve(p) {
        if (p.hasAttribute(MARCA)) return false;
        if (p.closest('.fala, [contenteditable], textarea, button, summary, .nao-ler')) return false;
        return textoDe(p).length >= MIN;
    }

    function botao(p) {
        var a = document.createElement('a');
        a.className = 'explicar-bt nao-ler';
        a.href = link(p);
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = 'explicar ↗';
        a.title = 'Pedir ao ChatGPT uma explicação simples deste parágrafo';
        a.setAttribute('aria-label', 'Pedir ao ChatGPT uma explicação simples deste parágrafo');
        a.addEventListener('click', function (e) {
            e.stopPropagation();          // não abre nem fecha o cartão em volta
            a.href = link(p);             // título e parte do momento do toque
        });
        return a;
    }

    function varrer() {
        var tela = document.getElementById('tela');
        if (!tela) return;
        var ps = tela.querySelectorAll('.texto p');
        for (var i = 0; i < ps.length; i++) {
            var p = ps[i];
            if (!serve(p)) continue;
            p.setAttribute(MARCA, '1');
            p.appendChild(document.createTextNode(' '));
            p.appendChild(botao(p));
        }
    }

    var pendente = false;
    function agendar() {
        if (pendente) return;
        pendente = true;
        setTimeout(function () { pendente = false; varrer(); }, 30);
    }

    function montar() {
        if (document.getElementById('explicar-css')) return;
        var css = document.createElement('style');
        css.id = 'explicar-css';
        css.textContent =
            '.explicar-bt{display:inline-block;margin-left:2px;padding:0 7px;border:1px solid var(--linha,#555);' +
                'border-radius:999px;color:var(--fraco,#999);font:600 11px/18px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;' +
                'font-style:normal;letter-spacing:.2px;text-decoration:none;white-space:nowrap;vertical-align:1px;opacity:.6}' +
            '.explicar-bt:hover,.explicar-bt:focus-visible{opacity:1}';
        (document.head || document.documentElement).appendChild(css);

        var tela = document.getElementById('tela');
        if (!tela) return;
        if (window.MutationObserver) new MutationObserver(agendar).observe(tela, { childList: true, subtree: true });
        varrer();
    }

    if (document.getElementById('tela')) montar();
    else document.addEventListener('DOMContentLoaded', montar);

    return { varrer: varrer, link: link };
})();
