# Direção visual

Ferramenta interna de gestão imobiliária e financeira. O uso padrão é no computador; o celular é um uso completo, com layout próprio.

## Base

- Os tokens ficam em `src/theme.css`, para os temas claro e escuro. Use sempre as variáveis, nunca cores soltas.
- Índigo (`--color-accent`) é reservado para a ação principal, o item ativo e os links. Verde e vermelho indicam valor ou situação, sempre com texto ou sinal junto.
- Há um único bloco escuro em destaque por tela: o número mais importante.
- Manrope nos títulos e valores; DM Sans no restante. O menor texto tem 12 px.
- Contraste mínimo de 4,5:1 nos textos, foco visível e suporte a movimento reduzido.

## Estilos

| Arquivo | Conteúdo |
| --- | --- |
| `theme.css` | Tokens dos dois temas |
| `index.css` | Elementos comuns: botões, campos, painéis, avisos, diálogos |
| `layout.css` | Menu lateral, topo e barra inferior |
| `tables.css` | Tabelas, cartões no celular e menu "…" |
| `pages.css` | Filtros e telas específicas |
| `dashboard.css` | Dashboard e gráfico 3D |
| `auth.css` | Entrada no sistema |

## Componentes

- `DataTable` (usado por `FinanceTable`): tabela com cabeçalho fixo no computador e cartões no celular, a partir das mesmas linhas. Informe em `numeric` as colunas de valores. No celular, `title` e `value` formam o topo do cartão.
- `RowMenu`: no máximo duas ações visíveis por linha; as demais ficam em "…". Ações destrutivas vão em `danger`.
- `FilterPanel`: busca e período à vista; os outros filtros abrem em "Filtros", com a contagem dos que estão em uso.
- `Sidebar`: o Dashboard fica em destaque no topo, fora dos grupos.
- `MobileBar`: quatro atalhos por perfil, definidos em `mobileShortcuts` (`src/lib/navigation.ts`), e o menu completo.
- `DueAgenda`: contas a pagar e parcelas a receber com uma só pesquisa. Os quadros de prazo de cada lado somam os valores e filtram a lista; vermelho é atraso, amarelo é hoje. Só o quadro principal de contas a pagar é escuro.
- `Skyline`: prédios decorativos do card de saldo, com o mesmo volume das barras do gráfico. No tema escuro, esse card é o ponto mais escuro da tela.
- `CashFlowChart`: barras 3D com entradas em índigo e saídas em laranja. As cores foram escolhidas para serem distinguíveis também por pessoas daltônicas.

## Relatórios em PDF

`src/lib/report-pdf.ts` gera todos os PDFs. São documentos técnicos: preto sobre branco, linhas finas, sem marca colorida nem ícones. A ordem é título, critérios da pesquisa, totais, tabela e notas. Valores ficam à direita; vermelho só em valor negativo. Colunas marcadas com `total` são somadas no fim, e as `optional` somem quando vazias.

## Larguras

- Até 767 px: cartões no lugar de tabelas, diálogos em tela cheia, botão de salvar sempre visível.
- Até 1023 px: barra inferior no lugar do menu lateral.
- A página nunca rola para o lado. Uma tabela larga rola dentro do próprio contêiner.

## Conferência

`npm run test:ui` abre todas as telas nos quatro perfis, no computador e no celular, com dados fictícios, e compara botões, links, campos e textos com `tests/ui/reference/`. Mudanças intencionais ficam listadas em `tests/ui/preservation.pw.ts`. Fora do ambiente padrão do Playwright, informe o navegador em `CHROMIUM_PATH`.
