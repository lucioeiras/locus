# Agrupar o board por data: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Opção "Agrupar por data" no menu de filtros do board, que divide os cards em seções por dia, semana, mês ou ano (padrão: ano), sem esconder nenhum card.

**Architecture:** Uma função pura transforma a lista já filtrada (`displayedItems`) em linhas (`BoardRow[]`), intercalando títulos de data. O FlashList masonry do board recebe essas linhas; os títulos ocupam as duas colunas via `overrideItemLayout` (`span = 2`). A preferência fica no AsyncStorage e é lida por um hook.

**Tech Stack:** Expo 57 / React Native 0.86, `@shopify/flash-list` 2.0.2 (masonry), AsyncStorage, Jest (jest-expo) + Testing Library, Bun.

**Spec:** `docs/superpowers/specs/2026-12-06-board-date-grouping-design.md`

## Global Constraints

- Trabalho local no Mac do Diego, em `/Users/diegoeiras/www/locus`. Criar a branch `feat/board-date-grouping` a partir do HEAD local atual (`refactor/new-priorities`).
- Bun apenas (`bun run test`, `bun run lint`, `bunx tsc --noEmit`). Nunca npm/yarn.
- Plataformas: iOS primeiro, Android obrigatório. Web não é alvo.
- Frequências: `'none' | 'day' | 'week' | 'month' | 'year'`. Padrão: `'year'`.
- Data de cada card: `createdAt` (data em que foi adicionado). A ordem dos cards nunca muda.
- O agrupamento não é filtro: não entra em `hasActiveFilter`, não marca o botão de filtros como ativo, e "Limpar filtros" não o altera.
- Textos novos: chaves em inglês em `translate()`, tradução pt em `src/lib/i18n/catalog.ts`.
- Semana começa na segunda em `pt` e no domingo em `en` (mesma convenção de `getYearWeeks(year, language === 'pt')`).
- Títulos não são fixos (sem sticky). Seções vazias não existem por construção.

## Review Focus

1. **`createdAt` inválido ou ausente:** o card não pode sumir nem quebrar a lista; vai para uma seção "Sem data" (`No date`). Teste em Task 1.
2. **Lista não estritamente ordenada** (ex.: card importado com data antiga no meio): a mesma chave pode reaparecer depois de outra; os ids dos títulos precisam continuar únicos para o `keyExtractor`. Teste em Task 1.
3. **Virada de ano na semana** (semana de 29 dez a 4 jan): um único título, e o ano aparece em cada ponta que não for do ano atual. Teste em Task 1.
4. **Valor salvo corrompido/desconhecido no AsyncStorage:** cai no padrão `'year'` sem erro. Teste em Task 2.
5. **Busca/Tipo/Arquivados ativos com agrupamento:** os títulos refletem só os cards exibidos, e uma lista vazia não gera títulos. Teste em Task 1 (lista vazia) e checagem manual em Task 4.

---

### Task 1: Agrupamento e formatação dos títulos

**Files:**
- Create: `src/lib/library/dateGrouping.ts`
- Test: `src/tests/lib/library/dateGrouping.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type DateGrouping = 'none' | 'day' | 'week' | 'month' | 'year';
  export const DATE_GROUPINGS: readonly DateGrouping[]; // ['none','day','week','month','year']
  export const DEFAULT_DATE_GROUPING: DateGrouping; // 'year'
  export type BoardDateHeader = {
    kind: 'date-header';
    id: string;               // `date-header:${periodKey}` e, se repetir, `:${n}` (n = 2, 3, ...)
    grouping: Exclude<DateGrouping, 'none'>;
    start: Date | null;       // início do período (00:00 local); null = "Sem data"
    end: Date | null;         // último dia do período (00:00 local); null = "Sem data"
  };
  export type BoardRow = LibraryItem | BoardDateHeader;
  export function isDateHeader(row: BoardRow): row is BoardDateHeader;
  export function buildBoardRows(items: LibraryItem[], grouping: DateGrouping, options: { mondayFirst: boolean }): BoardRow[];
  export function formatDateHeader(header: BoardDateHeader, options: { language: 'pt' | 'en'; now: Date }): string;
  ```

