# Revisão técnica e de experiência — 03/11/2026

Revisão estática dos principais fluxos e componentes do Locus, priorizando integridade dos dados, falhas, uso offline, responsividade e acessibilidade. Não representa validação visual em dispositivo, auditoria de segurança completa nem medição de desempenho. Alterações locais preexistentes, incluindo resumo de artigos por IA, foram preservadas.

## Correções aplicadas

- Mensagem de exclusão traduzida por inteiro, com singular/plural, em português e inglês. O aviso tem largura limitada à tela, espaçamento menor e quebra de linha entre mensagem e ação Restaurar.
- Campo de busca do board com nome acessível e ação de limpar identificada como botão. Busca de filmes com nome acessível traduzido e resultados identificados como botões.
- Buscas de filmes e séries descartam respostas e erros obsoletos; limpam o debounce ao limpar, fechar, ocultar ou desmontar o formulário. Respostas de detalhes também são invalidadas para não repor uma seleção depois do fechamento ou de uma nova consulta.
- Salvamento de filmes e séries usa os detalhes já carregados, sem exigir nova consulta ao TMDB. Falhas de armazenamento preservam a seleção para tentar novamente; sucesso fecha e limpa o formulário.

Não foram adicionadas dependências, alterados esquemas de arquivos ou modificados módulos nativos.

## Revisão por domínio

