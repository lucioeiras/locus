# Highlight no modo leitura — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Marcar trechos do artigo no modo leitura com 8 cores de marca-texto, salvas no JSON do card, e tocar num trecho marcado para selecioná-lo inteiro.

**Architecture:** Lógica pura em `src/lib/articleHighlights.ts` (tipos, cores, intervalos, sobreposição, reancoragem, parsing). Mapeamento DOM ↔ posição em `src/lib/articleHighlightDom.ts`. O leitor DOM (`ArticleReaderContent.dom.tsx`) pinta `<mark>` e seleciona o highlight no toque; o modal RN guarda a lista, mostra a pílula de cores e persiste via `updateItem`.

**Tech Stack:** Expo SDK 57 DOM components (`'use dom'`), React Native, TypeScript, Jest (jsdom para DOM), RNTL.

**Spec:** `docs/superpowers/specs/2026-12-06-reader-highlights-design.md`

## Global Constraints

- iOS primeiro, Android tem que funcionar. Web não importa.
- 8 cores, nesta ordem: `yellow`, `orange`, `red`, `pink`, `purple`, `blue`, `teal`, `green`.
- Highlights no JSON do card (`readingHighlights`); o `.md` do artigo não muda.
- Título, metadados e imagens não podem ser marcados.
- Strings novas com `translate()` e entrada pt-BR em `src/lib/i18n/catalog.ts`.
- Testes em `src/tests/` espelhando o código. No Mac: rodar jest/tsc via `node_modules/.bin` (sem bun).

**Ajuste ao spec (decisão do plano):** em vez de `{ block, offset }`, as posições são offsets globais (`start`, `end`) no texto puro do leitor: blocos de texto (tudo menos `image`) concatenados com `\n` entre eles, na ordem renderizada (depois de `deduplicateArticleImages`). Intervalos simples tornam sobreposição e reancoragem triviais e não dependem do índice de imagens. O prefixo de item de lista (`• `/`1. `) não faz parte do texto puro.

## Review Focus

- Selecionar texto que começa no título/metadados e termina no corpo: o highlight cobre só a parte do corpo; se não sobrar nada, não cria.
- Seleção que atravessa link/negrito/itálico: o `<mark>` é dividido por nó, a formatação e o link continuam; tocar num link dentro de highlight seleciona o highlight (highlight vence).
- Artigo re-extraído com texto diferente: highlight cujo texto não existe mais não aparece e continua no JSON.
- JSON com highlight inválido (cor desconhecida, `end <= start`, texto vazio): descartado no parse sem derrubar o card.
- Trocar cor de um highlight selecionado e marcar parcialmente por cima: não sobra fragmento vazio nem duplicado.

---

### Task 1: Modelo, cores e regras puras

**Files:**
- Create: `src/lib/articleHighlights.ts`
- Modify: `src/lib/library/types.ts` (campo em `ArticleItem`)
- Test: `src/tests/lib/articleHighlights.test.ts`

**Interfaces:**
- Produces:
  - `type HighlightColor = 'yellow'|'orange'|'red'|'pink'|'purple'|'blue'|'teal'|'green'`
  - `const HIGHLIGHT_COLORS: readonly HighlightColor[]`
  - `const HIGHLIGHT_SWATCHES: Record<HighlightColor, { light: string; dark: string }>` — swatch light: `#FFEFA0 #FFD3A8 #FFBDB8 #FFC7E2 #E2CFFB #BCDDFB #A8EEDF #C6F2B0`; dark: `#FACC15 #FB923C #F87171 #F472B6 #A78BFA #60A5FA #2DD4BF #4ADE80`.
  - `function highlightFill(color: HighlightColor, isDark: boolean): string` — cor do traço: swatch light com alpha `B3` (~70%) ou swatch dark com alpha `59` (~35%), em `#RRGGBBAA`.
  - `type ArticleHighlight = { id: string; color: HighlightColor; start: number; end: number; text: string; createdAt: string }`
  - `ArticleItem.readingHighlights?: ArticleHighlight[]`
  - `function readerPlainText(blocks: ArticleReadingBlock[]): string`
  - `function applyHighlight(list: ArticleHighlight[], next: ArticleHighlight): ArticleHighlight[]` — corta/divide os existentes na sobreposição, remove os totalmente cobertos e os que ficam vazios, recalcula `text` dos fragmentos a partir de `next`? Não: recebe `plainText` — assinatura final `applyHighlight(list, next, plainText: string)`; fragmentos ganham `text = plainText.slice(start, end)` e mantêm `id` (o fragmento da direita de uma divisão ganha id novo `${id}-r`). Resultado ordenado por `start`.
  - `function removeHighlight(list: ArticleHighlight[], id: string): ArticleHighlight[]`
  - `function reanchorHighlights(list: ArticleHighlight[], plainText: string): ArticleHighlight[]` — mantém se `plainText.slice(start,end) === text`; senão procura todas as ocorrências de `text` e escolhe a mais próxima de `start`; sem ocorrência → fora do resultado (só da renderização; o modal não persiste esse resultado).
  - `function parseArticleHighlights(value: unknown): ArticleHighlight[] | undefined` — descarta entradas inválidas; limite de 2000 entradas e `text` até 20000 chars; `undefined` se vazio.

