// Filtro Destino em Pendentes/Lançadas/Canceladas e nas 9 etapas do Histórico.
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
const nomes = ['textoDestino','chaveDestino','destinosDoCard','listarDestinos','cardPassaDestino','normalizarFiltroDestino',
  'lerFiltroDestinoSalvo','opcoesFiltroDestino',
  'mensagemDuplicata','cardTemAlertaDuplicata','passaFiltrosHistorico','contagensHistorico','solicitacaoNoSetor',
  'solicitacaoTemFornecedor','solicitacaoTemNumero','normalizarNome','tokensNome','ehSubsequencia','mesmaPessoa',
  'acharCardHistorico','filtrosQueEscondem','planoNavegacaoDup','avisoFiltrosDesfeitos',
  'paresDuplicata','tituloPorGrupo','indiceEtapa','etapaMaisAdiantada','componentesDuplicidadeConfirmada',
  'aplicarAgrupamentoDuplicidade','blocosHistorico'];
const ctx = vm.createContext({});
vm.runInContext([constante('CHAVE_FILTRO_DESTINO'), constante('NOMES_FILTRO_HISTORICO'), constante('GRUPOS_HISTORICO'),
  ...nomes.map(extrair)].join('\n')
  + '\nthis.CHAVE_FILTRO_DESTINO = CHAVE_FILTRO_DESTINO; this.NOMES_FILTRO_HISTORICO = NOMES_FILTRO_HISTORICO; this.GRUPOS_HISTORICO = GRUPOS_HISTORICO;', ctx);
const F = ctx;
const G = F.GRUPOS_HISTORICO;
const plain = (x) => JSON.parse(JSON.stringify(x));
const base = { filialSigla:'HGO', funcionario:'', produto:'', fornecedor:'', numero:'', setor:'', destino:'', soAlerta:false };

test('seletor #filtroDestino: “Todos” primeiro, ao lado do #ordemCards, 44px', () => {
  const sel = html.match(/<select id="filtroDestino"[^>]*>([\s\S]*?)<\/select>/);
  assert.ok(sel, '#filtroDestino não encontrado');
  assert.match(sel[0], /onchange="onFiltroDestinoChange\(\)"/);
  assert.match(sel[1].trim(), /^<option value="">Todos<\/option>$/);
  assert.match(html, /<label for="filtroDestino"[^>]*>Destino<\/label>/);
  assert.match(html, /\.select-destino\{min-height:44px;\}/);
  // dentro do .filtros-grid, logo depois do "Ordenar cards"
  const iOrdem = html.indexOf('id="boxOrdemCards"'), iDest = html.indexOf('id="boxFiltroDestino"'), iAlerta = html.indexOf('id="boxFiltroSoAlerta"');
  assert.ok(iOrdem > 0 && iDest > iOrdem && iAlerta > iDest);
  // não é o campo da nova solicitação nem o de setor
  assert.ok(!/filtroDestino|cardPassaDestino/.test(extrair('onFiltroSetorConsumoChange')));
});

test('destinosDoCard: destino_nome; Histórico com destinosPedido (",") e itens[].destino (";"), sem repetir', () => {
  assert.deepEqual(plain(F.destinosDoCard({ destino_nome:'  Galpão   Sede ' })), ['Galpão Sede']);
  assert.deepEqual(plain(F.destinosDoCard({ destinosPedido:'📦 SEDE, 🚜 Trator 12', itens:[{ destino:'📦 sede; 🌱 Talhão 3' }, { destino:null }, {}] })),
    ['📦 SEDE', '🚜 Trator 12', '🌱 Talhão 3']);
  assert.deepEqual(plain(F.destinosDoCard({ itens:[{ destino:'A' }] })), ['A']);
  assert.deepEqual(plain(F.destinosDoCard({ destinosPedido:'', itens:[] })), []);
  assert.deepEqual(plain(F.destinosDoCard({ destinosPedido:' , ' })), []);
  assert.deepEqual(plain(F.destinosDoCard(null)), []);
});

test('listarDestinos: distintos dos cards carregados, ordem alfabética pt-BR', () => {
  const cards = [{ destino_nome:'Oficina' }, { destino_nome:'ármazém' }, { destino_nome:'OFICINA ' }, { destino_nome:'Baia 2' }, {}, { destino_nome:'' }];
  assert.deepEqual(plain(F.listarDestinos(cards)), ['ármazém', 'Baia 2', 'Oficina']);
  const hist = [{ destinosPedido:'Sede, Retiro' }, { itens:[{ destino:'retiro' }, { destino:'Curral' }] }];
  assert.deepEqual(plain(F.listarDestinos(hist)), ['Curral', 'Retiro', 'Sede']);
  assert.deepEqual(plain(F.listarDestinos([])), []);
  assert.deepEqual(plain(F.listarDestinos(null)), []);
});

