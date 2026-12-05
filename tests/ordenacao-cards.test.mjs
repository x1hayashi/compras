// Ordenação dos cards (Data / Fornecedor) em Pendentes/Lançadas/Canceladas e nas 9 etapas do Histórico.
// Testa as funções puras extraídas do index.html. Rodar: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
function extrair(nome){
  const ini = html.indexOf(`function ${nome}(`);
  assert.ok(ini >= 0, `função ${nome} não encontrada`);
  let i = html.indexOf('{', ini), prof = 0;
  for (; i < html.length; i++){
    if (html[i] === '{') prof++;
    else if (html[i] === '}' && --prof === 0) return html.slice(ini, i + 1);
  }
  throw new Error(`fim de ${nome} não encontrado`);
}
const constante = (nome) => {
  const m = html.match(new RegExp(`const ${nome} = [^;]*;`));
  assert.ok(m, `${nome} não encontrado`);
  return m[0];
};
const nomes = ['normalizarOrdemCards','lerOrdemCardsSalva','dataPrincipalCard','tempoDataCard','fornecedorPrincipalCard',
  'idOrdemCard','compararCardsOrdem','ordenarCards','ordenarBlocosHistorico',
  'paresDuplicata','acharCardHistorico','tituloPorGrupo','indiceEtapa','etapaMaisAdiantada',
  'componentesDuplicidadeConfirmada','aplicarAgrupamentoDuplicidade','blocosHistorico'];
const ctx = vm.createContext({});
vm.runInContext([constante('CHAVE_ORDEM_CARDS'), constante('ORDENS_CARDS'), constante('GRUPOS_HISTORICO'), ...nomes.map(extrair)].join('\n')
  + '\nthis.GRUPOS_HISTORICO = GRUPOS_HISTORICO; this.CHAVE_ORDEM_CARDS = CHAVE_ORDEM_CARDS; this.ORDENS_CARDS = ORDENS_CARDS;', ctx);
const F = ctx;
const G = F.GRUPOS_HISTORICO;
const ids = (lista) => lista.map((c) => String(c.idSolicitacaoCompra ?? c.id));

test('seletor: 4 opções, chave compras_ordem_cards, padrão Data (mais recente primeiro)', () => {
  assert.equal(F.CHAVE_ORDEM_CARDS, 'compras_ordem_cards');
  assert.deepEqual([...F.ORDENS_CARDS], ['data_desc','data_asc','fornecedor_asc','fornecedor_desc']);
  const sel = html.match(/<select id="ordemCards"[^>]*>([\s\S]*?)<\/select>/);
  assert.ok(sel, '#ordemCards não encontrado');
  assert.deepEqual([...sel[1].matchAll(/<option value="([^"]+)">([^<]+)</g)].map((m) => [m[1], m[2]]), [
    ['data_desc', 'Data (mais recente primeiro)'], ['data_asc', 'Data (mais antiga primeiro)'],
    ['fornecedor_asc', 'Fornecedor (A–Z)'], ['fornecedor_desc', 'Fornecedor (Z–A)'],
  ]);
  assert.match(html, /\.select-ordem\{min-height:44px;\}/);
});

test('persistência: valor salvo válido é restaurado; inválido/ausente/erro → data_desc', () => {
  const st = (v) => ({ getItem: (k) => (k === 'compras_ordem_cards' ? v : null) });
  assert.equal(F.lerOrdemCardsSalva(st('fornecedor_desc')), 'fornecedor_desc');
  assert.equal(F.lerOrdemCardsSalva(st('data_asc')), 'data_asc');
  assert.equal(F.lerOrdemCardsSalva(st('xyz')), 'data_desc');
  assert.equal(F.lerOrdemCardsSalva(st(null)), 'data_desc');
  assert.equal(F.lerOrdemCardsSalva(null), 'data_desc');
  assert.equal(F.lerOrdemCardsSalva({ getItem(){ throw new Error('bloqueado'); } }), 'data_desc');
  assert.equal(F.normalizarOrdemCards(''), 'data_desc');
  // o handler grava na chave e o app restaura ao abrir
  assert.match(extrair('onOrdemCardsChange'), /localStorage\.setItem\(CHAVE_ORDEM_CARDS, ordemCardsAtual\)/);
  assert.match(html, /\nrestaurarOrdemCards\(\);\n/);
});

