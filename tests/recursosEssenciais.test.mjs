// Trava contra perda de recursos (ex.: commit 9a62ce8 gravou cópia antiga e apagou coisas).
// Lê os arquivos do repo — são os mesmos que o GitHub Pages serve (não há build). Sem rede.
// Rodar: node --test tests/*.test.mjs
// Se precisar MESMO retirar um item, atualize esta lista e o CLAUDE.md no mesmo commit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const raiz = new URL('../', import.meta.url);
const html = readFileSync(new URL('index.html', raiz), 'utf8');

export const GRUPOS_ESSENCIAIS = ['aberto','aprovada_sem_cotacao','em_cotacao','cotacao_aprovada','pedido_aberto',
  'pedido_aprovado_aberto','pedido_aguardando_pagamento','pedido_aguardando_cartao','pedido_aprovado_concluido'];

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const conta = (src, re) => (src.match(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')) || []).length;
const temId = (src, id) => new RegExp(`\\bid\\s*=\\s*["']${esc(id)}["']`).test(src);

function gruposDoHistorico(src){
  const m = src.match(/const\s+GRUPOS_HISTORICO\s*=\s*\[([^\]]*)\]/);
  if (!m) return null;
  return [...m[1].matchAll(/['"]([\w-]+)['"]/g)].map((x) => x[1]);
}

// Devolve a lista (texto curto) do que falta em index.html. Vazia = tudo certo.
export function recursosFaltando(src){
  const falta = [];
  // 📦 Estoque: tela de filial + ao lado do badge de filial
  const links = conta(src, /<a\b[^>]*\bhref\s*=\s*["']estoque\.html["'][^>]*>[^<]*Estoque[^<]*<\/a>/);
  if (links < 2) falta.push(`link 📦 Estoque (estoque.html): ${links} de 2`);
  // filtro "Só com ⚠️"
  if (!temId(src, 'boxFiltroSoAlerta')) falta.push('filtro Só com ⚠️: #boxFiltroSoAlerta');
  if (!temId(src, 'filtroSoAlerta')) falta.push('filtro Só com ⚠️: #filtroSoAlerta');
  if (!/Só com ⚠️/.test(src)) falta.push('filtro Só com ⚠️: texto do botão');
  if (!/function\s+alternarFiltroSoAlerta\s*\(/.test(src)) falta.push('filtro Só com ⚠️: alternarFiltroSoAlerta()');
  // matriz de cotação: uma coluna por proposta
  if (!/function\s+montarColunasPropostas\s*\(/.test(src)) falta.push('matriz por proposta: function montarColunasPropostas');
  else if (conta(src, /\bmontarColunasPropostas\s*\(/) < 2) falta.push('matriz por proposta: montarColunasPropostas não é usada');
  // alerta de duplicidade
  if (!/function\s+mensagemDuplicata\s*\(/.test(src)) falta.push('alerta de duplicidade: function mensagemDuplicata');
  if (!/\.alertaDuplicata\b/.test(src)) falta.push('alerta de duplicidade: leitura de alertaDuplicata');
  if (!/class\s*=\s*["']dup-alerta-btn["'][^`]*>⚠️</.test(src)) falta.push('alerta de duplicidade: ícone ⚠️ no card');
  // ações do alerta: "Ver <par>" (navega até o card) e "Confirmar" (é duplicidade / são diferentes)
  if (!/onclick\s*=\s*["']verParDuplicata\([^"']*\)["'][^>]*>\$\{esc\(rotuloVerPar\(/.test(src)) falta.push('alerta de duplicidade: botão “Ver …”');
  if (!/data-card-id\s*=\s*["']\$\{esc\(String\(s\.idSolicitacaoCompra\)\)\}["']/.test(src)) falta.push('alerta de duplicidade: data-card-id no card');
  if (!/onclick\s*=\s*["']abrirDecisaoDuplicidade\([^"']*\)["'][^>]*>Confirmar/.test(src)) falta.push('alerta de duplicidade: botão “Confirmar”');
  if (!/>É duplicidade</.test(src) || !/>São pedidos diferentes</.test(src)) falta.push('alerta de duplicidade: opções do diálogo Confirmar');
  // duplicidade confirmada: cards juntos na etapa mais adiantada (grupo visual "Duplicidade confirmada")
  if (!/function\s+aplicarAgrupamentoDuplicidade\s*\(/.test(src)) falta.push('duplicidade confirmada: function aplicarAgrupamentoDuplicidade');
  else if (conta(src, /\baplicarAgrupamentoDuplicidade\s*\(/) < 2) falta.push('duplicidade confirmada: aplicarAgrupamentoDuplicidade não é usada');
  if (!/class\s*=\s*["']dup-grupo["'][^`]*Duplicidade confirmada/.test(src)) falta.push('duplicidade confirmada: grupo visual .dup-grupo');
  // ordenação dos cards (Data / Fornecedor) em Pendentes/Lançadas/Canceladas e no Histórico
  if (!temId(src, 'ordemCards')) falta.push('ordenação dos cards: seletor #ordemCards');
  for (const [v, t] of [['data_desc','Data (mais recente primeiro)'], ['data_asc','Data (mais antiga primeiro)'],
    ['fornecedor_asc','Fornecedor (A–Z)'], ['fornecedor_desc','Fornecedor (Z–A)']]){
    if (!new RegExp(`<option value="${v}">${esc(t)}<`).test(src)) falta.push(`ordenação dos cards: opção ${t}`);
  }
  if (!/['"]compras_ordem_cards['"]/.test(src)) falta.push('ordenação dos cards: chave compras_ordem_cards');
  if (!/function\s+ordenarCards\s*\(/.test(src)) falta.push('ordenação dos cards: function ordenarCards');
  if (!/ordenarCards\(filtradas, ordemCardsAtual\)/.test(src)) falta.push('ordenação dos cards: render() não ordena');
  if (!/ordenarBlocosHistorico\(blocosHistorico\(/.test(src)) falta.push('ordenação dos cards: renderHistorico() não ordena');
  // filtro Destino (Pendentes/Lançadas/Canceladas e Histórico)
  if (!temId(src, 'filtroDestino')) falta.push('filtro Destino: campo #filtroDestino');
  else if (!/<input id="filtroDestino"[^>]*role="combobox"/.test(src)) falta.push('filtro Destino: #filtroDestino não é campo com autocompletar');
  if (!temId(src, 'filtroDestinoSugestoes')) falta.push('filtro Destino: lista de sugestões #filtroDestinoSugestoes');
  if (!/function\s+sugerirDestinos\s*\(/.test(src)) falta.push('filtro Destino: function sugerirDestinos');
  if (!/['"]compras_filtro_destino['"]/.test(src)) falta.push('filtro Destino: chave compras_filtro_destino');
  if (!/function\s+cardPassaDestino\s*\(/.test(src)) falta.push('filtro Destino: function cardPassaDestino');
  if (!/cardPassaDestino\(s, filtroDestinoAtual\)/.test(src)) falta.push('filtro Destino: render() não filtra');
  if (!/cardPassaDestino\(s, f\.destino\)/.test(src)) falta.push('filtro Destino: Histórico não filtra');
  // 9 etapas do Histórico
  const grupos = gruposDoHistorico(src);
  if (!grupos) falta.push('etapas: const GRUPOS_HISTORICO');
  for (const g of GRUPOS_ESSENCIAIS){
    if (grupos && !grupos.includes(g)) falta.push(`etapa ${g}: GRUPOS_HISTORICO`);
    if (!new RegExp(`\\bdata-grupo\\s*=\\s*["']${esc(g)}["']`).test(src)) falta.push(`etapa ${g}: data-grupo`);
    if (!temId(src, `stepBadge-${g}`)) falta.push(`etapa ${g}: #stepBadge-${g}`);
  }
  // toda chave de GRUPOS_HISTORICO precisa ter seu passo na tela
  for (const g of grupos || []){
    if (!GRUPOS_ESSENCIAIS.includes(g) && !temId(src, `stepBadge-${g}`)) falta.push(`etapa ${g}: #stepBadge-${g}`);
  }
  // vínculo Lançadas ↔ GSB (candidatas, confirmar, Ver no Histórico, desfazer) e linha no Histórico
  if (!/🔗 Possível solicitação GSB/.test(src)) falta.push('vínculo GSB: bloco “Possível solicitação GSB”');
  if (!/onclick\s*=\s*["']confirmarVinculoGsb\(this\)["'][^>]*>É a mesma solicitação</.test(src)) falta.push('vínculo GSB: botão “É a mesma solicitação”');
  if (!/onclick\s*=\s*["']verVinculoNoHistorico\(this\)["'][^>]*>Ver no Histórico</.test(src)) falta.push('vínculo GSB: botão “Ver no Histórico”');
  if (!/onclick\s*=\s*["']desfazerVinculoGsb\(this\)["'][^>]*>Desfazer vínculo</.test(src)) falta.push('vínculo GSB: botão “Desfazer vínculo”');
  if (!/\$\{htmlVinculoGsbDoCard\(s\)\}/.test(src)) falta.push('vínculo GSB: render() não mostra o bloco');
  if (!/📱 Pedido do app nº/.test(src) || conta(src, /(?<!function )htmlLinhaVinculoApp\(s\)/) < 2) falta.push('vínculo GSB: linha “Pedido do app nº” no Histórico');
  // celular: sem aba Histórico (CSS + JS) e sem fetch do Histórico; resumo GSB no card vinculado
  if (!/@media \(max-width:859px\)\{ #tabsMain \.tab\[data-tab="historico"\]\{display:none !important;\} \}/.test(src)) falta.push('celular: aba Histórico oculta por CSS');
  if (!/function\s+ehTelaEstreita\s*\(/.test(src) || !/tab = abaParaTela\(tab, ehTelaEstreita\(\), currentTab\);/.test(src)) falta.push('celular: setTab não evita o Histórico');
  if (!/function\s+htmlResumoHistoricoGsb\s*\(/.test(src) || !/\$\{htmlResumoHistoricoGsb\(idApp, est\.historico\)\}/.test(src)) falta.push('histórico GSB no card: resumo no bloco vinculado');
  if (!/\/gsb\/historico-vinculos\?ids=/.test(src) || !/garantirHistoricoVinculos\(filtradas\.filter\(temVinculoGsb\)/.test(src) || !/const HIST_VINC_LOTE = 100;/.test(src)) falta.push('histórico GSB no card: busca em lote após render()');
  // carregamento: aviso inicial, esqueleto da lista, chip de segundo plano, "Tentar de novo", só 401 desloga
  if (!/<div id="carregandoApp"[^>]*role="status"[^>]*aria-live="polite"/.test(src)) falta.push('carregamento: aviso inicial #carregandoApp');
  if (!/class="spinner"/.test(src)) falta.push('carregamento: spinner do aviso inicial');
  if (!/Ainda carregando… o servidor pode estar acordando/.test(src)) falta.push('carregamento: aviso de servidor acordando');
  if (!/Carregando solicitações…/.test(src) || !/class="card esqueleto"/.test(src)) falta.push('carregamento: esqueleto “Carregando solicitações…”');
  if (!/<div id="bgChip"[^>]*>[\s\S]{0,120}Atualizando…<\/div>/.test(src)) falta.push('carregamento: chip “Atualizando…”');
  if (conta(src, />Tentar de novo</) < 2) falta.push('carregamento: botões “Tentar de novo”');
  if (!/function\s+acaoErroInit\s*\(/.test(src) || !/acaoErroInit\(e\) === 'deslogar'/.test(src)) falta.push('carregamento: só 401 desloga (acaoErroInit)');
  return falta;
}

test('index.html tem todos os recursos essenciais', () => {
  assert.deepEqual(recursosFaltando(html), []);
});

test('GRUPOS_HISTORICO tem exatamente as 9 etapas, na ordem', () => {
  assert.deepEqual(gruposDoHistorico(html), GRUPOS_ESSENCIAIS);
});

test('estoque.html existe no repo (arquivo servido pelo Pages)', () => {
  const u = new URL('estoque.html', raiz);
  assert.ok(existsSync(u), 'estoque.html não encontrado na raiz');
  assert.match(readFileSync(u, 'utf8'), /<html[\s>]/i);
});

// ── a checagem denuncia fontes incompletos (strings locais; o index.html real não é alterado) ──
const remover = (src, trecho) => {
  assert.ok(src.includes(trecho), `trecho de teste não encontrado: ${trecho.slice(0, 60)}`);
  return src.split(trecho).join('');
};

test('fonte vazio denuncia tudo', () => {
  const f = recursosFaltando('');
  assert.ok(f.length >= 5 + GRUPOS_ESSENCIAIS.length * 2);
});

test('sem os links de Estoque é denunciado (inclusive se sobrar só um)', () => {
  const semUm = html.replace(/<a\b[^>]*href="estoque\.html"[^>]*>[^<]*<\/a>/, '');
  assert.deepEqual(recursosFaltando(semUm), ['link 📦 Estoque (estoque.html): 1 de 2']);
  const semNenhum = html.replace(/<a\b[^>]*href="estoque\.html"[^>]*>[^<]*<\/a>/g, '');
  assert.deepEqual(recursosFaltando(semNenhum), ['link 📦 Estoque (estoque.html): 0 de 2']);
});

test('sem o filtro Só com ⚠️ é denunciado', () => {
  const f = recursosFaltando(html.replace(/id="boxFiltroSoAlerta"/g, '').replace(/id="filtroSoAlerta"/g, ''));
  assert.deepEqual(f, ['filtro Só com ⚠️: #boxFiltroSoAlerta', 'filtro Só com ⚠️: #filtroSoAlerta']);
});

test('sem montarColunasPropostas (matriz por fornecedor antiga) é denunciado', () => {
  const f = recursosFaltando(html.replace(/montarColunasPropostas/g, 'montarColunasFornecedores'));
  assert.deepEqual(f, ['matriz por proposta: function montarColunasPropostas']);
});

test('sem o alerta de duplicidade é denunciado', () => {
  const f = recursosFaltando(html.replace(/mensagemDuplicata/g, 'x').replace(/\.alertaDuplicata\b/g, '.x').replace(/dup-alerta-btn/g, 'x'));
  assert.deepEqual(f, ['alerta de duplicidade: function mensagemDuplicata', 'alerta de duplicidade: leitura de alertaDuplicata',
    'alerta de duplicidade: ícone ⚠️ no card']);
});

test('sem os botões “Ver …” / “Confirmar” do alerta de duplicidade é denunciado', () => {
  const semVer = recursosFaltando(html.replace(/verParDuplicata/g, 'x'));
  assert.deepEqual(semVer, ['alerta de duplicidade: botão “Ver …”']);
  const semConfirmar = recursosFaltando(html.replace(/abrirDecisaoDuplicidade/g, 'x'));
  assert.deepEqual(semConfirmar, ['alerta de duplicidade: botão “Confirmar”']);
  const semOpcoes = recursosFaltando(html.replace(/>São pedidos diferentes</g, '><'));
  assert.deepEqual(semOpcoes, ['alerta de duplicidade: opções do diálogo Confirmar']);
  const semId = recursosFaltando(html.replace(/data-card-id="\$\{esc\(String\(s\.idSolicitacaoCompra\)\)\}"/g, ''));
  assert.ok(semId.includes('alerta de duplicidade: data-card-id no card'));
});

test('sem o agrupamento “Duplicidade confirmada” é denunciado', () => {
  const semFuncao = recursosFaltando(html.replace(/aplicarAgrupamentoDuplicidade/g, 'x'));
  assert.deepEqual(semFuncao, ['duplicidade confirmada: function aplicarAgrupamentoDuplicidade']);
  const naoUsada = recursosFaltando(html.replace(/return aplicarAgrupamentoDuplicidade\(/, 'return x('));
  assert.deepEqual(naoUsada, ['duplicidade confirmada: aplicarAgrupamentoDuplicidade não é usada']);
  const semGrupo = recursosFaltando(html.replace(/class="dup-grupo"/g, 'class="x"'));
  assert.deepEqual(semGrupo, ['duplicidade confirmada: grupo visual .dup-grupo']);
});

test('sem o filtro Destino é denunciado', () => {
  const semCampo = recursosFaltando(html.replace(/id="filtroDestino"/g, ''));
  assert.deepEqual(semCampo, ['filtro Destino: campo #filtroDestino']);
  const virouSelect = recursosFaltando(html.replace(/<input id="filtroDestino"[^>]*>/, '<select id="filtroDestino"></select>'));
  assert.deepEqual(virouSelect, ['filtro Destino: #filtroDestino não é campo com autocompletar']);
  const semLista = recursosFaltando(html.replace(/id="filtroDestinoSugestoes"/g, ''));
  assert.deepEqual(semLista, ['filtro Destino: lista de sugestões #filtroDestinoSugestoes']);
  const semSugerir = recursosFaltando(html.replace(/function sugerirDestinos\(/g, 'function x('));
  assert.deepEqual(semSugerir, ['filtro Destino: function sugerirDestinos']);
  const semFiltro = recursosFaltando(html.replace(/cardPassaDestino/g, 'x'));
  assert.deepEqual(semFiltro, ['filtro Destino: function cardPassaDestino', 'filtro Destino: render() não filtra', 'filtro Destino: Histórico não filtra']);
  const semChave = recursosFaltando(html.replace(/'compras_filtro_destino'/g, "'x'"));
  assert.deepEqual(semChave, ['filtro Destino: chave compras_filtro_destino']);
});

test('sem a etapa pedido_aguardando_cartao (passo, badge ou chave) é denunciado', () => {
  const ini = html.indexOf('<div class="step step-amarelo" data-grupo="pedido_aguardando_cartao"');
  const fim = html.indexOf('<div class="step step-verde" data-grupo="pedido_aprovado_concluido"');
  assert.ok(ini > 0 && fim > ini);
  const semPasso = html.slice(0, ini) + html.slice(fim);
  assert.deepEqual(recursosFaltando(semPasso), ['etapa pedido_aguardando_cartao: data-grupo', 'etapa pedido_aguardando_cartao: #stepBadge-pedido_aguardando_cartao']);
  const semChave = remover(html, "'pedido_aguardando_cartao',");
  assert.deepEqual(recursosFaltando(semChave), ['etapa pedido_aguardando_cartao: GRUPOS_HISTORICO']);
});

test('nova chave em GRUPOS_HISTORICO sem passo na tela é denunciada', () => {
  const f = recursosFaltando(html.replace(/(const\s+GRUPOS_HISTORICO\s*=\s*\[[^\]]*)\]/, "$1,'nova_etapa']"));
  assert.deepEqual(f, ['etapa nova_etapa: #stepBadge-nova_etapa']);
});

test('sem o vínculo com o GSB é denunciado', () => {
  assert.deepEqual(recursosFaltando(html.replace(/🔗 Possível solicitação GSB/g, 'x')), ['vínculo GSB: bloco “Possível solicitação GSB”']);
  assert.deepEqual(recursosFaltando(html.replace(/>É a mesma solicitação</g, '><')), ['vínculo GSB: botão “É a mesma solicitação”']);
  assert.deepEqual(recursosFaltando(html.replace(/verVinculoNoHistorico/g, 'x')), ['vínculo GSB: botão “Ver no Histórico”']);
  assert.deepEqual(recursosFaltando(html.replace(/>Desfazer vínculo</g, '><')), ['vínculo GSB: botão “Desfazer vínculo”']);
  assert.deepEqual(recursosFaltando(html.replace(/\$\{htmlVinculoGsbDoCard\(s\)\}/g, '')), ['vínculo GSB: render() não mostra o bloco']);
  assert.deepEqual(recursosFaltando(html.replace(/📱 Pedido do app nº/g, 'x')), ['vínculo GSB: linha “Pedido do app nº” no Histórico']);
});

test('sem a regra do celular ou sem o resumo GSB no card é denunciado', () => {
  assert.deepEqual(recursosFaltando(html.replace('#tabsMain .tab[data-tab="historico"]{display:none !important;}', '')), ['celular: aba Histórico oculta por CSS']);
  assert.deepEqual(recursosFaltando(html.replace('tab = abaParaTela(tab, ehTelaEstreita(), currentTab);', '')), ['celular: setTab não evita o Histórico']);
  assert.deepEqual(recursosFaltando(html.replace(/\$\{htmlResumoHistoricoGsb\(idApp, est\.historico\)\}/g, '')), ['histórico GSB no card: resumo no bloco vinculado']);
  assert.deepEqual(recursosFaltando(html.replace(/\/gsb\/historico-vinculos/g, '/x')), ['histórico GSB no card: busca em lote após render()']);
});

test('sem os avisos de carregamento é denunciado', () => {
  assert.deepEqual(recursosFaltando(html.replace(/id="carregandoApp"/g, 'id="x"')), ['carregamento: aviso inicial #carregandoApp']);
  assert.deepEqual(recursosFaltando(html.replace(/Carregando solicitações…/g, 'x')), ['carregamento: esqueleto “Carregando solicitações…”']);
  assert.deepEqual(recursosFaltando(html.replace(/id="bgChip"/g, 'id="x"')), ['carregamento: chip “Atualizando…”']);
  assert.deepEqual(recursosFaltando(html.replace(/>Tentar de novo</g, '><')), ['carregamento: botões “Tentar de novo”']);
  assert.deepEqual(recursosFaltando(html.replace(/acaoErroInit/g, 'x')), ['carregamento: só 401 desloga (acaoErroInit)']);
});
