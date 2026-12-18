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
  'estadoHistoricoCard','abaParaTela','ehTelaEstreita',
  'idBaseGsb','normalizarNumeroSolicitacao','origensVinculo','htmlBotoesOrigemVinculo','htmlAlertaVinculoGsb','outrosIdsApp',
  'htmlAvisoDuplicidadeVinculo','htmlAvisoJaVinculada','htmlResumoCandidataGsb','htmlItensCandidataGsb'];
const constante = (nome) => {
  const m = html.match(new RegExp(`const ${nome} = [^;]*;`));
  assert.ok(m, `${nome} não encontrado`);
  return m[0];
};
function contexto(window = {}){
  const ctx = vm.createContext({ window });
  vm.runInContext(['const HIST_VINC_FRESCO_MS = 5 * 60 * 1000; const HIST_VINC_RETENTAR_MS = 20 * 1000;',
    "const MQ_TELA_ESTREITA = '(max-width: 859px)'; const detalhesGsbAbertos = new Set();",
    constante('TEXTO_ALERTA_VINCULO'),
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
  assert.equal(F.estadoHistoricoCard('12', { ...hv, erros:['12'] }).tipo, 'erro');
  assert.equal(F.estadoHistoricoCard('12', { ...hv, erros:['12'], buscando:true }).tipo, 'carregando');
  assert.equal(F.estadoHistoricoCard('13', { ...hv, erros:['12'] }).tipo, 'carregando'); // erro é por id
  assert.equal(F.estadoHistoricoCard('14', { ...hv, porApp:{ '14': { pendente:true } } }).tipo, 'carregando');
});

test('HTML dos estados: carregando discreto, não achei sem esconder o ✅ Solicitação GSB nº', () => {
  const carregando = F.htmlBlocoVinculoGsb(vinc(), F.estadoVinculoGsb(vinc(), { admin:false, historico:{ tipo:'carregando' } }));
  assert.match(carregando, /✅ Solicitação GSB nº 4567/);
  assert.match(carregando, /Carregando histórico GSB…/);
  const erro = F.htmlBlocoVinculoGsb(vinc(), F.estadoVinculoGsb(vinc(), { admin:false, historico:{ tipo:'erro' } }));
  assert.match(erro, /✅ Solicitação GSB nº 4567/);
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
  assert.match(h, /✅ Solicitação GSB nº &lt;b&gt;9/);
  assert.match(h, /Aguardando entrega/);
});


// ── busca em lote: lotes de 100, cache por id, re-tentativa com um único timer ──
const nomesBusca = ['estadoHistoricoCard','novoHistoricoVinculos','invalidarHistoricoVinculos','escopoHistoricoVinculos',
  'dividirEmLotes','idResolvidoHistorico','idsParaBuscarHistorico','idsHistoricoNaoResolvidos','aplicarLoteHistoricoVinculos',
  'agendarRetentativaHistorico','garantirHistoricoVinculos'];
// responder(ids, url) → resposta do proxy (ou lança para simular erro)
function contextoBusca(responder){
  const t = { agora: 1_000_000, chamadas: [], renders: 0, bg: [], timers: new Map(), seq: 0 };
  const ctx = vm.createContext({
    currentUser: { id: 1 }, currentFilialSigla: 'HGO', currentTab: 'lancada', meus: false,
    Date: { now: () => t.agora },
    api: async (url) => {
      t.chamadas.push(url);
      const ids = decodeURIComponent(url.match(/ids=([^&]*)/)[1]).split(',');
      return responder(ids, url);
    },
    render: () => { t.renders++; },
    bgIniciar: (n) => t.bg.push('+' + n), bgFim: (n) => t.bg.push('-' + n),
    setTimeout: (fn, ms) => { const id = ++t.seq; t.timers.set(id, { fn, ms }); return id; },
    clearTimeout: (id) => { t.timers.delete(id); },
  });
  vm.runInContext(['const HIST_VINC_FRESCO_MS = 5 * 60 * 1000; const HIST_VINC_RETENTAR_MS = 20 * 1000; const HIST_VINC_LOTE = 100;',
    'function escopoMeus(){ return meus; }',
    'let historicoVinculos = novoHistoricoVinculos(); let histVincVisiveis = []; let histVincTimer = null;',
    ...nomesBusca.map(n => (html.includes(`async function ${n}(`) ? 'async ' : '') + extrair(n)),
    'this.hv = () => historicoVinculos; this.timer = () => histVincTimer;'].join('\n'), ctx);
  // dispara o timer pendente (como se 20 s tivessem passado)
  t.disparar = async () => {
    const [[id, tm]] = [...t.timers]; t.timers.delete(id);
    assert.equal(tm.ms, 20 * 1000);
    t.agora += tm.ms; tm.fn(); await new Promise(r => setImmediate(r));
  };
  return { ctx, t };
}
const idsDe = (n, ini = 1) => Array.from({ length: n }, (_, i) => String(ini + i));
const okPara = (ids) => ({ resumos: Object.fromEntries(ids.map(id => [id, { idSolicitacaoCompra: 'g' + id }])), naoEncontrados: [], pendentes: [] });

test('lotes: 244 ids → 100/100/44; constante HIST_VINC_LOTE = 100', () => {
  assert.match(html, /const HIST_VINC_LOTE = 100;/);
  const { ctx } = contextoBusca(okPara);
  assert.deepEqual([...ctx.dividirEmLotes(idsDe(244), 100).map(l => l.length)], [100, 100, 44]);
  assert.equal(ctx.dividirEmLotes([], 100).length, 0);
});

test('render() pede só os vinculados exibidos (filtradas), sem corte em 100, depois dos cards', () => {
  const r = extrair('render');
  assert.match(r, /garantirHistoricoVinculos\(filtradas\.filter\(temVinculoGsb\)\.map\(s => String\(s\.id\)\)\)/);
  assert.ok(r.indexOf('const filtradas') < r.indexOf('garantirHistoricoVinculos('));
  assert.ok(r.indexOf("solicitacoesEstado !== 'pronto'") < r.indexOf('garantirHistoricoVinculos('));
  assert.doesNotMatch(r, /slice\(0,\s*100\)/);
  assert.doesNotMatch(r, /garantirHistoricoVinculos\(solicitacoes\./);
});

test('carga: rota /gsb/historico-vinculos com bgIniciar/bgFim; não roda no init', () => {
  const g = extrair('garantirHistoricoVinculos');
  assert.match(g, /\/gsb\/historico-vinculos\?ids=/);
  assert.match(g, /bgIniciar\('histórico GSB'\)/);
  assert.match(g, /bgFim\('histórico GSB'\)/);
  assert.doesNotMatch(extrair('init'), /historico-vinculos|garantirHistoricoVinculos/);
});

test('244 vinculados: 3 pedidos (100/100/44), respostas juntas, um par bgIniciar/bgFim, um render', async () => {
  const { ctx, t } = contextoBusca(okPara);
  await ctx.garantirHistoricoVinculos(idsDe(244));
  assert.deepEqual(t.chamadas.map(u => decodeURIComponent(u.match(/ids=([^&]*)/)[1]).split(',').length), [100, 100, 44]);
  assert.ok(t.chamadas.every(u => /&filial=HGO&meus=0$/.test(u)));
  assert.equal(Object.keys(ctx.hv().porApp).length, 244);
  assert.equal(ctx.estadoHistoricoCard('244', ctx.hv()).tipo, 'ok');
  assert.deepEqual(t.bg, ['+histórico GSB', '-histórico GSB']);
  assert.equal(t.renders, 1);
  assert.equal(t.timers.size, 0); // nada carregando → sem timer
});

test('um lote falha: os outros são aproveitados; só o que falhou retenta após 20 s', async () => {
  let falhar = true;
  const { ctx, t } = contextoBusca((ids) => { if (falhar && ids.includes('150')) throw new Error('502'); return okPara(ids); });
  await ctx.garantirHistoricoVinculos(idsDe(244));
  assert.equal(ctx.estadoHistoricoCard('1', ctx.hv()).tipo, 'ok');
  assert.equal(ctx.estadoHistoricoCard('150', ctx.hv()).tipo, 'erro');
  assert.equal(ctx.estadoHistoricoCard('244', ctx.hv()).tipo, 'ok');
  assert.deepEqual(t.bg, ['+histórico GSB', '-histórico GSB']);
  // antes de 20 s: nada é pedido de novo
  t.agora += 5000; t.chamadas.length = 0;
  await ctx.garantirHistoricoVinculos(idsDe(244));
  assert.equal(t.chamadas.length, 0);
  assert.equal(t.timers.size, 1);
  falhar = false;
  await t.disparar();
  assert.equal(t.chamadas.length, 1);
  assert.deepEqual(decodeURIComponent(t.chamadas[0].match(/ids=([^&]*)/)[1]).split(','), idsDe(100, 101));
  assert.equal(ctx.estadoHistoricoCard('150', ctx.hv()).tipo, 'ok');
});

test('cache por id: trocar aba/filtro não apaga nem repete ids frescos; após 5 min busca de novo', async () => {
  const { ctx, t } = contextoBusca(okPara);
  await ctx.garantirHistoricoVinculos(['1', '2', '3']);
  t.chamadas.length = 0; t.agora += 60 * 1000;
  await ctx.garantirHistoricoVinculos(['2', '4']); // outra aba: só o 4 é novo
  assert.equal(t.chamadas.length, 1);
  assert.match(t.chamadas[0], /ids=4&/);
  assert.equal(ctx.estadoHistoricoCard('1', ctx.hv()).tipo, 'ok'); // resposta anterior continua
  t.chamadas.length = 0;
  await ctx.garantirHistoricoVinculos(['1', '2', '3']);
  assert.equal(t.chamadas.length, 0);
  t.agora += 5 * 60 * 1000;
  await ctx.garantirHistoricoVinculos(['1', '2', '3', '4']);
  assert.equal(t.chamadas.length, 1);
  assert.match(t.chamadas[0], /ids=1%2C2%2C3&/); // o 4 ainda está fresco
});

test('filial ou Minhas/Todas mudou → descarta o cache; invalidar limpa tudo', async () => {
  const { ctx, t } = contextoBusca(okPara);
  await ctx.garantirHistoricoVinculos(['1']);
  ctx.meus = true; t.chamadas.length = 0;
  await ctx.garantirHistoricoVinculos(['1']);
  assert.equal(t.chamadas.length, 1);
  assert.match(t.chamadas[0], /meus=1$/);
  ctx.currentFilialSigla = 'HBA'; t.chamadas.length = 0;
  await ctx.garantirHistoricoVinculos(['1']);
  assert.equal(t.chamadas.length, 1);
  assert.match(t.chamadas[0], /filial=HBA/);
  ctx.invalidarHistoricoVinculos();
  assert.equal(Object.keys(ctx.hv().porApp).length, 0);
  assert.equal(ctx.estadoHistoricoCard('1', ctx.hv()).tipo, 'carregando');
  t.chamadas.length = 0;
  await ctx.garantirHistoricoVinculos(['1']);
  assert.equal(t.chamadas.length, 1);
});

test('naoEncontrados resolve (“Não achei”); pendentes retentam; carregando sem pendentes → lote todo pendente', async () => {
  let resp = () => ({ carregando: true }); // proxy reiniciado: HIST_CACHE ainda frio, sem lista
  const { ctx, t } = contextoBusca((ids) => resp(ids));
  await ctx.garantirHistoricoVinculos(['1', '2']);
  assert.deepEqual([...ctx.hv().pendentes], ['1', '2']);
  assert.equal(ctx.estadoHistoricoCard('1', ctx.hv()).tipo, 'carregando');
  assert.equal(t.renders, 0); // nada mudou na tela → não redesenha
  assert.equal(t.timers.size, 1);
  resp = () => ({ resumos: { '1': { idSolicitacaoCompra: 'g1' } }, naoEncontrados: ['2'], pendentes: [] });
  await t.disparar();
  assert.equal(ctx.estadoHistoricoCard('1', ctx.hv()).tipo, 'ok');
  assert.equal(ctx.estadoHistoricoCard('2', ctx.hv()).tipo, 'erro');
  assert.equal(t.renders, 1);
  // render() chama de novo com os mesmos ids: nada a pedir, timer não volta
  t.chamadas.length = 0;
  await ctx.garantirHistoricoVinculos(['1', '2']);
  assert.equal(t.chamadas.length, 0);
  assert.equal(t.timers.size, 0);
});

test('timer: no máximo um; para quando nada exibido carrega; id sem resposta retenta só a cada 20 s', async () => {
  const { ctx, t } = contextoBusca((ids) => okPara(ids.filter(id => id !== '9'))); // proxy nunca fala do 9
  await ctx.garantirHistoricoVinculos(['1', '9']);
  assert.equal(t.timers.size, 1);
  for (let i = 0; i < 5; i++) await ctx.garantirHistoricoVinculos(['1', '9']); // várias renderizações
  assert.equal(t.timers.size, 1);
  assert.equal(t.chamadas.length, 1); // dentro dos 20 s, nada repetido
  await t.disparar();
  assert.equal(t.chamadas.length, 2);
  assert.match(t.chamadas[1], /ids=9&/);
  assert.equal(t.timers.size, 1);
  // o card 9 saiu da tela (filtro): timer cancelado
  await ctx.garantirHistoricoVinculos(['1']);
  assert.equal(t.timers.size, 0);
  assert.equal(ctx.timer(), null);
});

test('timer no Histórico/Admin não busca (render() retoma ao voltar)', async () => {
  const { ctx, t } = contextoBusca(() => ({ carregando: true }));
  await ctx.garantirHistoricoVinculos(['1']);
  ctx.currentTab = 'historico';
  await t.disparar();
  assert.equal(t.chamadas.length, 1);
  assert.equal(t.timers.size, 0);
});
