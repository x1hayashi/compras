# CLAUDE.md — compras (front, GitHub Pages)

Regras para quem edita este repo (pessoa ou outro Claude). Motivo: o commit do cartão de crédito
(2251acd) partiu de uma cópia antiga do `index.html` e apagou links, filtro e matriz.

O Pages serve os arquivos do repo como estão — **não há build**. O que está no `main` é o que vai ao ar.

## Antes de editar
- Sempre comece com `git pull` (ou parta da versão atual do GitHub).
- **Nunca** use uma cópia de arquivo vinda de conversa anterior: ela pode estar desatualizada.

## Ao editar
- Altere só os trechos necessários. **Não reescreva o `index.html` inteiro.**
- Nenhuma chave, token ou URL com credencial no front.

## Antes do commit
1. `node --test tests/*.test.mjs` — tudo verde (inclui `tests/recursosEssenciais.test.mjs`).
2. `git diff --stat` — confira se nada inesperado foi apagado.
   **Desconfie de diffs com muitas linhas removidas** em `index.html`.

## Recursos essenciais (não podem sumir)
Checados por `tests/recursosEssenciais.test.mjs`:

- Link **📦 Estoque** (`estoque.html`) — dois: na tela de filial e ao lado do badge de filial.
  O arquivo `estoque.html` precisa existir na raiz.
- Filtro **Só com ⚠️** do Histórico (`#boxFiltroSoAlerta` / `#filtroSoAlerta`).
- **Matriz de cotação por proposta** — uma coluna por proposta (`montarColunasPropostas`),
  não por nome de fornecedor.
- **Alerta de duplicidade** — ícone ⚠️ no card (`alertaDuplicata` / `mensagemDuplicata`).
  - Botão **“Ver …”** no alerta (um por par: `verParDuplicata` + `rotuloVerPar`; o `.card` tem
    `data-card-id`), que troca etapa/desfaz filtro se preciso, rola, destaca e mostra
    “← Voltar ao card anterior”.
  - Botão **“Confirmar”** no alerta (`abrirDecisaoDuplicidade`): diálogo com “É duplicidade” /
    “São pedidos diferentes” (+ Cancelar e Desfazer). Grava no proxy (`/gsb/duplicidade-decisoes`),
    nunca em localStorage. `aplicarDecisoesDuplicidade` é espelho de
    `compras-proxy/lib/decisoesDuplicidade.js` — mantenha os dois alinhados
    (testado em `tests/duplicidade-acoes.test.mjs`).
  - **Duplicidade confirmada → cards juntos** (`aplicarAgrupamentoDuplicidade`): pares com decisão
    “duplicidade” (união A–B, B–C…) aparecem num grupo visual **“Duplicidade confirmada”** (`.dup-grupo`,
    lado a lado no desktop, empilhados no celular) na etapa **mais adiantada** (ordem de `GRUPOS_HISTORICO`).
    Na etapa real do card movido fica só o indicativo `.dup-movido` (“… foi movida para junto do Pedido nº X”
    + “Ver grupo”). Só exibição: usa `grupoExibicao`, **nunca** altera `s.grupo` nem grava etapa
    (banco/GSB/localStorage). Badges, “Só com ⚠️” e o “Ver” (`planoNavegacaoDup`) seguem `grupoExibicao`.
    Testado em `tests/duplicidade-agrupamento.test.mjs`.
- **Ordenar cards por Data ou Fornecedor** — seletor `#ordemCards` (“Ordenar cards”, no `.filtros-grid`,
  alvo 44px) com Data (mais recente / mais antiga primeiro) e Fornecedor (A–Z / Z–A). Vale para
  Pendentes/Lançadas/Canceladas (`render()`) e as 9 etapas do Histórico (`renderHistorico()`); a escolha fica
  no aparelho em `localStorage['compras_ordem_cards']` (inválido → Data, mais recente primeiro).
  Data = a que o card mostra (`dataPrincipalCard`: `data_solicitacao`; solicitação → `dataSolicitacao`;
  cotação → `dataCotacao`; pedido → `dataPedido`, com fallbacks). Fornecedor = `fornecedorPedido` ou
  `fornecedorCotacao`. Sem data/fornecedor vai sempre no fim; desempate pelo id. O grupo “Duplicidade
  confirmada” é posicionado pelo card mais adiantado (`ordenarBlocosHistorico`). Só exibição.
  Testado em `tests/ordenacao-cards.test.mjs`.