- [ ] **Step 1: Criar a branch** `git checkout -b feat/board-date-grouping` no checkout local.

- [ ] **Step 2: Escrever os testes que falham** (`setActiveLanguage('en')` no `beforeEach`; itens mínimos com `id`, `type: 'note'`, `createdAt`; datas construídas em horário local):

  - `buildBoardRows(items, 'none', …)` retorna exatamente `items` (mesma ordem, sem títulos).
  - `buildBoardRows([], 'year', …)` retorna `[]`.
  - `'year'`: itens de 2026-12-05, 2026-03-01, 2025-07-10 → `[header 2026, item, item, header 2025, item]`; ids `date-header:2026` e `date-header:2025`.
  - `'month'`: 2026-12-05 e 2026-12-01 ficam sob um título; 2026-11-30 abre outro.
  - `'week'` com `mondayFirst: true`: 2026-12-06 (domingo) e 2026-11-30 (segunda) no mesmo título, com `start` = 2026-11-30 e `end` = 2026-12-06; com `mondayFirst: false`, 2026-12-06 abre um título novo (`start` = 2026-12-06).
  - `'day'`: dois itens no mesmo dia em horários diferentes ficam sob um título.
  - Ordem preservada: `rows.filter(r => !isDateHeader(r))` é igual a `items` em todas as frequências.
  - `createdAt` inválido (`''` e `'not-a-date'`): o item aparece sob um título com `start === null`, id `date-header:undated`.
  - Chave repetida não adjacente (2026, 2025, 2026) → ids `date-header:2026`, `date-header:2025`, `date-header:2026:2`.
  - `formatDateHeader`, com `now` = 2026-12-06 12:00:
    - year 2026 → `'2026'` (en e pt).
    - month dez/2026 → en `'December 2026'`, pt `'Dezembro de 2026'`.
    - week 2026-11-30..2026-12-06 → en `'Nov 30 – Dec 6'`, pt `'30 nov – 6 dez'`.
    - week 2025-12-29..2026-01-04 → en `'Dec 29, 2025 – Jan 4'`, pt `'29 dez 2025 – 4 jan'`.
    - day 2026-12-06 → `'Today'` / pt `'Hoje'`; 2026-12-05 → `'Yesterday'` / `'Ontem'`; 2026-12-03 → en `'Thursday, December 3'`, pt `'Quinta-feira, 3 de dezembro'`; 2025-12-03 → en `'Wednesday, December 3, 2025'`, pt `'Quarta-feira, 3 de dezembro de 2025'`.
    - undated → `'No date'` / `'Sem data'`.

- [ ] **Step 3: Rodar e ver falhar:** `bun run test src/tests/lib/library/dateGrouping.test.ts` → FAIL (módulo não existe).

- [ ] **Step 4: Implementar `src/lib/library/dateGrouping.ts`.**
  - Usar `validDate` e `localDayKey` de `@/lib/library/activity`.
  - Chave do período: ano `YYYY`; mês `YYYY-MM`; semana = `localDayKey(start)` da semana; dia = `localDayKey`.
  - Percorrer os itens em ordem e emitir um título sempre que a chave mudar em relação ao item anterior (nunca reordenar). Contar ocorrências por chave para o sufixo `:n`.
  - Formatação via `toLocaleDateString(getLocaleForLanguage(language), …)` e `translate('Today' | 'Yesterday' | 'No date')`. Mês e dia: primeira letra maiúscula. Semana: em pt `${dia} ${mês curto em minúsculas sem ponto}`, em en `${Mês curto} ${dia}`; acrescentar o ano (`' 2025'` em pt, `', 2025'` em en) a cada ponta cujo ano ≠ `now.getFullYear()`. Dia: incluir `year: 'numeric'` só quando o ano ≠ ano atual.
  - Adicionar ao `catalog.ts`: `Today: 'Hoje'`, `Yesterday: 'Ontem'`, `'No date': 'Sem data'`.

- [ ] **Step 5: Rodar e ver passar:** `bun run test src/tests/lib/library/dateGrouping.test.ts` → PASS.

- [ ] **Step 6: Commit** `feat(board): group board rows by date`.

### Task 2: Preferência salva no aparelho

