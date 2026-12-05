// Testa o histórico GSB no card vinculado e a regra "sem aba Histórico no celular" (lógica pura do index.html).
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
const nomes = ['esc','temVinculoGsb','estadoVinculoGsb','isoDataGsb','fmtDataGsb','htmlBotaoVerVinculo','htmlBlocoVinculoGsb',
  'fmtMoedaGsb','fmtDataOuTexto','partesResumoGsb','htmlLinhaDoTempoGsb','htmlDetalheHistoricoGsb','htmlResumoHistoricoGsb',
  'estadoHistoricoCard','chaveHistoricoVinculos','precisaBuscarHistoricoVinculos','abaParaTela','ehTelaEstreita'];
function contexto(window = {}){
  const ctx = vm.createContext({ window });
  vm.runInContext(['const HIST_VINC_FRESCO_MS = 5 * 60 * 1000; const HIST_VINC_RETENTAR_MS = 20 * 1000;',
    "const MQ_TELA_ESTREITA = '(max-width: 859px)'; const detalhesGsbAbertos = new Set();",
    ...nomes.map(extrair), 'this.detalhesGsbAbertos = detalhesGsbAbertos;'].join('\n'), ctx);
  return ctx;
}
const F = contexto();

const resumo = (extra = {}) => ({
  idSolicitacaoCompra:'123', numeroSolicitacao:'4567', dataSolicitacao:'2026-11-10', grupo:'pedido_aprovado_aberto',
  rotuloEtapa:'Aguardando entrega', numeroCotacao:'55', dataCotacao:'2026-11-12', fornecedorCotacao:'Forn Cot',
  pedidos:[{ numeroPedido:'77', dataPedido:'2026-11-15', fornecedorPedido:'Forn <A>', valorTotal:1200.5, percentualEntrega:50,
    pagamentoPago:false, pagamentoValorAberto:100, notas:[{ numero:'9001', data:'2026-11-20' }, { numero:null, data:null }] }],
  itens:[{ produto:'Cimento', quantidade:'10', unidade:'SC', quantidadePedida:'10', quantidadeEntregue:'5', valorTotal:1200.5 }],
  valorTotal:1200.5, percentualEntrega:50, pagamentoPago:false, pagamentoValorAberto:100,
  linhaDoTempo:[
    { chave:'solicitacao', rotulo:'Solicitação', data:'2026-11-10', feito:true, atual:false },
    { chave:'aprovacao', rotulo:'Aprovação', data:null, feito:true, atual:false },
    { chave:'cotacao', rotulo:'Cotação', data:'2026-11-12', feito:true, atual:false },
    { chave:'pedido', rotulo:'Pedido', data:'2026-11-15', feito:true, atual:false },
    { chave:'entrega', rotulo:'Entrega', data:null, feito:false, atual:true },
    { chave:'pagamento', rotulo:'Pagamento', data:null, feito:false, atual:false },
  ],
  ...extra,
});
const vinc = (extra = {}) => ({ id:10, status:'lançada', numero_solicitacao_gsb:'4567', id_solicitacao_compra_gsb:'123', ...extra });

test('ehTelaEstreita usa matchMedia(max-width: 859px); sem matchMedia → desktop', () => {
  const pedidas = [];
  const cel = contexto({ matchMedia: (q) => { pedidas.push(q); return { matches: true }; } });
  assert.equal(cel.ehTelaEstreita(), true);
  assert.deepEqual(pedidas, ['(max-width: 859px)']);
  assert.equal(contexto({ matchMedia: () => ({ matches: false }) }).ehTelaEstreita(), false);
  assert.equal(F.ehTelaEstreita(), false);
});

test('celular: Histórico vira a aba de solicitações anterior (ou Pendentes); desktop não muda', () => {
  assert.equal(F.abaParaTela('historico', true, 'lancada'), 'lancada');
  assert.equal(F.abaParaTela('historico', true, 'historico'), 'pendente');
  assert.equal(F.abaParaTela('historico', true, 'admin'), 'pendente');
  assert.equal(F.abaParaTela('historico', false, 'pendente'), 'historico');
  assert.equal(F.abaParaTela('cancelada', true, 'pendente'), 'cancelada');
});

