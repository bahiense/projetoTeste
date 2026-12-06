// Teste de ponta a ponta do Professor de Teologia, com o Claude simulado.
// Uso: node teologia-claude/testes/teste-fluxo.mjs <pasta com node_modules/pdfjs-dist> [pasta para capturas]
// Cobre: PDF (texto e imagem), queda no meio e "continuar", recarregar a página e
// escolher o arquivo de novo, material grande (fichamento), pesquisa na web
// simulada e sem conector, abas, exercícios, conversa com ferramenta, cópia
// baixada e o modo app Android (TeologiaNativo) importando a cópia.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const modulos = process.argv[2];
const capturas = process.argv[3] || '.';
if (!modulos) { console.error('informe a pasta com node_modules/pdfjs-dist'); process.exit(2); }
const pdfjs = path.join(modulos, 'node_modules/pdfjs-dist/build');
const pagina = fs.readFileSync(path.join(aqui, '..', 'professor.html'), 'utf8');
const simulado = fs.readFileSync(path.join(aqui, 'claude-simulado.js'), 'utf8');
// o mesmo esqueleto que o claude.ai põe em volta da página
const html = '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>' + pagina + '</body></html>';
// a página do app Android: o mesmo filtro e cabeçalho que teologia-android/app/build.gradle.kts aplica
const gradle = fs.readFileSync(path.join(aqui, '..', '..', 'teologia-android', 'app', 'build.gradle.kts'), 'utf8');
const cabecaApp = gradle.match(/val cabeca = """([\s\S]*?)"""/)[1];
const htmlApp = cabecaApp + pagina.split('\n').filter(l => !/^\s*<(script src=|link )/.test(l)).join('\n') + '\n</body></html>\n';

let falhas = 0;
function confere(cond, texto) { console.log((cond ? '  ok  ' : '  FALHOU  ') + texto); if (!cond) falhas++; }

const browser = await chromium.launch();

async function novaPagina(ctx, extra) {
    const p = await ctx.newPage();
    const erros = [];
    p.on('pageerror', e => erros.push(String(e)));
    p.on('console', m => { if (m.type() === 'error' && !/fonts|favicon|ERR_FAILED/.test(m.text())) erros.push(m.text()); });
    await p.route('**/*', async rota => {
        const u = rota.request().url();
        if (u.startsWith('https://teste.local/')) return rota.fulfill({ contentType: 'text/html', body: html });
        if (u.includes('cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/')) {
            const nome = u.split('/').pop();
            return rota.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(path.join(pdfjs, nome)) });
        }
        return rota.abort();
    });
    if (extra) await p.addInitScript(extra);
    await p.addInitScript(simulado);
    p.erros = erros;
    return p;
}

async function escolher(p, botao, arq) {
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click(botao)]);
    await fc.setFiles(arq);
}

async function esperarProntas(p, n) {
    try { await p.waitForFunction(n => document.querySelectorAll('[data-abrir]').length >= n, n, { timeout: 150000 }); }
    catch (e) { console.log('--- esperava ' + n + ' aula(s) pronta(s):\n' + (await p.innerText('body')).slice(0, 1500)); throw e; }
}

// "Novo estudo": o tipo de material, depois "avulsa" (sem grupo), e chega à tela das fontes
async function novoEstudo(p, tipo) {
    await p.click('#nova');
    await p.click('[data-mat="' + tipo + '"]');
    await p.check('input[name=grupo][value=avulsa]');
    await p.click('#seguir');
    await p.waitForSelector('#preparar');
}

async function semVazar(p, onde) {
    const w = await p.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    confere(w[0] <= w[1], 'nada vaza para o lado em ' + onde + ' (' + w[0] + ' de ' + w[1] + ' px)');
}

async function esperarTexto(p, texto, ms = 20000) {
    try { await p.waitForFunction(t => document.body.innerText.toLowerCase().includes(t.toLowerCase()), texto, { timeout: ms }); }
    catch (e) { console.log('--- esperava "' + texto + '"; a tela tem:\n' + (await p.innerText('body')).slice(0, 1500) + '\n--- erros: ' + (p.erros || []).join(' | ')); throw e; }
}

// ---------------------------------------------------------------- um PDF de teste
const ctxPdf = await browser.newContext();
const pp = await ctxPdf.newPage();
const longo = 'A justificação pela fé, segundo o apóstolo Paulo em Romanos 3.21-26, é o ato de Deus que declara justo o ímpio. '.repeat(8);
let corpo = '';
for (let i = 1; i <= 7; i++) corpo += `<section style="page-break-after:always;font:14px serif"><h1>Página ${i}</h1><p>${i <= 4 ? longo : 'Slide curto: δικαιοσύνη'}</p></section>`;
await pp.setContent('<html><body>' + corpo + '</body></html>');
const pdfArq = path.join(capturas, 'material-teste.pdf');
fs.writeFileSync(pdfArq, await pp.pdf({ format: 'A5' }));
await ctxPdf.close();

// ---------------------------------------------------------------- 1. PDF, queda no meio, continuar
console.log('1. PDF de aula, com pesquisa, caindo no módulo 2');
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
let p = await novaPagina(ctx, 'window.__falhar = [{quando: "Escreva agora o MÓDULO 2", code: "rate_limited"}];');
await p.goto('https://teste.local/');
await esperarTexto(p, 'Novo estudo');
await novoEstudo(p, 'curso');
await esperarTexto(p, 'Pesquisa pelo conector');
await escolher(p, '#escolher', pdfArq);
await esperarTexto(p, 'material-teste.pdf');
confere(await p.isChecked('#imagens'), 'aula em slides liga "ler como imagem"');
await p.click('#preparar');
await esperarTexto(p, 'limite de uso', 150000);
confere(true, 'a queda (cota) aparece com a mensagem certa');
let pedidos = await p.evaluate(() => window.__pedidos);
const leituras = pedidos.filter(x => x.imagens > 0);
confere(leituras.length === 3 && leituras.every(x => x.imagens <= 6), 'leu as 7 páginas em 3 pedidos com imagens (' + leituras.map(x => x.imagens).join(',') + ')');
confere((await p.evaluate(() => window.__buscas.length)) === 3, 'fez as 3 buscas na web pelo conector');
await p.screenshot({ path: path.join(capturas, 'shot-teologia-queda.png') });
const antes = pedidos.length;
await p.click('[data-continuar]');
await esperarProntas(p, 1);
pedidos = await p.evaluate(() => window.__pedidos);
const refeitos = pedidos.slice(antes).filter(x => /Transcreva|MÓDULO 1,|Planeje|buscas/.test(x.fim));
confere(refeitos.length === 0, 'continuar não repetiu leitura, plano, pesquisa nem o módulo 1');
confere(p.erros.length === 0, 'sem erros de JavaScript (inclusive objeto congelado): ' + p.erros.join(' | '));

