# Highlight no modo leitura

Data: 06/12/2026 · Thread do projeto com Diego.

## Intenção

No modo leitura dos cards de artigo, poder marcar trechos como se fosse com um
marca-texto, escolhendo entre cores típicas de marca-texto. Os highlights são só
marcas visuais e aparecem enquanto você lê. Eles também servem de atalho: tocar num
trecho marcado seleciona ele inteiro, pronto para "Salvar como nota".

Plataformas: iOS primeiro, Android tem que funcionar. Web não importa.

## Objetivos

- Ao selecionar um texto, a barra de baixo mostra **Salvar como nota** e **Highlight**.
- Tocar em Highlight abre a pílula flutuante com 8 cores pastel: amarelo, laranja,
  vermelho, rosa, roxo, azul, verde-água e verde. Escolheu, o trecho fica pintado.
- Visual da referência: traço pastel, levemente irregular e inclinado, como uma
  caneta marca-texto passando atrás do texto.
- Tocar num trecho marcado seleciona o highlight inteiro (com as alças nativas) e
  mostra "Salvar como nota" e a pílula, com a cor atual marcada e um botão de remover.
- A última cor usada já vem marcada na pílula (proposta aceita por Diego).
- Marcar por cima de um highlight existente: a parte sobreposta fica com a cor nova,
  sem empilhar. Um highlight totalmente coberto some (proposta aceita por Diego).
- Os highlights ficam salvos e reaparecem ao reabrir o artigo, offline.

## Fora do escopo

- Nenhuma lista de highlights fora do leitor (detalhe do card, board, busca).
- Notas ou comentários presos ao highlight.
- Highlights no título e nos metadados do artigo, e em imagens.

## Abordagens

- **A. Highlights no JSON do card (escolhida por Diego).** Novo campo no card de
  artigo. O `.md` do artigo não muda. O leitor pinta os trechos com `<mark>`.
  Se o artigo for extraído de novo, cada highlight é reencontrado pelo texto.
- **B. Highlights dentro do conteúdo (`==texto==` no `.md`).** Tudo num arquivo
  só, mas muda o formato do `.md` e uma nova extração apaga os highlights.
- **Descartada:** API CSS Custom Highlight. Ela só desenha fundo chapado, sem o
  traço irregular, e complica detectar o toque no trecho.

## Como fica (A)

- **Dados.** `ArticleItem.readingHighlights?: ArticleHighlight[]`, com
  `{ id, color, start: { block, offset }, end: { block, offset }, text, createdAt }`.
  `block` é o índice em `readingContent` e `offset` é a posição em caracteres no
  texto puro do bloco. `text` é o texto marcado, usado para reencontrar o trecho.
  Validado em `parse.ts` (cor desconhecida ou posição inválida é descartada).
- **Persistência.** Salvo com `updateItem`, como o resto do card. Um highlight pode
  atravessar vários blocos.
- **Reancoragem.** Ao abrir o leitor, se o texto nas posições salvas não bate mais
  com `text`, procura o texto no artigo (ocorrência mais próxima da posição antiga).
  Se não achar, o highlight não aparece e não é apagado.
- **Pintura.** `ArticleReaderContent.dom.tsx` quebra os nós de texto e envolve os
  trechos em `<mark data-highlight-id>`. O traço irregular vem de CSS (fundo com
  bordas levemente tortas e inclinação, via `background` + `border-radius`
  assimétrico ou SVG inline). Links, negrito e itálico continuam funcionando
  dentro do highlight.
- **Toque.** Um toque (sem arrastar) num `<mark>` cria um `Range` do início ao fim
  daquele highlight e aplica como seleção. A seleção passa pelo fluxo atual
  (`articleReaderSelection.ts`), que também informa se ela é exatamente um highlight,
  para a pílula mostrar a cor atual e o botão de remover.
- **Cor recente.** Guardada em `articleReaderPreferences` (`highlightColor`).
- **Modo escuro (minha decisão).** As mesmas 8 cores, com transparência maior e um
  tom mais forte, para o texto claro continuar legível.

## Deixado para quem implementa

- Layout exato da pílula na barra de baixo, sem brigar com "Salvar como nota" e o
  botão de aparência (provavelmente a pílula acima da barra).
- Valores exatos das cores, partindo da referência.
- Testes: funções puras (posições, sobreposição, reancoragem) com Jest, e testes
  de componente do modal.