test('cardPassaDestino: vazio = Todos; algum destino igual (trim/maiúsculas); sem destino some', () => {
  const pend = { destino_nome:'Galpão Sede' };
  const hist = { destinosPedido:'📦 SEDE, 🚜 Trator 12', itens:[{ destino:'🌱 Talhão 3' }] };
  assert.equal(F.cardPassaDestino(pend, ''), true);
  assert.equal(F.cardPassaDestino({}, ''), true);
  assert.equal(F.cardPassaDestino(pend, ' galpão  sede '), true);
  assert.equal(F.cardPassaDestino(pend, 'Galpão'), false);
  assert.equal(F.cardPassaDestino(hist, '🚜 TRATOR 12'), true);
  assert.equal(F.cardPassaDestino(hist, '🌱 talhão 3'), true);
  assert.equal(F.cardPassaDestino(hist, 'Oficina'), false);
  assert.equal(F.cardPassaDestino({}, 'Oficina'), false);
  assert.equal(F.cardPassaDestino({ itens:[] }, 'Oficina'), false);
});

test('persistência: chave compras_filtro_destino; vazio/inválido/ausente/erro → Todos', () => {
  assert.equal(F.CHAVE_FILTRO_DESTINO, 'compras_filtro_destino');
  const st = (v) => ({ getItem: (k) => (k === 'compras_filtro_destino' ? v : null) });
  assert.equal(F.lerFiltroDestinoSalvo(st(' Oficina ')), 'Oficina');
  assert.equal(F.lerFiltroDestinoSalvo(st('')), '');
  assert.equal(F.lerFiltroDestinoSalvo(st(null)), '');
  assert.equal(F.lerFiltroDestinoSalvo(null), '');
  assert.equal(F.lerFiltroDestinoSalvo({ getItem(){ throw new Error('bloqueado'); } }), '');
  assert.equal(F.normalizarFiltroDestino(42), '');
  assert.equal(F.normalizarFiltroDestino(undefined), '');
  // o handler grava na chave e o app restaura ao abrir
  assert.match(extrair('definirFiltroDestino'), /localStorage\.setItem\(CHAVE_FILTRO_DESTINO, filtroDestinoAtual\)/);
  assert.match(extrair('onFiltroDestinoChange'), /definirFiltroDestino\(/);
  assert.match(extrair('restaurarFiltroDestino'), /lerFiltroDestinoSalvo\(/);
  assert.match(html, /\nrestaurarFiltroDestino\(\);\n/);
});

test('opcoesFiltroDestino: salvo fora da lista continua selecionado; grafia diferente usa a da lista', () => {
  assert.deepEqual(plain(F.opcoesFiltroDestino(['A', 'C'], '')), { opcoes:['A', 'C'], valor:'' });
  assert.deepEqual(plain(F.opcoesFiltroDestino(['A', 'C'], 'B')), { opcoes:['A', 'B', 'C'], valor:'B' });
  assert.deepEqual(plain(F.opcoesFiltroDestino(['Oficina'], ' OFICINA ')), { opcoes:['Oficina'], valor:'Oficina' });
  assert.deepEqual(plain(F.opcoesFiltroDestino([], 'X')), { opcoes:['X'], valor:'X' });
  const entrada = ['A'];
  F.opcoesFiltroDestino(entrada, 'B');
  assert.deepEqual(entrada, ['A'], 'não muta a lista de entrada');
});

test('Histórico: destino combina com os outros filtros, badges e “Só com ⚠️”', () => {
  const alerta = { mensagem:'Possível duplicidade com S9' };
  const dados = [
    { idSolicitacaoCompra:'1', grupo:'aberto', filialSigla:'HGO', setorNome:'Oficina', itens:[{ produto:'FILTRO', destino:'Sede' }], alertaDuplicata: alerta },
    { idSolicitacaoCompra:'2', grupo:'aberto', filialSigla:'HGO', setorNome:'Lavoura', itens:[{ produto:'FILTRO', destino:'Retiro' }], alertaDuplicata: alerta },
    { idSolicitacaoCompra:'3', grupo:'pedido_aberto', filialSigla:'HGO', destinosPedido:'SEDE, Curral', itens:[{ produto:'OLEO' }] },
    { idSolicitacaoCompra:'4', grupo:'pedido_aberto', filialSigla:'HGO', itens:[{ produto:'OLEO' }] },
  ];
  const c1 = F.contagensHistorico(dados, { ...base, destino:'sede' }, G);
  assert.equal(c1.porGrupo.aberto, 1);
  assert.equal(c1.porGrupo.pedido_aberto, 1);
  assert.equal(c1.comAlerta, 1);
  const c2 = F.contagensHistorico(dados, { ...base, destino:'Sede', soAlerta:true }, G);
  assert.equal(c2.porGrupo.aberto, 1);
  assert.equal(c2.porGrupo.pedido_aberto, 0);
  const c3 = F.contagensHistorico(dados, { ...base, destino:'Sede', setor:'Lavoura' }, G);
  assert.equal(c3.porGrupo.aberto, 0);
  const todos = F.contagensHistorico(dados, base, G);
  assert.equal(todos.porGrupo.aberto, 2);
  assert.equal(todos.porGrupo.pedido_aberto, 2);
  assert.equal(todos.comAlerta, 2);
});

test('Histórico: grupo “Duplicidade confirmada” só com os cards que passam no destino', () => {
  const par = (idPar, rotuloPar) => ({ idPar, rotuloPar, motivos:['mesmo item'], confirmado:true });
  const card = (id, grupo, destino, idPar) => ({ idSolicitacaoCompra:id, grupo, filialSigla:'HGO', itens:[{ produto:'X', destino }],
    alertaDuplicata:{ idPar, rotuloPar:'S' + idPar, motivos:['mesmo item'], confirmado:true, pares:[par(idPar, 'S' + idPar)] } });
  const dados = F.aplicarAgrupamentoDuplicidade([card('1', 'aberto', 'Sede', '2'), card('2', 'pedido_aberto', 'Retiro', '1')], G);
  const etapa = 'pedido_aberto';
  const blocos = (destino) => {
    const f = { ...base, destino };
    const filtrados = dados.filter(s => (s.grupoExibicao || s.grupo) === etapa && F.passaFiltrosHistorico(s, f));
    return plain(F.blocosHistorico(filtrados, G));
  };
  const b0 = blocos('');
  assert.equal(b0.length, 1);
  assert.ok(b0[0].grupo, 'sem filtro: grupo com os dois');
  assert.equal(b0[0].cards.length, 2);
  const bS = blocos('sede');
  assert.equal(bS.length, 1);
  assert.deepEqual(bS[0].grupo ? bS[0].cards.map(c => c.idSolicitacaoCompra) : [bS[0].card.idSolicitacaoCompra], ['1']);
  assert.deepEqual(blocos('Curral'), [], 'nenhum card do grupo passa → grupo não aparece');
  // não mexe na etapa real
  assert.deepEqual(dados.map(s => s.grupo), ['aberto', 'pedido_aberto']);
});

test('“Ver”: filtrosQueEscondem inclui destino e só desfaz ele quando é ele que esconde', () => {
  const alvo = { idSolicitacaoCompra:'2', grupo:'aberto', filialSigla:'HGO', setorNome:'Oficina', itens:[{ produto:'FILTRO', destino:'Retiro' }] };
  const origem = { idSolicitacaoCompra:'1', grupo:'aberto', filialSigla:'HGO', setorNome:'Oficina', itens:[{ produto:'FILTRO', destino:'Sede' }] };
  assert.equal(F.NOMES_FILTRO_HISTORICO.destino, 'Destino');
  assert.deepEqual(plain(F.filtrosQueEscondem(alvo, { ...base, destino:'Sede' })), ['destino']);
  assert.deepEqual(plain(F.filtrosQueEscondem(alvo, { ...base, destino:' retiro ' })), []);
  assert.deepEqual(plain(F.filtrosQueEscondem(alvo, { ...base, destino:'Sede', setor:'Oficina', produto:'filtro' })), ['destino']);
  const p = F.planoNavegacaoDup([origem, alvo], '2', { ...base, destino:'Sede', setor:'Lavoura' }, 'aberto', G);
  assert.equal(p.ok, true);
  assert.deepEqual(plain(p.limpar), ['setor', 'destino']);
  assert.deepEqual(plain(p.nomesLimpos), ['Setor de consumo', 'Destino']);
  assert.equal(F.avisoFiltrosDesfeitos(['Destino']), 'Filtro “Destino” foi desfeito para mostrar o card.');
  // captura/restaura ("Voltar") levam o destino
  assert.match(extrair('capturarFiltrosHistorico'), /destino: filtroDestinoAtual/);
  assert.match(extrair('definirFiltrosHistorico'), /definirFiltroDestino\(v\.destino/);
  assert.match(extrair('filtrosHistoricoAtuais'), /destino: filtroDestinoAtual/);
});

test('render() e renderHistorico() aplicam o filtro e montam as opções da fonte certa', () => {
  const r = extrair('render');
  assert.match(r, /atualizarOpcoesFiltroDestino\(solicitacoes\.filter\(/);
  assert.match(r, /cardPassaDestino\(s, filtroDestinoAtual\)/);
  const rh = extrair('renderHistorico');
  assert.match(rh, /atualizarOpcoesFiltroDestino\(historicoDados\.filter\(/);
  assert.match(rh, /passaFiltrosHistorico\(s, f\)/);
  assert.match(extrair('passaFiltrosHistorico'), /cardPassaDestino\(s, f\.destino\)/);
});