- **Filtro Destino** — campo de texto **com autocompletar** `#filtroDestino` (“Destino”, `#boxFiltroDestino`, ao lado do
  “Ordenar cards” no `.filtros-grid`, alvo 44px; **não é seletor**): `<input role="combobox">` + lista `#filtroDestinoSugestoes`
  (`role="listbox"`, `.suggestions.sugestoes-filtro`, z-index acima dos cards) + ✕ `#btnLimparDestino` (= “Todos”; some com
  o campo vazio). Sugestões = destinos distintos dos cards **carregados** da filial (`listarDestinos`, ordem alfabética
  pt-BR) filtrados por `sugerirDestinos(lista, texto)`. Fonte: `solicitacoes` (`destino_nome`) em
  Pendentes/Lançadas/Canceladas; `historicoDados` (`destinosPedido` separado por “,” e `itens[].destino` separado por “;”)
  nas 9 etapas do Histórico. Clique ou teclado (↑/↓ circular via `proximoIndiceSugestao`, Enter escolhe, Escape fecha e,
  com a lista fechada, limpa; Tab/blur/clique fora fecham; `aria-expanded`/`aria-activedescendant`). **Regra única
  “contém”** (`cardPassaDestino`, `normalizarBuscaDestino`: apara espaços, sem maiúsculas, sem acentos via NFD): vazio =
  Todos; com texto, o card passa se **algum** destino dele **contém** o texto (“sede” → “Sede” e “Galpão Sede”; “sao” →
  “São Pedro”); escolher sugestão só preenche o campo com o nome; sem destino some quando há texto. Fica no aparelho em
  `localStorage['compras_filtro_destino']` ('' / inválido → Todos; ao abrir, o texto volta ao campo). Entra em
  `passaFiltrosHistorico` (badges, “Só com ⚠️”, grupo “Duplicidade confirmada” e “movido” seguem o filtro) e em
  `filtrosQueEscondem` / `NOMES_FILTRO_HISTORICO` (o “Ver” desfaz só ele se esconder o alvo; “Voltar” restaura). Não
  confundir com o Destino da nova solicitação (`#novoDestinoBusca` / `#destinoSugestoes`) nem com o filtro de Setor de
  consumo. Testado em `tests/filtro-destino.test.mjs`.