| Domínio                                | Código inspecionado e constatações                                                                                                                                                                                                                                                                                                      | Encaminhamento                                                                                                                                                       |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entrada, seleção e troca de biblioteca | `src/app/index.tsx`, `src/app/settings.tsx`, `src/hooks/useLibrary.tsx` e acesso nativo a pastas. O carregamento já tem identificação de requisição; a seleção de pasta converte qualquer falha em cancelamento. A interface TypeScript de bookmarks não é implementada pelo módulo Android.                                            | Complemento na [#15](https://github.com/lucioeiras/locus/issues/15); validar permissões, reinício e recuperação em development builds.                               |
| Captura e compartilhamento             | Formulários de mídia e `src/app/handle-share.tsx`. Corrigidas concorrência de buscas de filmes/séries e consulta redundante ao salvar. O compartilhamento usa somente o primeiro payload compatível e limpa todos ao finalizar.                                                                                                         | [#86](https://github.com/lucioeiras/locus/issues/86).                                                                                                                |
| Board, busca e filtros                 | `src/app/(tabs)/board.tsx`, menus, cache SQLite e organização. O board já usa FlashList; consultas síncronas e parsing na busca merecem medição. Captura, filtros, seleção e animações estão concentrados na tela.                                                                                                                      | [#88](https://github.com/lucioeiras/locus/issues/88) e [#89](https://github.com/lucioeiras/locus/issues/89).                                                         |
| Pastas e relacionamentos               | Tela de pastas, `RelatedCardsPicker`, `SourcePicker`, `organize.ts` e persistência. Há tratamento de erro e proteção contra sobrescrever o rascunho de relacionamentos; exclusão de pasta e remoção de tags são operações distintas. Estados vazios do seletor de relacionamentos estão diretamente em inglês.                          | Coordenação na [#85](https://github.com/lucioeiras/locus/issues/85); tradução/estados vazios complementados na [#44](https://github.com/lucioeiras/locus/issues/44). |
| Detalhes, leitores e editor            | Rota de detalhes, conteúdo do cartão, leitores de artigo/PDF, prévia de música, formulário de nota, bridge e sessão do editor. O editor preserva o Markdown original até uma edição e desconecta a bridge ao desmontar. A prévia web de PDF e a ausência de módulo nativo resultam apenas em ícone, sem explicação/ação de recuperação. | Complemento na [#44](https://github.com/lucioeiras/locus/issues/44); validar leitores, teclado e descarte de rascunhos em dispositivo.                               |
| Progresso, avaliações e atividade      | Perfil, calendários de leitura/jogo, avaliação e agregações de atividade. Há nomes acessíveis para progresso e registros; áreas de meia estrela são estreitas (`w-1/2` dentro de `w-10`, altura `h-7`). Não houve interação por leitor de tela ou medição de alvos.                                                                     | Validar estrelas com VoiceOver/TalkBack, fontes ampliadas e toque antes de redesenhar os controles.                                                                  |
| Configurações, tema e IA               | Configurações, providers de tema/idioma, revisão de cartões, sessão de tags e armazenamento de configurações de IA. Há armazenamento seguro de chaves, cancelamento da revisão ao mudar fonte/configuração e fila de novas tentativas específica de IA. O trabalho local de resumo de artigos não foi reestruturado.                    | Manter essas proteções; testes usam mocks, sem provedores ao vivo.                                                                                                   |
| Persistência e cache                   | Parsing, carregamento, atualizações individuais/em lote, relacionamentos e exclusão/restauração. A exclusão pode prosseguir após falha de backup; o board descarta o backup antes de confirmar restauração. Gravações individuais e filas de lote/relacionamentos não têm coordenação única.                                            | [#84](https://github.com/lucioeiras/locus/issues/84) e [#85](https://github.com/lucioeiras/locus/issues/85).                                                         |
| Metadados externos                     | ISBN, TMDB, RAWG, iTunes e extração de páginas. Prazos e cancelamento não são uniformes; falhas de busca podem aparecer como ausência de resultados.                                                                                                                                                                                    | [#87](https://github.com/lucioeiras/locus/issues/87).                                                                                                                |
| Integrações nativas e plataformas      | Módulos locais de acesso à biblioteca/transcrição e entradas de controles/deep links. Há diferenças de capacidades entre iOS, Android e web que exigem validação real. Não houve build nem alterações nativas.                                                                                                                          | [#15](https://github.com/lucioeiras/locus/issues/15); preservar fallback por capacidade, sem presumir paridade de APIs.                                              |

## Issues criadas

As issues abertas foram consultadas antes da criação. O nome antigo `lucioeiras/anything` redireciona para `lucioeiras/locus`; o remoto local foi mantido.

| Prioridade | Issue                                                                                                               |
| ---------- | ------------------------------------------------------------------------------------------------------------------- |
| Alta       | [#84 — Exclusão e restauração resistentes a falhas](https://github.com/lucioeiras/locus/issues/84)                  |
| Alta       | [#85 — Coordenação de gravações e consistência entre arquivos/cache](https://github.com/lucioeiras/locus/issues/85) |
| Alta       | [#86 — Preservar todos os itens compartilhados](https://github.com/lucioeiras/locus/issues/86)                      |
| Média      | [#87 — Prazos, cancelamento e erros de metadados](https://github.com/lucioeiras/locus/issues/87)                    |
| Média      | [#88 — Medir e otimizar bibliotecas grandes](https://github.com/lucioeiras/locus/issues/88)                         |
| Média      | [#89 — Separar responsabilidades do board/contexto](https://github.com/lucioeiras/locus/issues/89)                  |

Cada issue inclui evidências, impacto, comportamento esperado e critérios de aceite. Riscos de concorrência e gargalos estão identificados como pontos a reproduzir/medir, sem alegação de benchmark ou falha reproduzida em dispositivo.

## Validação

- Acrescentados testes para tradução completa/plural e ações acessíveis, além de cenários compartilhados dos formulários de filmes/séries: respostas fora de ordem, erro antigo durante busca nova, limpeza, debounce, fechamento, ocultação, desmontagem, detalhes tardios, salvar sem segunda consulta externa e tentar novamente após erro de armazenamento.
- Testes Jest, editor e Maestro **não executados**, conforme instrução do usuário nesta conversa.
- `bun run lint`: aprovado após corrigir os apontamentos encontrados durante a implementação.
- `bunx tsc --noEmit`: aprovado.
- `git diff --check`: aprovado.
- Layout do aviso em tela pequena/fontes ampliadas, foco/teclado, leitor de tela, permissões de pastas e compartilhamento nativo ainda precisam de validação visual/funcional em dispositivo. Não foram feitas chamadas reais às APIs de metadados/IA.

Para uma próxima validação expressamente autorizada, começar pelos testes de `RestoreToast`, `SearchBar`, `MediaCatalogModals` e `NewTvShowModal`, antes de ampliar a suíte. Para UX, exercitar os dois idiomas, tela de 320 px, fonte ampliada, rede lenta/offline e erro de gravação.

## Implementações posteriores

As seis issues receberam implementações em commits locais separados. O [registro de implementação](app-review-implementation-2026-11-03.md) descreve as alterações, os commits e as validações pendentes. O [benchmark local](benchmarks/library-2026-11-03.md) registra a comparação antes/depois com bibliotecas sintéticas. As constatações acima descrevem o estado da revisão inicial.
