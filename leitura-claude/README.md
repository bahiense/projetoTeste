# Leitura Guiada

App dentro do Claude (artifact): https://claude.ai/artifact/CvcxFu52zdNfMJA843PDZ8

Para ler livros inteiros aos poucos, com a ajuda de especialistas. Irmão da
Oficina do Escritor (`escrita-claude/`), com o mesmo método de aula. Funciona
pelo plano do Claude, sem API paga.

- **O livro entra uma vez**: o PDF inteiro. O texto de cada página é lido ali
  mesmo (sem gastar cota) e guardado no banco em blocos de 25 páginas; o PDF é
  guardado no Claude (capability `assets`, até 20 MB) para ler, pela imagem, as
  páginas digitalizadas. Se não couber, o app pede o arquivo de novo só quando
  precisar.
- **Banca de especialistas**: ao entrar, o mestre identifica o livro (ficha,
  sumário, onde começa o texto) e monta de 3 a 5 perfis de especialista que mais
  ajudam a entendê-lo. A banca entra em todas as aulas e dá para conversar com
  cada especialista.
- **Sessões**: você diz quantas páginas por vez; só essas páginas viram aula
  (completa, de segunda a sexta, ou essencial, uma só). O app **lembra onde
  parou** (`livro.proxima`) e o botão "Continuar: páginas X a Y" prepara a
  próxima com um toque. Cada aula sabe o que foi lido nas sessões anteriores e,
  em ficção, não antecipa o que vem depois.
- Cada aula tem trechos-chave (leitura lenta), quem é quem, vocabulário,
  debates, testes, prova final, uma pergunta por módulo e o fichamento das
  páginas, que vão para **Meu caderno** com a correção do professor.
- **Cópia para sempre**: `leitura-*.json` em Downloads, com os livros (o texto
  das páginas e onde parou), as sessões e o caderno. O APK `leitura-android/`
  importa; o mesmo arquivo restaura tudo aqui.
