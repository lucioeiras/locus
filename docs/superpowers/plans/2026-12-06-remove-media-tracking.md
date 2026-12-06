# Remover o gerenciamento de mídia — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tirar status de andamento, avaliações, logs e estatísticas de consumo, mantendo os cards de mídia como informação.

**Architecture:** Remoção de cima para baixo apoiada nos tipos: os campos saem de `types.ts`, o `parseItem` descarta os campos legados e o TypeScript aponta cada uso a apagar. Componentes e libs que só existiam para isso são excluídos com seus testes.

**Tech Stack:** Expo SDK 57, React Native, TypeScript, Jest + RNTL, Bun.

**Spec:** `docs/superpowers/specs/2026-12-06-remove-media-tracking-design.md`

## Global Constraints

- Base: `feat/reading-mode` (o `main` está 25 commits atrás). Branch: `claude/project-thread-twee5s`.
- Nenhuma migração que reescreva JSONs. Campos legados são descartados no parse.
- Manter: aba Revisar, calendário e heatmap de cards adicionados, todos os tipos de card.
- Validar com `bunx tsc --noEmit`, `bun run lint` e Jest. A branch base já tem 22 suítes falhando; nenhuma suíte nova pode passar a falhar.

## Review Focus

1. JSON antigo com `progressStatus`, `completedAt`, `review`, `readingLogs`, `playLogs` carrega sem erro e sem esses campos.
2. Série antiga com `seasons[].progressStatus`/`review` carrega com temporadas só informativas.
3. Editar um card antigo (ex.: tags) não reintroduz nem quebra por causa dos campos legados.
4. Notas que estavam vinculadas a logs continuam aparecendo como notas normais.
5. Aba Revisar inclui cards que antes eram excluídos por estarem "em andamento"/"concluídos".

---

### Task 1: Esquema e parsing

**Files:** `src/lib/library/types.ts`, `parse.ts`, `storage.ts`, `activity.ts`, `organize.ts`; excluir `gameLogs.ts`, `logActivity.ts`, `readingActivity.ts` e seus testes. Test: `src/tests/lib/library/parse.test.ts`.

**Produces:** tipos sem `MEDIA_PROGRESS_STATUSES`, `MediaProgressStatus`, `MediaReview`, `BookReadingLog`, `GamePlayLog`; `TvShowSeason` sem `progressStatus`/`completedAt`/`review`. `activity.ts` mantém só `getLibraryActivity(items, year) => { byDay, years, total }` e helpers de data (`validDate`, `parseDayKey`). `organize.ts` sem `STATUS_FOLDERS`/`matchesStatus`.

- [ ] Teste `strips legacy tracking fields`: parse de book/movie/game/article/youtube com os cinco campos retorna objeto sem nenhum deles; tvshow com `seasons[0].progressStatus` e `review` retorna temporada sem essas chaves.
- [ ] Rodar e ver falhar.
- [ ] Implementar: `parseItem` apaga `progressStatus`, `completedAt`, `review`, `readingLogs`, `playLogs` de qualquer item e as chaves por temporada; `add*ToLibrary` param de gravar `progressStatus`; `updateItemInLibrary` perde o bloco de `completedAt` e apaga esses campos do `updatedRaw`.
- [ ] Rodar o teste, depois commit.

### Task 2: Cards e detalhe

**Files:** `components/cards/*` (excluir `ProgressStatus.tsx`), `card/CardDetailContent.tsx`, `CardActions.tsx`, `CardPreview.tsx`, `TvShowSeasons.tsx`; excluir `CardReview.tsx`, `components/books/`, `components/games/` e testes correspondentes.

- [ ] Ajustar `TvShowSeasons.test.tsx`: temporadas mostram nome, episódios e data; não há controle de status.
- [ ] Remover selos, pílula de status, logs, ações "Log play"/"Log reading" e avaliação.
- [ ] Rodar testes de `components/card` e `components/cards`, commit.

### Task 3: Board, busca, pastas e Revisar

**Files:** `app/(tabs)/board.tsx`, `review.tsx`, `folders.tsx`, `components/board/BoardFilters.tsx`, `hooks/useBoardFilters.ts`, `menus/SearchBar.tsx`, `organize/FolderTile.tsx`.

- [ ] Ajustar `useBoardFilters.test.tsx` e `ReviewScreen.test.tsx`: sem filtro de status; Revisar inclui card com `progressStatus` legado.
- [ ] Remover filtros e pastas de status; Revisar filtra só `!isArchived`.
- [ ] Rodar testes afetados, commit.

### Task 4: Perfil

**Files:** `app/(tabs)/profile.tsx`; excluir `profile/Completion*.tsx`, `LogActivityCalendarSection.tsx`, `activity/LogCalendarGrid.tsx` (se sem uso) e testes.

- [ ] Ajustar `ProfileScreen.test.tsx`: mostra "Added cards" e heatmap; não mostra "Completed cards".
- [ ] Implementar, rodar, commit.

### Task 5: Textos e documentação

- [ ] Remover chaves sem uso de `lib/i18n/catalog.ts`.
- [ ] Atualizar README.md e AGENTS.md (andamento, avaliações, diário de leitura).
- [ ] `bunx tsc --noEmit`, `bun run lint`, Jest completo comparado à linha de base; commit.