test('setTab no celular não chega em carregarHistorico; setEscopo e “Ver no Histórico” também não', () => {
  const setTab = extrair('setTab');
  assert.ok(setTab.indexOf('abaParaTela(tab, ehTelaEstreita(), currentTab)') < setTab.indexOf('carregarHistorico()'));
  assert.match(extrair('setEscopo'), /currentTab === 'historico' && !ehTelaEstreita\(\)\) carregarHistorico\(\)/);
  assert.match(extrair('verVinculoNoHistorico'), /^function verVinculoNoHistorico\(btn\)\{\s*if \(ehTelaEstreita\(\)\) return;/);
  // aba escondida por CSS e por JS (hidden/aria-hidden); ao encolher a tela, sai do Histórico
  assert.match(html, /@media \(max-width:859px\)\{ #tabsMain \.tab\[data-tab="historico"\]\{display:none !important;\} \}/);
  const ap = extrair('aplicarTelaEstreita');
  assert.match(ap, /aba\.hidden = estreita/);
  assert.match(ap, /aria-hidden/);
  assert.match(ap, /if \(estreita && currentTab === 'historico'\) setTab\('pendente'\)/);
  assert.match(html, /mqEstreita\.addEventListener\('change', aplicarTelaEstreita\)/);
});

test('estado do card: carregando → ok → não achei/erro', () => {
  const hv = { porApp:{ '10': resumo() }, naoEncontrados:['11'], pendentes:[], erro:false, buscando:false };
  assert.equal(F.estadoHistoricoCard(10, hv).tipo, 'ok');
  assert.equal(F.estadoHistoricoCard('11', hv).tipo, 'erro');
  assert.equal(F.estadoHistoricoCard('12', hv).tipo, 'carregando');
  assert.equal(F.estadoHistoricoCard('12', { ...hv, erro:true }).tipo, 'erro');
  assert.equal(F.estadoHistoricoCard('12', { ...hv, erro:true, buscando:true }).tipo, 'carregando');
});

test('HTML dos estados: carregando discreto, não achei sem esconder o ✅ GSB nº', () => {
  const carregando = F.htmlBlocoVinculoGsb(vinc(), F.estadoVinculoGsb(vinc(), { admin:false, historico:{ tipo:'carregando' } }));
  assert.match(carregando, /✅ GSB nº 4567/);
  assert.match(carregando, /Carregando histórico GSB…/);
  const erro = F.htmlBlocoVinculoGsb(vinc(), F.estadoVinculoGsb(vinc(), { admin:false, historico:{ tipo:'erro' } }));
  assert.match(erro, /✅ GSB nº 4567/);
  assert.match(erro, /Não achei essa solicitação no histórico do GSB\./);
});

test('resumo ok: etapa, cotação, pedido, fornecedor, valor, % entregue, pagamento; tudo escapado', () => {
  const h = F.htmlResumoHistoricoGsb('10', { tipo:'ok', resumo: resumo() });
  assert.match(h, /<strong>Aguardando entrega<\/strong>/);
  assert.match(h, /Cotação nº 55 \(12\/11\/2026\)/);
  assert.match(h, /Pedido nº 77 \(15\/11\/2026\)/);
  assert.match(h, /Forn &lt;A&gt;/);
  assert.doesNotMatch(h, /Forn <A>/);
  assert.match(h, /R\$\s?1\.200,50/);
  assert.match(h, /50% entregue/);
  assert.match(h, /R\$\s?100,00 em aberto/);
  assert.match(F.htmlResumoHistoricoGsb('10', { tipo:'ok', resumo: resumo({ pagamentoPago:true }) }), /Pagamento quitado/);
});

test('resumo sem financeiro (campos ausentes) não mostra valor nem pagamento; vários pedidos listados', () => {
  const r = resumo({ valorTotal:undefined, pagamentoPago:undefined, pagamentoValorAberto:undefined,
    pedidos:[{ numeroPedido:'77', fornecedorPedido:'A', notas:[] }, { numeroPedido:'78', fornecedorPedido:'B', notas:[] }],
    itens:[{ produto:'Cimento', quantidade:'1' }] });
  const h = F.htmlResumoHistoricoGsb('10', { tipo:'ok', resumo:r });
  assert.doesNotMatch(h, /R\$|em aberto|quitado/);
  assert.match(h, /2 pedidos: nº 77, 78/);
  assert.match(h, /<h4>Pedidos<\/h4>/);
});

test('linha do tempo: feitas, atual destacada (aria-current), futuras apagadas', () => {
  const h = F.htmlLinhaDoTempoGsb(resumo().linhaDoTempo);
  assert.equal((h.match(/class="hist-gsb-passo feito"/g) || []).length, 4);
  assert.match(h, /class="hist-gsb-passo atual" aria-current="step"><span>Entrega<\/span>/);
  assert.match(h, /class="hist-gsb-passo futuro"><span>Pagamento<\/span>/);
  assert.equal(F.htmlLinhaDoTempoGsb([]), '');
});

test('expansível: <details> com Ver etapas/Ocultar, datas, NF (nº/data ou “NF registrada”), itens; lembra aberto', () => {
  const h = F.htmlResumoHistoricoGsb('10', { tipo:'ok', resumo: resumo() });
  assert.match(h, /<details class="hist-gsb-det" data-app="10" ontoggle="lembrarDetalheGsb\(this\)">/);
  assert.match(h, /Ver etapas/); assert.match(h, /Ocultar/);
  assert.match(h, /Solicitação: 10\/11\/2026/);
  assert.match(h, /Pedido: 15\/11\/2026/);
  assert.match(h, /NF 9001 \(20\/11\/2026\), NF registrada/);
  assert.match(h, /Cimento — 10 SC · pedida 10 · entregue 5/);
  assert.doesNotMatch(h, /Aprovação: /); // sem data → não inventa
  F.detalhesGsbAbertos.add('10');
  assert.match(F.htmlResumoHistoricoGsb('10', { tipo:'ok', resumo: resumo() }), /data-app="10" open /);
  F.detalhesGsbAbertos.clear();
});

test('“Ver no Histórico”: no desktop continua; no celular some (Desfazer continua para admin)', () => {
  const desk = F.htmlBlocoVinculoGsb(vinc(), F.estadoVinculoGsb(vinc(), { admin:true, estreita:false, historico:{ tipo:'ok', resumo: resumo() } }));
  assert.match(desk, />Ver no Histórico</);
  assert.match(desk, />Desfazer vínculo</);
  assert.match(desk, /hist-gsb-tempo/);
  const cel = F.htmlBlocoVinculoGsb(vinc(), F.estadoVinculoGsb(vinc(), { admin:true, estreita:true, historico:{ tipo:'ok', resumo: resumo() } }));
  assert.doesNotMatch(cel, /Ver no Histórico/);
  assert.match(cel, />Desfazer vínculo</);
  assert.match(cel, /hist-gsb-tempo/);
  const celNaoAdmin = F.htmlBlocoVinculoGsb(vinc(), F.estadoVinculoGsb(vinc(), { admin:false, estreita:true, historico:{ tipo:'carregando' } }));
  assert.doesNotMatch(celNaoAdmin, /vinc-gsb-acoes|<button/);
});

test('vinculado em outra aba também mostra o resumo; escape do nº GSB', () => {
  const s = vinc({ status:'pendente', numero_solicitacao_gsb:'<b>9' });
  const h = F.htmlBlocoVinculoGsb(s, F.estadoVinculoGsb(s, { admin:false, historico:{ tipo:'ok', resumo: resumo() } }));
  assert.match(h, /✅ GSB nº &lt;b&gt;9/);
  assert.match(h, /Aguardando entrega/);
});

test('busca em lote: chave por ids/filial/escopo; não repete fresca; erro/carregando retenta depois', () => {
  const k = F.chaveHistoricoVinculos(['2', '1'], 'HGO', true);
  assert.equal(k, F.chaveHistoricoVinculos(['1', '2'], 'HGO', true));
  assert.notEqual(k, F.chaveHistoricoVinculos(['1', '2'], 'HBA', true));
  const hv = { chave:k, em:1000, erro:false, pendentes:[], buscando:false };
  assert.equal(F.precisaBuscarHistoricoVinculos(hv, k, 1000 + 60 * 1000), false);
  assert.equal(F.precisaBuscarHistoricoVinculos(hv, k, 1000 + 6 * 60 * 1000), true);
  assert.equal(F.precisaBuscarHistoricoVinculos(hv, 'outra', 1001), true);
  assert.equal(F.precisaBuscarHistoricoVinculos({ ...hv, erro:true }, k, 1000 + 25 * 1000), true);
  assert.equal(F.precisaBuscarHistoricoVinculos({ ...hv, pendentes:['1'] }, k, 1000 + 5 * 1000), false);
  assert.equal(F.precisaBuscarHistoricoVinculos({ ...hv, buscando:true }, 'outra', 1001), false);
});

test('carga: render() dispara a busca depois dos cards; rota /gsb/historico-vinculos com bgIniciar', () => {
  const r = extrair('render');
  assert.ok(r.indexOf("solicitacoesEstado !== 'pronto'") < r.indexOf('garantirHistoricoVinculos('));
  const g = extrair('garantirHistoricoVinculos');
  assert.match(g, /\/gsb\/historico-vinculos\?ids=/);
  assert.match(g, /bgIniciar\('histórico GSB'\)/);
  assert.match(g, /bgFim\('histórico GSB'\)/);
  assert.doesNotMatch(extrair('init'), /historico-vinculos|garantirHistoricoVinculos/);
});