test('dataPrincipalCard: a data que o card mostra, por etapa', () => {
  const d = { dataSolicitacao:'2026-11-01', dataCotacao:'2026-11-05', dataPedido:'2026-11-09' };
  assert.equal(F.dataPrincipalCard({ data_solicitacao:'2026-10-01T12:00:00Z' }), '2026-10-01T12:00:00Z');
  assert.equal(F.dataPrincipalCard({ ...d, grupo:'aberto' }), '2026-11-01');
  assert.equal(F.dataPrincipalCard({ ...d, grupo:'aprovada_sem_cotacao' }), '2026-11-01');
  assert.equal(F.dataPrincipalCard({ ...d, grupo:'em_cotacao' }), '2026-11-05');
  assert.equal(F.dataPrincipalCard({ ...d, grupo:'cotacao_aprovada', dataCotacao:null }), '2026-11-01');
  for (const g of G.slice(4)) assert.equal(F.dataPrincipalCard({ ...d, grupo:g }), '2026-11-09');
  assert.equal(F.dataPrincipalCard({ ...d, grupo:'pedido_aberto', dataPedido:null }), '2026-11-05');
  assert.equal(F.dataPrincipalCard({ ...d, grupo:'pedido_aberto', dataPedido:'', dataCotacao:null }), '2026-11-01');
  assert.equal(F.dataPrincipalCard({ grupo:'pedido_aberto' }), null);
  assert.equal(F.dataPrincipalCard({}), null);
  assert.equal(F.tempoDataCard('2026-11-01'), Date.UTC(2026, 10, 1));
  assert.equal(F.tempoDataCard('01/11/2026'), Date.UTC(2026, 10, 1));
  assert.equal(F.tempoDataCard('lixo'), null);
  assert.equal(F.tempoDataCard(null), null);
});

test('fornecedorPrincipalCard: pedido, senão cotação; vazio → ""', () => {
  assert.equal(F.fornecedorPrincipalCard({ fornecedorPedido:' ACME ', fornecedorCotacao:'Beta' }), 'ACME');
  assert.equal(F.fornecedorPrincipalCard({ fornecedorPedido:'', fornecedorCotacao:'Beta' }), 'Beta');
  assert.equal(F.fornecedorPrincipalCard({ fornecedorPedido:null, fornecedorCotacao:null }), '');
  assert.equal(F.fornecedorPrincipalCard({ data_solicitacao:'2026-11-01' }), '');
});

test('ordem por data: recente/antiga; sem data sempre no fim; desempate pelo id', () => {
  const cards = [
    { id: 3, data_solicitacao:'2026-11-02T10:00:00Z' },
    { id: 1, data_solicitacao:null },
    { id: 7, data_solicitacao:'2026-11-05T10:00:00Z' },
    { id: 2, data_solicitacao:'2026-11-02T10:00:00Z' },
    { id: 10, data_solicitacao:'' },
  ];
  assert.deepEqual(ids(F.ordenarCards(cards, 'data_desc')), ['7','2','3','1','10']);
  assert.deepEqual(ids(F.ordenarCards(cards, 'data_asc')), ['2','3','7','1','10']);
  assert.deepEqual(ids(cards), ['3','1','7','2','10'], 'não muta a entrada');
  // ordem inválida → data_desc
  assert.deepEqual(ids(F.ordenarCards(cards, 'xyz')), ['7','2','3','1','10']);
});

test('ordem por fornecedor: A–Z/Z–A com pt-BR; sem fornecedor sempre no fim', () => {
  const c = (id, fp, fc) => ({ idSolicitacaoCompra: id, grupo:'pedido_aberto', dataPedido:'2026-11-01', fornecedorPedido: fp, fornecedorCotacao: fc });
  const cards = [c('pedido-1', 'Ótica Zeta'), c('pedido-2', null, 'águia'), c('pedido-3', ''), c('pedido-4', 'Bravo'), c('pedido-5', 'avenida')];
  assert.deepEqual(ids(F.ordenarCards(cards, 'fornecedor_asc')), ['pedido-2','pedido-5','pedido-4','pedido-1','pedido-3']);
  assert.deepEqual(ids(F.ordenarCards(cards, 'fornecedor_desc')), ['pedido-1','pedido-4','pedido-5','pedido-2','pedido-3']);
  // Pendentes/Lançadas/Canceladas (sem fornecedor): todos "no fim" → ordem estável pelo id
  const supa = [{ id: 12, data_solicitacao:'2026-11-01' }, { id: 3 }, { id: 5 }];
  assert.deepEqual(ids(F.ordenarCards(supa, 'fornecedor_asc')), ['3','5','12']);
  assert.deepEqual(ids(F.ordenarCards(supa, 'fornecedor_desc')), ['3','5','12']);
});