// abrir e navegar
await p.click('[data-abrir]');
await p.waitForSelector('#aba-revisao');
const abas = await p.$$eval('#abas button', bs => bs.map(b => b.textContent));
confere(JSON.stringify(abas) === JSON.stringify(['Aula', 'Passagens', 'Teólogos', 'Conceitos', 'Cronologia', 'Debates', 'Exercícios', 'Apologética', 'Professor', 'Revisão']), 'abas: ' + abas.join(', '));
await semVazar(p, 'a aba Aula');
const dias = await p.$$eval('[data-dia] .rotulo', r => r.map(x => x.textContent));
confere(dias.length === 5 && /^Etapa 1/.test(dias[0]) && /^Etapa 5/.test(dias[4]), 'a aula mostra as 5 etapas: ' + dias.join(', '));
confere(await p.isVisible('text=Continuar de onde parou: Etapa 1'), 'botão "Continuar de onde parou" na primeira etapa não concluída');
await p.click('[data-dia="1"]');
await esperarTexto(p, 'Complemento do professor');
await semVazar(p, 'a etapa');
confere(await p.isVisible('text=Concluí esta etapa'), 'a etapa termina com "Concluí esta etapa"');
confere(await p.isVisible('text=Da pesquisa na web'), 'módulo mostra "do material", complemento e pesquisa separados');
await p.screenshot({ path: path.join(capturas, 'shot-teologia-modulo.png'), fullPage: true });
await p.click('#lido');
await p.click('#voltar');
await p.click('#aba-passagens');
await p.click('[data-pas="0"]');
await esperarTexto(p, 'Nas línguas originais');
await semVazar(p, 'a passagem');
confere(await p.isVisible('text=δικαιοσύνη'), 'passagem com o termo grego');
await p.screenshot({ path: path.join(capturas, 'shot-teologia-passagem.png'), fullPage: true });
await p.click('#voltar');
await p.click('#aba-exercicios');
await p.click('[data-ex="quiz"]');
await p.click('[data-op="1"]');
await esperarTexto(p, 'Certo');
await p.click('#seguir');
await p.click('[data-op="2"]');
await esperarTexto(p, 'Errado');
await p.click('#seguir');
await esperarTexto(p, '1/2');
confere(true, 'múltipla escolha conta acertos e erros');
await p.click('#voltar');
await p.click('[data-ex="flash"]');
await p.click('#carta');
await p.click('#sim');
confere(await p.isVisible('text=1 de 2 sabidos'), 'flashcards guardam o que já sei');
await p.click('#voltar');
await p.click('[data-dis="0"]');
await p.fill('#resp', 'A justificação forense é a declaração de Deus de que o pecador é justo em Cristo.');
await p.click('#enviar');
await esperarTexto(p, 'Resposta do professor');
confere(true, 'dissertativa vai para correção');
await p.click('#voltar'); await p.click('#voltar');
await p.click('#aba-debates');
await p.click('[data-deb="0"]');
await p.click('[data-lado="0"]');
await esperarTexto(p, 'Resposta do professor');
await p.fill('#msg', 'Romanos 4.5 diz que Deus justifica o ímpio.');
await p.click('#enviar');
await p.waitForSelector('#avaliar');
await p.click('#avaliar');
await esperarTexto(p, 'Nota 8');
confere(true, 'debate com avaliação no fim');
await p.click('#voltar'); await p.click('#voltar');
await p.click('#aba-professor');
await p.click('[data-sug="0"]');
await esperarTexto(p, 'Pesquisei e achei');
pedidos = await p.evaluate(() => window.__pedidos);
const conv = pedidos[pedidos.length - 1];
confere(conv.ferramentas === 1 && conv.cache === undefined, 'conversa com a ferramenta de pesquisa (sem "cache")');
await p.click('#voltar');
await p.click('#aba-revisao');
confere(await p.isVisible('text=Dossiê da pesquisa na web'), 'revisão mostra o dossiê');
await p.click('#voltar');
await p.click('[data-levar]');
await p.waitForFunction(() => window.__baixado);
const baixado = await p.evaluate(() => window.__baixado);
confere(/^teologia-aula-.*\.json$/.test(baixado.filename), 'arquivo baixado: ' + baixado.filename);
const pacote = JSON.parse(baixado.data);
confere(pacote.formato === 'professor-de-teologia' && pacote.aulas[0].partes.mod.length === 5 && pacote.aulas[0].partes.material.includes('Página 7'), 'pacote completo (5 aulas, material inteiro)');
confere(pacote.aulas[0].partes.prova && pacote.aulas[0].partes.prova.questoes.length === 10, 'a prova final (10 questões) vai junto na cópia');
confere(JSON.stringify(pacote.aulas[0].partes.a.modulos.map(m => m.dia)) === JSON.stringify(['Etapa 1', 'Etapa 2', 'Etapa 3', 'Etapa 4', 'Etapa 5']), 'plano com uma aula para cada etapa, da 1 à 5');
fs.writeFileSync(path.join(capturas, 'pacote-teste.json'), baixado.data);
confere(p.erros.length === 0, 'sem erros de JavaScript até aqui: ' + p.erros.join(' | '));
await p.close();