**Files:**
- Create: `src/lib/boardViewPreferences.ts`
- Create: `src/hooks/useBoardDateGrouping.ts`
- Test: `src/tests/lib/boardViewPreferences.test.ts`

**Interfaces:**
- Consumes: `DateGrouping`, `DATE_GROUPINGS`, `DEFAULT_DATE_GROUPING` (Task 1).
- Produces:
  ```ts
  export const BOARD_DATE_GROUPING_KEY = '@locus_board_date_grouping';
  export function parseDateGrouping(value: string | null): DateGrouping;
  export function useBoardDateGrouping(): { dateGrouping: DateGrouping; setDateGrouping: (value: DateGrouping) => void };
  ```

- [ ] **Step 1: Testes que falham** (seguir o estilo de `src/tests/lib/articleReaderPreferences.test.ts`):
  - `parseDateGrouping(null)` → `'year'`; `parseDateGrouping('week')` → `'week'`; `parseDateGrouping('none')` → `'none'`; `parseDateGrouping('decade')` → `'year'`; `parseDateGrouping('{"x":1}')` → `'year'`.
  - Hook (`renderHook`): começa em `'year'`; com `'month'` salvo no AsyncStorage mock, passa a `'month'` após carregar; `setDateGrouping('day')` atualiza o estado e chama `AsyncStorage.setItem('@locus_board_date_grouping', 'day')`.

- [ ] **Step 2: Rodar e ver falhar:** `bun run test src/tests/lib/boardViewPreferences.test.ts` → FAIL.

- [ ] **Step 3: Implementar.** Valor salvo como string pura (não JSON). O hook começa em `DEFAULT_DATE_GROUPING` (é o padrão, então não há salto visual na primeira abertura), lê no mount e ignora erro de leitura/escrita silenciosamente.

- [ ] **Step 4: Rodar e ver passar.**

- [ ] **Step 5: Commit** `feat(board): persist date grouping preference`.

### Task 3: Menu de filtros em seções

**Files:**
- Modify: `src/components/board/BoardFilters.tsx`
- Modify: `src/lib/i18n/catalog.ts`
- Test: `src/tests/components/board/BoardFilters.test.tsx`

**Interfaces:**
- Consumes: `DateGrouping`, `DATE_GROUPINGS` (Task 1).
- Produces: novas props em `BoardFilters`: `dateGrouping: DateGrouping; onSelectDateGrouping: (value: DateGrouping) => void`. `FilterPage` ganha `'grouping'`.

- [ ] **Step 1: Atualizar/escrever os testes** (adicionar as duas props ao `renderFilters` com `dateGrouping: 'year'`):
  - Menu principal: `getAllByRole('menuitem')` passa de 3 para 4, na ordem `Group by date: Year`, `Type: All`, `Archived`, `Clear filters`.
  - Há dois divisores no menu principal: `getAllByTestId('board-filters-divider')` tem tamanho 2.
  - Abrir `Group by date: Year` mostra `board-filters-grouping` com `Back to filters` + 5 opções (`Don't group`, `Day`, `Week`, `Month`, `Year`), com `Year` `selected: true`.
  - Escolher `Week` chama `onSelectDateGrouping('week')` e fecha o menu.
  - Escolher `Year` quando já é `Year` chama `onSelectDateGrouping('year')` (não alterna para "nenhum").
  - Com `dateGrouping: 'none'` e sem filtros, o botão continua `selected: false` e o detalhe é `Group by date: Don't group`.

- [ ] **Step 2: Rodar e ver falhar:** `bun run test src/tests/components/board/BoardFilters.test.tsx` → FAIL.

- [ ] **Step 3: Implementar.**
  - Ordem do menu principal: [Visualizações] `Group by date` (ícone `CalendarDays`, `opensSubmenu`, detalhe = rótulo da frequência) → divisor → [Filtros] `Type`, `Archived` → divisor → [Opções] `Clear filters`. Divisores reutilizam `<View className="mx-4 my-1 h-px bg-gray4" />` com `testID="board-filters-divider"`.
  - Submenu `grouping`: lista própria (não `FilterOptions`, que tem "All" e alterna para null), ícone `Check` na opção atual; escolher sempre chama `onSelectDateGrouping(value)` e fecha.
  - `hasActiveFilter` do componente não considera `dateGrouping`.
  - `accessibilityLabel` do painel: `'Group by date'` na página `grouping`.
  - Catálogo pt: `'Group by date': 'Agrupar por data'`, `"Don't group": 'Não agrupar'`, `Day: 'Dia'`, `Week: 'Semana'`, `Month: 'Mês'`, e confirmar `Year: 'Ano'`.

