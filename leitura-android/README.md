# Leitura Guiada — app Android

**Para instalar:** https://github.com/bahiense/projetoTeste/releases/download/leitura-apk-latest/leitura.apk

Companheiro da Leitura Guiada dentro do Claude (`leitura-claude/`:
https://claude.ai/artifact/CvcxFu52zdNfMJA843PDZ8). Feito a partir do
`escrita-android/`: os livros com as sessões de leitura (e onde você parou), o
caderno com as respostas e as correções, testes, prova final e leitura em voz
alta, mesmo sem internet. As respostas rascunhadas no celular vão para o Claude
por cópia, com uma etiqueta que as leva para a pergunta certa.

Tudo entra pelo arquivo `leitura-*.json` que o Claude baixa (Importar, Abrir com
ou Compartilhar, ou a pasta apontada), com cópia automática
`leitura-copia-do-app.json` em Downloads e envio para o Drive.

Pacote `com.bahiense.leitura`. Assina com a mesma chave dos outros apps
(segredos POLITICA_KEYSTORE_*).
