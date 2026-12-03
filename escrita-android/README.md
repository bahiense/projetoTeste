# Oficina do Escritor — app Android

**Para instalar:** https://github.com/bahiense/projetoTeste/releases/download/escrita-apk-latest/escrita.apk

Companheiro da Oficina do Escritor dentro do Claude (`escrita-claude/`:
https://claude.ai/artifact/WpDay7mHnBHr8FZdb1nTWE). Feito a partir do
`formacao-android/`, mas sem a chave da API: as aulas, as leituras críticas e as
conversas acontecem no Claude, pelo plano. Aqui ficam:

- as aulas, agrupadas por disciplina da pós (organizáveis no celular);
- os exercícios de escrita de cada módulo e o projeto da semana, com **rascunho
  no celular** (sem internet) e botões para copiar ou enviar o texto ao Claude;
- a pasta de textos (versões, leituras críticas, escaletas) e as leituras
  desmontadas, só para ler e ouvir;
- leitura em voz alta (voz masculina ou feminina, 0,75x a 2x).

Tudo entra pelo arquivo `escrita-*.json` que o Claude baixa (Importar, Abrir com
ou Compartilhar, ou a pasta apontada), com cópia automática
`escrita-copia-do-app.json` em Downloads e envio para o Drive.

Pacote `com.bahiense.escrita`. Assina com a mesma chave dos outros apps
(segredos POLITICA_KEYSTORE_*), então as versões novas instalam por cima.