- [ ] **Step 1: Testes que falham** em `src/tests/lib/articleHighlights.test.ts`:
  - `readerPlainText` de `[paragraph "Ab", image, listItem "Cd", heading "E"]` → `"Ab\nCd\nE"`.
  - `applyHighlight` em lista vazia retorna `[next]`.
  - nova `[2,6)` sobre existente `[0,10)` de outra cor → `[0,2)` (id original), nova, `[6,10)` (id `${id}-r`), com `text` corretos.
  - nova `[0,10)` sobre existente `[2,6)` → só a nova.
  - nova exatamente igual em intervalo, cor diferente (trocar cor) → só a nova.
  - nova `[4,8)` sobre `[0,5)` → existente vira `[0,4)`.
  - `removeHighlight` remove pelo id.
  - `reanchorHighlights`: mantém quando bate; texto movido 5 chars → nova posição; duas ocorrências → a mais próxima; texto ausente → omitido.
  - `parseArticleHighlights`: cor `'gold'`, `end <= start`, `start < 0`, texto vazio → descartados; válido preservado; não-array → `undefined`.
  - `highlightFill('yellow', false)` → `'#FFEFA0B3'`; `highlightFill('yellow', true)` → `'#FACC1559'`.
- [ ] **Step 2:** `node_modules/.bin/jest src/tests/lib/articleHighlights.test.ts` → FAIL (módulo não existe).
- [ ] **Step 3:** Implementar as interfaces acima.
- [ ] **Step 4:** Mesmo comando → PASS.
- [ ] **Step 5:** Commit `feat(reader): highlight model and overlap rules`.

### Task 2: Persistência no card

**Files:**
- Modify: `src/lib/library/parse.ts` (bloco `if (item.type === 'article')`, ~linha 104)
- Test: `src/tests/lib/library/parse.test.ts` (existente; adicionar casos)

**Interfaces:**
- Consumes: `parseArticleHighlights` (Task 1).
- Produces: `parseItem` mantém `readingHighlights` válido e apaga o campo quando inválido/vazio.

- [ ] **Step 1: Testes que falham:** artigo com `readingHighlights` de 1 válido + 1 inválido → só o válido; com `readingHighlights: 'x'` → campo ausente.
- [ ] **Step 2:** rodar o arquivo → FAIL.
- [ ] **Step 3:** No bloco de artigo: `const highlights = parseArticleHighlights(item.readingHighlights); if (highlights) item.readingHighlights = highlights; else delete item.readingHighlights;`
- [ ] **Step 4:** PASS. Conferir que `storage.ts` não remove o campo ao separar `readingContent` para o `.md` (linhas ~458-490); se remover, ajustar e cobrir com teste em `src/tests/lib/library/`.
- [ ] **Step 5:** Commit `feat(reader): persist article highlights in card json`.

### Task 3: Mapeamento DOM ↔ posição

**Files:**
- Create: `src/lib/articleHighlightDom.ts`
- Test: `src/tests/lib/articleHighlightDom.test.ts` (`/** @jest-environment jsdom */`)

**Interfaces:**
- Convenção de marcação (Task 4 renderiza assim): cada bloco de texto é um elemento com `data-reader-block`; o prefixo de lista fica num `<span data-reader-skip>`; os blocos aparecem na mesma ordem de `readerPlainText`; entre blocos conta 1 char (`\n`).
- Produces:
  - `function offsetsFromRange(root: HTMLElement, range: Range): { start: number; end: number } | null` — recorta o range aos blocos (ignora título/metadados e skip); `null` se vazio.
  - `function rangeFromOffsets(root: HTMLElement, start: number, end: number): Range | null`