- [ ] **Step 4: Rodar e ver passar.**

- [ ] **Step 5: Commit** `feat(board): add group by date to filter menu sections`.

### Task 4: Títulos de data na lista do board

**Files:**
- Create: `src/components/board/BoardDateHeader.tsx`
- Modify: `src/app/(tabs)/board.tsx`
- Test: `src/tests/components/board/BoardDateHeader.test.tsx`

**Interfaces:**
- Consumes: `buildBoardRows`, `isDateHeader`, `formatDateHeader`, `BoardRow`, `BoardDateHeader` (Task 1); `useBoardDateGrouping` (Task 2); props novas de `BoardFilters` (Task 3).
- Produces: `export function BoardDateHeader({ header }: { header: BoardDateHeader }): JSX.Element` (tipo do header importado como `BoardDateHeader as BoardDateHeaderRow` para evitar colisão de nome).

- [ ] **Step 1: Teste que falha:** renderizar `BoardDateHeader` com um header de ano 2026 mostra o texto `'2026'` e tem `accessibilityRole="header"`; com header undated em pt mostra `'Sem data'`.

- [ ] **Step 2: Rodar e ver falhar.**

- [ ] **Step 3: Implementar o componente.** Texto em `font-sans-medium text-base text-gray11`, alinhado à esquerda com o padding dos cards (`px-2`, `pt-2 pb-3`); `now` = `new Date()` no render; idioma via `useLocalization()`.

- [ ] **Step 4: Integrar em `board.tsx`.**
  - `const { dateGrouping, setDateGrouping } = useBoardDateGrouping();`
  - `const boardRows = useMemo(() => buildBoardRows(displayedItems, dateGrouping, { mondayFirst: language === 'pt' }), [displayedItems, dateGrouping, language]);`
  - FlashList: `FlashList<BoardRow>`, `data={boardRows}`, `getItemType={(row) => isDateHeader(row) ? 'date-header' : 'card'}`, `overrideItemLayout={(layout, row) => { if (isDateHeader(row)) layout.span = 2; }}`. `boardListRef` passa a `FlashListRef<BoardRow>`.
  - `renderItem`: se `isDateHeader(item)`, renderizar `<BoardDateHeader header={item} />`; senão o card atual sem mudanças.
  - `keyExtractor(row: BoardRow)`: `row.id` (os ids de título já são únicos e prefixados).
  - `totalItems`/`reportItemCol` passam a usar `boardRows.length` (índices agora são de linhas).
  - Nada que depende de `displayedItems` para seleção, contagem ou estado vazio muda; `ListEmptyComponent` continua valendo porque lista vazia gera zero linhas.
  - Passar `dateGrouping={dateGrouping}` e `onSelectDateGrouping={setDateGrouping}` ao `BoardFilters`. `clearFilters`/`resetBoardFilters` não tocam no agrupamento.

- [ ] **Step 5: Verificar.**
  - `bun run test src/tests/components/board src/tests/lib/library/dateGrouping.test.ts src/tests/lib/boardViewPreferences.test.ts src/tests/hooks/useBoardFilters.test.tsx` → PASS.
  - `bunx tsc --noEmit` → sem erros novos em relação à branch base.
  - `bun run lint` → sem erros novos.
  - Manual (Diego, simulador iOS): padrão por ano com títulos; trocar para Dia/Semana/Mês/Não agrupar; fechar e abrir o app mantém a escolha; com busca e filtro de Tipo os títulos acompanham; modo de edição e seleção continuam funcionando; cards fixados seguem no topo; nenhum card de uma seção aparece ao lado do título de outra.

- [ ] **Step 6: Commit** `feat(board): show date section headers in the board`. Incluir também o spec e este plano (`docs/superpowers/specs/…`, `docs/superpowers/plans/…`) no primeiro commit da branch, se ainda não estiverem.
