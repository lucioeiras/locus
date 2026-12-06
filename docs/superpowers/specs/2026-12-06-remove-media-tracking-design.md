# Remover o gerenciamento de mídia

Data: 06/12/2026 · Aprovado por Diego no thread do projeto.

## Intenção

O Locus deve voltar a ser um lugar para salvar coisas. Filmes, séries, livros e
jogos continuam existindo como cards (capa, sinopse, elenco, autores, temporadas
como informação), mas sem acompanhamento de consumo.

## O que sai

- Status de andamento (`want`, `in-progress`, `completed`, `abandoned`) em todos os
  tipos, inclusive artigos e YouTube: selo nos cards, seletor no detalhe, pastas
  automáticas de status, filtros de status no board e na busca.
- Nota com estrelas e comentário (`CardReview`).
- Logs de leitura (livros) e logs de jogo, com seus modais e calendários.
- Status e nota por temporada de série. Temporadas viram só informação
  (nome, nº de episódios, data, pôster, sinopse).
- No perfil: gráfico de concluídos, filtros por tipo, linha do tempo de
  concluídos e calendário de logs.

## O que fica

- A aba Revisar (arrastar para manter ou apagar). Ela deixa de filtrar por status
  e passa a considerar todos os cards não arquivados.
- No perfil: o calendário de "cards adicionados" e o heatmap de adições.
- Todos os tipos de card e as buscas de metadados (TMDB, RAWG, Google Books etc.).

## Dados existentes

Os JSONs antigos podem ter `progressStatus`, `completedAt`, `review`,
`readingLogs`, `playLogs` e status por temporada. O parsing passa a ignorar
esses campos ao carregar, e eles somem dos tipos. Não há migração que reescreva
arquivos: um card só perde esses campos no disco quando for salvo de novo por
outra edição. Notas vinculadas a logs continuam existindo como notas normais.

## Abordagens consideradas

1. **Remover de verdade (escolhida):** apagar componentes, libs, testes e campos
   dos tipos; o parse descarta os campos legados. Código menor e coerente com o
   novo foco.
2. Esconder a interface e manter tipos/lógica. Menos trabalho agora, mas deixa
   código morto e testes de algo que não existe mais.
3. Migração que reescreve todos os JSONs removendo os campos. Mexe em arquivos
   do usuário sem necessidade; ignorar no parse já basta.

## Deixado para quem implementa

- Ajustar textos do catálogo i18n removendo chaves que deixarem de ser usadas.
- Atualizar README, AGENTS.md e CLAUDE.md onde descrevem andamento, avaliações
  e diário de leitura.