- **Vínculo Pendentes/Lançadas ↔ GSB** — sempre pelo **nº da SOLICITAÇÃO GSB** (nunca o nº do pedido). Em
  Pendentes e Lançadas (`render()` → `htmlVinculoGsbDoCard`), quem pode mexer (`podeMexerLancada`: admin ou
  `pode_marcar_lancada` na mesma filial) vê o bloco **“🔗 Possível solicitação GSB”** com até 3 candidatas do proxy
  (`/gsb/vinculo-candidatas?filial=`, uma busca por carga em `garantirCandidatasVinculo`; erro/`carregando` → sem bloco,
  tenta na próxima renderização): “Solicitação GSB nº · data · solicitante (✓ mesmo solicitante) · pontuação”, itens que
  bateram, aviso “⚠ Já vinculada à solicitação do app nº …” (`jaVinculadaAosApps`) e, em 1 clique
  (`confirmarVinculoGsb` → `PUT /gsb/vinculo-solicitacao`, toast com `aviso`/`avisoDuplicidade`): **“Confirmar e marcar
  lançada”** (pendente) / **“É a mesma solicitação”** (lançada); **“Não é”** (`descartarCandidataGsb`, só admin; some com
  `descarteDisponivel:false` e aparece a nota “Descartar candidatas ficará disponível em breve”) e **“Ver no Histórico”**.
  Vinculado: “✅ Solicitação GSB nº X” (+ “· vínculo automático” se `comprador_nome === 'Automático (GSB)'`), “Ver no
  Histórico” e, para quem pode mexer, **“Corrigir vínculo”** (`corrigirVinculoGsb`) e **“Desfazer vínculo”**.
  `historicoVinculos.alertas[idApp]` (pedido, ambiguo, excluida, texto_invalido, data_invalida, nao_encontrado) → faixa
  âmbar `.vinc-gsb-alerta-faixa` (título ⚠️) com “Solicitação de origem sugerida: GSB nº …” + “Usar solicitação GSB nº …”
  quando há `solicitacoesOrigem`; `duplicidades[idApp]` → “⚠ Também vinculada à solicitação do app nº …”. Nada é apagado
  sozinho. **“Marcar como lançada”** abre o modal `#overlayVinculoGsb` (sem `prompt()`): candidatas de
  `/gsb/vinculo-candidatas?idApp=` em 1 clique (“Vincular e marcar lançada” / “Usar esta solicitação”), **“Marcar como
  lançada sem vínculo ainda”** e `<details>` “Ou informar nº da solicitação manualmente” com o rótulo **“Nº da
  solicitação no GSB (não o nº do pedido)”**; erros 400/409 (`NUMERO_EH_PEDIDO`/`VINCULO_AMBIGUO` com origens) aparecem
  no modal (`htmlErroModalVinculo`). **“Ver no Histórico”** (`verVinculoNoHistorico`): vínculo suspeito
  (`vinculoPrecisaConferir`) → abre o modal de candidatas/correção; senão ajusta o período, limpa filtros e usa o filtro
  **exato** `filtroSolicitacaoExata` (`definirFiltroSolicitacaoExata`, chip `#chipSolicitacaoExata` limpável;
  `passaSolicitacaoExata`: nunca `pedido-…`/`cotacao-…`, id base ou nº normalizado igual + filial — nunca “contém”, nunca
  `numeroPedido`/`numeroCotacao`); digitar/limpar `#filtroNumero` e “← Voltar” limpam/restauram. Reusa
  `planoNavegacaoDup`/destaque/“← Voltar”, que volta à aba de origem. Não-admin sem `pode_marcar_lancada` nunca vê
  candidatas nem botões de gravar. Tudo gravado no proxy, nunca em localStorage. No Histórico, cards com `vinculoApp`
  mostram “📱 Pedido do app nº …” (card e detalhe, `htmlLinhaVinculoApp`; só exibição). Testado em
  `tests/vinculo-gsb.test.mjs`.
- **Histórico GSB no card vinculado** (desktop e celular; qualquer aba em que o card esteja vinculado): dentro do
  `.vinc-gsb-ok` (`htmlResumoHistoricoGsb`): linha de resumo (etapa em português, cotação nº/data, pedido(s) nº/data,
  fornecedor, valor total, % entregue, pagamento quitado/em aberto — só o que o proxy mandar; sem admin/financeiro o
  proxy não manda valores), linha do tempo em chips (`.hist-gsb-tempo`: feitas ✓, atual destacada com
  `aria-current`, futuras apagadas; quebra linha, sem rolagem lateral) e `<details>` “Ver etapas”/“Ocultar” com datas
  (só as que existem), NF (nº/data ou “NF registrada”), pedidos e itens (pedida/entregue/valor). Tudo com `esc()`.
  Estados: “Carregando histórico GSB…” / “Não achei essa solicitação no histórico do GSB.” (sem toast) / resumo.
  Carga: `render()` → `garantirHistoricoVinculos` (só depois dos cards; **só os vinculados exibidos** = `filtradas`,
  sem corte; lotes de até `HIST_VINC_LOTE` = 100 ids em `/gsb/historico-vinculos?ids=…&filial=…&meus=…`, respostas
  juntadas; um par de chip “histórico GSB” por ciclo). Cache **por id** (escopo = filial + Minhas/Todas; mudou → descarta;
  `invalidarHistoricoVinculos` limpa tudo): resolvido (resumo ou `naoEncontrados`) fica fresco 5 min; trocar aba/filtro
  não apaga nem repete; pendente/erro/sem resposta retenta após 20 s (`carregando:true` sem `pendentes` = lote todo
  pendente). Enquanto algum card exibido não estiver resolvido, **um único** timer de 20 s retenta sozinho
  (`agendarRetentativaHistorico`); para quando nada exibido carrega; só redesenha se algum card mudou. Testado em `tests/historico-no-card.test.mjs`.
