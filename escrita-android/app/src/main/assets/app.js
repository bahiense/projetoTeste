/* =========================================================
   Oficina do Escritor — a tela do app do celular.

   Este app não fala com o Claude: as aulas, as leituras críticas e as
   desmontagens são feitas na Oficina do Escritor dentro do Claude, pelo
   plano, e chegam aqui pelo arquivo de cópia (Copias.kt). Aqui ficam as
   telas, o progresso e os rascunhos escritos no celular (localStorage).

   Tudo o que vem do Claude passa por P.md.render ou esc antes de
   virar HTML: texto de fora nunca entra na página como marcação.
   ========================================================= */
(function () {
    'use strict';

    var N = window.Oficina;
    var ATU = window.OficinaAtualizar;
    var COP = window.OficinaCopias;
    // a Oficina do Escritor dentro do Claude: onde as aulas são preparadas pelo plano
    var NO_CLAUDE = 'https://claude.ai/artifact/WpDay7mHnBHr8FZdb1nTWE';
    var md = P.md.render, esc = P.md.esc;

    var $tela = document.getElementById('tela');
    var $titulo = document.getElementById('titulo');
    var $voltar = document.getElementById('voltar');
    var $ouvir = document.getElementById('ouvir');
    $ouvir.onclick = function () { var t = pilha[pilha.length - 1]; Leitor.lerElemento(t.titulo || 'Esta tela', $tela); };
    var $abas = document.getElementById('abas');

    /* ---------- guardar no aparelho ---------- */

    function ler(chave, padrao) {
        try { var v = localStorage.getItem(chave); return v ? JSON.parse(v) : padrao; }
        catch (e) { return padrao; }
    }
    function gravar(chave, valor) {
        try { localStorage.setItem(chave, JSON.stringify(valor)); } catch (e) { aviso('Memória do app cheia.'); }
    }
    function progresso(id) {
        var p = ler('prog:' + id, null) || {};
        p.lidos = p.lidos || {};
        p.flash = p.flash || {};
        p.quiz = p.quiz || {};
        p.vf = p.vf || {};
        p.corrigidas = p.corrigidas || {};
        return p;
    }
    function salvarProgresso(id, p) { gravar('prog:' + id, p); }

    /* ---------- aviso rápido ---------- */

    var $aviso = document.getElementById('aviso'), tempoAviso;
    function aviso(texto, ms) {
        $aviso.textContent = texto;
        $aviso.hidden = false;
        clearTimeout(tempoAviso);
        tempoAviso = setTimeout(function () { $aviso.hidden = true; }, ms || 4000);
    }
    $aviso.onclick = function () { $aviso.hidden = true; };

    /* ---------- navegação ----------
       Cada tela é {titulo, abas?, desenhar(el)}. A pilha faz o "voltar"
       do Android funcionar dentro do app. */

    var pilha = [];
    function ir(tela) { pilha.push(tela); desenhar(true); }
    function trocar(tela) { pilha[pilha.length - 1] = tela; desenhar(true); }
    function voltar() { if (pilha.length > 1) { pilha.pop(); desenhar(false); } }
    window.__voltar = function () {
        if (pilha.length > 1) { voltar(); return true; }
        return false;
    };
    $voltar.onclick = voltar;
    document.getElementById('ajustes').onclick = function () { ir(telaAjustes(false)); };

    function desenhar(topo) {
        var t = pilha[pilha.length - 1];
        $titulo.textContent = t.titulo || 'Oficina do Escritor';
        $voltar.hidden = pilha.length < 2;
        $ouvir.hidden = pilha.length < 2;
        if (t.abas) {
            $abas.hidden = false;
            $abas.innerHTML = t.abas.map(function (a) {
                return '<button data-aba="' + a.id + '"' + (a.id === t.aba ? ' class="ativa"' : '') + '>' + esc(a.nome) + '</button>';
            }).join('');
            $abas.querySelectorAll('button').forEach(function (b) {
                b.onclick = function () { t.aba = b.dataset.aba; desenhar(true); };
            });
            var ativa = $abas.querySelector('.ativa');
            if (ativa) ativa.scrollIntoView({ inline: 'center', block: 'nearest' });
        } else {
            $abas.hidden = true;
        }
        $tela.innerHTML = '';
        t.desenhar($tela);
        if (topo) window.scrollTo(0, 0);
        else if (t.rolagem) window.scrollTo(0, t.rolagem);
    }
    window.addEventListener('scroll', function () {
        var t = pilha[pilha.length - 1];
        if (t) t.rolagem = window.scrollY;
    }, { passive: true });

    function el(html) {
        var d = document.createElement('div');
        d.innerHTML = html;
        return d;
    }
    /* O WebView não mostra confirm(): a confirmação é um segundo toque no mesmo botão. */
    function confirmar(botao, texto, acao) {
        if (botao.dataset.armado) { acao(); return; }
        botao.dataset.armado = '1';
        var original = botao.textContent;
        botao.textContent = texto;
        setTimeout(function () { if (botao.isConnected) { delete botao.dataset.armado; botao.textContent = original; } }, 4000);
    }
    function ao(raiz, seletor, fn) {
        raiz.querySelectorAll(seletor).forEach(function (n) { n.onclick = function (ev) { fn(n, ev); }; });
    }

    /* =========================================================
       Início: as lições
       ========================================================= */

    /* =========================================================
       Início em três abas: o curso (as aulas, por disciplina), a
       pasta de textos e as leituras desmontadas.
       ========================================================= */

    var ROMANOS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
    var MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
    function mesCurto(am) { var p = String(am || '').split('-'); return p.length === 2 ? MESES[+p[1] - 1] + '/' + p[0] : ''; }
    function contarPalavras(t) { return (String(t || '').trim().match(/\S+/g) || []).length; }
    function dataCurta(ms) { return ms ? new Date(ms).toLocaleDateString('pt-BR') : ''; }
    function notaTxt(n) { return n === null || n === undefined ? '' : String(n).replace('.', ','); }
    function textos() {
        var l = [];
        try { l = JSON.parse(N.textos()); } catch (e) {}
        return l.filter(function (x) { return x && x.meta && x.conteudo; })
            .sort(function (a, b) { return (b.meta.atualizado || 0) - (a.meta.atualizado || 0); });
    }
    function leituras() {
        var l = [];
        try { l = JSON.parse(N.leituras()); } catch (e) {}
        return l.sort(function (a, b) { return (b.criada || 0) - (a.criada || 0); });
    }
    function nomeDisciplina(cid) { var r = /^d(\d\d)$/.exec(cid || ''); return r ? 'Disciplina ' + ROMANOS[+r[1]] : ''; }

    var abaInicio = ler('abaInicio', 'curso');
    function telaInicio() {
        return {
            titulo: 'Oficina do Escritor',
            abas: [{ id: 'curso', nome: '🎓 Curso' }, { id: 'pasta', nome: '✍️ Minha pasta' }, { id: 'leituras', nome: '🔍 Leituras' }],
            get aba() { return abaInicio; },
            set aba(v) { abaInicio = v; gravar('abaInicio', v); },
            desenhar: function (raiz) {
                if (!N) { raiz.innerHTML = '<p class="vazio">Este app funciona dentro do APK.</p>'; return; }
                if (abaInicio === 'pasta') return abaPasta(raiz);
                if (abaInicio === 'leituras') return abaLeituras(raiz);
                abaCurso(raiz);
            }
        };
    }

    function cartaoImportar() {
        var temPasta = COP && COP.pastaTem();
        return '<div class="cartao"><span class="rotulo">Trazer do Claude</span>' +
            '<p class="peq">Na Oficina do Escritor (dentro do Claude), toque em <b>Baixar cópia de tudo</b> (ou <b>Levar para o app do celular</b>) e salve o arquivo. ' +
            'Depois, aqui, toque no botão e escolha o arquivo <b>escrita-….json</b> (fica em Downloads). Vêm as aulas, a sua pasta de textos e as leituras.</p>' +
            '<button class="botao principal largo" id="importarAula">Importar (arquivo)</button>' +
            '<p class="fraco peq" style="margin:10px 0 0">Também dá para tocar no arquivo baixado e escolher <b>Abrir com → Oficina do Escritor</b>.</p>' +
            (temPasta ? '<p></p><button class="botao largo" id="buscar">Buscar novidades na pasta apontada</button>' : '') + '</div>';
    }
    function ligarImportar(raiz) {
        var imp = raiz.querySelector('#importarAula');
        if (imp) imp.onclick = function () { if (COP) COP.importarArquivo(); };
        var buscar = raiz.querySelector('#buscar');
        if (buscar) buscar.onclick = function () { buscar.disabled = true; buscar.textContent = 'Procurando…'; COP.importarDaPasta(); };
    }

    function abaCurso(raiz) {
        var lista_ = JSON.parse(N.listar());
        var html = '<a class="botao largo" href="' + NO_CLAUDE + '">Preparar uma aula nova no Claude ›</a><p></p>' + cartaoImportar() + '<p></p>';
        if (!lista_.length) html += '<div class="vazio"><div class="grande">❦</div><p>Nenhuma aula ainda.</p>' +
            '<p class="peq">Mande o PDF da aula da disciplina para a Oficina do Escritor, no Claude. Quando a aula ficar pronta, baixe a cópia e ela aparece aqui, ' +
            'para estudar a lição inteira, etapa por etapa, mesmo sem internet.</p></div>';
        html += listaAgrupada(lista_);
        if (lista_.some(function (m) { return m.estado === 'pronta'; })) html += '<p></p><button class="botao largo" id="organizarTudo">🗂️ Organizar em grupos</button>';
        raiz.innerHTML = html;
        ligarImportar(raiz);
        var org = raiz.querySelector('#organizarTudo');
        if (org) org.onclick = function () { ir(telaOrganizar(null)); };
        ao(raiz, '[data-grupo]', function (n) { ir(telaGrupo(n.dataset.grupo)); });
        ao(raiz, '[data-abrir]', function (n) { abrirAula(n.dataset.abrir); });
        ao(raiz, '[data-menu]', function (n, ev) { ev.stopPropagation(); ir(telaMenuLicao(n.dataset.menu)); });
    }

    /* ---------- a pasta de textos (vem do Claude; aqui se lê, se ouve e se rascunha) ---------- */

    function cartaoTexto(x) {
        var t = x.meta, disc = nomeDisciplina(t.disciplina);
        return '<div class="cartao toque" data-texto="' + esc(t.id) + '"><div style="display:flex;gap:10px;align-items:flex-start"><div style="flex:1;min-width:0">' +
            '<span class="rotulo' + (t.estado === 'final' ? '' : ' ouro') + '">' + esc(t.genero || 'Texto') + (disc ? ' · ' + esc(disc) : '') + '</span><br>' +
            '<b style="font-size:17px">' + esc(t.titulo) + '</b>' +
            '<div class="marcas"><span class="marca">' + (t.versoes || 1) + ((t.versoes || 1) === 1 ? ' versão' : ' versões') + '</span><span class="marca">' + (t.palavras || 0) + ' palavras</span>' +
            (t.estado === 'final' ? '<span class="marca verde">versão final ✓</span>' : '') + '</div>' +
            '<div class="fraco peq">' + esc([t.origem && t.origem.rotulo, dataCurta(t.atualizado)].filter(Boolean).join(' · ')) + '</div></div>' +
            (t.nota !== null && t.nota !== undefined ? '<span class="nota">' + notaTxt(t.nota) + '</span>' : '') + '</div></div>';
    }

    function abaPasta(raiz) {
        var ts = textos();
        var html = '<p class="fraco">Tudo o que você escreveu no curso, com cada versão, cada leitura crítica do professor e cada escaleta reversa. ' +
            'Os textos são escritos e corrigidos no Claude; aqui você relê, ouve em voz alta e rascunha a próxima versão.</p>';
        if (!ts.length) html += '<div class="vazio"><div class="grande">✍</div><p>A pasta ainda está vazia.</p><p class="peq">Ela chega junto com a cópia que você baixa no Claude.</p></div>' + cartaoImportar();
        html += ts.map(cartaoTexto).join('');
        var rs = Object.keys(localStorage).filter(function (k) { return k.indexOf('rasc:ex:') === 0 || k.indexOf('rasc:texto:') === 0; })
            .filter(function (k) { return String(ler(k, '')).trim(); });
        if (rs.length) html += '<p class="fraco peq">Você tem ' + rs.length + (rs.length === 1 ? ' rascunho escrito' : ' rascunhos escritos') + ' no celular, esperando para ir para o Claude (abra o exercício ou o texto e toque em Copiar).</p>';
        raiz.innerHTML = html;
        ligarImportar(raiz);
        ao(raiz, '[data-texto]', function (n) { ir(telaTexto(n.dataset.texto)); });
    }

    function telaTexto(id) {
        var verSel = null;
        return {
            get titulo() { var x = textos().filter(function (y) { return y.meta.id === id; })[0]; return x ? x.meta.titulo : 'Texto'; },
            desenhar: function (raiz) {
                var x = textos().filter(function (y) { return y.meta.id === id; })[0];
                if (!x) { voltar(); return; }
                var t = x.meta, c = x.conteudo, vs = lista(c.versoes);
                if (!vs.length) { raiz.innerHTML = '<p class="vazio">Este texto está vazio.</p>'; return; }
                var v = vs.filter(function (y) { return y.n === verSel; })[0] || vs[vs.length - 1];
                verSel = v.n;
                var corr = lista(c.correcoes).filter(function (y) { return y.versao === v.n; }).slice(-1)[0];
                var esca = lista(c.escaletas).filter(function (y) { return y.versao === v.n; }).slice(-1)[0];
                var disc = nomeDisciplina(t.disciplina), chave = 'rasc:texto:' + id;
                var html = '<span class="rotulo ouro">' + esc(t.genero || 'Texto') + (disc ? ' · ' + esc(disc) : '') + (t.estado === 'final' ? ' · versão final ✓' : ' · rascunho') + '</span>' +
                    '<h2>' + esc(t.titulo) + '</h2>' + (t.origem && t.origem.rotulo ? '<p class="fraco peq">' + esc(t.origem.rotulo) + '</p>' : '');
                if (c.proposta) html += '<details class="cartao"><summary>A proposta</summary><div style="margin-top:10px">' + htmlExercicio(c.proposta, 'Exercício') + '</div></details>';
                if (vs.length > 1) html += '<div class="chips">' + vs.map(function (y) {
                    return '<button class="chip' + (y.n === v.n ? ' ativo' : '') + '" data-ver="' + y.n + '">v' + y.n + ' · ' + dataCurta(y.data) + '</button>';
                }).join('') + '</div>';
                html += '<p class="fraco peq" style="text-align:right">Versão ' + v.n + ' de ' + vs.length + ' · ' + contarPalavras(v.texto) + ' palavras</p>' +
                    '<div class="manuscrito">' + esc(v.texto) + '</div><p></p>' +
                    '<button class="botao largo" id="ouvirTexto">🔊 Ouvir o texto</button><p></p>';
                if (corr) html += '<div class="cartao texto"><div style="display:flex;gap:8px;align-items:center"><span class="rotulo" style="flex:1">Leitura crítica da versão ' + v.n + '</span>' +
                    (corr.nota !== null && corr.nota !== undefined ? '<span class="nota">' + notaTxt(corr.nota) + '</span>' : '') + '</div>' + md(corr.texto) + '</div>';
                if (esca) html += '<details class="cartao texto"><summary>Escaleta reversa da versão ' + v.n + '</summary><div style="margin-top:10px">' + md(esca.texto) + '</div></details>';
                html += '<details class="cartao"' + (ler(chave, '') ? ' open' : '') + '><summary>✍️ Rascunhar a próxima versão aqui no celular</summary>' +
                    '<p class="fraco peq">O rascunho fica guardado neste celular. Quando terminar:</p>' + PASSOS +
                    '<textarea id="rasc" class="manuscrito-ed">' + esc(ler(chave, '') || vs[vs.length - 1].texto) + '</textarea><p class="fraco peq" id="cont"></p>' +
                    BOTOES_RASC + '</details>';
                raiz.innerHTML = html;
                ao(raiz, '[data-ver]', function (n) { verSel = +n.dataset.ver; desenhar(false); });
                raiz.querySelector('#ouvirTexto').onclick = function () { Leitor.lerTexto(t.titulo + ', versão ' + v.n, v.texto); };
                ligarRascunho(raiz, chave, t.titulo, etiqueta('texto:' + id, 'Nova versão do texto "' + t.titulo + '".'));
            }
        };
    }

    /* O texto copiado leva uma etiqueta na primeira linha (de que aula e de que
       exercício ele é, ou de que texto é a nova versão). Colado na Oficina do
       Escritor, no Claude (📱 Colar texto escrito no celular), ele vai sozinho
       para o lugar certo. */
    function etiqueta(campos, descricao) {
        return '[Oficina do Escritor | ' + campos + ']\n' + descricao + '\n' +
            'Para guardar e receber a leitura crítica, cole na Oficina do Escritor (no Claude): ' + NO_CLAUDE + ' → 📱 Colar texto escrito no celular.\n---\n';
    }
    var PASSOS = '<ol class="peq" style="margin:10px 0 0;padding-left:20px">' +
        '<li>Toque em <b>Copiar para o Claude</b>.</li>' +
        '<li>Toque em <b>Abrir a Oficina no Claude</b> (abre o app Oficina do Escritor dentro do Claude, não uma conversa comum).</li>' +
        '<li>Lá, toque em <b>📱 Colar texto escrito no celular</b>, cole na caixa e toque em <b>Guardar e pedir leitura crítica</b>.</li></ol>' +
        '<p class="fraco peq">O texto copiado leva uma etiqueta que diz de onde ele é: ele cai sozinho no exercício (ou no texto) certo da sua pasta.</p>';
    var BOTOES_RASC = '<div class="botoes"><button class="botao principal" id="copiar">Copiar para o Claude</button>' +
        '<a class="botao" href="' + NO_CLAUDE + '">Abrir a Oficina no Claude ›</a></div><p></p><button class="botao largo" id="enviar">Enviar para outro app…</button>';

    /* Um rascunho escrito no celular: guardado aqui, levado ao Claude por cópia. */
    function ligarRascunho(raiz, chave, titulo, cab) {
        var $r = raiz.querySelector('#rasc'), $c = raiz.querySelector('#cont');
        if (!$r) return;
        function contar() { if ($c) $c.textContent = contarPalavras($r.value) + ' palavras'; }
        contar();
        $r.oninput = function () { gravar(chave, $r.value); contar(); };
        raiz.querySelector('#copiar').onclick = function () { if ($r.value.trim()) N.copiar((cab || '') + $r.value.trim()); else aviso('O rascunho está vazio.'); };
        raiz.querySelector('#enviar').onclick = function () { if ($r.value.trim()) N.compartilhar(titulo || 'Texto', (cab || '') + $r.value.trim()); };
    }

    /* ---------- exercícios das aulas ---------- */

    function htmlExercicio(ex, rotulo) {
        if (!ex) return '';
        function itens(a, tag) { return '<' + tag + '>' + lista(a).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</' + tag + '>'; }
        return '<div class="cartao texto exercicio"><span class="rotulo">' + esc(rotulo || 'Exercício de escrita') + '</span>' +
            (ex.titulo ? '<h3 style="margin:2px 0 8px">' + esc(ex.titulo) + '</h3>' : '') + md(ex.proposta) +
            (lista(ex.restricoes).length ? '<span class="rotulo ouro">Restrições</span>' + itens(ex.restricoes, 'ul') : '') +
            (lista(ex.criterios).length ? '<span class="rotulo ouro">Como vai ser avaliado</span>' + itens(ex.criterios, 'ul') : '') +
            (lista(ex.etapas).length ? '<span class="rotulo ouro">Etapas</span>' + itens(ex.etapas, 'ol') : '') +
            (ex.tamanho ? '<p class="peq fraco">Tamanho: ' + esc(ex.tamanho) + '</p>' : '') +
            (ex.dica ? '<p class="peq"><b>Dica:</b> ' + esc(ex.dica) + '</p>' : '') + '</div>';
    }
    function textosDe(aulaId, chave) { return textos().filter(function (x) { return x.meta.origem && x.meta.origem.aula === aulaId && x.meta.origem.chave === chave; }); }
    function situacaoExercicio(aulaId, chave) {
        var ts = textosDe(aulaId, chave);
        if (ts.length) { var t = ts[0].meta; return '<div class="marcas"><span class="marca verde">na pasta · ' + (t.versoes || 1) + ((t.versoes || 1) === 1 ? ' versão' : ' versões') + (t.nota !== null && t.nota !== undefined ? ' · nota ' + notaTxt(t.nota) : '') + '</span></div>'; }
        if (String(ler('rasc:ex:' + aulaId + ':' + chave, '')).trim()) return '<div class="marcas"><span class="marca">rascunho no celular</span></div>';
        return '<div class="marcas"><span class="marca">a fazer</span></div>';
    }

    function abaEscrever(raiz, aula) {
        var d = aula.d, mods = lista(d.modulos);
        var html = '<h2>Escrever</h2><p class="fraco">Um exercício em cada módulo e o projeto da lição. Rascunhe aqui no celular; depois copie para o Claude, ' +
            'onde o texto vai para a sua pasta e recebe a leitura crítica do professor.</p>';
        [0, 1, 2, 3, 4].forEach(function (k) {
            var g = (aula.semana[k] || []).filter(function (i) { return mods[i] && mods[i].exercicio; });
            if (!g.length) return;
            html += '<span class="rotulo ouro">' + DIAS[k] + '</span>';
            g.forEach(function (i) {
                var ex = mods[i].exercicio;
                html += '<div class="cartao toque exercicio" data-ex-mod="' + i + '"><b>' + esc(ex.titulo || 'Exercício') + '</b>' +
                    '<div class="fraco peq">Módulo: ' + esc(mods[i].titulo) + (ex.tamanho ? ' · ' + esc(ex.tamanho) : '') + '</div>' + situacaoExercicio(aula.id, 'mod' + i) + '</div>';
            });
        });
        if (d.projeto) html += '<span class="rotulo ouro">Depois da última etapa</span><div class="cartao toque exercicio" data-ex-projeto="1"><span class="rotulo">Projeto da lição</span><br>' +
            '<b>' + esc(d.projeto.titulo || 'Projeto') + '</b><div class="fraco peq">' + esc(d.projeto.tamanho || '') + '</div>' + situacaoExercicio(aula.id, 'projeto') + '</div>';
        raiz.innerHTML = html;
        ao(raiz, '[data-ex-mod]', function (n) { var i = +n.dataset.exMod; ir(telaExercicio(aula, 'mod' + i, mods[i].exercicio, mods[i].titulo)); });
        ao(raiz, '[data-ex-projeto]', function () { ir(telaExercicio(aula, 'projeto', d.projeto, 'Projeto da lição')); });
    }

    function telaExercicio(aula, chave, ex, rotulo) {
        var chaveR = 'rasc:ex:' + aula.id + ':' + chave;
        return {
            titulo: ex.titulo || 'Exercício',
            desenhar: function (raiz) {
                var ts = textosDe(aula.id, chave);
                raiz.innerHTML = '<span class="rotulo ouro">' + esc(rotulo) + '</span>' + htmlExercicio(ex, chave === 'projeto' ? 'Projeto da lição' : 'Exercício de escrita') +
                    (ts.length ? '<span class="rotulo">Na sua pasta</span>' + ts.map(cartaoTexto).join('') : '') +
                    '<div class="cartao"><span class="rotulo">Rascunho no celular</span>' +
                    '<textarea id="rasc" class="manuscrito-ed" placeholder="Escreva aqui. Fica guardado neste celular, mesmo sem internet.">' + esc(ler(chaveR, '')) + '</textarea>' +
                    '<p class="fraco peq" id="cont"></p>' + BOTOES_RASC + '<p class="fraco peq" style="margin-top:12px">Quando terminar:</p>' + PASSOS + '</div>';
                ao(raiz, '[data-texto]', function (n) { ir(telaTexto(n.dataset.texto)); });
                ligarRascunho(raiz, chaveR, ex.titulo || rotulo, etiqueta('aula:' + aula.id + ' | exercicio:' + chave,
                    'Exercício "' + (ex.titulo || rotulo) + '", da aula "' + aula.d.titulo + '".'));
            }
        };
    }

    function abaLeituraAula(raiz, aula) {
        var ls = lista(aula.d.oficina_leitura);
        raiz.innerHTML = '<h2>Oficina de leitura</h2><p class="fraco">Trechos de mestres em que as técnicas desta aula aparecem, desmontados técnica por técnica.</p>' +
            ls.map(function (l) {
                return '<div class="cartao texto"><span class="rotulo">' + esc(l.tecnica || 'Técnica') + '</span><br><b style="font-size:17px">' + esc(l.autor) + '</b>' +
                    '<div class="fraco peq">' + esc(l.obra) + (l.ano ? ' (' + esc(l.ano) + ')' : '') + (l.literal === false ? ' · descrição da cena' : '') + '</div>' +
                    '<div style="margin-top:8px">' + md(l.trecho) + '</div><details><summary>A desmontagem</summary><div style="margin-top:8px">' + md(l.desmontagem) + '</div></details>' +
                    (l.para_experimentar ? '<p class="peq"><span class="rotulo ouro">Para experimentar</span><br>' + esc(l.para_experimentar) + '</p>' : '') + '</div>';
            }).join('');
    }

    /* ---------- leituras desmontadas no Claude ---------- */

    function abaLeituras(raiz) {
        var ls = leituras();
        raiz.innerHTML = '<p class="fraco">Trechos de mestres que você colou na Oficina de leitura, no Claude, desmontados pelo professor “como quem desmonta um relógio”.</p>' +
            (ls.length ? ls.map(function (l) {
                return '<div class="cartao toque" data-leitura="' + esc(l.id) + '"><span class="rotulo">' + esc(l.foco || 'Desmontagem') + '</span><br><b>' + esc(l.autor || 'Autor') + '</b>' +
                    '<div class="fraco peq">' + esc([l.obra, dataCurta(l.criada)].filter(Boolean).join(' · ')) + '</div></div>';
            }).join('') : '<div class="vazio"><div class="grande">🔍</div><p class="peq">Nenhuma leitura ainda. No Claude: Oficina de leitura → Desmontar um trecho.</p></div>');
        ao(raiz, '[data-leitura]', function (n) {
            var l = ls.filter(function (x) { return x.id === n.dataset.leitura; })[0];
            ir({ titulo: l.autor || 'Leitura', desenhar: function (r) {
                r.innerHTML = '<span class="rotulo">' + esc(l.foco || 'Oficina de leitura') + '</span><h2>' + esc(l.autor || '') + '</h2><p class="fraco">' + esc(l.obra || '') + '</p>' +
                    '<details class="cartao"><summary>O trecho</summary><div class="manuscrito" style="margin-top:10px">' + esc(l.trecho) + '</div></details>' +
                    '<div class="cartao texto">' + (l.analise ? md(l.analise) : '<p class="fraco">Sem desmontagem.</p>') + '</div>';
            } });
        });
    }


    /* Tipo de material e grupo, vindos do Claude: os capítulos de um livro juntos, as aulas de um curso juntas. */
    var TIPOS = [
        ['disciplina', '🎓', 'Aula da pós (disciplina)', 'Aula', 'aulas'], ['ficcao', '📕', 'Obra de ficção (repertório)', 'Capítulo', 'capítulos'],
        ['oficio', '🛠️', 'Livro sobre o ofício', 'Capítulo', 'capítulos'], ['cosmovisao', '✝️', 'Fé, cosmovisão e arte', 'Capítulo', 'capítulos'],
        ['artigo', '📄', 'Artigo, ensaio ou crítica', 'Artigo', 'artigos'], ['video', '🎬', 'Vídeo, live ou palestra', 'Vídeo', 'vídeos'],
        ['assunto', '💭', 'Tema de escrita', 'Lição', 'lições'], ['analise', '🔎', 'Análises de texto', 'Análise', 'análises'], ['outro', '🗂️', 'Outros', 'Parte', 'partes']
    ];
    var TIPO_PADRAO = 'outro';   // lições sem tipo (as de antes)
    function tipoDe(id) { id = id || TIPO_PADRAO; return TIPOS.filter(function (t) { return t[0] === id; })[0] || TIPOS[TIPOS.length - 1]; }
    function grupoId(m) { return m.grupo && m.grupo.id ? m.grupo.id : ''; }
    function ordenarParte(a, b) { return ((a.ordem || 1e9) - (b.ordem || 1e9)) || ((a.criada || 0) - (b.criada || 0)); }

    function listaAgrupada(lista) {
        var html = '', vistos = {};
        lista.filter(function (m) { return m.estado !== 'pronta'; }).forEach(function (m) { html += cartaoLicao(m); });
        var prontas = lista.filter(function (m) { return m.estado === 'pronta'; });
        TIPOS.forEach(function (t) {
            var doTipo = prontas.filter(function (m) { return tipoDe(m.grupo && m.grupo.tipoMaterial ? m.grupo.tipoMaterial : m.tipoMaterial)[0] === t[0]; })
                .sort(function (a, b) { return ((a.grupo && a.grupo.disciplina) || 99) - ((b.grupo && b.grupo.disciplina) || 99); });
            if (!doTipo.length) return;
            var corpo = '';
            doTipo.forEach(function (m) {
                var g = grupoId(m);
                if (!g) { corpo += cartaoLicao(m); return; }
                if (vistos[g]) return;
                vistos[g] = 1;
                var membros = prontas.filter(function (x) { return grupoId(x) === g; });
                var dn = m.grupo.disciplina ? ROMANOS[m.grupo.disciplina] : '';
                corpo += '<div class="cartao toque" data-grupo="' + esc(g) + '" style="border-left:4px solid var(--ouro)">' +
                    '<div style="display:flex;gap:10px;align-items:center">' + (dn ? '<div class="romano">' + dn + '</div>' : '') + '<div style="flex:1"><span class="rotulo">' +
                    (dn ? 'Disciplina ' + dn + (m.grupo.mes ? ' · ' + mesCurto(m.grupo.mes) : '') : t[1] + ' ' + esc(t[2])) + '</span>' +
                    '<h3 style="margin:0">' + esc(m.grupo.titulo || 'Grupo') + '</h3>' + (m.grupo.autor ? '<div class="fraco peq">' + esc(m.grupo.autor) + '</div>' : '') +
                    '<div class="fraco peq">' + membros.length + ' ' + (membros.length === 1 ? t[3].toLowerCase() : t[4]) + '</div></div><span style="font-size:24px" class="fraco">›</span></div></div>';
            });
            html += '<h3 class="fraco" style="margin:18px 0 6px;font-size:15px">' + t[1] + ' ' + esc(t[2]) + '</h3>' + corpo;
        });
        return html;
    }

    /* ---------- Organizar: tudo aqui fica gravado no meta.json de cada lição ---------- */
    function todas() { return JSON.parse(N.listar()); }
    function membros(gid) { return todas().filter(function (m) { return grupoId(m) === gid && m.estado === 'pronta'; }).sort(ordenarParte); }
    function gruposDoTipo(tipo) {
        var vistos = {}, out = [];
        todas().forEach(function (m) {
            var g = m.grupo;
            if (g && g.id && !vistos[g.id] && tipoDe(g.tipoMaterial || m.tipoMaterial)[0] === tipo) { vistos[g.id] = 1; out.push(g); }
        });
        return out;
    }
    /* Só o nome dado pela pessoa; a numeração automática ("Aula 3") não aparece: o título já diz. */
    function parteManual(p) { p = p || ''; return /^(Capítulo|Aula|Matéria|Vídeo|Episódio|Artigo|Documento|Lição|Parte) \d+$/.test(p) ? '' : p; }
    function rotuloParteApp(m) { return parteManual(m.parte); }
    function gravarOrg(m) {
        N.organizar(m.id, JSON.stringify({ tipoMaterial: m.tipoMaterial || '', parte: m.parte || '', ordem: m.ordem || 0, grupo: m.grupo || null }));
    }
    /* Numera de novo; "Capítulo 3" acompanha o número, um nome dado pela pessoa só troca o número do começo. */
    function renumerar(lista, tipo, trocarPalavra) {
        var t = tipoDe(tipo), palavras = TIPOS.map(function (x) { return x[3]; });
        lista.forEach(function (m, i) {
            var n = i + 1, p = parteManual(m.parte);
            m.ordem = n; m.parte = p; m.tipoMaterial = tipo;
            gravarOrg(m);
        });
    }
    function organizarLote(ids, tipo, grupo) {
        var ms = todas().filter(function (m) { return ids.indexOf(m.id) >= 0; }).sort(function (a, b) { return (a.criada || 0) - (b.criada || 0); });
        var antigos = {};
        ms.forEach(function (m) {
            if (grupoId(m) && (!grupo || grupoId(m) !== grupo.id)) antigos[grupoId(m)] = m.grupo;
            m.tipoMaterial = tipo;
            if (!grupo) { m.grupo = null; m.parte = ''; m.ordem = 0; }
            else if (grupoId(m) !== grupo.id) { m.grupo = grupo; m.parte = ''; m.ordem = 0; }
            gravarOrg(m);
        });
        if (grupo) {
            var ja = membros(grupo.id).filter(function (m) { return ids.indexOf(m.id) < 0; });
            renumerar(ja.concat(membros(grupo.id).filter(function (m) { return ids.indexOf(m.id) >= 0; }).sort(function (a, b) { return (a.criada || 0) - (b.criada || 0); })), tipo);
        }
        Object.keys(antigos).forEach(function (g) { var ms2 = membros(g); if (ms2.length) renumerar(ms2, ms2[0].tipoMaterial); });
        aviso(ms.length === 1 ? 'Lição organizada.' : ms.length + ' lições organizadas.');
        pilha = [telaInicio()]; if (grupo) pilha.push(telaGrupo(grupo.id)); desenhar(true);
    }

    /* Passo 1: que tipo de material é. */
    function telaTipoMaterial(ids) {
        return {
            titulo: ids.length === 1 ? 'Mudar tipo ou grupo' : 'Organizar ' + ids.length + ' lições',
            desenhar: function (raiz) {
                var atual = (todas().filter(function (m) { return m.id === ids[0]; })[0] || {}).tipoMaterial;
                raiz.innerHTML = '<h2 style="margin-top:0">Que tipo de material é?</h2><div class="pilha" style="gap:8px">' + TIPOS.map(function (t) {
                    return '<button class="botao largo" style="text-align:left' + (tipoDe(atual)[0] === t[0] ? ';border-color:var(--ouro)' : '') + '" data-mat="' + t[0] + '">' + t[1] + ' ' + esc(t[2]) + '</button>';
                }).join('') + '</div>';
                ao(raiz, '[data-mat]', function (n) { ir(telaAgrupar(ids, n.dataset.mat)); });
            }
        };
    }
    /* Passo 2: em que grupo. */
    function telaAgrupar(ids, tipo) {
        var t = tipoDe(tipo), escolha = '';
        return {
            titulo: t[1] + ' ' + t[2],
            desenhar: function (raiz) {
                var gs = gruposDoTipo(tipo);
                function opc(v, tit, sub) {
                    return '<label class="alternativa" style="display:flex;gap:10px;align-items:flex-start"><input type="radio" name="grupo" value="' + esc(v) + '"' + (escolha === v ? ' checked' : '') + ' style="margin-top:4px">' +
                        '<span><b>' + esc(tit) + '</b>' + (sub ? '<br><span class="fraco peq">' + esc(sub) + '</span>' : '') + '</span></label>';
                }
                raiz.innerHTML = '<h2 style="margin-top:0">Em que grupo?</h2><p class="fraco peq">As lições entram em ordem, depois das que já estão no grupo. Depois dá para reordenar.</p>' +
                    '<div class="pilha" style="gap:8px">' + gs.map(function (g) { return opc(g.id, g.titulo, [g.autor, membros(g.id).length + ' ' + t[4]].filter(Boolean).join(' · ')); }).join('') +
                    opc('novo', '＋ Criar um grupo novo', 'Ex.: o livro, o curso, a série') + opc('avulsa', 'Nenhum: deixar avulsa', '') + '</div>' +
                    '<div id="novoGrupo" class="cartao" hidden style="margin-top:10px"><span class="rotulo">Nome</span><input type="text" id="gT"><p></p>' +
                    '<span class="rotulo">Autor, professor ou origem (opcional)</span><input type="text" id="gA"></div>' +
                    '<p></p><button class="botao principal largo" id="seguir">Guardar</button>';
                raiz.querySelectorAll('input[name=grupo]').forEach(function (i) {
                    i.onchange = function () { escolha = i.value; raiz.querySelector('#novoGrupo').hidden = escolha !== 'novo'; };
                });
                raiz.querySelector('#seguir').onclick = function () {
                    if (!escolha) { aviso('Escolha uma das opções.'); return; }
                    if (escolha === 'avulsa') { organizarLote(ids, tipo, null); return; }
                    var g;
                    if (escolha === 'novo') {
                        var tit = raiz.querySelector('#gT').value.trim();
                        if (!tit) { aviso('Escreva o nome do grupo.'); return; }
                        g = { id: 'g' + Date.now().toString(36), titulo: tit.slice(0, 120), autor: raiz.querySelector('#gA').value.trim().slice(0, 120), tipoMaterial: tipo };
                    } else g = gs.filter(function (x) { return x.id === escolha; })[0];
                    organizarLote(ids, tipo, g);
                };
            }
        };
    }

    /* Marcar lições prontas e pô-las num grupo. Com `destino`, traz direto para aquele grupo. */
    function telaOrganizar(destino) {
        var marcadas = {};
        return {
            titulo: destino ? 'Trazer lições' : 'Organizar em grupos',
            desenhar: function (raiz) {
                var lista = todas().filter(function (m) { return m.estado === 'pronta' && (!destino || grupoId(m) !== destino); })
                    .sort(function (a, b) { return grupoId(a) === grupoId(b) ? ordenarParte(a, b) : grupoId(a) < grupoId(b) ? -1 : 1; });
                var dg = destino ? (membros(destino)[0] || {}).grupo : null;
                raiz.innerHTML = '<p class="fraco">' + (dg ? 'Marque as lições que fazem parte de “' + esc(dg.titulo) + '”.' :
                    'Marque as lições que andam juntas (os capítulos de um livro, as aulas de um curso…) e escolha o grupo. Dá para mudar sempre que quiser.') + '</p>' +
                    '<div class="pilha" style="gap:6px">' + lista.map(function (m) {
                        return '<label class="alternativa" style="display:flex;gap:10px;align-items:flex-start"><input type="checkbox" data-marca="' + esc(m.id) + '" style="margin-top:4px">' +
                            '<span><b>' + esc(m.titulo) + '</b><br><span class="fraco peq">' + (grupoId(m) ? esc([rotuloParteApp(m), m.grupo.titulo].filter(Boolean).join(' · ')) : tipoDe(m.tipoMaterial)[1] + ' avulsa') + '</span></span></label>';
                    }).join('') + '</div>' +
                    '<div id="acoes" hidden style="position:sticky;bottom:0;background:var(--fundo);padding:10px 0;border-top:1px solid var(--linha);margin-top:12px">' +
                    '<div class="peq" id="quantas"></div><div class="botoes">' +
                    (dg ? '<button class="botao principal" id="paraCa">Trazer para cá</button>'
                        : '<button class="botao principal" id="porGrupo">Pôr num grupo ou mudar o tipo</button><button class="botao" id="soltar">Deixar avulsas</button>') + '</div></div>';
                function ids() { return Object.keys(marcadas); }
                function contar() { var n = ids().length; raiz.querySelector('#acoes').hidden = !n; raiz.querySelector('#quantas').textContent = n === 1 ? '1 lição marcada' : n + ' lições marcadas'; }
                raiz.querySelectorAll('[data-marca]').forEach(function (c) {
                    c.onchange = function () { if (c.checked) marcadas[c.dataset.marca] = 1; else delete marcadas[c.dataset.marca]; contar(); };
                });
                if (dg) raiz.querySelector('#paraCa').onclick = function () { organizarLote(ids(), dg.tipoMaterial || membros(destino)[0].tipoMaterial, dg); };
                else {
                    raiz.querySelector('#porGrupo').onclick = function () { ir(telaTipoMaterial(ids())); };
                    raiz.querySelector('#soltar').onclick = function () {
                        var m0 = todas().filter(function (m) { return m.id === ids()[0]; })[0];
                        organizarLote(ids(), tipoDe(m0 && m0.tipoMaterial)[0], null);
                    };
                }
            }
        };
    }

    function telaGrupo(gid) {
        var ini = membros(gid);
        return {
            get titulo() { var x = membros(gid); return x.length ? x[0].grupo.titulo : 'Grupo'; },
            desenhar: function (raiz) {
                var ms = membros(gid);
                if (!ms.length) { voltar(); return; }
                var g = ms[0].grupo, t = tipoDe(g.tipoMaterial || ms[0].tipoMaterial);
                raiz.innerHTML = '<div class="cartao"><span class="rotulo">' + t[1] + ' ' + esc(t[2]) + '</span><h2 style="margin:2px 0">' + esc(g.titulo) + '</h2>' +
                    (g.autor ? '<div class="fraco">' + esc(g.autor) + '</div>' : '') + (g.descricao ? '<p class="peq">' + (g.disciplina ? '<b>Ementa:</b> ' : '') + esc(g.descricao) + '</p>' : '') + '</div><p></p>' +
                    ms.map(function (m) { return cartaoLicao(m); }).join('') +
                    '<details class="cartao"' + (telaGrupo.aberto === gid ? ' open' : '') + '><summary class="rotulo">Editar este grupo</summary>' +
                    '<span class="rotulo">Nome</span><input type="text" id="gT" value="' + esc(g.titulo) + '"><p></p>' +
                    '<span class="rotulo">Autor, professor ou origem</span><input type="text" id="gA" value="' + esc(g.autor || '') + '"><p></p>' +
                    '<span class="rotulo">Tipo</span><select id="gTipo" style="width:100%;padding:10px;background:var(--cartao2);color:var(--texto);border:1px solid var(--linha);border-radius:10px">' +
                    TIPOS.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === t[0] ? ' selected' : '') + '>' + x[1] + ' ' + esc(x[2]) + '</option>'; }).join('') + '</select><p></p>' +
                    (ms.length > 1 ? '<span class="rotulo">Ordem</span>' + ms.map(function (m, k) {
                        return '<div style="display:flex;gap:6px;align-items:center;border:1px solid var(--linha);border-radius:10px;padding:4px 4px 4px 10px;margin-bottom:6px">' +
                            '<span class="peq" style="flex:1;min-width:0"><b>' + (k + 1) + '.</b> ' + esc(m.titulo) + '</span>' +
                            '<button class="icone" data-subir="' + k + '"' + (k ? '' : ' disabled style="opacity:.3"') + '>↑</button>' +
                            '<button class="icone" data-descer="' + k + '"' + (k < ms.length - 1 ? '' : ' disabled style="opacity:.3"') + '>↓</button>' +
                            '<button class="icone" data-tirar="' + esc(m.id) + '">×</button></div>';
                    }).join('') : '') +
                    '<div class="botoes"><button class="botao principal" id="gSalvar">Salvar</button><button class="botao perigo" id="gDesfazer">Desfazer o grupo</button></div>' +
                    '<p class="fraco peq">Desfazer o grupo não apaga nenhuma lição: elas ficam avulsas.</p></details>' +
                    '<button class="botao largo" id="trazer">Trazer para cá lições que já estão prontas</button>' +
                    '<p class="fraco peq">O que você organiza aqui fica no celular. Se a mesma aula chegar de novo do Claude, vale a organização de lá.</p>';
                var det = raiz.querySelector('details');
                det.ontoggle = function () { telaGrupo.aberto = det.open ? gid : null; };
                ao(raiz, '[data-abrir]', function (n) { abrirAula(n.dataset.abrir); });
                ao(raiz, '[data-menu]', function (n, ev) { ev.stopPropagation(); ir(telaMenuLicao(n.dataset.menu)); });
                function mover(k, d) { var l = ms.slice(), x = l[k]; l.splice(k, 1); l.splice(k + d, 0, x); renumerar(l, t[0]); desenhar(false); }
                ao(raiz, '[data-subir]', function (n) { mover(+n.dataset.subir, -1); });
                ao(raiz, '[data-descer]', function (n) { mover(+n.dataset.descer, 1); });
                ao(raiz, '[data-tirar]', function (n) {
                    confirmar(n, '?', function () {
                        var m = ms.filter(function (x) { return x.id === n.dataset.tirar; })[0];
                        m.grupo = null; m.parte = ''; m.ordem = 0; gravarOrg(m);
                        var resto = membros(gid); if (resto.length) renumerar(resto, t[0]);
                        aviso('“' + m.titulo + '” agora está avulsa.'); desenhar(false);
                    });
                });
                raiz.querySelector('#trazer').onclick = function () { ir(telaOrganizar(gid)); };
                raiz.querySelector('#gSalvar').onclick = function () {
                    var novoTipo = raiz.querySelector('#gTipo').value;
                    var ng = { id: gid, titulo: raiz.querySelector('#gT').value.trim().slice(0, 120) || g.titulo, autor: raiz.querySelector('#gA').value.trim().slice(0, 120), tipoMaterial: novoTipo };
                    ms.forEach(function (m) { m.grupo = ng; });
                    renumerar(ms, novoTipo, novoTipo !== t[0]);
                    aviso('Salvo.'); desenhar(false);
                };
                var gd = raiz.querySelector('#gDesfazer');
                gd.onclick = function () {
                    confirmar(gd, 'Toque de novo para confirmar', function () {
                        ms.forEach(function (m) { m.grupo = null; m.parte = ''; m.ordem = 0; gravarOrg(m); });
                        voltar();
                    });
                };
            }
        };
    }

    function cartaoLicao(m) {
        var id = esc(m.id), estado = m.estado;
        var data = new Date(m.criada).toLocaleDateString('pt-BR');
        var corpo = '';
        if (estado === 'pronta') {
            var p = progresso(m.id), total = ler('total:' + m.id, 0);
            var sem = ler('semana:' + m.id, null) || semanaPorConta(total);
            var dias = sem.filter(function (g) { return g.length; });
            var feitos = dias.filter(function (g) { return g.every(function (i) { return p.lidos[i]; }); }).length;
            var pct = dias.length ? Math.round(100 * feitos / dias.length) : 0;
            corpo = '<div class="barra"><i style="width:' + pct + '%"></i></div>' +
                '<div class="estado fraco">' + (ler('simples:' + m.id, false) ? (p.lidos[0] ? 'Aula essencial · lida ✓' : 'Aula essencial · pronta para ler')
                    : total ? feitos + ' de ' + dias.length + ' etapas concluídas' : 'Aula pronta') + '</div>';
        }
        return '<div class="cartao licao' + (estado === 'pronta' ? ' toque" data-abrir="' + id : '') + '">' +
            '<div style="display:flex;gap:8px;align-items:flex-start"><div style="flex:1">' +
            (grupoId(m) && rotuloParteApp(m) ? '<span class="rotulo">' + esc(rotuloParteApp(m)) + '</span>' : '') +
            '<h3 style="margin:0">' + esc(m.titulo) + '</h3>' +
            '<div class="fraco peq">' + esc(data) + ' · ' + esc(m.nome) + '</div></div>' +
            '<button class="icone" data-menu="' + id + '" aria-label="Opções">⋮</button></div>' +
            corpo + '</div>';
    }

    function telaMenuLicao(id) {
        var m = JSON.parse(N.listar()).filter(function (x) { return x.id === id; })[0];
        return {
            titulo: m ? m.titulo : 'Lição',
            desenhar: function (raiz) {
                if (!m) { voltar(); return; }
                raiz.innerHTML =
                    '<div class="cartao"><span class="rotulo">Nome da lição</span>' +
                    '<input type="text" id="nome" value="' + esc(m.titulo) + '">' +
                    '<div class="botoes"><button class="botao" id="renomear">Salvar nome</button></div></div>' +
                    (m.estado === 'pronta' ? '<div class="cartao"><span class="rotulo">Tipo e grupo</span><p class="peq" style="margin:0 0 8px">' + tipoDe(m.tipoMaterial)[1] + ' ' + esc(tipoDe(m.tipoMaterial)[2]) +
                        (grupoId(m) ? ' · ' + esc(rotuloParteApp(m) || 'nº ' + (m.ordem || '?')) + ' de “' + esc(m.grupo.titulo) + '”' : ' · avulsa') + '</p>' +
                        '<button class="botao" id="organizar">Mudar tipo ou grupo</button></div>' : '') +

                    '<hr><button class="botao perigo largo" id="apagar">Apagar esta lição</button>';
                raiz.querySelector('#renomear').onclick = function () {
                    N.renomear(id, raiz.querySelector('#nome').value);
                    aviso('Nome salvo.'); voltar();
                };
                var og = raiz.querySelector('#organizar');
                if (og) og.onclick = function () { ir(telaTipoMaterial([id])); };
                var $ap = raiz.querySelector('#apagar');
                $ap.onclick = function () { confirmar($ap, 'Toque de novo para apagar de vez', function () {
                    N.apagar(id);
                    Object.keys(localStorage).forEach(function (k) {
                        if (k.indexOf(':' + id) > 0 || k.indexOf('conv:' + id + ':') === 0) localStorage.removeItem(k);
                    });
                    voltar();
                }); };
            }
        };
    }

    window.__aviso = function (r) { aviso(r.texto); };

    /* =========================================================
       A aula
       ========================================================= */

    function abrirAula(id) {
        var bruto = N.ler(id);
        if (!bruto) { aviso('A aula não foi encontrada.'); return; }
        var dados;
        try { dados = JSON.parse(bruto); } catch (e) { aviso('A aula está corrompida. Prepare de novo.'); return; }
        gravar('total:' + id, (dados.modulos || []).length);
        var aula = { id: id, d: dados, semana: semanaDe(lista(dados.modulos)) };
        gravar('semana:' + id, aula.semana);
        gravar('simples:' + id, dados.tipo === 'simples');
        var abas = [
            { id: 'aula', nome: 'Aula' }, { id: 'escrever', nome: '✍️ Escrever' }, { id: 'leitura', nome: 'Oficina de leitura' },
            { id: 'autores', nome: 'Autores e obras' }, { id: 'conceitos', nome: 'Vocabulário' },
            { id: 'debates', nome: 'Questões em aberto' }, { id: 'exercicios', nome: 'Testes' },
            { id: 'professor', nome: 'Professor' }, { id: 'revisao', nome: 'Revisão' }
        ];
        if (!(dados.oficina_leitura || []).length) abas = abas.filter(function (a) { return a.id !== 'leitura'; });
        if ((dados.linha_do_tempo || []).length) abas.splice(abas.length - 4, 0, { id: 'tempo', nome: 'Cronologia' });
        // a aula essencial: uma aula só, termos, quem é quem, teste e o exercício
        if (dados.tipo === 'simples') abas = [
            { id: 'aula', nome: 'Aula' }, { id: 'escrever', nome: '✍️ Escrever' }, { id: 'conceitos', nome: 'Termos do ofício' }, { id: 'autores', nome: 'Quem é quem' },
            { id: 'teste', nome: 'Teste rápido' }, { id: 'professor', nome: 'Professor' }
        ];
        // uma análise de texto (fora das disciplinas): a mesma aula só, com personagens e lugares
        if (dados.analise) abas = [
            { id: 'aula', nome: 'Análise' }, { id: 'autores', nome: 'Personagens e lugares' }, { id: 'conceitos', nome: 'Ferramentas do curso' },
            { id: 'escrever', nome: '✍️ Escrever' }, { id: 'teste', nome: 'Teste rápido' }, { id: 'professor', nome: 'Professor' }
        ];
        // a parte própria do objetivo escolhido no Claude (para ensinar, para o debate…)
        if (dados.aplicacao && lista(dados.aplicacao.secoes).length) {
            var abaApl = { id: 'apl', nome: dados.aplicacao.titulo || 'Aplicação' };
            if (/bancada|ensinar|disciplina/i.test(abaApl.nome)) abas.splice(2, 0, abaApl); else abas.splice(abas.length - 1, 0, abaApl);
        }
        ir({
            titulo: dados.titulo,
            abas: abas,
            aba: ler('aba:' + id, 'aula'),
            desenhar: function (raiz) {
                gravar('aba:' + id, this.aba);
                ({
                    apl: abaAplicacao, teste: abaTeste, aula: abaAula, autores: abaAutores, conceitos: abaConceitos, tempo: abaTempo,
                    debates: abaDebates, exercicios: abaExercicios, professor: abaProfessor, revisao: abaRevisao,
                    escrever: abaEscrever, leitura: abaLeituraAula
                }[this.aba] || abaAula)(raiz, aula);
            }
        });
    }

    function lista(a) { return Array.isArray(a) ? a : []; }

    /* ---------- aba Aula ---------- */

    /* As etapas de estudo: a aula é dividida em até cinco etapas, feitas em sequência,
       no ritmo do aluno (sem dias da semana). O campo "dia" guardado nos módulos
       continua valendo: é o número da etapa (1 a 5); nas aulas antigas sem ele,
       os módulos são repartidos em ordem. */
    var DIAS = ['Etapa 1', 'Etapa 2', 'Etapa 3', 'Etapa 4', 'Etapa 5'];
    /* A próxima etapa a estudar: a primeira ainda não concluída; -1 se todas estão feitas. */
    function hojeDia(aula, p) { for (var k = 0; k < 5; k++) if (aula.semana[k].length && !diaFeito(aula, k, p)) return k; return -1; }
    function semanaPorConta(n) {
        var g = [[], [], [], [], []];
        for (var i = 0; i < n; i++) g[n <= 5 ? i : Math.floor(i * 5 / n)].push(i);
        return g;
    }
    function semanaDe(mods) {
        var comDia = mods.length && mods.every(function (m) { return m.dia >= 1 && m.dia <= 5; });
        if (!comDia) return semanaPorConta(mods.length);
        var g = [[], [], [], [], []];
        mods.forEach(function (m, i) { g[m.dia - 1].push(i); });
        // sem buracos: as etapas com módulos vêm primeiro, numeradas em sequência
        var cheios = g.filter(function (x) { return x.length; });
        while (cheios.length < 5) cheios.push([]);
        return cheios;
    }
    function diaDoModulo(aula, i) {
        for (var k = 0; k < 5; k++) if (aula.semana[k].indexOf(i) >= 0) return k;
        return 0;
    }
    function diaFeito(aula, k, p) { var g = aula.semana[k]; return g.length > 0 && g.every(function (i) { return p.lidos[i]; }); }

    /* ---------- aula essencial ---------- */

    function abaAplicacao(raiz, aula) {
        var a = aula.d.aplicacao || {};
        raiz.innerHTML = '<h2>' + esc(a.titulo || 'Aplicação') + '</h2><p class="fraco">Preparado para o objetivo que você escolheu ao criar a aula.</p>' +
            lista(a.secoes).map(function (x) { return '<div class="cartao texto"><span class="rotulo">' + esc(x.titulo) + '</span>' + md(x.conteudo) + '</div>'; }).join('');
    }

    function abaTeste(raiz, aula) {
        var n = lista(aula.d.quiz).length, q = progresso(aula.id).quiz;
        raiz.innerHTML = '<h2>Teste rápido</h2><p class="fraco">' + n + ' perguntas para conferir se você entendeu a aula.' +
            (q.melhor !== undefined ? ' Seu melhor resultado: ' + q.melhor + ' de ' + n + '.' : '') + '</p>' +
            '<button class="botao principal largo" id="comecar">Começar o teste</button>';
        raiz.querySelector('#comecar').onclick = function () { ir(telaQuiz(aula, 'quiz')); };
    }

    function abaAulaSimples(raiz, aula) {
        var d = aula.d, m = lista(d.modulos)[0] || {}, p = progresso(aula.id);
        var html = '<span class="rotulo">' + (d.analise ? 'Análise · ' + (d.meu ? 'um livro meu' : 'outro autor') : 'Aula essencial · bem explicada') + '</span><h2>' + esc(d.titulo) + '</h2>' +
            (lista(d.banca).length ? '<details class="cartao texto"><summary>A banca de especialistas (' + d.banca.length + ')</summary>' +
                d.banca.map(function (e) { return '<p><b>' + esc(e.papel) + '</b><br><span class="peq">' + esc(e.perfil || '') + '</span>' + (e.o_que_traz ? '<br><span class="fraco peq">' + esc(e.o_que_traz) + '</span>' : '') + '</p>'; }).join('') + '</details>' : '') +
            (m.em_uma_frase ? '<p class="frase">' + esc(m.em_uma_frase) + '</p>' : '') +
            '<div class="cartao texto"><span class="rotulo ouro">Do que se trata</span>' + md(d.visao_geral) + '</div>' +
            '<div class="texto">' + md(m.explicacao) + '</div>';
        if (lista(d.a_trabalhar).length) html += '<div class="cartao texto"><span class="rotulo ouro">' + (d.meu ? 'O que fortalecer' : 'O que aprender e imitar') + '</span><ol>' +
            lista(d.a_trabalhar).map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ol></div>';
        if (lista(d.argumentos_prontos).length) html += '<div class="cartao texto"><span class="rotulo">' + (d.analise ? 'Pontos fortes' : 'Para levar para a bancada') + '</span><ul>' +
            lista(d.argumentos_prontos).map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul></div>';
        if (m.checagem && m.checagem.pergunta) html += '<div class="cartao texto"><span class="rotulo">Para pensar</span><p><b>' + esc(m.checagem.pergunta) + '</b></p>' +
            '<button class="botao" id="ver">Ver um jeito de responder</button><div id="resp" hidden style="margin-top:10px">' + md(m.checagem.resposta) + '</div></div>';
        if (m.exercicio) html += htmlExercicio(m.exercicio, 'Exercício de escrita') + '<button class="botao largo" id="escreverEx">✍️ Escrever o exercício</button><p></p>';
        html += '<div class="botoes"><button class="botao" id="perguntar">💬 Perguntar ao professor</button>' +
            '<button class="botao principal" id="lido">' + (p.lidos[0] ? '✓ Aula lida' : 'Terminei a aula') + '</button></div>';
        raiz.innerHTML = html;
        var ver = raiz.querySelector('#ver');
        if (ver) ver.onclick = function () { raiz.querySelector('#resp').hidden = false; ver.hidden = true; };
        raiz.querySelector('#lido').onclick = function () {
            var q = progresso(aula.id);
            if (q.lidos[0]) delete q.lidos[0]; else { q.lidos[0] = true; aviso('Muito bem! Agora faça o teste rápido.', 4000); }
            salvarProgresso(aula.id, q); desenhar(false);
        };
        raiz.querySelector('#perguntar').onclick = function () {
            ir(telaConversa(aula, { chave: 'tutor', modo: 'tutor', titulo: 'Professor', recomecar: true,
                dica: 'Pergunte qualquer coisa: não existe pergunta boba.',
                contexto: '' }));
        };
        var ee = raiz.querySelector('#escreverEx');
        if (ee) ee.onclick = function () { ir(telaExercicio(aula, 'mod0', m.exercicio, 'Aula essencial · ' + d.titulo)); };
    }

    function abaAula(raiz, aula) {
        if (aula.d.tipo === 'simples') return abaAulaSimples(raiz, aula);
        var d = aula.d, p = progresso(aula.id);
        var mods = lista(d.modulos), sem = aula.semana;
        var dias = [0, 1, 2, 3, 4].filter(function (k) { return sem[k].length; });
        var feitos = dias.filter(function (k) { return diaFeito(aula, k, p); }).length;
        var html = '<h2>' + esc(d.titulo) + '</h2>' +
            (d.subtitulo ? '<p class="fraco">' + esc(d.subtitulo) + '</p>' : '') +
            '<div class="barra"><i style="width:' + (dias.length ? 100 * feitos / dias.length : 0) + '%"></i></div>' +
            '<p class="fraco peq">' + feitos + ' de ' + dias.length + ' etapas concluídas</p>' +
            '<div class="cartao texto"><span class="rotulo">Visão geral</span>' + md(d.visao_geral) + '</div>';
        if (lista(d.roteiro).length) {
            html += '<div class="cartao texto"><span class="rotulo ouro">Roteiro</span><ol>' +
                lista(d.roteiro).map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ol></div>';
        }
        var hoje = hojeDia(aula, p);
        if (hoje >= 0) html += '<button class="botao principal largo" data-dia="' + hoje + '">Continuar de onde parou: ' + DIAS[hoje] + '</button><p></p>';
        html += '<h3>As etapas da lição</h3>';
        dias.forEach(function (k) {
            var g = sem[k], lidosDia = g.filter(function (i) { return p.lidos[i]; }).length, feito = lidosDia === g.length;
            html += '<div class="cartao toque modulo-item' + (feito ? ' lido' : '') + '" data-dia="' + k + '">' +
                '<div class="num dia">' + (feito ? '✓' : (k + 1)) + '</div><div>' +
                '<span class="rotulo' + (k === hoje ? '' : ' ouro') + '">' + DIAS[k] + (k === hoje ? ' · continue aqui' : '') + '</span><br>' +
                '<b>' + g.length + (g.length === 1 ? ' módulo' : ' módulos') + '</b>' +
                '<span class="fraco peq"> · ' + lidosDia + ' estudado' + (lidosDia === 1 ? '' : 's') + '</span>' +
                '<ul class="peq lista-dia">' + g.map(function (i) { return '<li class="' + (p.lidos[i] ? 'feito' : '') + '">' + esc(mods[i].titulo) + '</li>'; }).join('') + '</ul>' +
                '</div></div>';
        });
        if (d.projeto) html += '<div class="cartao toque exercicio" id="projeto"><span class="rotulo ouro">Depois da última etapa</span><br><b>Projeto da lição: ' + esc(d.projeto.titulo || '') + '</b>' +
            '<p class="fraco peq" style="margin:4px 0 0">' + esc(d.projeto.tamanho || '') + '</p></div>';
        // prova final da lição (vem do Claude junto com a aula)
        if (d.prova && lista(d.prova.questoes).length) {
            var pv = p.prova;
            html += '<div class="cartao"><span class="rotulo ouro">Depois da última etapa</span><br><b>Prova final · ' + d.prova.questoes.length + ' questões</b>' +
                '<p class="fraco peq">' + (pv ? 'Última nota: ' + pv.nota + '/' + pv.de + '.' : 'Para fazer depois de concluir todas as etapas, e ver se entendeu tudo.') + '</p>' +
                '<button class="botao ' + (feitos >= dias.length && !pv ? 'principal ' : '') + 'largo" id="prova">' + (pv ? 'Fazer de novo' : 'Fazer a prova final') + '</button></div>';
        }
        raiz.innerHTML = html;
        ao(raiz, '[data-dia]', function (n) { ir(telaDia(aula, +n.dataset.dia)); });
        var bp = raiz.querySelector('#prova');
        if (bp) bp.onclick = function () { ir(telaProva(aula)); };
        var pj = raiz.querySelector('#projeto');
        if (pj) pj.onclick = function () { ir(telaExercicio(aula, 'projeto', d.projeto, 'Projeto da lição')); };
    }

    function telaProva(aula) {
        var qs = lista(aula.d.prova.questoes), mods = lista(aula.d.modulos), resp = {}, corrigida = false;
        return {
            titulo: 'Prova final',
            desenhar: function (raiz) {
                var acertos = qs.filter(function (q, i) { return resp[i] === q.correta; }).length;
                var html = corrigida ? '<div class="cartao centro"><h2 style="margin:0">' + acertos + '/' + qs.length + '</h2><p class="fraco" style="margin:4px 0 0">' +
                    (acertos >= 9 ? 'Excelente! Você entendeu a lição.' : acertos >= 7 ? 'Muito bem. Revise os pontos que errou.' : 'Volte aos módulos indicados e faça de novo.') + '</p></div>'
                    : '<p class="fraco">Responda todas e depois toque em <b>Corrigir</b>.</p>';
                qs.forEach(function (q, i) {
                    html += '<div class="cartao" data-q="' + i + '"><p><b>' + (i + 1) + '. ' + esc(q.pergunta) + '</b></p>' +
                        lista(q.alternativas).map(function (o, k) {
                            var c = 'alternativa' + (corrigida && k === q.correta ? ' certa' : corrigida && resp[i] === k ? ' errada' : !corrigida && resp[i] === k ? ' marcada' : '');
                            return '<button class="' + c + '" data-op="' + k + '">' + 'ABCDE'[k] + ') ' + esc(o) + '</button>';
                        }).join('');
                    if (corrigida) {
                        var mo = mods[(q.modulo || 0) - 1], certa = resp[i] === q.correta;
                        html += '<div class="texto"><span class="rotulo' + (certa ? '">Certo' : ' vermelho">Errado') + '</span>' + md(q.explicacao) +
                            (!certa && mo ? '<p class="fraco peq">Revise: ' + esc(mo.titulo) + '</p>' : '') + '</div>';
                    }
                    html += '</div>';
                });
                html += corrigida ? '<button class="botao largo" id="refazer">Fazer de novo</button>' : '<button class="botao principal largo" id="corrigir">Corrigir</button>';
                raiz.innerHTML = html;
                if (!corrigida) ao(raiz, '[data-op]', function (n) {
                    var i = +n.closest('[data-q]').dataset.q; resp[i] = +n.dataset.op;
                    n.parentElement.querySelectorAll('[data-op]').forEach(function (b) { b.classList.toggle('marcada', b === n); });
                });
                var c = raiz.querySelector('#corrigir');
                if (c) c.onclick = function () {
                    corrigida = true;
                    var q = progresso(aula.id), n = qs.filter(function (x, i) { return resp[i] === x.correta; }).length;
                    q.prova = { nota: n, de: qs.length, data: Date.now() }; salvarProgresso(aula.id, q);
                    desenhar(true);
                };
                var r = raiz.querySelector('#refazer');
                if (r) r.onclick = function () { resp = {}; corrigida = false; desenhar(true); };
            }
        };
    }

    /* Uma etapa: os módulos daquela etapa, cada um abre a sua aula. */
    function telaDia(aula, k) {
        var mods = lista(aula.d.modulos);
        return {
            titulo: DIAS[k],
            desenhar: function (raiz) {
                var p = progresso(aula.id), g = aula.semana[k];
                var dias = [0, 1, 2, 3, 4].filter(function (x) { return aula.semana[x].length; });
                var pos = dias.indexOf(k), ant = dias[pos - 1], prox = dias[pos + 1];
                var lidosDia = g.filter(function (i) { return p.lidos[i]; }).length;
                var html = '<span class="rotulo ouro">' + esc(aula.d.titulo || '') + '</span>' +
                    '<h2>' + DIAS[k] + ' de ' + dias.length + '</h2>' +
                    '<div class="barra"><i style="width:' + (g.length ? 100 * lidosDia / g.length : 0) + '%"></i></div>' +
                    '<p class="fraco peq">' + lidosDia + ' de ' + g.length + ' módulos estudados nesta etapa</p>' +
                    '<button class="botao largo" id="ouvirDia">🔊 Ouvir a etapa inteira</button><p></p>';
                g.forEach(function (i, j) {
                    var m = mods[i];
                    html += '<div class="cartao toque modulo-item' + (p.lidos[i] ? ' lido' : '') + '" data-mod="' + i + '">' +
                        '<div class="num">' + (p.lidos[i] ? '✓' : j + 1) + '</div><div>' +
                        '<b>' + esc(m.titulo) + '</b><div class="fraco peq">' + esc(m.em_uma_frase) + '</div>' +
                        (m.slides ? '<div class="marcas"><span class="marca">' + esc(m.slides) + '</span></div>' : '') +
                        '</div></div>';
                });
                html += '<div class="navega">' +
                    (ant !== undefined ? '<button class="botao" id="ant">‹ ' + DIAS[ant].split('-')[0] + '</button>' : '') +
                    (prox !== undefined ? '<button class="botao" id="prox">' + DIAS[prox].split('-')[0] + ' ›</button>' : '') + '</div>';
                raiz.innerHTML = html;
                ao(raiz, '[data-mod]', function (n) { ir(telaModulo(aula, +n.dataset.mod)); });
                raiz.querySelector('#ouvirDia').onclick = function () {
                    Leitor.lerTexto(DIAS[k], g.map(function (i, j) {
                        var m = lista(aula.d.modulos)[i];
                        return '## Módulo ' + (j + 1) + '. ' + m.titulo + '\n\n' + (m.em_uma_frase || '') + '\n\n' + (m.explicacao || '') +
                            (m.exemplo ? '\n\nExemplo.\n\n' + m.exemplo : '') + (m.por_que_importa ? '\n\nPor que importa.\n\n' + m.por_que_importa : '') +
                            (m.cuidado ? '\n\nCuidado.\n\n' + m.cuidado : '');
                    }).join('\n\n'));
                };
                var a = raiz.querySelector('#ant'), b = raiz.querySelector('#prox');
                if (a) a.onclick = function () { trocar(telaDia(aula, ant)); };
                if (b) b.onclick = function () { trocar(telaDia(aula, prox)); };
            }
        };
    }

    /* Palavras difíceis, quem é quem e teste rápido no fim de cada módulo (vêm do Claude). */
    function temExtras(m) { return !!(m && (lista(m.palavras).length || lista(m.quem_e_quem).length || lista(m.teste).length)); }

    function htmlExtras(m) {
        var h = '';
        if (lista(m.palavras).length) h += '<details class="cartao texto"><summary>Palavras difíceis (' + m.palavras.length + ')</summary><div class="pilha" style="margin-top:10px">' +
            m.palavras.map(function (w) {
                return '<div><b>' + esc(w.termo) + '</b><br>' + esc(w.explicacao) + (w.exemplo ? '<br><span class="fraco peq">Exemplo: ' + esc(w.exemplo) + '</span>' : '') + '</div>';
            }).join('') + '</div></details>';
        if (lista(m.quem_e_quem).length) h += '<details class="cartao texto"><summary>Quem é quem (' + m.quem_e_quem.length + ')</summary><div class="pilha" style="margin-top:10px">' +
            m.quem_e_quem.map(function (q) {
                return '<div><b>' + esc(q.nome) + '</b><br>' + esc(q.quem_foi) + (q.o_que_tem_a_ver ? '<br><span class="fraco peq">Neste módulo: ' + esc(q.o_que_tem_a_ver) + '</span>' : '') + '</div>';
            }).join('') + '</div></details>';
        if (lista(m.teste).length) h += '<details class="cartao texto"><summary>Teste rápido (' + m.teste.length + ' perguntas)</summary><div class="pilha" style="margin-top:10px">' +
            m.teste.map(function (q, qi) {
                return '<div data-q="' + qi + '"><p style="margin:0 0 6px"><b>' + (qi + 1) + '. ' + esc(q.pergunta) + '</b></p><div class="pilha" style="gap:6px">' +
                    lista(q.alternativas).map(function (o, k) { return '<button class="alternativa" data-op="' + k + '">' + 'ABCDE'[k] + ') ' + esc(o) + '</button>'; }).join('') +
                    '</div><div class="explica" hidden style="margin-top:6px"></div></div>';
            }).join('') + '<p class="fraco peq" id="placarModulo" style="margin:0"></p></div></details>';
        return h;
    }

    /* Liga os botões do teste rápido do módulo. */
    function ligarTeste(raiz, m) {
        var acertos = 0, feitas = 0;
        raiz.querySelectorAll('[data-q]').forEach(function (bloco) {
            var q = m.teste[+bloco.dataset.q], respondida = false;
            bloco.querySelectorAll('[data-op]').forEach(function (b) {
                b.onclick = function () {
                    if (respondida) return;
                    respondida = true; feitas++;
                    var k = +b.dataset.op;
                    bloco.querySelectorAll('[data-op]').forEach(function (x) { if (+x.dataset.op === q.correta) x.classList.add('certa'); });
                    if (k === q.correta) acertos++; else b.classList.add('errada');
                    var e = bloco.querySelector('.explica');
                    e.innerHTML = '<span class="rotulo' + (k === q.correta ? '">Certo' : ' erro">Errado') + '</span>' + md(q.explicacao);
                    e.hidden = false;
                    var pl = raiz.querySelector('#placarModulo');
                    if (pl) pl.textContent = acertos + ' de ' + feitas + ' certas' + (feitas === m.teste.length ? ' · teste terminado' : '');
                };
            });
        });
    }

    function telaModulo(aula, i) {
        var mods = lista(aula.d.modulos), k = diaDoModulo(aula, i), g = aula.semana[k], j = g.indexOf(i);
        return {
            titulo: DIAS[k] + ' · módulo ' + (j + 1) + ' de ' + g.length,
            desenhar: function (raiz) {
                var m = mods[i], p = progresso(aula.id);
                var html = '<span class="rotulo">' + DIAS[k] + ' · módulo ' + (j + 1) + ' de ' + g.length + (m.slides ? ' · ' + esc(m.slides) : '') + '</span>' +
                    '<h2>' + esc(m.titulo) + '</h2>' +
                    '<p class="frase">' + esc(m.em_uma_frase) + '</p>' +
                    '<div class="texto">' + md(m.explicacao) + '</div>' +
                    '<div class="cartao texto"><span class="rotulo ouro">Exemplo</span>' + md(m.exemplo) + '</div>' +
                    '<div class="cartao texto"><span class="rotulo">Por que importa</span>' + md(m.por_que_importa) + '</div>' +
                    (m.cuidado ? '<div class="cartao texto"><span class="rotulo vermelho">Cuidado</span>' + md(m.cuidado) + '</div>' : '');
                if (m.checagem && m.checagem.pergunta) {
                    html += '<div class="cartao texto"><span class="rotulo">Você entendeu?</span>' +
                        '<p><b>' + esc(m.checagem.pergunta) + '</b></p>' +
                        '<p class="fraco peq">Pense na sua resposta antes de ver a do professor.</p>' +
                        '<button class="botao" id="ver">Ver a resposta</button>' +
                        '<div class="resposta" id="resp" hidden>' + md(m.checagem.resposta) + '</div></div>';
                }
                if (m.exercicio) html += '<div class="cartao exercicio"><span class="rotulo">Exercício de escrita</span><br><b>' + esc(m.exercicio.titulo || 'Exercício') + '</b>' +
                    '<p class="fraco peq" style="margin:4px 0 8px">' + esc(m.exercicio.tamanho || '') + '</p>' + situacaoExercicio(aula.id, 'mod' + i) +
                    '<button class="botao largo" id="escreverEx" style="margin-top:8px">✍️ Ver o exercício e escrever</button></div>';
                if (temExtras(m)) html += htmlExtras(m);
                var ultimo = j === g.length - 1;
                html += '<div class="botoes">' +
                    '<button class="botao" id="perguntar">💬 Perguntar ao professor</button>' +
                    '<button class="botao principal" id="lido">' + (p.lidos[i] ? '✓ Estudado' : 'Marcar como estudado') + '</button></div>' +
                    '<div class="navega">' +
                    (j > 0 ? '<button class="botao" id="ant">‹ Módulo anterior</button>' : '') +
                    (!ultimo ? '<button class="botao" id="prox">Próximo módulo ›</button>' : '<button class="botao" id="fimDia">Voltar à etapa</button>') + '</div>';
                raiz.innerHTML = html;
                var ver = raiz.querySelector('#ver');
                if (ver) ver.onclick = function () { raiz.querySelector('#resp').hidden = false; ver.hidden = true; };
                if (temExtras(m)) ligarTeste(raiz, m);
                raiz.querySelector('#lido').onclick = function () {
                    var q = progresso(aula.id);
                    if (q.lidos[i]) delete q.lidos[i]; else q.lidos[i] = true;
                    salvarProgresso(aula.id, q);
                    if (q.lidos[i] && diaFeito(aula, k, q)) {
                        var resta = [k + 1, k + 2, k + 3, k + 4].filter(function (x) { return x < 5 && aula.semana[x].length; })[0];
                        aviso(resta !== undefined ? DIAS[k] + ' concluída. Próxima: ' + DIAS[resta].toLowerCase() + '.' : 'Lição concluída! Revise com os exercícios.', 5000);
                        voltar();
                        return;
                    }
                    if (q.lidos[i] && !ultimo) { trocar(telaModulo(aula, g[j + 1])); return; }
                    desenhar(false);
                };
                raiz.querySelector('#perguntar').onclick = function () {
                    ir(telaConversa(aula, {
                        chave: 'mod' + i, modo: 'tutor', titulo: 'Dúvidas: ' + m.titulo,
                        contexto: 'O aluno está na ' + DIAS[k].toLowerCase() + ' de 5 da lição, no módulo "' + m.titulo + '" (' + (m.slides || '') + ').',
                        dica: 'Pergunte qualquer coisa sobre este módulo.'
                    }));
                };
                var ee = raiz.querySelector('#escreverEx');
                if (ee) ee.onclick = function () { ir(telaExercicio(aula, 'mod' + i, m.exercicio, DIAS[k] + ' · ' + m.titulo)); };
                var ant = raiz.querySelector('#ant'), prox = raiz.querySelector('#prox'), fim = raiz.querySelector('#fimDia');
                if (ant) ant.onclick = function () { trocar(telaModulo(aula, g[j - 1])); };
                if (prox) prox.onclick = function () { trocar(telaModulo(aula, g[j + 1])); };
                if (fim) fim.onclick = function () { voltar(); };
            }
        };
    }

    /* ---------- aba Autores ---------- */

    function abaAutores(raiz, aula) {
        var autores = lista(aula.d.autores);
        var html = '<h2>Autores e obras</h2><p class="fraco">Quem escreveu e pensou o que está nesta aula, e o que cada um ensina a quem escreve.</p>';
        autores.forEach(function (a, i) {
            html += '<div class="cartao toque" data-autor="' + i + '"><b style="font-size:17px">' + esc(a.nome) + '</b>' +
                '<div class="fraco peq">' + esc(a.datas) + ' · ' + esc(a.origem) + '</div>' +
                '<div class="marcas"><span class="marca' + (a.citado_no_pdf ? ' verde">citado no PDF' : '">complementar') + '</span></div></div>';
        });
        raiz.innerHTML = html;
        ao(raiz, '[data-autor]', function (n) { ir(telaAutor(aula, +n.dataset.autor)); });
    }

    function telaAutor(aula, i) {
        var a = lista(aula.d.autores)[i];
        return {
            titulo: a.nome,
            desenhar: function (raiz) {
                raiz.innerHTML =
                    '<h2>' + esc(a.nome) + '</h2><p class="fraco">' + esc(a.datas) + ' · ' + esc(a.origem) + '</p>' +
                    (a.frase ? '<p class="frase">' + esc(a.frase) + '</p>' : '') +
                    '<div class="cartao texto"><span class="rotulo">Quem foi</span>' + md(a.quem_foi) + '</div>' +
                    '<div class="cartao texto"><span class="rotulo">Ideias centrais</span><ul>' +
                    lista(a.ideias_centrais).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' +
                    '<div class="cartao texto"><span class="rotulo ouro">Como se liga à aula</span>' + md(a.relacao_com_a_licao) + '</div>' +
                    '<div class="cartao texto"><span class="rotulo">Diálogos e críticas</span>' + md(a.dialogos) + '</div>' +
                    '<div class="cartao texto"><span class="rotulo">Obras principais</span><ul>' +
                    lista(a.obras).map(function (o) {
                        return '<li><b>' + esc(o.titulo) + '</b> (' + esc(o.ano) + ') — ' + esc(o.sobre) + '</li>';
                    }).join('') + '</ul></div>' +
                    '<button class="botao largo" id="perguntar">💬 Perguntar ao professor sobre ' + esc(a.nome) + '</button>';
                raiz.querySelector('#perguntar').onclick = function () {
                    ir(telaConversa(aula, {
                        chave: 'autor' + i, modo: 'tutor', titulo: a.nome,
                        contexto: 'O aluno está estudando o autor ' + a.nome + '.',
                        dica: 'Pergunte sobre a vida, as ideias ou as obras de ' + a.nome + '.'
                    }));
                };
            }
        };
    }

    /* ---------- aba Conceitos ---------- */

    function abaConceitos(raiz, aula) {
        var cs = lista(aula.d.conceitos);
        raiz.innerHTML = '<h2>Conceitos</h2><input type="search" id="busca" placeholder="Procurar um termo…"><p></p><div id="lista"></div>';
        var $l = raiz.querySelector('#lista');
        function pintar(f) {
            f = (f || '').toLowerCase();
            $l.innerHTML = cs.filter(function (c) {
                return !f || (c.termo + ' ' + c.definicao).toLowerCase().indexOf(f) >= 0;
            }).map(function (c) {
                return '<div class="cartao"><b style="font-size:17px">' + esc(c.termo) + '</b>' +
                    '<p style="margin:6px 0">' + esc(c.definicao) + '</p>' +
                    (c.exemplo ? '<p class="peq"><span class="rotulo ouro">Exemplo</span><br>' + esc(c.exemplo) + '</p>' : '') +
                    (c.nao_confundir ? '<p class="peq"><span class="rotulo vermelho">Não confunda</span><br>' + esc(c.nao_confundir) + '</p>' : '') +
                    '</div>';
            }).join('') || '<p class="vazio">Nada encontrado.</p>';
        }
        raiz.querySelector('#busca').oninput = function () { pintar(this.value); };
        pintar('');
    }

    /* ---------- aba Cronologia ---------- */

    function abaTempo(raiz, aula) {
        raiz.innerHTML = '<h2>Cronologia</h2>' + lista(aula.d.linha_do_tempo).map(function (t) {
            return '<div class="cartao"><span class="rotulo ouro">' + esc(t.data) + '</span>' +
                '<p style="margin:2px 0 6px"><b>' + esc(t.evento) + '</b></p>' +
                '<p class="fraco peq" style="margin:0">' + esc(t.importancia) + '</p></div>';
        }).join('');
    }

    /* ---------- aba Debates ---------- */

    function abaDebates(raiz, aula) {
        var ds = lista(aula.d.debates);
        var html = '<h2>Debates</h2><p class="fraco">As grandes controvérsias do tema. Estude as posições e depois treine: ' +
            'o professor defende o lado contrário ao seu.</p>';
        ds.forEach(function (d, i) {
            html += '<div class="cartao toque" data-deb="' + i + '"><span class="rotulo">Debate ' + (i + 1) + '</span>' +
                '<p style="margin:0"><b>' + esc(d.questao) + '</b></p>' +
                (ler('conv:' + aula.id + ':deb' + i, []).length ? '<div class="marcas"><span class="marca verde">já treinado</span></div>' : '') +
                '</div>';
        });
        raiz.innerHTML = html;
        ao(raiz, '[data-deb]', function (n) { ir(telaDebate(aula, +n.dataset.deb)); });
    }

    function telaDebate(aula, i) {
        var d = lista(aula.d.debates)[i];
        return {
            titulo: 'Questão ' + (i + 1),
            desenhar: function (raiz) {
                var html = '<h2>' + esc(d.questao) + '</h2><div class="texto">' + md(d.contexto) + '</div>';
                lista(d.posicoes).forEach(function (p, j) {
                    html += '<div class="cartao texto"><span class="rotulo">' + esc(p.nome) + '</span>' +
                        '<p class="fraco peq">Quem defende: ' + esc(p.quem_defende) + '</p><ul>' +
                        lista(p.argumentos).map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul>' +
                        '<p class="peq"><span class="rotulo vermelho">Ponto fraco</span><br>' + esc(p.ponto_fraco) + '</p>' +
                        '</div>';
                });
                html += '<div class="cartao texto"><span class="rotulo ouro">Como pensar a questão</span>' + md(d.como_debater) + '</div>' +
                    '<p class="fraco peq">Para defender uma posição com o professor, abra esta aula na Oficina do Escritor, no Claude.</p>';

                raiz.innerHTML = html;
                ao(raiz, '[data-lado]', function (n) {
                    var p = d.posicoes[+n.dataset.lado];
                    gravar('conv:' + aula.id + ':deb' + i, []);
                    ir(telaConversa(aula, debateCfg(d, i, p)));
                });
                var c = raiz.querySelector('#continuar');
                if (c) c.onclick = function () {
                    ir(telaConversa(aula, debateCfg(d, i, ler('lado:' + aula.id + ':' + i, d.posicoes[0]))));
                };
            }
        };
        function debateCfg(d, i, p) {
            gravar('lado:' + aula.id + ':' + i, p);
            return {
                chave: 'deb' + i, modo: 'debate', titulo: 'Debate: você defende "' + p.nome + '"',
                contexto: 'Questão do debate: ' + d.questao + '\nO aluno defende a posição: "' + p.nome + '" (' + p.quem_defende + ').\n' +
                    'As outras posições: ' + lista(d.posicoes).filter(function (x) { return x !== p; })
                        .map(function (x) { return x.nome; }).join('; ') + '.',
                abertura: 'Eu defendo a posição "' + p.nome + '". Pode começar me atacando com o seu melhor argumento.',
                dica: 'Responda aos argumentos do professor. Quando quiser, encerre e peça a avaliação.',
                avaliar: true
            };
        }
    }

    /* ---------- aba Exercícios ---------- */

    function abaExercicios(raiz, aula) {
        var d = aula.d, p = progresso(aula.id);
        var nFlash = lista(d.flashcards).length, sabidos = Object.keys(p.flash).length;
        var html = '<h2>Testes</h2><p class="fraco">Para fixar o que a aula ensinou. Os exercícios de escrita ficam na aba ✍️ Escrever.</p>' +
            item('quiz', '✅ Múltipla escolha', lista(d.quiz).length + ' questões' +
                (p.quiz.melhor !== undefined ? ' · melhor resultado: ' + p.quiz.melhor + '/' + lista(d.quiz).length : '')) +
            item('vf', '⚖️ Verdadeiro ou falso', lista(d.verdadeiro_falso).length + ' afirmações' +
                (p.vf.melhor !== undefined ? ' · melhor: ' + p.vf.melhor + '/' + lista(d.verdadeiro_falso).length : '')) +
            item('flash', '🃏 Flashcards', nFlash + ' cartões · ' + sabidos + ' já sabidos') +
            item('sabatina', '🎓 Sabatina oral', 'No Claude: o professor pergunta, você responde, ele corrige') +
            '<h3>Questões dissertativas</h3><p class="fraco peq">Escreva sua resposta e o professor corrige, dá nota e mostra a resposta modelo.</p>';
        lista(d.dissertativas).forEach(function (q, i) {
            html += '<div class="cartao toque" data-dis="' + i + '"><span class="rotulo">' + esc(q.nivel) + '</span>' +
                '<p style="margin:0">' + esc(q.enunciado) + '</p>' +
                (p.corrigidas[i] ? '<div class="marcas"><span class="marca verde">corrigida</span></div>' : '') + '</div>';
        });
        raiz.innerHTML = html;
        ao(raiz, '[data-ex]', function (n) {
            var t = n.dataset.ex;
            if (t === 'quiz') ir(telaQuiz(aula, 'quiz'));
            else if (t === 'vf') ir(telaQuiz(aula, 'vf'));
            else if (t === 'flash') ir(telaFlash(aula));
            else ir(telaConversa(aula, {
                chave: 'sabatina', modo: 'sabatina', titulo: 'Sabatina oral',
                abertura: 'Pode começar a sabatina sobre a lição inteira.',
                dica: 'Responda como numa prova oral. Para terminar, peça o balanço final.',
                recomecar: true
            }));
        });
        ao(raiz, '[data-dis]', function (n) { ir(telaDissertativa(aula, +n.dataset.dis)); });
        function item(id, nome, sub) {
            return '<div class="cartao toque" data-ex="' + id + '"><b>' + nome + '</b><div class="fraco peq">' + sub + '</div></div>';
        }
    }

    /* Múltipla escolha e verdadeiro/falso: uma questão por vez. */
    function telaQuiz(aula, tipo, soEstas) {
        var todas = lista(tipo === 'quiz' ? aula.d.quiz : aula.d.verdadeiro_falso);
        var ordem = soEstas || todas.map(function (_, i) { return i; });
        var pos = 0, acertos = 0, erros = [], respondida = false;
        return {
            titulo: tipo === 'quiz' ? 'Múltipla escolha' : 'Verdadeiro ou falso',
            desenhar: function (raiz) {
                if (pos >= ordem.length) { fim(raiz); return; }
                var q = todas[ordem[pos]];
                var opcoes = tipo === 'quiz' ? lista(q.alternativas) : ['Verdadeiro', 'Falso'];
                var certa = tipo === 'quiz' ? q.correta : (q.verdadeira ? 0 : 1);
                raiz.innerHTML = '<div class="placar">Questão ' + (pos + 1) + ' de ' + ordem.length + ' · ' + acertos + ' acertos</div>' +
                    '<div class="barra"><i style="width:' + (100 * pos / ordem.length) + '%"></i></div>' +
                    '<h3>' + esc(tipo === 'quiz' ? q.pergunta : q.afirmacao) + '</h3>' +
                    opcoes.map(function (o, k) {
                        return '<button class="alternativa" data-op="' + k + '">' + (tipo === 'quiz' ? 'ABCD'[k] + ') ' : '') + esc(o) + '</button>';
                    }).join('') + '<div id="depois"></div>';
                respondida = false;
                ao(raiz, '[data-op]', function (n) {
                    if (respondida) return;
                    respondida = true;
                    var k = +n.dataset.op;
                    raiz.querySelectorAll('[data-op]').forEach(function (b) {
                        if (+b.dataset.op === certa) b.classList.add('certa');
                    });
                    if (k === certa) acertos++;
                    else { n.classList.add('errada'); erros.push(ordem[pos]); }
                    raiz.querySelector('#depois').innerHTML =
                        '<div class="cartao texto"><span class="rotulo' + (k === certa ? '">Certo!' : ' vermelho">Errado') + '</span>' +
                        md(q.explicacao) + '</div><button class="botao principal largo" id="seguir">Continuar</button>';
                    raiz.querySelector('#seguir').onclick = function () { pos++; desenhar(true); };
                    raiz.querySelector('#seguir').scrollIntoView({ behavior: 'smooth', block: 'end' });
                });
            }
        };
        function fim(raiz) {
            if (!soEstas) {
                var p = progresso(aula.id), reg = p[tipo];
                reg.ultimo = acertos;
                reg.melhor = Math.max(reg.melhor || 0, acertos);
                salvarProgresso(aula.id, p);
            }
            var pct = Math.round(100 * acertos / ordem.length);
            raiz.innerHTML = '<div class="vazio"><div class="grande">' + (pct >= 80 ? '🏆' : pct >= 60 ? '👍' : '📚') + '</div>' +
                '<h2>' + acertos + ' de ' + ordem.length + '</h2><p>' +
                (pct >= 80 ? 'Muito bem! Você domina este conteúdo.' : pct >= 60 ? 'Bom, mas revise os pontos que errou.' :
                    'Volte aos módulos e tente de novo. Errar aqui é o jeito de aprender.') + '</p></div>' +
                '<div class="botoes">' + (erros.length ? '<button class="botao principal" id="erros">Refazer as ' + erros.length + ' que errei</button>' : '') +
                '<button class="botao" id="tudo">Refazer tudo</button></div>';
            var e = raiz.querySelector('#erros');
            if (e) e.onclick = function () { trocar(telaQuiz(aula, tipo, erros.slice())); };
            raiz.querySelector('#tudo').onclick = function () { trocar(telaQuiz(aula, tipo)); };
        }
    }

    /* Flashcards: toca para virar; "sabia" tira do monte. */
    function telaFlash(aula) {
        var cards = lista(aula.d.flashcards);
        var p = progresso(aula.id);
        var monte = cards.map(function (_, i) { return i; }).filter(function (i) { return !p.flash[i]; });
        if (!monte.length) monte = cards.map(function (_, i) { return i; });
        monte.sort(function () { return Math.random() - 0.5; });
        var virado = false;
        return {
            titulo: 'Flashcards',
            desenhar: function (raiz) {
                var q = progresso(aula.id);
                if (!monte.length) {
                    raiz.innerHTML = '<div class="vazio"><div class="grande">🎉</div><h2>Monte terminado</h2>' +
                        '<p>' + Object.keys(q.flash).length + ' de ' + cards.length + ' cartões sabidos.</p></div>' +
                        '<div class="botoes"><button class="botao" id="zerar">Recomeçar com todos</button></div>';
                    raiz.querySelector('#zerar').onclick = function () {
                        var r = progresso(aula.id); r.flash = {}; salvarProgresso(aula.id, r); trocar(telaFlash(aula));
                    };
                    return;
                }
                var c = cards[monte[0]];
                raiz.innerHTML = '<div class="placar">Faltam ' + monte.length + ' · ' + Object.keys(q.flash).length + ' de ' + cards.length + ' sabidos</div>' +
                    '<div class="cartao flash" id="carta"><div><div class="lado">' + (virado ? 'resposta' : 'pergunta · toque para virar') + '</div>' +
                    '<p>' + esc(virado ? c.verso : c.frente) + '</p></div></div>' +
                    (virado ? '<div class="botoes"><button class="botao" id="nao">Não sabia</button>' +
                        '<button class="botao principal" id="sim">Sabia ✓</button></div>' : '');
                raiz.querySelector('#carta').onclick = function () { virado = !virado; desenhar(false); };
                if (virado) {
                    raiz.querySelector('#sim').onclick = function () {
                        var r = progresso(aula.id); r.flash[monte[0]] = true; salvarProgresso(aula.id, r);
                        monte.shift(); virado = false; desenhar(false);
                    };
                    raiz.querySelector('#nao').onclick = function () {
                        monte.push(monte.shift()); virado = false; desenhar(false);
                    };
                }
            }
        };
    }

    /* Dissertativa: escreve, o professor corrige na conversa. */
    function telaDissertativa(aula, i) {
        var q = lista(aula.d.dissertativas)[i];
        var chave = 'dis' + i;
        return {
            titulo: 'Questão ' + (i + 1),
            desenhar: function (raiz) {
                var temConversa = ler('conv:' + aula.id + ':' + chave, []).length > 0;
                raiz.innerHTML = '<span class="rotulo">' + esc(q.nivel) + '</span><h2>' + esc(q.enunciado) + '</h2>' +
                    '<textarea id="resp" placeholder="Escreva sua resposta com suas palavras…">' + esc(ler('rasc:' + aula.id + ':' + i, '')) + '</textarea>' +
                    '<div class="botoes"><button class="botao principal" id="enviar">Enviar para correção</button></div>' +
                    (temConversa ? '<button class="botao largo" id="ver" style="margin-top:8px">Ver a correção anterior</button>' : '') +
                    '<details class="cartao" style="margin-top:14px"><summary>Ver os pontos esperados (só depois de tentar)</summary><ul>' +
                    lista(q.pontos_esperados).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></details>';
                var $r = raiz.querySelector('#resp');
                $r.oninput = function () { gravar('rasc:' + aula.id + ':' + i, $r.value); };
                raiz.querySelector('#enviar').onclick = function () {
                    var t = $r.value.trim();
                    if (t.length < 20) { aviso('Escreva uma resposta um pouco mais longa.'); return; }
                    gravar('conv:' + aula.id + ':' + chave, []);
                    var p = progresso(aula.id); p.corrigidas[i] = true; salvarProgresso(aula.id, p);
                    ir(telaConversa(aula, cfg(t)));
                };
                var v = raiz.querySelector('#ver');
                if (v) v.onclick = function () { ir(telaConversa(aula, cfg(null))); };
            }
        };
        function cfg(abertura) {
            return {
                chave: chave, modo: 'corrigir', titulo: 'Correção da questão ' + (i + 1),
                contexto: 'Questão: ' + q.enunciado + '\nNível: ' + q.nivel + '\nPontos esperados:\n- ' + lista(q.pontos_esperados).join('\n- '),
                abertura: abertura,
                dica: 'Você pode reescrever a resposta e mandar de novo para nova correção.'
            };
        }
    }

    /* ---------- aba Professor ---------- */

    function abaProfessor(raiz, aula) {
        raiz.innerHTML = '<h2>Professor</h2><p class="fraco">A conversa com o professor acontece na Oficina do Escritor, no Claude (pelo seu plano). ' +
            'Anote aqui a sua pergunta e leve para lá.</p>' +
            '<button class="botao principal largo" id="conversar">💬 Abrir a conversa</button>' +
            '<h3>Sugestões</h3>' +
            ['Explique a aula inteira com exemplos de prosa, antes e depois.',
                'Quais são as três decisões técnicas mais importantes desta aula?',
                'Mostre como um mestre usa o que esta aula ensina.',
                'Como a cosmovisão reformada ilumina este tema, sem moralismo?',
                'Me dê um exercício extra de 15 minutos sobre esta aula.'
            ].map(function (s) { return '<div class="cartao toque" data-sug="' + esc(s) + '">' + esc(s) + '</div>'; }).join('');
        raiz.querySelector('#conversar').onclick = function () { ir(telaConversa(aula, tutorCfg())); };
        ao(raiz, '[data-sug]', function (n) {
            var c = tutorCfg(); c.abertura = n.dataset.sug; c.enviarAbertura = true;
            ir(telaConversa(aula, c));
        });
        function tutorCfg() {
            return { chave: 'tutor', modo: 'tutor', titulo: 'Professor', dica: 'Pergunte o que quiser sobre a aula.', recomecar: true };
        }
    }

    /* ---------- aba Revisão ---------- */

    function abaRevisao(raiz, aula) {
        var d = aula.d;
        raiz.innerHTML = '<h2>Revisão</h2>' +
            '<div class="cartao texto"><span class="rotulo">Síntese</span>' + md(d.sintese) + '</div>' +
            '<div class="cartao texto"><span class="rotulo ouro">Princípios para a bancada</span><ul>' +
            lista(d.argumentos_prontos).map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul></div>' +
            '<div class="cartao texto"><span class="rotulo">Para ir além</span><ul>' +
            lista(d.aprofundamento).map(function (l) {
                return '<li><b>' + esc(l.titulo) + '</b> — ' + esc(l.autor) + '<br><span class="fraco peq">' + esc(l.por_que) + '</span></li>';
            }).join('') + '</ul></div>' +
            '<button class="botao largo" id="dossie">📑 Ver o material da aula</button>';
        raiz.querySelector('#dossie').onclick = function () {
            ir({
                titulo: 'Material da aula',
                desenhar: function (r) {
                    r.innerHTML = '<div class="texto">' + md(N.dossie(aula.id)) + '</div>';
                }
            });
        };
    }

    /* =========================================================
       Conversa com o professor (dúvidas, debate, sabatina, correção)
       ========================================================= */

    var conversas = {};   // pedido -> {aoPedaco, aoFim, aoErro, aoAndamento}
    var proximoPedido = 1;

    /* Conversar com o professor é no Claude, pelo plano: aqui a pergunta fica
       anotada, e um toque copia o texto para colar lá. */
    function telaConversa(aula, cfg) {
        var chave = 'rasc:conv:' + aula.id + ':' + cfg.chave;
        return {
            titulo: cfg.titulo || 'Professor',
            desenhar: function (raiz) {
                var r = ler(chave, '') || (cfg.abertura && cfg.abertura.length < 400 ? cfg.abertura : '');
                raiz.innerHTML = '<h2>Converse com o professor no Claude</h2>' +
                    '<div class="cartao texto"><p>Tirar dúvidas, a sabatina, a correção das dissertativas, a leitura crítica dos seus textos e a conversa sobre eles ' +
                    'acontecem na <b>Oficina do Escritor dentro do Claude</b>, pelo seu plano. A mesma aula está lá, com essas mesmas abas.</p>' +
                    '<p>Aqui no app você estuda, faz os testes, escreve os rascunhos e ouve tudo em voz alta, mesmo sem internet.</p></div>' +
                    '<label class="rotulo" for="pergunta">A sua pergunta (para levar)</label><textarea id="pergunta" placeholder="Anote aqui…">' + esc(r) + '</textarea>' +
                    '<div class="botoes"><button class="botao" id="copiar">Copiar a pergunta</button>' +
                    '<a class="botao principal" href="' + NO_CLAUDE + '">Abrir no Claude ›</a></div>';
                var $p = raiz.querySelector('#pergunta');
                $p.oninput = function () { gravar(chave, $p.value); };
                raiz.querySelector('#copiar').onclick = function () { if ($p.value.trim()) N.copiar($p.value.trim()); };
            }
        };
    }

    /* ---------- as aulas que chegam do Claude, e as cópias ---------- */

    window.__pasta = function (r) {
        if (!r.ok) { aviso('A pasta não foi apontada.'); return; }
        aviso('Pasta apontada. Procurando aulas…');
        COP.importarDaPasta();
        if (pilha.length === 1) desenhar(false);
    };
    window.__importou = function (r) {
        if (r.erro) aviso(r.erro, 7000);
        else if (r.novas) aviso(r.novas === 1 ? 'Uma novidade chegou do Claude (aula, texto ou leitura).' : r.novas + ' novidades chegaram do Claude (aulas, textos e leituras).', 6000);
        else if (r.manual) aviso('Tudo isso já estava no app.');
        if (pilha.length === 1) desenhar(false);
        var b = document.getElementById('buscar');
        if (b && !r.novas && !r.erro) { b.disabled = false; b.textContent = 'Nada novo. Buscar de novo'; }
    };
    window.__copia = function (r) { aviso(r.texto, 6000); };

    /* =========================================================
       Ajustes: a chave da API e a atualização
       ========================================================= */

    var respostas = {};
    // o Atualizador responde por estas duas
    window.__resposta = function (pedido, r) {
        var f = respostas[pedido]; delete respostas[pedido];
        if (f) f(r);
    };
    window.__progresso = function (pedido, p) {
        var b = document.getElementById('atualizar');
        if (b) b.textContent = 'Baixando… ' + p + '%';
    };

    function telaAjustes(obrigatorio) {
        return {
            titulo: 'Ajustes',
            desenhar: function (raiz) {
                var ultima = COP ? COP.ultimaCopia() : 0;
                raiz.innerHTML =
                    '<h2>Cópias</h2>' +
                    '<div class="cartao texto"><p>As aulas e a sua pasta de textos ficam neste celular para sempre. Para não perder nem se desinstalar o app ' +
                    'ou trocar de celular, existem três cópias:</p><ul>' +
                    '<li><b>No Claude</b>: tudo continua guardado na sua conta, na Oficina do Escritor.</li>' +
                    '<li><b>Em Downloads</b>: o app regrava sozinho <code>escrita-copia-do-app.json</code> a cada novidade. Sobrevive a desinstalar o app.</li>' +
                    '<li><b>No Google Drive</b>: toque em <b>Enviar cópia</b> e escolha o Drive. Sobrevive a perder o celular.</li></ul>' +
                    '<p class="fraco peq">' + (ultima ? 'Última cópia em Downloads: ' + esc(new Date(ultima).toLocaleString('pt-BR')) : 'Ainda não há cópia em Downloads.') + '</p>' +
                    '<div class="botoes"><button class="botao" id="salvarCopia">Salvar cópia agora</button>' +
                    '<button class="botao principal" id="enviarCopia">Enviar cópia (Drive)</button></div>' +
                    '<p></p><button class="botao largo" id="importar">Trazer de um arquivo de cópia</button></div>' +
                    '<hr><h3>Versão</h3><p class="fraco" id="versao"></p>' +
                    '<button class="botao largo" id="atualizar">Procurar atualização</button>';
                if (COP) {
                    raiz.querySelector('#salvarCopia').onclick = function () { COP.salvarCopia(); };
                    raiz.querySelector('#enviarCopia').onclick = function () { COP.enviarCopia(); };
                    raiz.querySelector('#importar').onclick = function () { COP.importarArquivo(); };
                }
                var $v = raiz.querySelector('#versao');
                $v.textContent = ATU ? 'Instalada: ' + ATU.versaoInstalada() : '';
                raiz.querySelector('#atualizar').onclick = function () {
                    if (!ATU) return;
                    var b = this; b.disabled = true; b.textContent = 'Procurando…';
                    var p = proximoPedido++;
                    respostas[p] = function (r) {
                        b.disabled = false;
                        if (!r.codigo) { b.textContent = 'Procurar atualização'; aviso('Não deu para ver agora. Confira a internet.'); return; }
                        if (r.codigo <= r.instalada) { b.textContent = 'Você está na versão mais nova ✓'; return; }
                        b.textContent = 'Instalar a versão ' + r.nome;
                        $v.innerHTML = 'Novidade: ' + esc(r.novidades);
                        b.onclick = function () {
                            b.disabled = true;
                            var q = proximoPedido++;
                            respostas[q] = function (s) {
                                b.disabled = false;
                                if (s.permissao) { b.textContent = 'Autorize e toque de novo'; return; }
                                if (s.erro) { aviso(s.erro); b.textContent = 'Tentar de novo'; }
                            };
                            ATU.atualizar(q);
                        };
                    };
                    ATU.verificar(p);
                };
            }
        };
    }

    /* =========================================================
       Começo
       ========================================================= */

    pilha = [telaInicio()];
    desenhar(true);
    // toda abertura traz as aulas novas que o Claude deixou em Downloads
    if (COP && COP.pastaTem()) COP.importarDaPasta();

    // ao voltar ao app, a lista reflete o que terminou enquanto ele estava fora
    document.addEventListener('visibilitychange', function () {
        if (document.hidden) return;
        if (pilha.length === 1) desenhar(false);
        if (COP && COP.pastaTem()) COP.importarDaPasta();
    });
})();