- [ ] **Step 1: Testes que falham** com HTML `<div><header><h1>T</h1></header><p data-reader-block>Ab <strong>cd</strong></p><figure></figure><p data-reader-block><span data-reader-skip>• </span>Ef</p></div>`:
  - range de "b c" → `{start:1,end:4}`.
  - range do início do `h1` até o meio de "Ef" (após "E") → `{start:0,end:7}`.
  - range só no `h1` → `null`.
  - range dentro do skip `• ` → `null`.
  - `rangeFromOffsets(root, 1, 4).toString()` → `"b c"`; `rangeFromOffsets(root, 5, 7).toString()` → `"\nEf"` não: espera `"Ef"` para `(6, 8)`; e ida e volta `offsetsFromRange(rangeFromOffsets(x)) === x`.
  - Texto dividido em vários `<mark>` não muda os offsets.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementar com `TreeWalker` de `SHOW_TEXT` sobre os `[data-reader-block]`, pulando nós dentro de `[data-reader-skip]`.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(reader): map reader selections to text offsets`.

### Task 4: Pintar e tocar no leitor DOM

**Files:**
- Modify: `src/components/card/ArticleReaderContent.dom.tsx`, `src/components/card/ArticleReaderContent.css`
- Modify: `src/lib/articleReaderSelection.ts`
- Test: `src/tests/lib/articleReaderSelection.test.ts`, novo `src/tests/components/card/ArticleReaderContent.test.tsx` (jsdom, renderizar com react-dom/testing-library; mockar `expo/dom` e `expo-asset` como já for feito em outros testes — se o componente DOM não renderizar em jsdom, extrair `renderInline`/segmentação para `src/lib/articleHighlightRender.tsx` e testar lá)

**Interfaces:**
- Consumes: Tasks 1 e 3.
- Novas props: `highlights: ArticleHighlight[]` (já reancorados), `isDark: boolean`, `onCreateHighlight: (input: { start: number; end: number; text: string; color: HighlightColor }) => Promise<void>`.
- Handle ganha `highlight(color: HighlightColor): void` — lê a seleção, `offsetsFromRange`, chama `onCreateHighlight` com `text = selection-range recortado` (use `plainText.slice`), depois limpa a seleção.
- `ReaderSelectionState` ganha `highlightId: string | null`. `createReaderSelection(root, onChange, onSave, matchHighlight?: (range: Range) => string | null)`; `EMPTY_READER_SELECTION.highlightId = null`.

- [ ] **Step 1: Testes que falham:**
  - selection: com `matchHighlight` retornando `'h1'`, ao selecionar o estado emitido tem `highlightId: 'h1'`; sem seleção → `null`.
  - render: blocos `"Ab cd"` + highlight `[1,4)` amarelo → existe `mark[data-highlight-id]` com texto `"b c"` (pode estar em 2 marks se cruzar `<strong>`; checar concatenação), `style.backgroundColor`/var com `highlightFill('yellow', false)`.
  - lista: o prefixo `• ` está em `[data-reader-skip]`.
  - clique num `mark` com seleção colapsada → `document.getSelection().toString()` igual ao texto do highlight inteiro (incluindo partes em outros marks/blocos).
  - clique num link dentro de `mark` → não chama `onOpenLink`, seleciona o highlight.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementar:
  - `renderInline` recebe um cursor `{ offset: number }` e os highlights; nós de texto são fatiados nos limites dos highlights e as fatias marcadas viram `<mark data-highlight-id={id} className="reader-highlight" style={{ '--hl': highlightFill(color, isDark) }}>`. Cada bloco de texto avança o cursor + 1. Blocos ganham `data-reader-block`, prefixo de lista em `<span data-reader-skip>`.
  - Delegação de clique no `div` de conteúdo: se `target.closest('mark[data-highlight-id]')` e a seleção estiver colapsada, `rangeFromOffsets` do highlight → `selection.removeAllRanges(); addRange(range)`. No `onClick` do link, retornar cedo se o alvo estiver dentro de um `mark`.
  - `matchHighlight`: `offsetsFromRange` da seleção igual a `start/end` de algum highlight → id.
  - CSS `.reader-highlight`: `background-color: var(--hl); color: inherit; border-radius: 0.6em 0.25em 0.7em 0.2em / 0.3em 0.6em 0.25em 0.55em; padding: 0.06em 0.12em; margin: 0 -0.12em; -webkit-box-decoration-break: clone; box-decoration-break: clone;` (traço irregular; ajustar ao olho no simulador).
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(reader): render highlights and select them on tap`.