- **Celular (max-width 859px) sem aba Histórico**: escondida por CSS e por JS (`hidden`/`aria-hidden`,
  `aplicarTelaEstreita` ouvindo `matchMedia` change). `setTab('historico')` no celular vai para a aba de solicitações
  anterior (`abaParaTela`), sem `carregarHistorico()`; encolher a tela/girar no Histórico sai dele. Sem
  `/gsb/historico-solicitacoes` no celular (nem `setEscopo`, nem “Ver no Histórico”, que não aparece no celular —
  continua no desktop). `ehTelaEstreita()` = `matchMedia('(max-width: 859px)')`.
- **Carregamento da tela inicial** (testado em `tests/carregamento-inicial.test.mjs`):
  - Aviso `#carregandoApp` (spinner CSS, `role="status"`, `aria-live="polite"`) já no HTML, mostrado por um
    `<script>` curto quando há token salvo; some quando `#filialScreen` ou `#loginView` aparece. Após 5 s:
    “Ainda carregando… o servidor pode estar acordando…” (`estadoAvisoCarregamento`).
  - `init()`: mostra a filial logo após o `/me`; cadastros (`carregarCadastros`: filiais → setores ‖ unidades) e
    `/solicitacoes` (`preCarregarSolicitacoes`) em segundo plano. `selecionarFilial()` usa a pré-carga
    (`escolherPreCarga`: mesmo escopo, sem erro, < 1 min ou em andamento). `openNovaSolicitacao()` espera os
    cadastros (`garantirCadastros`, toast “Carregando cadastros…”); nunca abre com listas vazias.
  - **Só 401 desloga** (`acaoErroInit`). Outros erros: “Não consegui falar com o servidor.” + **Tentar de novo**.
  - Lista: esqueleto (3 `.card.esqueleto`) + “Carregando solicitações…” (`htmlEstadoLista`, `solicitacoesEstado`);
    erro → “Não foi possível carregar as solicitações.” + **Tentar de novo**. Histórico: spinner +
    “Carregando histórico… (pode levar alguns segundos)”.
  - Chip `#bgChip` “⟳ Atualizando…” (canto inferior esquerdo) com `bgIniciar`/`bgFim` (cadastros, pré-carga,
    candidatas de vínculo, recargas após ações). Animações respeitam `prefers-reduced-motion`.
  - Medição local: `performance.mark/measure`, `console.info('[perf] …')` e `window.__perf` (nada vai a servidor).
- **Minhas/Todas** (`#escopoBox`: 👤 Minhas / 👥 Todas) para **qualquer usuário logado** (após o `/me`,
  `aplicarPermissoesNaTela`); ⚙️ `#btnAdminIcon` só admin; `#btnAbrirPagamentos` admin ou `acesso_financeiro`.
  `escopoMeus()` segue a escolha (`escopo !== 'todas'`); sem `currentUser` → “Minhas”. Fica no aparelho em
  `localStorage['compras_escopo']` (`lerEscopoSalvo`; inválido → “minhas”). Vai ao proxy como `?meus=1/0` em
  `/solicitacoes`, `/gsb/historico-solicitacoes` e `/gsb/historico-vinculos`. Testado em
  `tests/escopo-minhas-todas.test.mjs`.
- **9 etapas de status do Histórico** (`GRUPOS_HISTORICO`, com `data-grupo` e `stepBadge-…`):
  aberto, aprovada_sem_cotacao, em_cotacao, cotacao_aprovada, pedido_aberto,
  pedido_aprovado_aberto, pedido_aguardando_pagamento, pedido_aguardando_cartao,
  pedido_aprovado_concluido.

Se precisar **mesmo** retirar um item, atualize o teste e esta lista **no mesmo commit**.
