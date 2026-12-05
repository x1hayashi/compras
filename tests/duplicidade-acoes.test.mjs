// Testa as funções puras do alerta de duplicidade ("Ver <par>" e "Confirmar") extraídas do index.html.
// Rodar: node --test tests/*.test.mjs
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
const nomes = ['mensagemDuplicata','cardTemAlertaDuplicata','passaFiltrosHistorico','solicitacaoNoSetor','solicitacaoTemFornecedor',
  'solicitacaoTemNumero','normalizarNome','tokensNome','ehSubsequencia','mesmaPessoa',
  'paresDuplicata','rotuloVerPar','chaveParDup','mensagemAlertaDup','aplicarDecisoesDuplicidade','baseDuplicataCard',
  'decisoesDosCards','atualizarListaDecisoes','paresParaDecisao','acharCardHistorico','filtrosQueEscondem',
  'planoNavegacaoDup','avisoFiltrosDesfeitos','fmtDataCurta','quemQuandoDup'];
const ctx = vm.createContext({});
vm.runInContext([constante('NOMES_FILTRO_HISTORICO'), constante('GRUPOS_HISTORICO'), ...nomes.map(extrair)].join('\n')
  + '\nthis.NOMES_FILTRO_HISTORICO = NOMES_FILTRO_HISTORICO; this.GRUPOS_HISTORICO = GRUPOS_HISTORICO;', ctx);
const F = ctx;
const plain = (x) => JSON.parse(JSON.stringify(x));

const base = { filialSigla:'HGO', funcionario:'', produto:'', fornecedor:'', numero:'', setor:'', soAlerta:false };
const par = (idPar, rotuloPar, motivos = ['mesmo item', 'mesmo dia']) => ({ idPar, rotuloPar, motivos });
function card(id, grupo, pares, extra = {}){
  return {
    idSolicitacaoCompra: id, grupo, filialSigla:'HGO', itens:[{ produto:'FILTRO DE AR', quantidade:1 }],
    alertaDuplicata: pares.length ? { idPar: pares[0].idPar, rotuloPar: pares[0].rotuloPar, motivos: pares[0].motivos,
      mensagem: `Possível duplicidade com ${pares[0].rotuloPar}`, pares } : null,
    ...extra,
  };
}
const dec = (idA, idB, decisao) => ({ idA, idB, decisao, decididoPorNome:'Ana', decididoEm:'2026-12-01T10:00:00Z' });
const de = (lista, id) => lista.find((c) => c.idSolicitacaoCompra === id);

// ── "Ver <par>" ──
test('rótulo do botão Ver segue o rótulo do par', () => {
  assert.equal(F.rotuloVerPar({ rotuloPar:'Pedido nº 49233' }), 'Ver Pedido nº 49233');
  assert.equal(F.rotuloVerPar({ rotuloPar:'Cotação nº 12' }), 'Ver Cotação nº 12');
  assert.equal(F.rotuloVerPar({ rotuloPar:'Solicitação Nº 49196' }), 'Ver Solicitação Nº 49196');
  assert.equal(F.rotuloVerPar({}), 'Ver card');
});

test('paresDuplicata: usa `pares` do proxy novo; cai para idPar/rotuloPar no antigo', () => {
  const novo = card('1', 'aberto', [par('2', 'Solicitação Nº 2'), par('pedido-9', 'Pedido nº 9')]);
  assert.deepEqual(plain(F.paresDuplicata(novo).map(p => p.idPar)), ['2', 'pedido-9']);
  const antigo = { alertaDuplicata: { idPar:'cotacao-5', rotuloPar:'Cotação nº 5', mensagem:'x' } };
  assert.deepEqual(plain(F.paresDuplicata(antigo)), [{ idPar:'cotacao-5', rotuloPar:'Cotação nº 5', motivos:[] }]);
  assert.deepEqual(plain(F.paresDuplicata({ alertaDuplicata:null })), []);
});

test('acharCardHistorico compara como texto (número, pedido-…, cotacao-…, …-p…)', () => {
  const dados = [card('49196', 'aberto', []), card('pedido-77', 'pedido_aberto', []), card('100-p55', 'pedido_aberto', []),
    { ...card('x', 'aberto', []), idSolicitacaoCompra: 123 }];
  assert.equal(F.acharCardHistorico(dados, 49196).idSolicitacaoCompra, '49196');
  assert.equal(F.acharCardHistorico(dados, 'pedido-77').grupo, 'pedido_aberto');
  assert.equal(F.acharCardHistorico(dados, '100-p55').idSolicitacaoCompra, '100-p55');
  assert.equal(F.acharCardHistorico(dados, '123').idSolicitacaoCompra, 123);
  assert.equal(F.acharCardHistorico(dados, '999'), null);
  assert.equal(F.acharCardHistorico(dados, ''), null);
});