### Task 5: Pílula de cores e fluxo no modal

**Files:**
- Create: `src/components/card/HighlightColorPill.tsx`
- Modify: `src/components/card/ArticleReaderModal.tsx`, `src/components/card/CardDetailContent.tsx` (~linha 1050), `src/lib/articleReaderPreferences.ts`, `src/lib/i18n/catalog.ts`
- Test: `src/tests/components/card/HighlightColorPill.test.tsx`, `src/tests/components/card/ArticleReaderModal.test.tsx`, `src/tests/lib/articleReaderPreferences.test.ts` (se existir; senão criar)

**Interfaces:**
- Consumes: Tasks 1, 4.
- `HighlightColorPill({ selected: HighlightColor | null; isDark: boolean; onSelect: (c: HighlightColor) => void; onRemove?: () => void })` — 8 círculos (swatch), o selecionado com anel escuro (como a referência); botão de remover (ícone `Trash2`/`Eraser`) só se `onRemove`. A11y: cada círculo `accessibilityRole="button"`, label traduzido da cor, `accessibilityState.selected`.
- `ArticleReaderPreferences.highlightColor: HighlightColor` (default `'yellow'`, parse aceita só cores válidas).
- Nova prop do modal: `onSaveHighlights: (highlights: ArticleHighlight[]) => Promise<void>`. Em `CardDetailContent`: `updateItem(item.id, { readingHighlights: highlights })`.
- Strings: `'Highlight'` → `'Destacar'`? Usar `'Highlight'` → `'Highlight'` (o Diego usa o termo). `'Remove highlight'` → `'Remover destaque'`, `'Could not save highlight. Please try again.'` → `'Não foi possível salvar o destaque. Tente novamente.'`, nomes das cores (`'Yellow'`→`'Amarelo'`, `'Orange'`→`'Laranja'`, `'Red'`→`'Vermelho'`, `'Pink'`→`'Rosa'`, `'Purple'`→`'Roxo'`, `'Blue'`→`'Azul'`, `'Teal'`→`'Verde-água'`, `'Green'`→`'Verde'`).

- [ ] **Step 1: Testes que falham:**
  - pílula: renderiza 8 botões na ordem; tocar em "Azul" chama `onSelect('blue')`; remover só aparece com `onRemove`.
  - modal: com seleção de texto (sem `highlightId`), aparecem "Salvar como nota" e "Highlight"; tocar em "Highlight" mostra a pílula com a cor das preferências marcada; tocar numa cor chama `readerRef.highlight(cor)`, e o `onCreateHighlight` resultante chama `onSaveHighlights` com a lista de `applyHighlight` e salva `highlightColor` nas preferências.
  - modal: com `highlightId` na seleção, a pílula aparece direto com a cor do highlight marcada e o botão remover; remover chama `onSaveHighlights` sem ele.
  - modal: `onSaveHighlights` rejeitando → lista volta ao estado anterior e aparece o feedback de erro.
  - modal: passa ao leitor `highlights` reancorados (`reanchorHighlights`) mas persiste a lista completa (highlight sem âncora continua no que é salvo).
  - preferências: `highlightColor: 'gold'` → `'yellow'`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementar. Estado `highlights` no modal inicializado de `article.readingHighlights ?? []`; `plainText = readerPlainText(blocks)`; gravação otimista com rollback. Layout: a pílula fica centralizada logo acima da linha de botões de baixo (mesmo `bottom` + altura do botão + 12), fundo com `BlurView` como o painel de aparência, sem borda (direção visual atual: sem linhas). "Highlight" usa `Button size="small"` com ícone `Highlighter` do lucide, ao lado de "Salvar como nota". Pílula some quando a seleção some.
- [ ] **Step 4:** PASS; rodar também `src/tests/components/card/CardDetailContent*` relacionados.
- [ ] **Step 5:** Commit `feat(reader): highlight color pill and persistence flow`.

### Task 6: Verificação final

- [ ] `node_modules/.bin/tsc --noEmit` sem erros novos.
- [ ] Jest das suítes tocadas + suíte completa em `--shard=N/3` (cada < 180 s).
- [ ] Teste manual no simulador iOS e no Android (Diego): marcar, trocar cor, tocar para selecionar, salvar como nota, remover, reabrir o artigo, modo escuro.
- [ ] Commit final, bundle → push do clone na nuvem → PR.
