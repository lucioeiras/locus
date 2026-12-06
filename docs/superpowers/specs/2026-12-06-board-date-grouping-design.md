# Agrupar o board por data

Data: 06/12/2026 · Aprovado por Diego no thread do projeto.

## Intenção

Dar uma forma alternativa de ver o board, para quem prefere enxergar os cards
ao longo do tempo. Não é filtro: o board continua mostrando os mesmos cards, só
separados em seções com um título de data.

## Objetivos

- Opção "Agrupar por data" com frequências *Não agrupar*, *Dia*, *Semana*, *Mês*
  e *Ano*. Vem ligada por padrão, em *Ano*.
- A data de cada card é a data em que ele foi adicionado (`createdAt`). O board já
  vem ordenado assim, do mais novo para o mais antigo.

## Fora do escopo

- Nenhum card some e a ordem não muda. O agrupamento não conta como filtro ativo.
- Títulos fixos no topo (sticky): ficam fora por enquanto.
- Opção por pasta: a escolha é uma só para o app inteiro.

## Menu de filtros

O dropdown passa a ter três seções separadas por linha:

1. **Visualizações:** "Agrupar por data", com submenu (*Não agrupar*, *Dia*,
   *Semana*, *Mês*, *Ano*). O detalhe à direita mostra a frequência atual.
2. **Filtros:** Tipo, Arquivados.
3. **Opções:** Limpar filtros.

"Limpar filtros" não mexe no agrupamento. O botão de filtros não fica marcado
como "ativo" só porque o agrupamento está ligado.

## Comportamento no board

- Títulos de seção:
  - Ano: "2026"
  - Mês: "Dezembro de 2026"
  - Semana: "30 nov – 6 dez", com o início da semana seguindo o idioma do aparelho
  - Dia: "Hoje", "Ontem", depois "Sábado, 5 de dezembro" (com ano quando não for o ano atual)
  - Todos traduzidos via `catalog.ts` e formatação de data do locale ativo.
- Seções sem cards não aparecem.
- Os títulos rolam junto com os cards.
- O agrupamento vale também com busca, filtro de Tipo e Arquivados ativos.
- Cards fixados continuam no topo, fora das seções, como hoje.
- A escolha fica salva no aparelho (AsyncStorage, no padrão de
  `articleReaderPreferences.ts`) e vale para todas as pastas.

## Abordagens consideradas

- **Escolhida: títulos como itens da própria lista.** A lista do board
  (FlashList masonry, 2 colunas) recebe itens de título que ocupam as duas
  colunas (`overrideItemLayout` com `span = 2`). O masonry posiciona o título
  abaixo da coluna mais alta, então nenhum card vaza para outra seção. Mantém
  virtualização, rolagem única, seleção em modo de edição e pull-to-refresh.
- Descartada: uma grade por seção dentro de um ScrollView. Renderiza todos os
  cards de uma vez e trava com "Dia" em bibliotecas grandes.
- Descartada: SectionList. Não tem masonry, perderia o layout atual.

## Fica a cargo de quem implementar

- Formato exato do componente de título (seguir tipografia e cores do tema).
- Como adaptar a lógica de índices/colunas da grade (`lastIndices`,
  `reportItemCol`) e a seleção por arraste para ignorar os itens de título.
- Testes: agrupamento por frequência (incluindo virada de semana/ano e fuso), menu
  com as três seções, persistência da preferência.
