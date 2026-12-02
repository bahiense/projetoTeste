# Professor de Teologia — dentro do Claude

Abrir: https://claude.ai/artifact/JW1aJyxRL68X8n7LyzVL3q (no app do Claude ou em claude.ai).

Um professor particular de teologia (doutor, com livros publicados, que conhece
história da igreja, teologia sistemática, bíblica e histórica, hebraico e grego,
a Reforma e as grandes tradições, e as apresenta com justiça). Roda pelo plano
do Claude de quem usa, sem chave de API.

## O que entra

- **PDF** com texto ou escaneado (inclusive slides). Páginas com bastante texto
  são lidas direto do PDF; páginas em imagem (slides, figuras, escaneados) vão ao
  Claude como imagem, em duas metades, para a letra pequena chegar legível.
  "Ler todas as páginas como imagem" força a leitura por imagem (padrão para aulas
  em slides).
- **Texto** (.txt, .md) ou **texto colado** (sermão, artigo, capítulo).
- **Fotos das páginas** (JPG, PNG), várias de uma vez, na ordem do nome.
- Word e EPUB: salve como PDF antes.
- **Várias fontes numa aula**: dá para juntar vários PDFs, arquivos de texto,
  fotos e textos colados (cada um pode ser tirado da lista com ✕). Elas são lidas
  uma a uma e entram no material como "## Fonte N — nome"; o professor usa todas,
  compara (onde concordam, se completam ou divergem) e diz de qual fonte vem cada
  ponto. Se a leitura parar no meio da 2ª fonte e a página for recarregada, ele
  pede só esse arquivo e continua da página em que parou.

Ao subir, escolhe-se **o que é** (aula, livro, apostila/artigo, sermão, estudo
bíblico, outro) e **para quê** (dominar e debater, preparar uma pregação, ensinar,
prova, edificação). Isso muda os pedidos ao professor e as abas: a aba própria do
objetivo (Apologética, Pregação, Para ensinar, Para a prova, Para a vida) e, para
pregação e ensino, ela vem logo depois da Aula; num estudo bíblico, Passagens vem
primeiro.

## Como a aula é feita

Cada etapa é um pedido separado e fica guardada assim que termina (banco do
artifact, área particular de cada pessoa). Se a cota do plano acabar ou a tela
fechar, "Continuar de onde parou" retoma do ponto exato; se a página foi
recarregada no meio da leitura, ela pede o arquivo de novo e continua da página
em que parou.

1. Leitura de todo o material, em janelas de 3 páginas.
2. Material grande (um livro): dividido em partes e **fichado** parte a parte;
   cada módulo é escrito com o trecho original dele. Material pequeno vai inteiro
   em cada pedido.
3. Plano: módulos que cobrem tudo, teólogos citados e complementares, passagens.
4. **Pesquisa na web** (opcional, ver abaixo) e dossiê com as fontes.
5. Módulos, teólogos (3 por vez), passagens (4 por vez, com termos originais e as
   leituras das tradições), conceitos e cronologia, debates, questões, flashcards,
   dissertativas, síntese e a parte do objetivo.
6. **Prova final da semana**: 10 questões de múltipla escolha sobre os 5 dias.
   Fica num cartão depois de Sexta-feira (em destaque quando os 5 dias foram
   estudados). Responde-se tudo e toca-se em Corrigir: nota, explicação de cada
   questão e, nas erradas, o dia e o módulo a revisar. Guarda a última e a melhor
   nota; "Fazer de novo" recomeça. Aulas antigas criam a prova na hora; a prova vai
   junto na cópia e funciona no app do celular.

## Tipos de material e grupos

"＋ Novo estudo" pergunta primeiro **o que é**: livro, curso ou aula (slides,
apostila), sermão, estudo bíblico, artigo/ensaio/apostila, documento (confissão,
credo, encíclica…), matéria jornalística, vídeo, podcast (pela transcrição) ou
outro. Cada tipo tem um guia próprio no pedido ao professor. Depois pergunta se é
parte de um **grupo** (os capítulos de um livro, as aulas de um curso, uma série
de sermões…): um grupo que já existe, um novo (nome, autor, descrição) ou avulsa,
e a posição no grupo. Cada parte nova recebe o resumo das partes anteriores do
mesmo grupo, para o professor ligar uma à outra sem repetir.

