// Duplicidade confirmada: cards juntos na etapa mais adiantada (só exibição).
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
const nomes = ['mensagemDuplicata','cardTemAlertaDuplicata','passaFiltrosHistorico','contagensHistorico','solicitacaoNoSetor',
  'solicitacaoTemFornecedor','solicitacaoTemNumero','normalizarNome','tokensNome','ehSubsequencia','mesmaPessoa',
  'paresDuplicata','chaveParDup','mensagemAlertaDup','aplicarDecisoesDuplicidade','baseDuplicataCard','decisoesDosCards',
  'atualizarListaDecisoes','acharCardHistorico','filtrosQueEscondem','planoNavegacaoDup','tituloPorGrupo',
  'indiceEtapa','etapaMaisAdiantada','componentesDuplicidadeConfirmada','aplicarAgrupamentoDuplicidade','blocosHistorico','textoMovidoDup'];
const ctx = vm.createContext({});
vm.runInContext([constante('NOMES_FILTRO_HISTORICO'), constante('GRUPOS_HISTORICO'), constante('NOMES_ETAPA_HISTORICO'), ...nomes.map(extrair)].join('\n')
  + '\nthis.GRUPOS_HISTORICO = GRUPOS_HISTORICO; this.NOMES_ETAPA_HISTORICO = NOMES_ETAPA_HISTORICO;', ctx);
const F = ctx;
const G = F.GRUPOS_HISTORICO;
const plain = (x) => JSON.parse(JSON.stringify(x));

const base = { filialSigla:'HGO', funcionario:'', produto:'', fornecedor:'', numero:'', setor:'', soAlerta:false };
const par = (idPar, rotuloPar) => ({ idPar, rotuloPar, motivos:['mesmo item'] });
function card(id, grupo, pares, extra = {}){
  return {
    idSolicitacaoCompra: id, grupo, filialSigla:'HGO', itens:[{ produto:'FILTRO DE AR', quantidade:1 }],
    alertaDuplicata: pares.length ? { idPar: pares[0].idPar, rotuloPar: pares[0].rotuloPar, motivos: pares[0].motivos,
      mensagem: `Possível duplicidade com ${pares[0].rotuloPar}`, pares } : null,
    ...extra,
  };
}
const dec = (idA, idB, decisao) => ({ idA, idB, decisao, decididoPorNome:'Ana', decididoEm:'2026-12-01T10:00:00Z' });
const de = (lista, id) => lista.find((c) => String(c.idSolicitacaoCompra) === String(id));
// solicitação 5 (aberto) × pedido 9 (concluído)
const parEtapasDiferentes = () => [
  card('5', 'aberto', [par('pedido-9', 'Pedido nº 9')], { numeroSolicitacao: 5 }),
  card('pedido-9', 'pedido_aprovado_concluido', [par('5', 'Solicitação Nº 5')], { numeroPedido: 9 }),
];
const agrupar = (cards, decisoes) => F.aplicarAgrupamentoDuplicidade(F.aplicarDecisoesDuplicidade(cards, decisoes), G);

test('indiceEtapa / etapaMaisAdiantada: ordem de GRUPOS_HISTORICO; desconhecida é a menos adiantada', () => {
  assert.equal(F.indiceEtapa('aberto', G), 0);
  assert.equal(F.indiceEtapa('pedido_aprovado_concluido', G), 8);
  assert.equal(F.indiceEtapa('xyz', G), -1);
  assert.equal(F.etapaMaisAdiantada([{ grupo:'em_cotacao' }, { grupo:'pedido_aberto' }, { grupo:'aberto' }], G), 'pedido_aberto');
  assert.equal(F.etapaMaisAdiantada([{ grupo:'xyz' }, { grupo:'aberto' }], G), 'aberto');
  assert.equal(F.etapaMaisAdiantada([{ grupo:'xyz' }, { grupo:null }], G), null);
});

test('par confirmado em etapas diferentes → os dois exibidos na mais adiantada; o menos adiantado é "movido"', () => {
  const out = agrupar(parEtapasDiferentes(), [dec('5', 'pedido-9', 'duplicidade')]);
  const s5 = de(out, '5'), p9 = de(out, 'pedido-9');
  assert.equal(s5.grupoExibicao, 'pedido_aprovado_concluido');
  assert.equal(p9.grupoExibicao, 'pedido_aprovado_concluido');
  assert.equal(s5.grupo, 'aberto'); // etapa real intacta
  assert.equal(s5.movidoDuplicidade, true);
  assert.equal(p9.movidoDuplicidade, false);
  assert.deepEqual(plain(s5.grupoDuplicidade.ids), ['5', 'pedido-9']);
  assert.equal(s5.grupoDuplicidade.idPrincipal, 'pedido-9');
  assert.equal(s5.grupoDuplicidade.rotuloPrincipal, 'Pedido nº 9');
  assert.equal(F.textoMovidoDup(s5, F.NOMES_ETAPA_HISTORICO), 'Solicitação Nº 5 foi movida para junto do Pedido nº 9 (etapa “Concluído”).');
  // grupo visual na etapa de destino: um bloco com os dois, o mais adiantado primeiro
  const naEtapa = out.filter(s => s.grupoExibicao === 'pedido_aprovado_concluido');
  const blocos = F.blocosHistorico(naEtapa, G);
  assert.equal(blocos.length, 1);
  assert.deepEqual(plain(blocos[0].cards.map(s => s.idSolicitacaoCompra)), ['pedido-9', '5']);
  // etapa original não tem mais o card completo
  assert.equal(out.filter(s => s.grupoExibicao === 'aberto').length, 0);
});

