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
- **9 etapas de status do Histórico** (`GRUPOS_HISTORICO`, com `data-grupo` e `stepBadge-…`):
  aberto, aprovada_sem_cotacao, em_cotacao, cotacao_aprovada, pedido_aberto,
  pedido_aprovado_aberto, pedido_aguardando_pagamento, pedido_aguardando_cartao,
  pedido_aprovado_concluido.

Se precisar **mesmo** retirar um item, atualize o teste e esta lista **no mesmo commit**.