- O início separa as aulas por tipo, com filtros; o cartão do grupo abre a tela
  do grupo: as partes em ordem, "＋ Próximo capítulo" (ou aula, sermão…), e
  "Editar": nome, autor, descrição, tipo, ordem (↑ ↓), tirar (×) e desfazer o
  grupo (as aulas ficam avulsas). "Trazer para cá aulas que já estão prontas".
- **🗂️ Organizar em grupos**: marcar várias aulas prontas e pô-las num grupo,
  mudar o tipo ou deixá-las avulsas. No menu ⋮ de cada aula: "Mudar tipo ou grupo".
- Sem numeração automática ("Capítulo 2"): o nome vai no título da aula; a
  posição serve só para a ordem.
- As aulas de antes ganham o tipo pelo "gênero" que tinham (aula → curso, livro,
  apostila → artigo, sermão, estudo bíblico).
- Os grupos ficam num documento só (`grupos`) no banco; a cópia leva o tipo, o
  grupo e a ordem de cada aula, e restaurar recria o grupo. No app do celular dá
  para organizar também (reordenar, mudar tipo, trazer, desfazer); aula nova se
  prepara no Claude.

## Ouvir as aulas em voz alta

O 🔊 no topo (em qualquer tela de dentro da aula) lê todo o texto da tela; no dia
da semana, **Ouvir o dia inteiro** lê todos os módulos do dia, com complemento,
pesquisa, ilustração e cuidados. A barra embaixo tem pausar/continuar, trecho
anterior e seguinte, parar, voz (**Fem.**/**Masc.** e a lista de vozes) e
velocidade de 0,75x a 2x. O motor depende de onde a página está aberta:

- no app do celular: a voz do próprio Android (sem internet), em português, de
  homem ou de mulher (`Voz.kt`, ponte `AppVoz`);
- dentro do Claude: as vozes do Claude (capability `tts`, até 1,5x; não separa
  masculina e feminina, e não existe nos apps de celular do Claude);
- num navegador comum: as vozes do navegador.

O leitor é o mesmo `leitor.js` dos apps de Política e Formação, colado numa
`<script>` própria no começo da página.

## De onde vem cada informação

A tela separa sempre: **do material** (o que o seu material diz, explicado),
**complemento do professor** (conhecimento do próprio Claude, em cartões
tracejados) e **da pesquisa na web** (em azul, com o link da fonte). A legenda no
alto da aula diz se houve pesquisa e por quê não, quando não houve.

## Pesquisa na web: como funciona e o limite

A página do artifact não tem acesso próprio à internet (o visualizador bloqueia
qualquer requisição). O único caminho é um **conector** do Claude. A página usa o
conector **Parallel Search** (gratuito, sem login): adicione-o em claude.ai →
Configurações → Conectores. Na primeira busca, o Claude pede permissão.

- Com o conector: o professor escolhe de 5 a 8 buscas (biografias, contexto,
  datas e citações a conferir, debates atuais), lê os resultados e escreve um
  dossiê com links; na conversa (aba Professor) ele também pode pesquisar quando
  precisar.
- Sem o conector: a aula sai do mesmo jeito, completada com o conhecimento do
  professor, marcado como "complemento".
- **Limite franco:** a integração com o Parallel Search foi testada só com um
  conector simulado; o formato exato dos argumentos é lido do próprio conector na
  hora (e há dois formatos de reserva). Se o conector mudar ou não estiver
  adicionado, a aula continua sem pesquisa e a tela diz o motivo.

## Para sempre e no celular

- "Levar para o app do celular" baixa `teologia-aula-….json`; o app Android
  (`teologia-android/`) importa por "Importar aula", "Abrir com" ou
  "Compartilhar". "Restaurar de uma cópia" traz as aulas de volta aqui.
- As conversas (dúvidas, debate, sabatina, correção) acontecem aqui, no Claude.

## Testes

`testes/teste-fluxo.mjs` roda o fluxo inteiro no Chromium com um Claude simulado
(`testes/claude-simulado.js`), inclusive com o banco devolvendo objetos
congelados, quedas no meio, recarga da página, material grande e o modo app:

    npm i pdfjs-dist@3.11.174   # numa pasta qualquer
    node teologia-claude/testes/teste-fluxo.mjs <essa pasta> <pasta para capturas>