// ---------------------------------------------------------------- 2. queda na leitura, recarregar, escolher o arquivo de novo
console.log('2. queda durante a leitura e recarga da página');
// a falha vale só para a primeira carga (o init script roda de novo ao recarregar)
// e um módulo enorme (cerca de 300 KB), maior que o limite do banco: tem de ir em pedaços
p = await novaPagina(ctx, 'window.__moduloGrande = true; if (!sessionStorage.jaFalhou) { sessionStorage.jaFalhou = 1; window.__falhar = [{quando: "páginas 4 a", code: "rate_limited"}]; }');
await p.goto('https://teste.local/');
await esperarTexto(p, 'Novo estudo');
await novoEstudo(p, 'livro');
await escolher(p, '#escolher', pdfArq);

confere(!(await p.isChecked('#imagens')), 'livro desliga "ler como imagem"');
await p.click('input[name=objetivo][value=pregacao] + span');
await p.click('#preparar');
await esperarTexto(p, 'limite de uso', 150000);
pedidos = await p.evaluate(() => window.__pedidos);
confere(pedidos.filter(x => x.imagens).length === 1, 'páginas com texto lidas direto; só a janela com slides foi como imagem');
await p.reload();
await esperarTexto(p, 'Escolher "material-teste.pdf" e continuar');
confere(true, 'depois de recarregar, pede o arquivo para continuar');
await escolher(p, '[data-continuar]', pdfArq);
await esperarProntas(p, 2);
pedidos = await p.evaluate(() => window.__pedidos);
const lidas = pedidos.filter(x => x.imagens).map(x => x.paginas);
confere(JSON.stringify(lidas) === '["4 a 6","7 a 7"]', 'continuou a leitura da página 4 em diante: ' + lidas.join(' / '));
confere(p.erros.length === 0, 'sem erros de JavaScript: ' + p.erros.join(' | '));
await p.click('[data-abrir]');
await p.waitForSelector('#aba-revisao');
const abas2 = await p.$$eval('#abas button', bs => bs.map(b => b.textContent));
confere(abas2[1] === 'Pregação', 'objetivo pregação põe a aba Pregação em segundo: ' + abas2.join(', '));
const grandes = await p.evaluate(() => { const db = JSON.parse(localStorage.getItem('__mockdb')); return Object.keys(db).filter(k => /--p\d+$/.test(k)).length; });
await p.click('[data-dia="0"]');
await esperarTexto(p, 'FIM DO MÓDULO GRANDE');
confere(grandes >= 2, 'módulo de ~300 KB guardado em ' + grandes + ' pedaços e mostrado inteiro');
await p.click('#voltar');
await p.close();

// ---------------------------------------------------------------- 3. texto colado grande, sem conector de pesquisa
console.log('3. texto grande colado (fichamento) e sem conector');
// passagens grandes (cerca de 55 KB cada): no formato antigo, a lista num documento só passava do limite do banco
p = await novaPagina(ctx, 'window.__semConector = true; window.__passagemGrande = true;');
await p.goto('https://teste.local/');
await esperarTexto(p, 'Novo estudo');
await novoEstudo(p, 'outro');
await esperarTexto(p, 'adicione o conector');
confere(!(await p.isChecked('#pesquisar')), 'sem conector, a pesquisa vem desligada e explicada');
await p.click('text=Colar um texto');
const grande = ('Capítulo sobre a graça. ' + 'Agostinho ensinou que a graça precede a vontade. '.repeat(40) + '\n\n').repeat(70);
await p.fill('#colado', grande);
await p.click('#preparar');
await esperarProntas(p, 3);
pedidos = await p.evaluate(() => window.__pedidos);
const fich = pedidos.filter(x => x.fichamento).length;
confere(fich >= 2, 'material grande foi fichado em ' + fich + ' partes');
confere(pedidos.every(x => x.transcricao || x.portugues), 'todo pedido que escreve a aula manda escrever em português, mesmo com material em inglês');
confere(pedidos.filter(x => /Escreva agora o MÓDULO \d+ de 5/.test(x.inicioModulo || '')).length === 5, 'material grande também virou 5 aulas, uma por etapa');
confere(Math.max(...pedidos.map(x => x.bytes)) < 262144, 'nenhum pedido passou do limite (' + Math.max(...pedidos.map(x => x.bytes)) + ' bytes)');
const secoes3 = await p.$$eval('.secao-tipo', r => r.map(x => x.textContent));
confere(secoes3.length === 3 && /Livro/.test(secoes3[0]) && /Curso/.test(secoes3[1]) && /Outro/.test(secoes3[2]), 'o início separa as aulas por tipo: ' + secoes3.join(' | '));
await p.click('[data-filtro="outro"]');
confere((await p.$$('[data-abrir]')).length === 1 && (await p.$$('.secao-tipo')).length === 1, 'o filtro "Outro" mostra só as aulas desse tipo');
await p.click('[data-abrir]');
await esperarTexto(p, 'De onde vem cada informação');
await p.click('text=De onde vem cada informação');
confere(await p.isVisible('text=não houve pesquisa'), 'legenda diz que não houve pesquisa');
await p.screenshot({ path: path.join(capturas, 'shot-teologia-aula.png'), fullPage: true });
const tamanhos = await p.evaluate(() => { const db = JSON.parse(localStorage.getItem('__mockdb')); return Object.keys(db).map(k => [k.split('/').pop(), JSON.stringify(db[k]).length]); });
const pasPedacos = tamanhos.filter(([k]) => k.startsWith('pasp-'));
confere(pasPedacos.length >= 2 && Math.max(...tamanhos.map(t => t[1])) < 250000, 'passagens grandes guardadas em ' + pasPedacos.length + ' pedaços, nenhum documento acima do limite');
await p.click('#aba-passagens');
const nPas = await p.$$eval('[data-pas]', r => r.length);
confere(nPas === 5, 'a aba Passagens junta os pedaços: ' + nPas + ' passagens');
confere(p.erros.length === 0, 'sem erros de JavaScript: ' + p.erros.join(' | '));
await p.close();

