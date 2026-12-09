/* =========================================================
   Tamanho da letra: botões A− e A+ no topo, ao lado do 🔊.
   Aumentam ou diminuem tudo o que aparece na tela de leitura
   (#tela), e a escolha fica guardada neste aparelho
   (localStorage, chave "fonte:escala"), valendo ao reabrir.
   Não toca em aulas, progresso ou qualquer outro dado.

   Este arquivo é o mesmo nos apps do Claude (colado no HTML) e nos
   APKs (assets/fonte.js). Não depende do resto da página.
   ========================================================= */
window.TamanhoLetra = (function () {
    'use strict';

    var NIVEIS = [0.85, 0.92, 1, 1.1, 1.2, 1.32, 1.46, 1.62, 1.8];
    var CHAVE = 'fonte:escala';

    function ler() {
        try {
            var v = parseFloat(localStorage.getItem(CHAVE));
            return isFinite(v) && v > 0 ? v : 1;
        } catch (e) { return 1; }
    }
    function gravar(v) { try { localStorage.setItem(CHAVE, String(v)); } catch (e) {} }

    function maisPerto(v) {
        var melhor = 0;
        for (var i = 1; i < NIVEIS.length; i++) {
            if (Math.abs(NIVEIS[i] - v) < Math.abs(NIVEIS[melhor] - v)) melhor = i;
        }
        return melhor;
    }

    var nivel = maisPerto(ler());
    var $menos = null, $mais = null;

    function aplicar() {
        var esc = NIVEIS[nivel];
        document.documentElement.style.setProperty('--fonte-escala', String(esc));
        var pct = Math.round(esc * 100) + '%';
        if ($menos) {
            $menos.disabled = nivel === 0;
            $menos.title = 'Diminuir a letra (agora ' + pct + ')';
        }
        if ($mais) {
            $mais.disabled = nivel === NIVEIS.length - 1;
            $mais.title = 'Aumentar a letra (agora ' + pct + ')';
        }
    }

    function mudar(passo) {
        var novo = Math.max(0, Math.min(NIVEIS.length - 1, nivel + passo));
        if (novo === nivel) return;
        // mantém no lugar o trecho que estava sendo lido
        var antes = document.documentElement.scrollHeight;
        var y = window.pageYOffset || 0;
        nivel = novo;
        gravar(NIVEIS[nivel]);
        aplicar();
        var depois = document.documentElement.scrollHeight;
        if (y > 0 && antes > 0 && window.scrollTo) {
            try { window.scrollTo(0, Math.round(y * depois / antes)); } catch (e) {}
        }
    }

    function botao(id, texto, rotulo, passo) {
        var b = document.createElement('button');
        b.type = 'button';
        b.id = id;
        b.className = 'icone fonte-bt';
        b.textContent = texto;
        b.setAttribute('aria-label', rotulo);
        b.onclick = function () { mudar(passo); };
        return b;
    }

    function montar() {
        if (document.getElementById('fonteMais')) return;
        var css = document.createElement('style');
        css.textContent =
            '#tela{zoom:var(--fonte-escala,1)}' +
            '.icone.fonte-bt{width:36px;flex:0 0 36px;padding:0;font-weight:700;line-height:1;' +
                'font-family:Georgia,"Times New Roman",serif}' +
            '#fonteMenos{font-size:15px}#fonteMais{font-size:20px}' +
            '.icone.fonte-bt:disabled{opacity:.35;cursor:default}';
        (document.head || document.documentElement).appendChild(css);

        $menos = botao('fonteMenos', 'A−', 'Diminuir a letra', -1);
        $mais = botao('fonteMais', 'A+', 'Aumentar a letra', +1);
        var ouvir = document.getElementById('ouvir');
        var lugar = ouvir && ouvir.parentNode ? ouvir.parentNode : document.getElementById('topo');
        if (lugar) {
            var depois = ouvir ? ouvir.nextSibling : null;
            lugar.insertBefore($menos, depois);
            lugar.insertBefore($mais, depois);
        }
        aplicar();
    }

    aplicar();
    if (document.getElementById('topo')) montar();
    else document.addEventListener('DOMContentLoaded', montar);

    return { nivel: function () { return NIVEIS[nivel]; }, mudar: mudar };
})();
