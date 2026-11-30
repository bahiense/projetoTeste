/* =========================================================
   Leitor: ouvir o texto das aulas em voz alta, em português,
   com voz masculina ou feminina e em várias velocidades.

   Usa o melhor motor que houver onde a página está aberta:
   1. no app instalado (APK), a voz do próprio Android, pela ponte
      AppVoz: vozes em português de homem e de mulher, sem internet;
   2. dentro do Claude (no computador), as vozes do Claude, pela
      capability "tts";
   3. num navegador comum, as vozes do navegador (speechSynthesis).

   O texto é dividido em frases curtas e lido uma de cada vez: assim
   pausar, continuar e trocar a velocidade funcionam no meio da leitura.

   Este arquivo é o mesmo nos apps do Claude (colado no HTML) e nos
   APKs (assets/leitor.js). Não depende do resto da página.
   ========================================================= */
window.Leitor = (function () {
    'use strict';

    var VELOCIDADES = [0.75, 1, 1.25, 1.5, 1.75, 2];
    var FEMININOS = /female|feminin|\bfem\b|mulher|luciana|francisca|maria|fernanda|vit[oó]ria|joana|camila|thalita|leila|yara|helena|raquel|j[uú]lia|ana\b|paula|beatriz/;
    var MASCULINOS = /(?:^|[^a-z])male|masculin|\bmasc\b|homem|felipe|daniel|ant[oô]nio|f[aá]bio|ricardo|diogo|donato|humberto|j[uú]lio|nicolau|val[eé]rio|jo[aã]o|pedro|carlos|paulo\b|marcos/;

    var st = {
        motor: null,          // 'nativo' | 'claude' | 'web' | 'nenhum'
        tts: null,            // a capability tts do Claude
        frases: [], i: 0, titulo: '',
        tocando: false, pausado: false, rodada: 0,
        vel: ler('leitor:vel', 1), vozId: ler('leitor:voz', ''), vozes: []
    };

    function ler(k, p) { try { var v = localStorage.getItem(k); return v === null ? p : JSON.parse(v); } catch (e) { return p; } }
    function gravar(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

    /* ---------- o texto ---------- */

    function semMarcas(md) {
        return String(md || '')
            .replace(/<!--[\s\S]*?-->/g, ' ')
            .replace(/```[\s\S]*?```/g, ' ')
            .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
            .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
            .replace(/^\s{0,3}#{1,6}\s+/gm, '')
            .replace(/^\s*>\s?/gm, '')
            .replace(/^\s*[-*•]\s+/gm, '')
            .replace(/[*_`~]+/g, '')
            .replace(/\s*\n\s*\n\s*/g, '.\n')
            .replace(/\.\.+/g, '.');
    }

    /* Frases de até ~280 caracteres, sem cortar no meio de uma palavra. */
    function frasear(texto) {
        var fora = [];
        String(texto || '').split(/\n+/).forEach(function (par) {
            par = par.replace(/\s+/g, ' ').trim();
            if (!par || /^[.\s]+$/.test(par)) return;
            var partes = par.match(/[^.!?…;:]+[.!?…;:]+["”')\]]*|[^.!?…;:]+$/g) || [par];
            var atual = '';
            partes.forEach(function (f) {
                f = f.trim();
                if (!f) return;
                if ((atual + ' ' + f).length > 280 && atual) { fora.push(atual); atual = f; }
                else atual = atual ? atual + ' ' + f : f;
                while (atual.length > 400) {
                    var c = atual.lastIndexOf(' ', 280);
                    if (c < 100) c = 280;
                    fora.push(atual.slice(0, c)); atual = atual.slice(c).trim();
                }
            });
            if (atual) fora.push(atual);
        });
        return fora;
    }

    /* O texto visível de um pedaço da tela: sem botões, campos, testes e quadros fechados. */
    function textoDe(el) {
        var c = el.cloneNode(true);
        c.querySelectorAll('button, input, textarea, select, script, style, [hidden], [data-q], .escrever, .alternativa, details:not([open]), .nao-ler').forEach(function (n) { n.remove(); });
        c.querySelectorAll('h1,h2,h3,h4,h5,p,li,blockquote,div,br,summary,span.rotulo').forEach(function (n) {
            n.appendChild(document.createTextNode('\n'));
        });
        return c.textContent.replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n');
    }

    /* ---------- os motores ---------- */

    async function iniciar() {
        if (st.motor) return st.motor;
        var p = window.AppVoz;
        if (p && p.existe && p.existe()) {
            st.motor = 'nativo';
            st.vozes = lerVozesNativas();
            return st.motor;
        }
        if (window.claude && typeof window.claude.use === 'function') {
            try { st.tts = await window.claude.use('tts'); } catch (e) { st.tts = null; }
            if (st.tts) {
                st.motor = 'claude';
                st.vozes = [
                    { id: 'buttery', nome: 'Voz do Claude 1', genero: '' }, { id: 'airy', nome: 'Voz do Claude 2', genero: '' },
                    { id: 'glassy', nome: 'Voz do Claude 3', genero: '' }, { id: 'rounded', nome: 'Voz do Claude 4', genero: '' }
                ];
                return st.motor;
            }
        }
        if (window.speechSynthesis && window.SpeechSynthesisUtterance) {
            st.vozes = await vozesWeb();
            if (st.vozes.length) { st.motor = 'web'; return st.motor; }
        }
        st.motor = 'nenhum';
        return st.motor;
    }

    function generoDe(nome) {
        var t = String(nome || '').toLowerCase();
        if (FEMININOS.test(t)) return 'f';      // "female" contém "male": o feminino vem primeiro
        if (MASCULINOS.test(t)) return 'm';
        return '';
    }

    function lerVozesNativas() {
        var lista = [];
        try { lista = JSON.parse(window.AppVoz.vozes() || '[]'); } catch (e) { lista = []; }
        var n = 0;
        return lista.map(function (v) {
            var g = generoDe(v.nome);
            n++;
            return { id: v.id, nome: (g === 'f' ? 'Feminina' : g === 'm' ? 'Masculina' : 'Voz ' + n) + (v.rede ? ' (internet)' : '') + ' · ' + v.idioma, genero: g, bruto: v.nome };
        });
    }

    function vozesWeb() {
        return new Promise(function (ok) {
            function pegar() {
                var vs = window.speechSynthesis.getVoices().filter(function (v) { return /^pt/i.test(v.lang); });
                vs.sort(function (a, b) { return (/BR/i.test(b.lang) ? 1 : 0) - (/BR/i.test(a.lang) ? 1 : 0); });
                return vs.map(function (v) {
                    var g = generoDe(v.name);
                    return { id: v.voiceURI || v.name, nome: (g === 'f' ? 'Feminina' : g === 'm' ? 'Masculina' : 'Voz') + ' · ' + v.name + ' (' + v.lang + ')', genero: g, web: v };
                });
            }
            var vs = pegar();
            if (vs.length) return ok(vs);
            var feito = false;
            window.speechSynthesis.onvoiceschanged = function () { if (!feito) { feito = true; ok(pegar()); } };
            setTimeout(function () { if (!feito) { feito = true; ok(pegar()); } }, 1500);
        });
    }

    function vozAtual() {
        var v = st.vozes.filter(function (x) { return x.id === st.vozId; })[0];
        return v || st.vozes[0] || null;
    }

    function escolherVoz(id) {
        st.vozId = id; gravar('leitor:voz', id);
        if (st.motor === 'nativo') { try { window.AppVoz.escolherVoz(id || ''); } catch (e) {} }
    }

    function escolherGenero(g) {
        var v = st.vozes.filter(function (x) { return x.genero === g; })[0];
        if (!v) { aviso(g === 'm' ? 'Não achei voz masculina em português neste aparelho. Escolha outra na lista.' : 'Não achei voz feminina em português neste aparelho. Escolha outra na lista.'); return; }
        escolherVoz(v.id);
        recomecarFrase();
        pintar();
    }

    /* ---------- tocar ---------- */

    function falarFrase() {
        if (!st.tocando || st.pausado) return;
        if (st.i >= st.frases.length) { terminar(); return; }
        var frase = st.frases[st.i], rodada = st.rodada, v = vozAtual();
        pintar();
        if (st.motor === 'nativo') {
            window.AppVoz.falar(frase, 'f' + rodada + '_' + st.i, st.vel);
        } else if (st.motor === 'claude') {
            st.tts.speak(frase, { voice: v ? v.id : undefined, rate: Math.max(0.7, Math.min(1.5, st.vel)), language: 'pt-BR' })
                .then(function () { if (rodada === st.rodada) proxima(); })
                .catch(function (e) {
                    if (rodada !== st.rodada) return;
                    if (e && e.code === 'viewer_stopped') { parar(); return; }
                    if (e && e.code === 'not_granted') { aviso('A voz do Claude não foi permitida nesta página.'); parar(); return; }
                    proxima();
                });
        } else if (st.motor === 'web') {
            var u = new SpeechSynthesisUtterance(frase);
            u.lang = (v && v.web && v.web.lang) || 'pt-BR';
            if (v && v.web) u.voice = v.web;
            u.rate = st.vel;
            u.onend = function () { if (rodada === st.rodada) proxima(); };
            u.onerror = function () { if (rodada === st.rodada) proxima(); };
            window.speechSynthesis.speak(u);
        }
    }

    function proxima() { st.i++; falarFrase(); }

    /* A ponte do Android avisa aqui quando uma frase acabou. */
    window.__vozFim = function (id, oque) {
        if (String(id || '').indexOf('f' + st.rodada + '_') !== 0) return;
        proxima();
    };

    function calar() {
        st.rodada++;
        try {
            if (st.motor === 'nativo') window.AppVoz.parar();
            else if (st.motor === 'claude' && st.tts) st.tts.stop();
            else if (st.motor === 'web') window.speechSynthesis.cancel();
        } catch (e) {}
    }

    function recomecarFrase() {
        if (!st.tocando || st.pausado) return;
        calar(); falarFrase();
    }

    async function tocar(titulo, texto) {
        var motor = await iniciar();
        if (motor === 'nenhum') {
            aviso('Não há voz disponível aqui. No celular, ouça pelo app instalado (APK); no computador, abra no Chrome ou no Edge.', 8000);
            return;
        }
        calar();
        st.titulo = titulo || 'Lendo';
        st.frases = frasear(semMarcas(texto));
        st.i = 0; st.tocando = true; st.pausado = false;
        if (!st.frases.length) { aviso('Não há texto para ler nesta tela.'); return; }
        if (st.motor === 'nativo' && vozAtual()) { try { window.AppVoz.escolherVoz(vozAtual().id); } catch (e) {} }
        mostrar();
        falarFrase();
    }

    function pausar() {
        if (!st.tocando) return;
        if (st.pausado) { st.pausado = false; falarFrase(); }
        else { st.pausado = true; calar(); }
        pintar();
    }

    function parar() { calar(); st.tocando = false; st.pausado = false; esconder(); }
    function terminar() { st.tocando = false; esconder(); }
    function pular(n) {
        if (!st.tocando) return;
        st.i = Math.max(0, Math.min(st.frases.length - 1, st.i + n));
        calar(); if (!st.pausado) falarFrase(); else pintar();
    }

    /* ---------- a barra do leitor ---------- */

    var $barra = null, $aviso = null;
    function aviso(t, ms) {
        if (!$aviso) {
            $aviso = document.createElement('div');
            $aviso.style.cssText = 'position:fixed;left:16px;right:16px;bottom:calc(140px + env(safe-area-inset-bottom,0px));z-index:40;max-width:560px;margin:0 auto;' +
                'background:var(--tinta,var(--texto,#222));color:var(--fundo,#fff);border-radius:10px;padding:12px 14px;font:14px/1.4 system-ui,sans-serif';
            $aviso.onclick = function () { $aviso.hidden = true; };
            document.body.appendChild($aviso);
        }
        $aviso.textContent = t; $aviso.hidden = false;
        clearTimeout(aviso._t); aviso._t = setTimeout(function () { $aviso.hidden = true; }, ms || 5000);
    }

    function criarBarra() {
        if ($barra) return;
        var css = document.createElement('style');
        css.textContent =
            '#leitor{position:fixed;left:0;right:0;bottom:0;z-index:30;background:var(--papel,var(--cartao,#1b1f2a));color:var(--tinta,var(--texto,#eee));' +
            'border-top:1px solid var(--linha,#444);box-shadow:0 -6px 24px rgba(0,0,0,.18);font:14px/1.35 system-ui,-apple-system,sans-serif;' +
            'padding:10px max(12px,env(safe-area-inset-right,0px)) calc(10px + env(safe-area-inset-bottom,0px)) max(12px,env(safe-area-inset-left,0px))}' +
            '#leitor .lin{display:flex;gap:8px;align-items:center;max-width:760px;margin:0 auto}' +
            '#leitor .lin+.lin{margin-top:8px}' +
            '#leitor button{min-width:44px;min-height:40px;border-radius:10px;border:1px solid var(--linha,#444);background:transparent;color:inherit;font:inherit;font-weight:600;cursor:pointer}' +
            '#leitor button.forte{background:var(--acento,var(--verde,#2a7));color:var(--acento-txt,#0b1a10);border-color:transparent}' +
            '#leitor button.on{outline:2px solid var(--acento,var(--verde,#2a7))}' +
            '#leitor .tit{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
            '#leitor .prog{font-size:12px;opacity:.7}' +
            '#leitor select{min-height:40px;border-radius:10px;border:1px solid var(--linha,#444);background:var(--fundo,#111);color:inherit;font:inherit;max-width:100%}' +
            '#leitor .voz{flex:1;min-width:0}' +
            'body.com-leitor{padding-bottom:130px}';
        document.head.appendChild(css);
        $barra = document.createElement('div');
        $barra.id = 'leitor'; $barra.hidden = true;
        $barra.setAttribute('role', 'region'); $barra.setAttribute('aria-label', 'Leitura em voz alta');
        document.body.appendChild($barra);
    }

    function mostrar() { criarBarra(); $barra.hidden = false; document.body.classList.add('com-leitor'); pintar(); }
    function esconder() { if ($barra) $barra.hidden = true; document.body.classList.remove('com-leitor'); }

    function pintar() {
        if (!$barra || $barra.hidden) return;
        var v = vozAtual(), temF = st.vozes.some(function (x) { return x.genero === 'f'; }), temM = st.vozes.some(function (x) { return x.genero === 'm'; });
        var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
        $barra.innerHTML =
            '<div class="lin"><button class="forte" id="lt-tocar" aria-label="' + (st.pausado ? 'Continuar' : 'Pausar') + '">' + (st.pausado ? '▶' : '❚❚') + '</button>' +
            '<button id="lt-volta" aria-label="Frase anterior">«</button><button id="lt-frente" aria-label="Próxima frase">»</button>' +
            '<div class="tit"><b>' + esc(st.titulo) + '</b><div class="prog">' + Math.min(st.i + 1, st.frases.length) + ' de ' + st.frases.length + ' trechos</div></div>' +
            '<button id="lt-parar" aria-label="Parar a leitura">■</button></div>' +
            '<div class="lin">' +
            (st.motor !== 'claude' ? '<button id="lt-f" class="' + (v && v.genero === 'f' ? 'on' : '') + '"' + (temF ? '' : ' disabled') + '>Fem.</button>' +
                '<button id="lt-m" class="' + (v && v.genero === 'm' ? 'on' : '') + '"' + (temM ? '' : ' disabled') + '>Masc.</button>' : '') +
            '<select class="voz" id="lt-voz" aria-label="Voz">' + st.vozes.map(function (x) {
                return '<option value="' + esc(x.id) + '"' + (v && x.id === v.id ? ' selected' : '') + '>' + esc(x.nome) + '</option>';
            }).join('') + '</select>' +
            '<select id="lt-vel" aria-label="Velocidade">' + VELOCIDADES.map(function (n) {
                return '<option value="' + n + '"' + (n === st.vel ? ' selected' : '') + '>' + String(n).replace('.', ',') + 'x</option>';
            }).join('') + '</select></div>';
        $barra.querySelector('#lt-tocar').onclick = pausar;
        $barra.querySelector('#lt-parar').onclick = parar;
        $barra.querySelector('#lt-volta').onclick = function () { pular(-1); };
        $barra.querySelector('#lt-frente').onclick = function () { pular(1); };
        var f = $barra.querySelector('#lt-f'), m = $barra.querySelector('#lt-m');
        if (f) f.onclick = function () { escolherGenero('f'); };
        if (m) m.onclick = function () { escolherGenero('m'); };
        $barra.querySelector('#lt-voz').onchange = function () { escolherVoz(this.value); recomecarFrase(); pintar(); };
        $barra.querySelector('#lt-vel').onchange = function () {
            st.vel = +this.value; gravar('leitor:vel', st.vel);
            if (st.motor === 'claude' && st.vel > 1.5) aviso('A voz do Claude vai até 1,5x.');
            recomecarFrase();
        };
    }

    return {
        /* Lê um texto (Markdown ou simples). */
        lerTexto: function (titulo, texto) { return tocar(titulo, texto); },
        /* Lê o que está escrito num pedaço da tela. */
        lerElemento: function (titulo, el) { return tocar(titulo, textoDe(el)); },
        parar: parar,
        tocando: function () { return st.tocando; }
    };
})();