// ---------------------------------------------------------------- 3b. aula parada no formato antigo (lista num documento só)
console.log('3b. aula parada no formato antigo continua de onde parou');
p = await novaPagina(ctx, 'window.__semConector = true;');
await p.goto('https://teste.local/');
await esperarTexto(p, 'Novo estudo');
const alvo = await p.evaluate(() => {
    const db = JSON.parse(localStorage.getItem('__mockdb')), base = 'data/users/u_teste/';
    const metas = Object.keys(db).filter(k => k.startsWith(base + 'm-')).map(k => db[k]).sort((a, b) => b.criada - a.criada);
    const id = metas[0].id, est = db[base + 'aut-' + id];
    let itens = [];
    for (let k = 0; k < est.partes; k++) { itens = itens.concat(db[base + 'autp-' + id + '-' + k].lista); delete db[base + 'autp-' + id + '-' + k]; }
    db[base + 'aut-' + id] = { lista: itens.slice(0, 3), feitos: 3 };          // como era antes: um documento só, faltando o último autor
    db[base + 'm-' + id].estado = 'erro'; db[base + 'm-' + id].erro = 'The document body exceeds the size limit.';
    localStorage.setItem('__mockdb', JSON.stringify(db));
    return { id, total: itens.length };
});
await p.reload();
await esperarTexto(p, 'Continuar de onde parou');
await p.click('[data-continuar="' + alvo.id + '"]');
await p.waitForFunction(id => !document.querySelector('[data-continuar="' + id + '"]') && document.querySelector('[data-abrir="' + id + '"]'), alvo.id, { timeout: 60000 });
const depois = await p.evaluate(id => { const db = JSON.parse(localStorage.getItem('__mockdb')), base = 'data/users/u_teste/'; const e = db[base + 'aut-' + id]; let n = 0; for (let k = 0; k < (e.partes || 0); k++) n += db[base + 'autp-' + id + '-' + k].lista.length; return { antigo: 'lista' in e, n, feitos: e.feitos }; }, alvo.id);
const autoresPedidos = (await p.evaluate(() => window.__pedidos)).filter(x => /verbete completo/.test(x.fim) || x.fim.includes('Só obras reais')).length;
confere(!depois.antigo && depois.n === alvo.total && autoresPedidos === 1, 'converteu o documento antigo em pedaços e escreveu só o autor que faltava (' + depois.n + ' de ' + alvo.total + ', ' + autoresPedidos + ' pedido)');
confere(p.erros.length === 0, 'sem erros de JavaScript: ' + p.erros.join(' | '));
await p.close();
await ctx.close();

// ---------------------------------------------------------------- 5. várias fontes, queda na 2ª, prova final
console.log('5. várias fontes numa aula (queda no meio da 2ª) e prova final');
const pdfDois = path.join(capturas, 'material-dois.pdf');
fs.copyFileSync(pdfArq, pdfDois);
const pdfTres = path.join(capturas, 'material-tres.pdf');
fs.copyFileSync(pdfArq, pdfTres);
const ctx5 = await browser.newContext({ viewport: { width: 390, height: 844 } });
p = await novaPagina(ctx5, 'window.__semConector = true; if (!sessionStorage.jaFalhou) { sessionStorage.jaFalhou = 1; window.__falhar = [{quando: \'do arquivo "material-dois.pdf"\', code: "rate_limited"}]; }');
await p.goto('https://teste.local/');
await esperarTexto(p, 'Novo estudo');
await novoEstudo(p, 'livro');
await escolher(p, '#escolher', [pdfArq, pdfDois]);
await esperarTexto(p, 'material-dois.pdf');
await escolher(p, '#escolher', pdfTres);
await esperarTexto(p, 'material-tres.pdf');
confere((await p.$$('.fonte-item')).length === 3, 'três fontes na lista');
await p.click('[data-tirar="2"]');
confere((await p.$$('.fonte-item')).length === 2 && !(await p.isVisible('text=material-tres.pdf')), 'o ✕ tira uma fonte da lista');
await p.click('text=Colar um texto');
await p.fill('#colado', 'Texto colado de apoio sobre Agostinho e a graça. '.repeat(20));
await p.click('#addTexto');
await esperarTexto(p, 'Texto colado');
confere((await p.$$('.fonte-item')).length === 3, 'o texto colado entra como a terceira fonte');
await semVazar(p, 'a lista de fontes');