test('plano: mesmo grupo e sem filtro → só rola', () => {
  const dados = [card('1', 'aberto', [par('2', 'S2')]), card('2', 'aberto', [par('1', 'S1')])];
  const p = F.planoNavegacaoDup(dados, '2', base, 'aberto', F.GRUPOS_HISTORICO);
  assert.equal(p.ok, true);
  assert.equal(p.trocarEtapa, false);
  assert.deepEqual(plain(p.limpar), []);
});

test('plano: alvo em outra etapa → troca de etapa', () => {
  const dados = [card('1', 'aberto', [par('pedido-9', 'Pedido nº 9')]), card('pedido-9', 'pedido_aprovado_concluido', [par('1', 'S1')])];
  const p = F.planoNavegacaoDup(dados, 'pedido-9', base, 'aberto', F.GRUPOS_HISTORICO);
  assert.equal(p.ok, true);
  assert.equal(p.trocarEtapa, true);
  assert.equal(p.grupo, 'pedido_aprovado_concluido');
});

test('plano: só desfaz os filtros que escondem o alvo', () => {
  const alvo = card('2', 'aberto', [], { numeroSolicitacao: 2, setorNome:'Oficina', solicitante:'JOAO SILVA' });
  const dados = [card('1', 'aberto', [par('2', 'S2')], { numeroSolicitacao: 1, setorNome:'Lavoura' }), alvo];
  const f = { ...base, setor:'Lavoura', produto:'filtro', numero:'1', soAlerta:true };
  const p = F.planoNavegacaoDup(dados, '2', f, 'aberto', F.GRUPOS_HISTORICO);
  assert.equal(p.ok, true);
  // produto "filtro" bate com o alvo → não mexe; setor, número e "Só com ⚠️" escondem
  assert.deepEqual(plain(p.limpar), ['numero', 'setor', 'soAlerta']);
  assert.deepEqual(plain(p.nomesLimpos), ['Nº solic./cotação/pedido', 'Setor de consumo', 'Só com ⚠️']);
  assert.equal(F.avisoFiltrosDesfeitos(['Setor de consumo']), 'Filtro “Setor de consumo” foi desfeito para mostrar o card.');
  assert.equal(F.avisoFiltrosDesfeitos(['A', 'B', 'C']), 'Filtros “A”, “B” e “C” foram desfeitos para mostrar o card.');
  assert.equal(F.avisoFiltrosDesfeitos([]), '');
  // alvo com ⚠️ não é escondido pelo "Só com ⚠️"
  const comAlerta = card('3', 'aberto', [par('1', 'S1')]);
  assert.deepEqual(plain(F.filtrosQueEscondem(comAlerta, { ...base, soAlerta:true })), []);
});

test('plano: alvo ausente ou de outra filial → mensagem clara, sem inventar card', () => {
  const dados = [card('1', 'aberto', [par('2', 'S2')]), { ...card('3', 'aberto', []), filialSigla:'HBA' }];
  const p = F.planoNavegacaoDup(dados, '2', base, 'aberto', F.GRUPOS_HISTORICO);
  assert.equal(p.ok, false);
  assert.match(p.mensagem, /não está na lista carregada/);
  const q = F.planoNavegacaoDup(dados, '3', base, 'aberto', F.GRUPOS_HISTORICO);
  assert.equal(q.ok, false);
  assert.match(q.mensagem, /filial HBA/);
});

// ── "Confirmar": espelho de aplicarDecisoes (mesmos cenários do proxy) ──
test('chaveParDup canônica e rejeita vazio/igual', () => {
  assert.deepEqual(plain(F.chaveParDup('49233', 49196)), plain(F.chaveParDup(49196, '49233')));
  assert.equal(F.chaveParDup('49233', '49196').idA, '49196');
  assert.equal(F.chaveParDup('1', 1), null);
  assert.equal(F.chaveParDup('', '2'), null);
});

test('diferentes: some o alerta dos dois cards e fica o registro; base volta ao original', () => {
  const cards = [card('1', 'aberto', [par('2', 'S2')]), card('2', 'aberto', [par('1', 'S1')])];
  const out = F.aplicarDecisoesDuplicidade(cards, [dec('2', '1', 'diferentes')]);
  assert.equal(de(out, '1').alertaDuplicata, null);
  assert.equal(de(out, '2').alertaDuplicata, null);
  assert.deepEqual(plain(de(out, '1').registroDuplicidade), { diferentes: [{ idPar:'2', rotulo:'S2', decididoPorNome:'Ana', decididoEm:'2026-12-01T10:00:00Z' }] });
  assert.equal(F.cardTemAlertaDuplicata(de(out, '1')), false);
  assert.deepEqual(plain(F.baseDuplicataCard(de(out, '1'))), plain(cards[0]));
});