test('Histórico: grupo "Duplicidade confirmada" é posicionado pelo card mais adiantado', () => {
  const par = (idPar) => ({ idPar, rotuloPar: idPar, motivos: ['mesmo item'], confirmado: true });
  // solicitação 5 (aberto, data antiga) confirmada com pedido 9 (concluído, data recente) → aparecem no Concluído
  const s5 = { idSolicitacaoCompra:'5', grupo:'aberto', numeroSolicitacao:5, dataSolicitacao:'2026-01-01',
    alertaDuplicata:{ pares:[par('pedido-9')] } };
  const p9 = { idSolicitacaoCompra:'pedido-9', grupo:'pedido_aprovado_concluido', numeroPedido:9, dataPedido:'2026-11-20',
    fornecedorPedido:'Zeta', alertaDuplicata:{ pares:[par('5')] } };
  const p1 = { idSolicitacaoCompra:'pedido-1', grupo:'pedido_aprovado_concluido', numeroPedido:1, dataPedido:'2026-11-10', fornecedorPedido:'Alfa' };
  const p2 = { idSolicitacaoCompra:'pedido-2', grupo:'pedido_aprovado_concluido', numeroPedido:2, dataPedido:'2026-11-25', fornecedorPedido:'Meio' };
  const exib = F.aplicarAgrupamentoDuplicidade([s5, p9, p1, p2], G);
  const etapa = exib.filter((s) => s.grupoExibicao === 'pedido_aprovado_concluido');
  const ordenar = (ordem) => [...F.ordenarBlocosHistorico(F.blocosHistorico(F.ordenarCards(etapa, ordem), G), ordem, exib)]
    .map((b) => b.grupo ? 'G[' + ids(b.cards).join(',') + ']' : ids([b.card])[0]);
  // data do grupo = 2026-11-20 (pedido 9), não 2026-01-01 da solicitação
  assert.deepEqual(ordenar('data_desc'), ['pedido-2', 'G[pedido-9,5]', 'pedido-1']);
  assert.deepEqual(ordenar('data_asc'), ['pedido-1', 'G[pedido-9,5]', 'pedido-2']);
  // fornecedor do grupo = Zeta (pedido 9); a solicitação não tem fornecedor e não joga o grupo para o fim
  assert.deepEqual(ordenar('fornecedor_asc'), ['pedido-1', 'pedido-2', 'G[pedido-9,5]']);
  assert.deepEqual(ordenar('fornecedor_desc'), ['G[pedido-9,5]', 'pedido-2', 'pedido-1']);
  // dentro do grupo o mais adiantado vem primeiro, em qualquer ordem
  // e mesmo que o principal não esteja entre os cards filtrados, usa o principal de `todos`
  const soS5 = exib.filter((s) => s.idSolicitacaoCompra === '5' || s.idSolicitacaoCompra === 'pedido-1');
  const blocos = F.ordenarBlocosHistorico(F.blocosHistorico(soS5, G), 'data_desc', exib);
  assert.deepEqual([...blocos].map((b) => b.grupo ? "G" : b.card.idSolicitacaoCompra), ["G", "pedido-1"]);
  // só exibição: não mexe na etapa real
  assert.equal(exib.find((s) => s.idSolicitacaoCompra === '5').grupo, 'aberto');
});

test('render() e renderHistorico() usam a ordem escolhida', () => {
  assert.match(extrair('render'), /ordenarCards\(filtradas, ordemCardsAtual\)/);
  const rh = extrair('renderHistorico');
  assert.match(rh, /ordenarBlocosHistorico\(blocosHistorico\(ordenarCards\(filtrados, ordemCardsAtual\), GRUPOS_HISTORICO\), ordemCardsAtual, dadosExib\)/);
  assert.match(rh, /ordenarCards\(movidos, ordemCardsAtual\)/);
});