await p.click('#preparar');
await esperarTexto(p, 'limite de uso', 150000);
pedidos = await p.evaluate(() => window.__pedidos);
confere(JSON.stringify(pedidos.filter(x => x.imagens).map(x => x.paginas)) === '["4 a 6","7 a 7","4 a 6"]', 'leu a 1ª fonte inteira e caiu no meio da 2ª: ' + pedidos.filter(x => x.imagens).map(x => x.paginas).join(' / '));
await p.reload();
await esperarTexto(p, 'Escolher "material-dois.pdf" e continuar');
confere(true, 'depois de recarregar, pede só o arquivo que falta (material-dois.pdf)');
await escolher(p, '[data-continuar]', pdfDois);
await esperarProntas(p, 1);
pedidos = await p.evaluate(() => window.__pedidos);
confere(JSON.stringify(pedidos.filter(x => x.imagens).map(x => x.paginas)) === '["4 a 6","7 a 7"]', 'continuou da página 4 da 2ª fonte, sem reler a 1ª: ' + pedidos.filter(x => x.imagens).map(x => x.paginas).join(' / '));
const comFontes = pedidos.filter(x => x.inicioModulo);
confere(comFontes.length === 5 && comFontes.every(x => x.variasFontes && x.cabecalhosFonte >= 3), 'cada módulo recebe as 3 fontes, marcadas, e a ordem de usar e comparar todas');
const mat5 = await p.evaluate(() => { const db = JSON.parse(localStorage.getItem('__mockdb')), base = 'data/users/u_teste/'; return Object.keys(db).filter(k => k.startsWith(base + 'tp-')).sort().map(k => db[k].texto).join('\n'); });
confere(/## Fonte 1 — material-teste\.pdf/.test(mat5) && /## Fonte 2 — material-dois\.pdf/.test(mat5) && /## Fonte 3 — Texto colado/.test(mat5) && mat5.split('## Fonte 2').length === 2, 'material junta as fontes na ordem, cada uma uma vez');
confere((await p.evaluate(() => window.__provasPedidas)) === 1, 'a prova final é escrita junto com a aula');
await p.click('[data-abrir]');
await esperarTexto(p, 'Prova final');
await p.click('#prova');
await esperarTexto(p, 'Questão de prova 10');
confere((await p.$$('[data-q]')).length === 10, 'a prova tem 10 questões, todas na mesma tela');
confere(!(await p.isVisible('#abas')), 'nas telas de dentro da aula, as abas da aula somem do topo');
for (let i = 0; i < 9; i++) await p.click('[data-q="' + i + '"] [data-op="0"]');
await p.click('#corrigir');
await esperarTexto(p, 'Faltam 1');
confere(true, 'corrigir com questão em branco pede um segundo toque');
await p.click('[data-q="9"] [data-op="0"]');
await p.click('#corrigir');
await esperarTexto(p, 'Fazer de novo');
const nota = await p.textContent('.nota-prova');
confere(nota === '3/10', 'nota certa: ' + nota);
confere(await p.isVisible('text=Revise: Etapa 2') && await p.isVisible('text=Explicação da prova 2.'), 'nas erradas, a explicação e a etapa/módulo a revisar');
await semVazar(p, 'a prova corrigida');
await p.screenshot({ path: path.join(capturas, 'shot-teologia-prova.png'), fullPage: true });
await p.click('#refazer');
confere((await p.$$('.alternativa.certa')).length === 0 && await p.isVisible('#corrigir'), '"Fazer de novo" limpa as respostas');
await p.click('#voltar');
await esperarTexto(p, 'Última nota: 3/10');
confere(true, 'o cartão da prova mostra a última e a melhor nota');
// aula antiga, sem prova: é criada na hora
await p.evaluate(() => { const db = JSON.parse(localStorage.getItem('__mockdb')); for (const k of Object.keys(db)) if (/\/prova-/.test(k)) Reflect.deleteProperty(db, k); localStorage.setItem('__mockdb', JSON.stringify(db)); });
await p.reload();
await esperarTexto(p, 'Novo estudo');
await p.click('[data-abrir]');
await esperarTexto(p, 'Criar e fazer a prova final');
await p.click('#prova');
await esperarTexto(p, 'Questão de prova 1?');
confere((await p.evaluate(() => window.__provasPedidas)) === 1, 'aula antiga: a prova é criada na hora e aberta');
// ouvir em voz alta (voz do Claude, simulada)
await p.click('#voltar');
confere(await p.isVisible('#ouvir'), 'o 🔊 aparece no topo dentro da aula');
await p.click('[data-dia="0"]');
await p.evaluate(() => { window.__ttsDemora = 250; });
await p.click('#ouvirDia');
await p.waitForFunction(() => (window.__falas || []).length >= 3);
let falas = await p.evaluate(() => window.__falas);
confere(/Justificação|Módulo|Parte|\./.test(falas[0][0]) && await p.isVisible('#leitor'), '"Ouvir a etapa inteira" lê frase por frase, com a barra do leitor: ' + falas[0][0].slice(0, 60));
await p.selectOption('#lt-vel', '1.25');
const nFalas = await p.evaluate(() => window.__falas.length);
await p.waitForFunction(n => window.__falas.length > n + 1, nFalas);
falas = await p.evaluate(() => window.__falas);
confere(falas[falas.length - 1][1] === 1.25, 'trocar a velocidade vale para as frases seguintes (1,25x)');
await p.click('#lt-tocar');
const parada = await p.evaluate(() => window.__falas.length);
await p.waitForTimeout(300);
confere((await p.evaluate(() => window.__falas.length)) <= parada + 1 && (await p.textContent('#lt-tocar')) === '▶', 'pausar para a leitura');
await p.click('#lt-tocar');
await p.waitForFunction(n => window.__falas.length > n + 1, parada);
confere(true, 'continuar retoma a leitura');
await semVazar(p, 'a etapa com a barra do leitor');
await p.screenshot({ path: path.join(capturas, 'shot-teologia-ouvir.png') });
await p.click('#lt-parar');
confere(!(await p.isVisible('#leitor')), 'parar fecha a barra');
await p.click('#voltar'); await p.click('#voltar');
confere(!(await p.isVisible('#ouvir')), 'na tela inicial o 🔊 não aparece');
confere(p.erros.length === 0, 'sem erros de JavaScript: ' + p.erros.join(' | '));
await p.close();
await ctx5.close();

// ---------------------------------------------------------------- 6. tipos de material e grupos
console.log('6. tipos de material, grupos (livro com capítulos) e organizar aulas prontas');
const ctx6 = await browser.newContext({ viewport: { width: 390, height: 844 } });
p = await novaPagina(ctx6, 'window.__semConector = true;');
await p.goto('https://teste.local/');
await esperarTexto(p, 'Novo estudo');
const textoCap = n => ('Capítulo ' + n + ' das Institutas. Calvino ensina que quase toda a sabedoria consiste no conhecimento de Deus e de nós mesmos. ').repeat(6);
async function colarEPreparar(texto, titulo) {
    await p.click('text=Colar um texto');
    await p.fill('#colado', texto);
    if (titulo) await p.fill('#tituloNovo', titulo);
    await p.click('#preparar');
}
async function esperarProntaTitulo(titulo) {
    await p.waitForFunction(t => [...document.querySelectorAll('[data-abrir] h3')].some(h => h.textContent === t), titulo, { timeout: 150000 });
}
// capítulo 1: livro novo
await p.click('#nova');
const nTipos = (await p.$$('[data-mat]')).length;
confere(nTipos === 10, 'o tipo de material é perguntado antes de criar (' + nTipos + ' tipos)');
await p.click('[data-mat="livro"]');
await esperarTexto(p, 'De que livro é?');
await p.check('input[name=grupo][value=novo]');
await p.fill('#gTitulo', 'Institutas da Religião Cristã');
await p.fill('#gAutor', 'João Calvino');
await p.fill('#gDesc', 'A obra clássica da teologia reformada.');
confere((await p.inputValue('#gOrdem')) === '1', 'livro novo: posição 1');
await p.click('#seguir');
await p.waitForSelector('#preparar');
confere(/Livro/.test(await p.textContent('.marcas')) && /Institutas/.test(await p.textContent('.marcas')), 'a tela das fontes mostra o tipo e o grupo escolhidos');
await colarEPreparar(textoCap(1), 'Livro I: O conhecimento de Deus');
await p.waitForSelector('#proxima');
await esperarProntaTitulo('Livro I: O conhecimento de Deus');
confere(true, 'depois de criar, volta para a tela do livro, com a aula pronta e o título dado');
// capítulo 2: "＋ Próximo capítulo"
await p.click('#proxima');
confere((await p.inputValue('#gOrdem')) === '2' && await p.isChecked('input[name=grupo]:checked') && (await p.$eval('input[name=grupo]:checked', i => i.value)).startsWith('g'), '"＋ Próximo capítulo" já traz o livro marcado e a posição 2');
await p.click('#seguir');
await colarEPreparar(textoCap(2), 'Livro II: O conhecimento de Deus Redentor');
await esperarProntaTitulo('Livro II: O conhecimento de Deus Redentor');
pedidos = await p.evaluate(() => window.__pedidos);
const doCap2 = pedidos.filter(x => x.inicioModulo).slice(-5);
confere(doCap2.every(x => x.tipoMat === 'livro' && x.grupoNome === 'Institutas da Religião Cristã' && /Livro I: O conhecimento de Deus/.test(x.grupoCtx || '')),
    'cada módulo do capítulo 2 sabe que é livro, de que livro é, e recebe o que já foi estudado no capítulo 1');
confere(pedidos.filter(x => x.inicioModulo).slice(0, 5).every(x => !x.grupoCtx), 'o primeiro capítulo não recebe resumo de partes anteriores');
const textoGrupo = await p.innerText('#tela');
confere(!/Capítulo \d|Aula \d/.test(textoGrupo.replace(/Capítulo \d+ das Institutas/g, '')), 'nenhuma numeração automática ("Capítulo 2") na tela do grupo');
// um sermão avulso
await p.click('#voltar');
await p.click('#nova');
await p.click('[data-mat="sermao"]');
confere(await p.isChecked('input[name=grupo][value=avulsa]'), 'sermão sem série: "avulsa" já vem marcada');
await p.click('#seguir');
await colarEPreparar(('Sermão sobre Romanos 8. Nenhuma condenação há para os que estão em Cristo Jesus. ').repeat(6), 'Sermão de domingo');
await esperarProntaTitulo('Sermão de domingo');
const secoes6 = await p.$$eval('.secao-tipo', r => r.map(x => x.textContent));
confere(secoes6.length === 2 && /Livro/.test(secoes6[0]) && /Sermão/.test(secoes6[1]) && await p.isVisible('[data-grupo] >> text=2 capítulos'), 'início: o livro (2 capítulos) e o sermão avulso, separados por tipo');
await semVazar(p, 'o início com grupos');
await p.screenshot({ path: path.join(capturas, 'shot-teologia-grupos.png'), fullPage: true });
// organizar: o sermão vai para o livro
await p.click('#organizarTudo');
confere(!(await p.isVisible('.barra-acoes')), 'sem nada marcado, a barra de ações fica escondida');
await p.check('label:has-text("Sermão de domingo") input');
await esperarTexto(p, '1 aula marcada');
await p.click('#porGrupo');
await p.click('[data-mat="livro"]');
await p.check('input[name=grupo]:not([value=novo]):not([value=avulsa])');
await p.click('#seguir');
await p.waitForSelector('#proxima');
let ordem = await p.$$eval('.linha-ordem span', r => r.map(x => x.textContent));
confere(ordem.length === 3 && /^3\. Sermão de domingo/.test(ordem[2]), 'organizar põe a aula no fim do livro: ' + ordem.join(' / '));
const metasDb = () => p.evaluate(() => { const db = JSON.parse(localStorage.getItem('__mockdb')); return Object.keys(db).filter(k => k.startsWith('data/users/u_teste/m-')).map(k => db[k]); });
const metaSermao = (await metasDb()).find(m => m.titulo === 'Sermão de domingo');
confere(metaSermao.tipoMaterial === 'livro' && metaSermao.ordem === 3 && !metaSermao.parte && metaSermao.atualizada > metaSermao.criada, 'mudou tipo e grupo, sem rótulo automático, e marcou a aula como atualizada (para levar de novo ao celular)');
// reordenar
await p.$eval('details.cartao', d => { d.open = true; });
await p.click('[data-subir="2"]');
await p.waitForFunction(() => /^2\. Serm/.test((document.querySelectorAll('.linha-ordem span')[1] || {}).textContent || ''), null, { timeout: 10000 }).catch(() => {});
ordem = await p.$$eval('.linha-ordem span', r => r.map(x => x.textContent));
confere(/^2\. Sermão de domingo/.test(ordem[1]) && /^3\. Livro II/.test(ordem[2]), '↑ sobe a aula na ordem: ' + ordem.join(' / '));
confere((await p.$$eval('[data-abrir] h3', r => r.map(x => x.textContent)))[1] === 'Sermão de domingo', 'a lista do grupo segue a nova ordem');
// tirar do grupo (segundo toque)
const idSermao = metaSermao.id;
await p.click('[data-tirar="' + idSermao + '"]');
await p.click('[data-tirar="' + idSermao + '"]');
await esperarTexto(p, 'agora está avulsa');
ordem = await p.$$eval('.linha-ordem span', r => r.map(x => x.textContent));
confere(ordem.length === 2 && /^2\. Livro II/.test(ordem[1]), '× tira do grupo e a ordem se refaz');
// editar o grupo
await p.fill('#gT', 'Institutas (1559)');
await p.click('#gSalvar');
await esperarTexto(p, 'Institutas (1559)');
confere(true, 'renomear o grupo');
// mudar tipo do sermão pelo menu
await p.click('#voltar');
await p.click('[data-menu="' + idSermao + '"]');
await p.click('#organizar');
await p.click('[data-mat="sermao"]');
await p.check('input[name=grupo][value=avulsa]');
await p.click('#seguir');
await esperarTexto(p, 'Guardado no lugar certo');
confere((await metasDb()).find(m => m.id === idSermao).tipoMaterial === 'sermao', '"Mudar tipo ou grupo" no menu da aula');
// a cópia leva o grupo
await p.evaluate(() => { window.__baixado = null; });
await p.click('#levarTodas');
await p.waitForFunction(() => window.__baixado);
const pacoteG = JSON.parse(await p.evaluate(() => window.__baixado.data));
const comGrupo = pacoteG.aulas.filter(a => a.grupo);
confere(comGrupo.length === 2 && comGrupo.every(a => a.grupo.titulo === 'Institutas (1559)' && a.grupo.autor === 'João Calvino' && a.tipoMaterial === 'livro' && a.ordem) &&
    pacoteG.aulas.find(a => !a.grupo).tipoMaterial === 'sermao', 'a cópia leva tipo, grupo (nome, autor, descrição) e ordem');
fs.writeFileSync(path.join(capturas, 'pacote-grupo.json'), JSON.stringify(pacoteG));
// restaurar num navegador novo recria o grupo
const ctx6b = await browser.newContext({ viewport: { width: 390, height: 844 } });
const q = await novaPagina(ctx6b, '');
await q.goto('https://teste.local/');
await esperarTexto(q, 'Restaurar');
await escolher(q, '#restaurar', path.join(capturas, 'pacote-grupo.json'));
await esperarTexto(q, '3 aulas importadas');
await q.click('[data-grupo]');
ordem = await q.$$eval('[data-abrir] h3', r => r.map(x => x.textContent));
confere(ordem.join(' / ') === 'Livro I: O conhecimento de Deus / Livro II: O conhecimento de Deus Redentor', 'restaurar recria o grupo com as aulas em ordem');
await q.close(); await ctx6b.close();
// desfazer o grupo
await p.click('[data-grupo]');
await p.$eval('details.cartao', d => { d.open = true; });
await p.click('#gDesfazer');
await p.click('#gDesfazer');
await esperarTexto(p, 'Novo estudo');
confere(!(await p.$('[data-grupo]')) && (await p.$$('[data-abrir]')).length === 3, 'desfazer o grupo não apaga nenhuma aula');
confere(p.erros.length === 0, 'sem erros de JavaScript: ' + p.erros.join(' | '));
await p.close();
await ctx6.close();

// ---------------------------------------------------------------- 4. modo app Android
console.log('4. modo app Android (TeologiaNativo), importando a cópia');
const nativo = `(function(){
  var arq = {}; window.__arquivosNativos = arq; window.__copiasNativas = [];
  window.TeologiaNativo = {
    ler: function(k){ return arq[k] || ''; },
    gravar: function(k, v){ if (!/^[a-z0-9-]+$/.test(k)) return false; arq[k] = v; return true; },
    apagar: function(k){ delete arq[k]; },
    apagarPrefixo: function(p){ Object.keys(arq).forEach(function(k){ if (k.indexOf(p) === 0) delete arq[k]; }); },
    metas: function(){ return JSON.stringify(Object.keys(arq).filter(function(k){ return k.indexOf('m-') === 0; }).map(function(k){ return JSON.parse(arq[k]); })); },
    importarArquivo: function(){ window.__pediuArquivo = true; },
    copiaAutomatica: function(j){ window.__copiasNativas.push(j.length); },
    salvarCopia: function(j){ window.__copiasNativas.push(j.length); setTimeout(function(){ window.__copia({ok:true, texto:'Cópia salva em Downloads.'}); }, 10); },
    enviarCopia: function(){}, ultimaCopia: function(){ return 0; }, pronto: function(){ window.__pronto = true; }
  };
  // a ponte de voz do Android (Voz.kt): nomes reais das vozes do Google
  window.__falasApp = []; var vozApp = '';
  window.AppVoz = {
    existe: function(){ return true; }, pronta: function(){ return true; },
    vozes: function(){ return JSON.stringify([{id:'pt-br-x-afs#female_1-local', nome:'pt-br-x-afs#female_1-local', idioma:'pt-BR', rede:false},{id:'pt-br-x-ptd#male_1-local', nome:'pt-br-x-ptd#male_1-local', idioma:'pt-BR', rede:false}]); },
    escolherVoz: function(n){ vozApp = n; return true; },
    falar: function(t, id, v){ window.__falasApp.push([t, v, vozApp]); setTimeout(function(){ window.__vozFim(id, 'fim'); }, 250); return true; },
    parar: function(){ return true; }
  };
})();`;
const ctxA = await browser.newContext({ viewport: { width: 390, height: 844 } });
const a = await ctxA.newPage();
const errosA = [];
a.on('pageerror', e => errosA.push(String(e)));
const pedidosFora = [];
await a.route('**/*', r => { const u = r.request().url(); if (u.startsWith('https://teste.local/')) return r.fulfill({ contentType: 'text/html', body: htmlApp }); pedidosFora.push(u); return r.abort(); });
a.on('console', m => { if (/Content Security Policy|Refused/.test(m.text())) errosA.push(m.text()); });
await a.addInitScript(nativo);
await a.goto('https://teste.local/');
await esperarTexto(a, 'Importar aula');
confere(await a.evaluate(() => window.__pronto === true), 'avisou o lado nativo que está pronta');
await a.click('#importar');
confere(await a.evaluate(() => window.__pediuArquivo), 'Importar abre o seletor nativo');
await a.evaluate(t => window.__arquivoRecebido(t), fs.readFileSync(path.join(capturas, 'pacote-teste.json'), 'utf8'));
await a.waitForSelector('[data-abrir]');
confere((await a.evaluate(() => window.__copiasNativas.length)) === 1, 'depois de importar, fez a cópia automática em Downloads');
await a.evaluate(t => window.__arquivoRecebido(t), fs.readFileSync(path.join(capturas, 'pacote-teste.json'), 'utf8'));
await esperarTexto(a, 'já estavam aqui');
confere(true, 'importar de novo não duplica');
await a.click('[data-abrir]');
await esperarTexto(a, 'A justificação pela fé');
await a.click('#aba-exercicios');
await a.click('[data-ex="quiz"]');
await a.click('[data-op="1"]');
await esperarTexto(a, 'Certo');
confere(true, 'no app, a múltipla escolha funciona offline');
await a.click('#voltar');
await a.click('[data-ex="sabatina"]');
await esperarTexto(a, 'acontecem no');
confere(!(await a.$('#msg')), 'no app, a conversa avisa que acontece no Claude (sem caixa de texto)');
await a.click('#voltar'); await a.click('#voltar');
await a.click('[data-abrir]');
await a.click('#prova');
await esperarTexto(a, 'Questão de prova 10');
for (let i = 0; i < 10; i++) await a.click('[data-q="' + i + '"] [data-op="' + (i % 4) + '"]');
await a.click('#corrigir');
await esperarTexto(a, 'Fazer de novo');
confere((await a.textContent('.nota-prova')) === '10/10', 'no app, a prova final funciona offline (10/10)');
await a.click('#voltar');
await a.click('[data-dia="0"]');
await a.click('#ouvirDia');
await a.waitForFunction(() => window.__falasApp.length >= 2);
await a.click('#lt-m');
await a.selectOption('#lt-vel', '1.75');
let nApp = await a.evaluate(() => window.__falasApp.length);
await a.waitForFunction(n => window.__falasApp.length > n + 1, nApp);
let ultimaApp = await a.evaluate(() => window.__falasApp[window.__falasApp.length - 1]);
confere(ultimaApp[2] === 'pt-br-x-ptd#male_1-local' && ultimaApp[1] === 1.75, 'no app, voz masculina do Android a 1,75x: ' + ultimaApp.join(' | ').slice(0, 120));
await a.click('#lt-f');
nApp = await a.evaluate(() => window.__falasApp.length);
await a.waitForFunction(n => window.__falasApp.length > n + 1, nApp);
ultimaApp = await a.evaluate(() => window.__falasApp[window.__falasApp.length - 1]);
confere(ultimaApp[2] === 'pt-br-x-afs#female_1-local', 'no app, "Fem." troca para a voz feminina (e "female" não é tomada por masculina)');
await a.click('#lt-parar');
await a.click('#voltar'); await a.click('#voltar');
await a.screenshot({ path: path.join(capturas, 'shot-teologia-app.png'), fullPage: true });
// uma aula antiga, de antes dos 5 dias: 11 módulos têm de aparecer como 5 dias
const antigo = JSON.parse(fs.readFileSync(path.join(capturas, 'pacote-teste.json'), 'utf8'));
const au = antigo.aulas[0];
au.id = 'antiga1'; au.titulo = 'Aula antiga'; au.atualizada = au.criada = Date.now();
au.partes.mod = Array.from({ length: 11 }, (_, i) => Object.assign({}, au.partes.mod[0], { titulo: 'Problema ' + (i + 1) }));
au.partes.a.modulos = au.partes.mod.map(m => ({ titulo: m.titulo, trecho: '', cobre: '', secao: 0 }));
delete au.partes.a.por_dia;
await a.evaluate(t => window.__arquivoRecebido(t), JSON.stringify(antigo));
await a.waitForFunction(() => document.querySelectorAll('[data-abrir]').length >= 2);
await a.waitForFunction(() => /0 de 5 etapas/.test(document.body.innerText));
confere(true, 'aula antiga aparece no início como 5 etapas');
await a.click('[data-abrir="antiga1"]');
await a.waitForSelector('[data-dia]');
const diasAntigos = await a.$$eval('[data-dia] .rotulo', r => r.map(x => x.textContent));
confere(diasAntigos.length === 5 && /^Etapa 1 · 2 partes/.test(diasAntigos[0]) && /^Etapa 5 · 3 partes/.test(diasAntigos[4]), 'aula antiga de 11 módulos virou 5 etapas: ' + diasAntigos.join(' | '));
await a.click('[data-dia="0"]');
await esperarTexto(a, 'Esta etapa tem 2 partes');
confere(await a.isVisible('text=1. Problema 1') && await a.isVisible('text=2. Problema 2'), 'a etapa mostra as suas partes em sequência');
await a.screenshot({ path: path.join(capturas, 'shot-teologia-dia.png'), fullPage: true });
await a.click('#lido');
await esperarTexto(a, 'Etapa 2 de 5');
confere(true, '"Concluí esta etapa" leva à etapa seguinte');
await a.click('#voltar'); await a.click('#voltar');
// grupos no app: a cópia do Claude traz o livro com os capítulos; dá para reordenar no celular
await a.evaluate(t => window.__arquivoRecebido(t), fs.readFileSync(path.join(capturas, 'pacote-grupo.json'), 'utf8'));
await a.waitForSelector('[data-grupo]');
confere(await a.isVisible('[data-grupo] >> text=Institutas (1559)'), 'no app, o grupo importado aparece no início');
await a.click('[data-grupo]');
confere(!(await a.$('#proxima')), 'no app, não há "＋ Próximo capítulo" (aula nova se prepara no Claude)');
const copiasAntes = await a.evaluate(() => window.__copiasNativas.length);
await a.$eval('details.cartao', d => { d.open = true; });
await a.click('[data-descer="0"]');
ordem = await a.$$eval('.linha-ordem span', r => r.map(x => x.textContent));
const gravado = await a.evaluate(() => JSON.parse(window.__arquivosNativos['grupos'] || 'null'));
confere(/^1\. Livro II/.test(ordem[0]) && gravado && gravado.lista.length === 1 && (await a.evaluate(() => window.__copiasNativas.length)) > copiasAntes,
    'no app, reordenar funciona, o grupo fica guardado no aparelho e a cópia em Downloads é refeita');
await a.click('#voltar');
await a.evaluate(t => window.__arquivoRecebido(t), '{"formato":"outro"}');
await esperarTexto(a, 'não é uma aula');
confere(true, 'arquivo errado é recusado com aviso');
confere(errosA.length === 0, 'sem erros de JavaScript no modo app: ' + errosA.join(' | '));
confere(pedidosFora.length === 0, 'a página do app não pede nada de fora: ' + pedidosFora.join(' '));
await browser.close();

console.log(falhas ? `\n${falhas} conferência(s) falharam.` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