test('par confirmado na mesma etapa → grupo visual nessa etapa, ninguém movido', () => {
  const cards = [card('1', 'em_cotacao', [par('2', 'Cotação nº 2')]), card('3', 'em_cotacao', []), card('2', 'em_cotacao', [par('1', 'Cotação nº 1')])];
  const out = agrupar(cards, [dec('1', '2', 'duplicidade')]);
  assert.ok(out.every(s => s.grupoExibicao === 'em_cotacao'));
  assert.equal(de(out, '1').movidoDuplicidade, false);
  assert.equal(de(out, '2').movidoDuplicidade, false);
  assert.equal(de(out, '3').grupoDuplicidade, undefined);
  const blocos = F.blocosHistorico(out, G);
  assert.equal(blocos.length, 2); // grupo (1, 2) no lugar do primeiro + card 3 solto
  assert.deepEqual(plain(blocos[0].cards.map(s => s.idSolicitacaoCompra)), ['1', '2']);
  assert.equal(blocos[1].card.idSolicitacaoCompra, '3');
});

test('cadeia A–B e B–C confirmadas → um só grupo, na etapa mais adiantada dos três', () => {
  const cards = [
    card('A', 'aberto', [par('B', 'Cotação nº 20')], { numeroSolicitacao: 10 }),
    card('B', 'em_cotacao', [par('A', 'Solicitação Nº 10'), par('C', 'Pedido nº 30')], { numeroCotacao: 20 }),
    card('C', 'pedido_aberto', [par('B', 'Cotação nº 20')], { numeroPedido: 30 }),
  ];
  assert.deepEqual(plain(F.componentesDuplicidadeConfirmada(F.aplicarDecisoesDuplicidade(cards, [dec('A', 'B', 'duplicidade'), dec('B', 'C', 'duplicidade')]))), [['A', 'B', 'C']]);
  const out = agrupar(cards, [dec('A', 'B', 'duplicidade'), dec('B', 'C', 'duplicidade')]);
  assert.ok(out.every(s => s.grupoExibicao === 'pedido_aberto'));
  assert.deepEqual(out.map(s => s.movidoDuplicidade), [true, true, false]);
  assert.equal(de(out, 'B').grupoDuplicidade.rotuloPrincipal, 'Pedido nº 30');
  assert.equal(F.textoMovidoDup(de(out, 'B'), F.NOMES_ETAPA_HISTORICO), 'Cotação nº 20 foi movida para junto do Pedido nº 30 (etapa “Aprovar pedido”).');
  // só A–B confirmado: C fica de fora
  const parcial = agrupar(cards, [dec('A', 'B', 'duplicidade')]);
  assert.equal(de(parcial, 'A').grupoExibicao, 'em_cotacao');
  assert.equal(de(parcial, 'C').grupoExibicao, 'pedido_aberto');
  assert.equal(de(parcial, 'C').grupoDuplicidade, undefined);
});

test('desfazer → cada card volta à etapa original', () => {
  const cards = parEtapasDiferentes();
  let lista = F.atualizarListaDecisoes([], '5', 'pedido-9', 'duplicidade', {});
  let dados = F.aplicarDecisoesDuplicidade(cards, lista);
  assert.equal(de(F.aplicarAgrupamentoDuplicidade(dados, G), '5').grupoExibicao, 'pedido_aprovado_concluido');
  lista = F.atualizarListaDecisoes(F.decisoesDosCards(dados), '5', 'pedido-9', null);
  dados = F.aplicarDecisoesDuplicidade(dados.map(F.baseDuplicataCard), lista);
  const out = F.aplicarAgrupamentoDuplicidade(dados, G);
  assert.equal(de(out, '5').grupoExibicao, 'aberto');
  assert.equal(de(out, 'pedido-9').grupoExibicao, 'pedido_aprovado_concluido');
  assert.ok(out.every(s => !s.grupoDuplicidade && !s.movidoDuplicidade));
});