test('duplicidade: ⚠️ permanece, confirmado; "Só com ⚠️" continua mostrando', () => {
  const cards = [card('1', 'aberto', [par('2', 'S2')]), card('2', 'aberto', [par('1', 'S1')])];
  const out = F.aplicarDecisoesDuplicidade(cards, [dec('1', '2', 'duplicidade')]);
  const al = de(out, '1').alertaDuplicata;
  assert.equal(al.confirmado, true);
  assert.equal(al.pares[0].confirmado, true);
  assert.match(al.mensagem, /^Duplicidade confirmada com S2/);
  assert.equal(F.cardTemAlertaDuplicata(de(out, '1')), true);
});

test('vários pares: esconde só o decidido como diferente; o próximo vira o principal', () => {
  const cards = [card('10', 'aberto', [par('12', 'S12'), par('11', 'S11'), par('13', 'S13')])];
  const out = F.aplicarDecisoesDuplicidade(cards, [dec('12', '10', 'diferentes'), dec('10', '13', 'duplicidade')]);
  const c = de(out, '10');
  assert.deepEqual(plain(c.alertaDuplicata.pares.map(p => p.idPar)), ['11', '13']);
  assert.equal(c.alertaDuplicata.idPar, '11');
  assert.match(c.alertaDuplicata.mensagem, /^Possível duplicidade com S11 \(e mais 1\)/);
  assert.equal(c.alertaDuplicata.confirmado, true);
  // diálogo lista os dois restantes + o "diferente"
  assert.deepEqual(plain(F.paresParaDecisao(c).map(p => [p.idPar, p.estado])), [['11', null], ['13', 'duplicidade'], ['12', 'diferentes']]);
});

test('reaplicar no front: decisões dos cards + gravar/desfazer, sem mutar a entrada', () => {
  const cards = [card('1', 'aberto', [par('2', 'S2')]), card('2', 'aberto', [par('1', 'S1')])];
  const copia = plain(cards);
  // grava "diferentes"
  let lista = F.atualizarListaDecisoes(F.decisoesDosCards(cards), '2', '1', 'diferentes', { decididoPorNome:'Ana', decididoEm:'2026-12-01T10:00:00Z' });
  let dados = F.aplicarDecisoesDuplicidade(cards.map(F.baseDuplicataCard), lista);
  assert.equal(de(dados, '1').alertaDuplicata, null);
  assert.deepEqual(plain(F.decisoesDosCards(dados)), [{ idA:'1', idB:'2', decisao:'diferentes', decididoPorNome:'Ana', decididoEm:'2026-12-01T10:00:00Z' }]);
  // troca para "duplicidade" (mesmo par, outra ordem)
  lista = F.atualizarListaDecisoes(F.decisoesDosCards(dados), '1', '2', 'duplicidade', { decididoPorNome:'Bia', decididoEm:'2026-12-02T10:00:00Z' });
  assert.equal(lista.length, 1);
  dados = F.aplicarDecisoesDuplicidade(dados.map(F.baseDuplicataCard), lista);
  assert.equal(de(dados, '2').alertaDuplicata.confirmado, true);
  assert.ok(!('registroDuplicidade' in de(dados, '2')));
  // desfaz → volta igual à detecção
  lista = F.atualizarListaDecisoes(F.decisoesDosCards(dados), '1', '2', null);
  dados = F.aplicarDecisoesDuplicidade(dados.map(F.baseDuplicataCard), lista);
  assert.deepEqual(plain(dados), copia);
  assert.deepEqual(plain(cards), copia);
});

// ── estático: botões, data-card-id, 503 e sem chave ──
test('card tem data-card-id; balão tem "Ver" e "Confirmar"; diálogo tem as duas opções, Cancelar e Desfazer', () => {
  assert.match(html, /class="card \$\{corClass\}"[^>]*data-card-id="\$\{esc\(String\(s\.idSolicitacaoCompra\)\)\}"/);
  assert.match(html, /onclick="verParDuplicata\(this\.dataset\.origem, this\.dataset\.alvo\)">\$\{esc\(rotuloVerPar\(p\)\)\}</);
  assert.match(html, /onclick="abrirDecisaoDuplicidade\(this\.dataset\.origem\)">Confirmar/);
  assert.match(html, />É duplicidade</);
  assert.match(html, />São pedidos diferentes</);
  assert.match(html, /id="dupDecisaoDesfazer"/);
  assert.match(html, /id="overlayDupDecisao"[\s\S]*?Cancelar/);
  assert.match(html, />← Voltar ao card anterior</);
  assert.match(html, /TABELA_AUSENTE/);
  assert.ok(!/\bconfirm\(/.test(extrair('decidirDuplicidade')), 'sem confirm() nativo');
  assert.ok(!/localStorage/.test(extrair('gravarDecisaoDuplicidade')), 'decisão não vai para localStorage');
});
