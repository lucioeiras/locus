# Implementações da revisão — 03/11/2026

Implementações nas seis issues criadas pela revisão, na branch `feat/reading-mode`. Os commits são locais, sem push. O trabalho preexistente de resumo de artigos por IA foi preservado e mantido fora destes commits, inclusive nos arquivos compartilhados de armazenamento, contexto e traduções.

## Alterações e commits

| Issue                                                | Implementação                                                                                                                                                                                                                                                                                                                          | Commits                         |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| [#84](https://github.com/lucioeiras/locus/issues/84) | Backup completo em disco antes da exclusão, incluindo Markdown e mídias compartilhadas. Falhas parciais mantêm cópias para tentar novamente. JSON é publicado na restauração após suas mídias. O board e a revisão preservam a ação de restaurar após erro, bloqueiam tentativas duplicadas e isolam operações da biblioteca anterior. | `8369cf0`, `9977776`, `1faf06a` |
| [#85](https://github.com/lucioeiras/locus/issues/85) | Uma fila por URI normalizada do diretório para edições individuais, lotes, relacionamentos, carregamento/migrações de artigos, exclusões, restaurações e importações. Rollback inclui JSON/Markdown, invalida o cache e termina antes da próxima operação. Os helpers internos evitam reenfileirar o próprio lote.                     | `7903717`, `9977776`            |
| [#86](https://github.com/lucioeiras/locus/issues/86) | Fila de itens recebidos, progresso dentro dos formulários, indicação de incompatíveis, ação explícita de pular e confirmação para descartar o restante. Erro de salvamento mantém o formulário e os itens restantes. O destino fica vinculado à biblioteca original.                                                                   | `003c5bd`                       |
| [#87](https://github.com/lucioeiras/locus/issues/87) | Prazo finito cobrindo cabeçalhos e corpo, cancelamento e erros seguros compartilhados entre ISBN, TMDB, RAWG, iTunes, letras e metadados de páginas. Filmes, séries e música distinguem falha de busca vazia e oferecem nova tentativa sem apagar a consulta.                                                                          | `c3de3ab`                       |
| [#88](https://github.com/lucioeiras/locus/issues/88) | Leituras limitadas a oito em paralelo, consultas de IDs para reutilizar cartões carregados e agrupamento de refreshes sobrepostos em uma leitura atual mais uma final. Benchmark opt-in, fixtures sintéticas e resultados registrados.                                                                                                 | `4b0bad5`                       |
| [#89](https://github.com/lucioeiras/locus/issues/89) | Captura, filtros e seleção/operações extraídos do board. Contextos separados para dados, busca e ações estáveis de busca, com API `useLibrary` mantida por compatibilidade. Consumidores de dados não precisam assinar cada mudança de texto. Respostas antigas de carregamento não substituem a biblioteca atual.                     | `85731ec`                       |

O commit `99029ed` registra também as correções simples da etapa anterior: aviso de exclusão traduzido e adaptável, acessibilidade da busca, respostas obsoletas de filmes/séries e salvamento usando detalhes já carregados. A checagem do snapshot dos commits identificou uma chave de tradução duplicada durante a separação dos hunks; `1faf06a` corrige o problema.

## Contratos e recuperação

- `DeletedItemBackup` continua aceitando os payloads antigos com bytes. Os novos payloads referenciam cópias em `.locus-trash/<lote>/`, identificam a biblioteca e incluem o JSON do cartão. Um `manifest.json` registra as referências e os caminhos originais relativos.
- A mesma mídia é copiada uma vez por lote, mesmo se compartilhada. Ela é mantida no backup mesmo quando ainda pertence a outro cartão, permitindo restaurar lotes independentemente. Arquivos usados por cartões mantidos não são apagados.
- `LibraryRecoveryError` informa os backups restantes para recuperação e os IDs envolvidos. As cópias não são descartadas em caso de falha; a interface mantém a ação de tentar novamente.
- Restauração não sobrescreve um JSON alterado desde a exclusão. Arquivos locais já existentes são preservados. A exclusão verifica novamente o conteúdo do JSON antes de apagá-lo.
- Backups bem-sucedidos são liberados ao restaurar ou encerrar a janela normal de desfazer. Exclusões sem ação de desfazer e limpeza automática de arquivados liberam seus backups ao concluir.
- Se o app fechar ou a biblioteca mudar enquanto há uma recuperação pendente, as cópias permanecem na pasta oculta. A retomada automática desses manifestos ao abrir o app não foi implementada; a recuperação desses casos exige consultar o manifesto e as cópias na pasta da biblioteca.
- A fila coordena operações do app; outros programas e serviços de sincronização não adquirem esse bloqueio.
- Não houve migração do esquema dos cartões, novas dependências nem alterações nativas. A extração de hooks fica fora de `src/app/`.

## Evidências de desempenho

O benchmark foi executado com autorização explícita do usuário, em processo separado, sequencialmente, com 100, 1.000 e 10.000 cartões sintéticos. Ele usa as funções de armazenamento/busca com adaptadores de filesystem e SQLite locais, sem renderer, Hermes ou dispositivo.

Com 10.000 cartões, na execução registrada:

- Busca média: 60,6 → 19,9 ms.
- Leituras simultâneas: 10.001 → 8.
- RSS amostrado: 406,5 → 328,9 MiB.
- Todos os cartões válidos, o JSON inválido e o download pendente foram preservados nos resultados.

Os [resultados e limitações](benchmarks/library-2026-11-03.md) e os [dados brutos](benchmarks/library-2026-11-03.json) estão registrados. Esses números não demonstram FPS nem tempo até primeira tela em iOS/Android. O cenário ainda apresentou atraso de até 274,8 ms no loop de eventos; o perfil nativo permanece necessário.

## Validação

- Lint e typecheck aprovados no workspace e em um snapshot só dos arquivos commitados, sem depender das alterações locais de IA.
- `git diff --check` aprovado.
- Testes escritos/atualizados para concorrência, rollback, backups/restauração parcial e compartilhada, processamento múltiplo, prazo do corpo da resposta, cancelamento, falhas de busca, isolamento de biblioteca e consumidores dos contextos.
- Acrescentado cenário Maestro para consumo de deep link de captura; ajustada a mensagem esperada do fluxo de exclusão/restauração.
- **Jest, testes do editor e Maestro não foram executados**, conforme a instrução do usuário nesta conversa. A autorização adicional foi somente para o benchmark isolado.
- **Não houve validação em simulador/dispositivo**, compartilhamento nativo, permissões de pasta, grandes vídeos/PDFs, leitor de tela ou perfil de renders em React Native.

As issues continuam abertas para revisão/merge e validação. Os testes de isolamento dos contextos incluem contagem de commits de renderização, mas não foram executados; não há alegação de redução medida de renders. Priorizar as suítes das áreas alteradas quando a execução de testes for autorizada, depois os fluxos nativos e o perfil em development/release build.