test('"diferentes" e alerta não confirmado → não agrupam nem movem', () => {
  for (const decs of [[dec('5', 'pedido-9', 'diferentes')], []]){
    const out = agrupar(parEtapasDiferentes(), decs);
    assert.equal(de(out, '5').grupoExibicao, 'aberto');
    assert.ok(out.every(s => !s.grupoDuplicidade));
    assert.deepEqual(plain(F.componentesDuplicidadeConfirmada(out)), []);
  }
});

test('par confirmado com o outro card fora da lista carregada → não move', () => {
  const dados = F.aplicarDecisoesDuplicidade([parEtapasDiferentes()[0]], [dec('5', 'pedido-9', 'duplicidade')]);
  const out = F.aplicarAgrupamentoDuplicidade(dados, G);
  assert.equal(out[0].grupoExibicao, 'aberto');
  assert.equal(out[0].grupoDuplicidade, undefined);
});

test('ninguém com etapa conhecida → não move de página', () => {
  const cards = [card('1', 'xyz', [par('2', 'S2')]), card('2', 'abc', [par('1', 'S1')])];
  const out = agrupar(cards, [dec('1', '2', 'duplicidade')]);
  assert.equal(de(out, '1').grupoExibicao, 'xyz');
  assert.equal(de(out, '2').grupoExibicao, 'abc');
  assert.ok(out.every(s => !s.movidoDuplicidade));
  // etapa desconhecida + conhecida → vai para a conhecida
  const misto = agrupar([card('1', 'xyz', [par('2', 'S2')]), card('2', 'aberto', [par('1', 'S1')])], [dec('1', '2', 'duplicidade')]);
  assert.equal(de(misto, '1').grupoExibicao, 'aberto');
});

test('não muta os cards de entrada nem s.grupo', () => {
  const dados = F.aplicarDecisoesDuplicidade(parEtapasDiferentes(), [dec('5', 'pedido-9', 'duplicidade')]);
  const copia = plain(dados);
  const out = F.aplicarAgrupamentoDuplicidade(dados, G);
  assert.deepEqual(plain(dados), copia);
  assert.ok(dados.every(s => !('grupoExibicao' in s)));
  assert.notEqual(out[0], dados[0]);
  assert.deepEqual(out.map(s => s.grupo), copia.map(s => s.grupo));
});

test('stepper: card movido conta no badge do destino, não da origem; comAlerta conta uma vez', () => {
  const out = agrupar(parEtapasDiferentes(), [dec('5', 'pedido-9', 'duplicidade')]);
  const r = F.contagensHistorico(out, base, G);
  assert.equal(r.porGrupo.aberto, 0);
  assert.equal(r.porGrupo.pedido_aprovado_concluido, 2);
  assert.equal(r.comAlerta, 2);
  const so = F.contagensHistorico(out, { ...base, soAlerta:true }, G);
  assert.equal(so.porGrupo.aberto, 0);
  assert.equal(so.porGrupo.pedido_aprovado_concluido, 2);
  // sem agrupamento (sem grupoExibicao) continua contando por s.grupo
  const r0 = F.contagensHistorico(parEtapasDiferentes(), base, G);
  assert.equal(r0.porGrupo.aberto, 1);
});

test('planoNavegacaoDup vai para a etapa de exibição do alvo', () => {
  const out = agrupar(parEtapasDiferentes(), [dec('5', 'pedido-9', 'duplicidade')]);
  // da etapa original ("Ver grupo" no indicativo): troca para o destino
  const p = F.planoNavegacaoDup(out, '5', base, 'aberto', G);
  assert.equal(p.ok, true);
  assert.equal(p.grupo, 'pedido_aprovado_concluido');
  assert.equal(p.trocarEtapa, true);
  // dentro do grupo, "Ver" o par: já está na etapa → só rola
  const q = F.planoNavegacaoDup(out, '5', base, 'pedido_aprovado_concluido', G);
  assert.equal(q.trocarEtapa, false);
  // desfeito → volta à etapa real
  const semDec = F.aplicarAgrupamentoDuplicidade(parEtapasDiferentes(), G);
  assert.equal(F.planoNavegacaoDup(semDec, '5', base, 'pedido_aprovado_concluido', G).grupo, 'aberto');
});

test('estático: render usa o agrupamento, título "Duplicidade confirmada", data-card-id e indicativo', () => {
  const r = extrair('renderHistorico');
  assert.match(r, /historicoExibicao\(\)/);
  assert.match(r, /blocosHistorico\(/);
  assert.match(r, /class="dup-grupo"[\s\S]*Duplicidade confirmada/);
  assert.match(r, /class="dup-movido"[\s\S]*verParDuplicata\(/);
  assert.match(r, /data-card-id="\$\{esc\(String\(s\.idSolicitacaoCompra\)\)\}"/);
  assert.match(extrair('atualizarContadoresStepper'), /historicoExibicao\(\)/);
  assert.match(extrair('verParDuplicata'), /planoNavegacaoDup\(historicoExibicao\(\)/);
  assert.ok(!/localStorage/.test(extrair('aplicarAgrupamentoDuplicidade')));
});
