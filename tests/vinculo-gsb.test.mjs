// Testa a lógica pura do vínculo Lançadas ↔ GSB extraída do index.html.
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
const nomes = ['esc','temVinculoGsb','estadoVinculoGsb','isoDataGsb','fmtDataGsb','somarDiasIso','periodoParaVinculo',
  'idBaseGsb','normalizarNumeroSolicitacao','passaSolicitacaoExata','acharCardVinculoHistorico','htmlBotaoVerVinculo','htmlBlocoVinculoGsb','htmlLinhaVinculoApp',
  'fmtMoedaGsb','fmtDataOuTexto','partesResumoGsb','htmlLinhaDoTempoGsb','htmlDetalheHistoricoGsb','htmlResumoHistoricoGsb',
  'vinculoPrecisaConferir','origensVinculo','htmlBotoesOrigemVinculo','htmlAlertaVinculoGsb','outrosIdsApp','htmlAvisoDuplicidadeVinculo',
  'htmlAvisoJaVinculada','htmlResumoCandidataGsb','htmlItensCandidataGsb','htmlCandidatasModalVinculo','htmlErroModalVinculo',
  'textoAvisosVinculo','passaFiltrosHistorico','solicitacaoNoSetor','solicitacaoTemNumero','filtrosQueEscondem',
  'novoHistoricoVinculos','estadoHistoricoCard','idResolvidoHistorico','aplicarLoteHistoricoVinculos'];
const ctx = vm.createContext({});
vm.runInContext([constante('TEXTO_ALERTA_VINCULO'), constante('ALERTAS_VINCULO_SUSPEITO'), ...nomes.map(extrair)].join('\n'), ctx);
const F = ctx;

const cand = (extra = {}) => ({ idSolicitacaoCompra:'123', numeroSolicitacao:'4567', dataSolicitacao:'2026-11-12', solicitante:'ANA',
  filialSigla:'HGO', pontuacao:95, diasDiferenca:2, cobertura:1,
  itens:[{ produtoApp:'Cimento CP II', produtoGsb:'CIMENTO CP-II 50KG', quantidade:10, unidade:'SC', similaridade:0.8 }], totalItensGsb:1, ...extra });
const lancada = (extra = {}) => ({ id: 10, status:'lançada', ...extra });

test('estado: sem vínculo + candidatas + admin → candidatas (até 3)', () => {
  const e = F.estadoVinculoGsb(lancada(), { admin:true, candidatas:[cand(), cand(), cand(), cand()], descarteDisponivel:true });
  assert.equal(e.tipo, 'candidatas');
  assert.equal(e.candidatas.length, 3);
  assert.equal(e.podeDescartar, true);
});

test('estado: sem vínculo e sem candidatas → nada novo', () => {
  assert.equal(F.estadoVinculoGsb(lancada(), { admin:true, candidatas:[] }).tipo, 'nenhum');
  assert.equal(F.htmlBlocoVinculoGsb(lancada(), F.estadoVinculoGsb(lancada(), { admin:true })), '');
});

test('estado: vinculado (id ou só número digitado à mão)', () => {
  const e = F.estadoVinculoGsb(lancada({ numero_solicitacao_gsb: 4567, id_solicitacao_compra_gsb: 123 }), { admin:true, candidatas:[cand()] });
  assert.equal(e.tipo, 'vinculado'); assert.equal(e.numero, '4567'); assert.equal(e.podeDesfazer, true);
  const manual = F.estadoVinculoGsb(lancada({ numero_solicitacao_gsb: '999' }), { admin:true });
  assert.equal(manual.tipo, 'vinculado'); assert.equal(manual.idGsb, '');
  const h = F.htmlBlocoVinculoGsb(lancada({ numero_solicitacao_gsb: '999' }), manual);
  assert.match(h, /✅ Solicitação GSB nº 999/); assert.match(h, />Ver no Histórico</); assert.match(h, />Desfazer vínculo</);
});

test('não-admin: só vê o vinculado, sem Desfazer; nunca vê candidatas', () => {
  assert.equal(F.estadoVinculoGsb(lancada(), { admin:false, candidatas:[cand()] }).tipo, 'nenhum');
  const e = F.estadoVinculoGsb(lancada({ numero_solicitacao_gsb:'5' }), { admin:false });
  const h = F.htmlBlocoVinculoGsb(lancada(), e);
  assert.match(h, /GSB nº 5/); assert.match(h, />Ver no Histórico</);
  assert.doesNotMatch(h, /Desfazer vínculo|É a mesma solicitação|Não é/);
});

test('Pendentes também têm candidatas; Canceladas não; já vinculado mostra o bloco vinculado em qualquer aba', () => {
  assert.equal(F.estadoVinculoGsb({ id:1, status:'pendente', numero_solicitacao_gsb:'5' }, { admin:true }).tipo, 'vinculado');
  const p = F.estadoVinculoGsb({ id:1, status:'pendente' }, { admin:true, candidatas:[cand()] });
  assert.equal(p.tipo, 'candidatas'); assert.equal(p.status, 'pendente');
  assert.equal(F.estadoVinculoGsb({ id:1, status:'cancelada' }, { admin:true, candidatas:[cand()] }).tipo, 'nenhum');
});

test('bloco de candidatas: resumo, itens e três botões', () => {
  const h = F.htmlBlocoVinculoGsb(lancada(), F.estadoVinculoGsb(lancada(), { admin:true, candidatas:[cand()], descarteDisponivel:true }));
  assert.match(h, /🔗 Possível solicitação GSB/);
  assert.match(h, /Solicitação GSB nº 4567<\/strong> · 12\/11\/2026 · ANA · pontuação 95%/);
  assert.match(h, /Cimento CP II ↔ CIMENTO CP-II 50KG — 10 SC/);
  assert.match(h, />É a mesma solicitação</); assert.match(h, />Não é</); assert.match(h, />Ver no Histórico</);
  assert.doesNotMatch(h, /ficará disponível em breve/);
});

test('descarteDisponivel:false esconde “Não é” e mostra a nota', () => {
  const h = F.htmlBlocoVinculoGsb(lancada(), F.estadoVinculoGsb(lancada(), { admin:true, candidatas:[cand()], descarteDisponivel:false }));
  assert.doesNotMatch(h, />Não é</);
  assert.match(h, /Descartar candidatas ficará disponível em breve/);
  assert.match(h, />É a mesma solicitação</);
});

test('escape de HTML em tudo que vem do GSB', () => {
  const mal = cand({ solicitante:'<img src=x onerror=alert(1)>', numeroSolicitacao:'1"><b>', itens:[{ produtoApp:'<i>a</i>', produtoGsb:'<script>x</script>', quantidade:'1', unidade:'"u"' }] });
  const h = F.htmlBlocoVinculoGsb(lancada(), F.estadoVinculoGsb(lancada(), { admin:true, candidatas:[mal] }));
  assert.doesNotMatch(h, /<img|<script|<i>|"><b>/);
  assert.match(h, /&lt;script&gt;/);
  const l = F.htmlLinhaVinculoApp({ vinculoApp:{ numeroApp:'<b>7</b>', solicitanteApp:'<x>' } });
  assert.doesNotMatch(l, /<b>|<x>/);
});

test('linha “Pedido do app nº” no Histórico', () => {
  assert.equal(F.htmlLinhaVinculoApp({}), '');
  assert.match(F.htmlLinhaVinculoApp({ vinculoApp:{ idApp:'55', numeroApp:55, solicitanteApp:'João' } }), /📱 Pedido do app nº 55 · João/);
  assert.match(F.htmlLinhaVinculoApp({ vinculoApp:{ numeroApp:55 } }), /📱 Pedido do app nº 55</);
});

test('datas: ISO/BR e período que cobre a data', () => {
  assert.equal(F.isoDataGsb('10/11/2026'), '2026-11-10');
  assert.equal(F.isoDataGsb('2026-11-10T00:00:00'), '2026-11-10');
  assert.equal(F.fmtDataGsb('2026-11-10'), '10/11/2026');
  assert.equal(F.isoDataGsb(''), '');
  assert.deepEqual({ ...F.periodoParaVinculo('2026-11-10', '2026-09-01', '2026-12-05', '2026-12-05') }, { inicio:'2026-09-01', fim:'2026-12-05' });
  assert.deepEqual({ ...F.periodoParaVinculo('2026-01-10', '2026-09-01', '2026-12-05', '2026-12-05') }, { inicio:'2026-01-03', fim:'2026-12-05' });
  assert.deepEqual({ ...F.periodoParaVinculo('', '2026-09-01', '2026-10-01', '2026-12-05') }, { inicio:'2026-09-06', fim:'2026-12-05' });
});

test('acharCardVinculoHistorico: id base, nº+filial, prefere etapa atual senão a mais adiantada', () => {
  const G = ['aberto','em_cotacao','pedido_aberto'];
  const dados = [
    { idSolicitacaoCompra:'123-p1', numeroSolicitacao:'4567', filialSigla:'HGO', grupo:'pedido_aberto' },
    { idSolicitacaoCompra:'123', numeroSolicitacao:'4567', filialSigla:'HGO', grupo:'em_cotacao' },
    { idSolicitacaoCompra:'pedido-9', numeroSolicitacao:'4567', filialSigla:'HGO', grupo:'pedido_aberto' },
    { idSolicitacaoCompra:'800', numeroSolicitacao:'999', filialSigla:'HBA', grupo:'aberto' },
  ];
  assert.equal(F.acharCardVinculoHistorico(dados, { idSolicitacaoCompra:'123' }, 'aberto', G).idSolicitacaoCompra, '123-p1');
  assert.equal(F.acharCardVinculoHistorico(dados, { idSolicitacaoCompra:'123' }, 'em_cotacao', G).idSolicitacaoCompra, '123');
  assert.equal(F.acharCardVinculoHistorico(dados, { numeroSolicitacao:'999', filialSigla:'HGO' }, 'aberto', G), null);
  assert.equal(F.acharCardVinculoHistorico(dados, { numeroSolicitacao:'999', filialSigla:'HBA' }, 'aberto', G).idSolicitacaoCompra, '800');
  assert.equal(F.acharCardVinculoHistorico(dados, { idSolicitacaoCompra:'77' }, 'aberto', G), null);
});

test('index.html: render() mostra o bloco e o Histórico mostra a linha (card e detalhe)', () => {
  assert.match(html, /\$\{htmlVinculoGsbDoCard\(s\)\}/);
  assert.match(html, /garantirCandidatasVinculo\(\)/);
  assert.equal((html.match(/(?<!function )htmlLinhaVinculoApp\(s\)/g) || []).length, 2);
  assert.doesNotMatch(html, /localStorage[^\n]*vincul/i);
});

test('normalizarNumeroSolicitacao: zeros à esquerda só em nº puro', () => {
  const n = F.normalizarNumeroSolicitacao;
  assert.equal(n('049489'), '49489'); assert.equal(n(' 049489 '), '49489'); assert.equal(n('49489'), '49489');
  assert.equal(n(49489), '49489'); assert.equal(n('0'), '0'); assert.equal(n('00'), '0');
  assert.equal(n('ABC-049'), 'ABC-049'); assert.equal(n(''), ''); assert.equal(n(null), ''); assert.equal(n(undefined), '');
});

test('acharCardVinculoHistorico: "049489"/HBA acha o card "49489"/HBA; HGO "49481" segue igual', () => {
  const G = ['aberto', 'em_cotacao'];
  const dados = [
    { idSolicitacaoCompra:'46549', numeroSolicitacao:'49489', filialSigla:'HBA', grupo:'aberto' },
    { idSolicitacaoCompra:'46560', numeroSolicitacao:'49489', filialSigla:'HGO', grupo:'aberto' },
    { idSolicitacaoCompra:'46541', numeroSolicitacao:'49481', filialSigla:'HGO', grupo:'aberto' },
  ];
  assert.equal(F.acharCardVinculoHistorico(dados, { idSolicitacaoCompra:'', numeroSolicitacao:'049489', filialSigla:'HBA' }, 'aberto', G).idSolicitacaoCompra, '46549');
  assert.equal(F.acharCardVinculoHistorico(dados, { idSolicitacaoCompra:'', numeroSolicitacao:'49481', filialSigla:'HGO' }, 'aberto', G).idSolicitacaoCompra, '46541');
  assert.equal(F.acharCardVinculoHistorico(dados, { idSolicitacaoCompra:'', numeroSolicitacao:'049481', filialSigla:'HGO' }, 'aberto', G).idSolicitacaoCompra, '46541');
  assert.equal(F.acharCardVinculoHistorico(dados, { idSolicitacaoCompra:'', numeroSolicitacao:'49488', filialSigla:'HBA' }, 'aberto', G), null);
  assert.equal(F.acharCardVinculoHistorico(dados.slice(2), { idSolicitacaoCompra:'', numeroSolicitacao:'49481', filialSigla:'HBA' }, 'aberto', G), null);
});

test('nº manual e "Ver no Histórico" usam o nº normalizado; Ver usa o filtro exato, nunca o "contém"', () => {
  const man = extrair('salvarVinculoManual');
  assert.match(man, /const num = normalizarNumeroSolicitacao\(numero\)/);
  assert.match(man, /numero_solicitacao_gsb: num/);
  const ver = extrair('verVinculoNoHistorico');
  assert.match(ver, /numeroSolicitacao: normalizarNumeroSolicitacao\(d\.num\)/);
  assert.match(ver, /definirFiltroSolicitacaoExata\(\{ numero: alvo\.numeroSolicitacao, idGsb: alvo\.idSolicitacaoCompra, filialSigla: alvo\.filialSigla \}\)/);
  assert.doesNotMatch(ver, /definirFiltrosHistorico\(\{ numero:/);
  assert.doesNotMatch(ver, /getElementById\('filtroNumero'\)|filtroNumeroAtual/);
});


// ── fluxo novo: vínculo estritamente pelo nº da SOLICITAÇÃO GSB ──
const plain = (x) => JSON.parse(JSON.stringify(x));
const pendente = (extra = {}) => ({ id: 10, status:'pendente', ...extra });
const vinc = (extra = {}) => ({ id: 10, status:'lançada', numero_solicitacao_gsb:'4567', id_solicitacao_compra_gsb:'123', ...extra });
const baseF = { filialSigla:'HGO', funcionario:'', produto:'', fornecedor:'', numero:'', setor:'', destino:'', soAlerta:false, solicitacaoExata:null };
const dadosHist = [
  { idSolicitacaoCompra:'123', numeroSolicitacao:'4567', filialSigla:'HGO', grupo:'em_cotacao', itens:[] },
  { idSolicitacaoCompra:'123-p1', numeroSolicitacao:'4567', filialSigla:'HGO', grupo:'pedido_aberto', itens:[] },
  { idSolicitacaoCompra:'pedido-4567', numeroSolicitacao:'4567', numeroPedido:'4567', filialSigla:'HGO', grupo:'pedido_aberto', itens:[] },
  { idSolicitacaoCompra:'cotacao-4567', numeroSolicitacao:'4567', numeroCotacao:'4567', filialSigla:'HGO', grupo:'em_cotacao', itens:[] },
  { idSolicitacaoCompra:'900', numeroSolicitacao:'1111', numeroPedido:'4567', filialSigla:'HGO', grupo:'pedido_aberto', itens:[] },
  { idSolicitacaoCompra:'901', numeroSolicitacao:'2222', numeroCotacao:'45678', filialSigla:'HGO', grupo:'em_cotacao', itens:[] },
  { idSolicitacaoCompra:'902', numeroSolicitacao:'45678', filialSigla:'HGO', grupo:'aberto', itens:[] },
  { idSolicitacaoCompra:'903', numeroSolicitacao:'4567', filialSigla:'HBA', grupo:'aberto', itens:[] },
];
const ids = (f) => dadosHist.filter(s => F.passaFiltrosHistorico(s, f)).map(s => s.idSolicitacaoCompra);

test('filtro exato por idSolicitacaoCompra: só a solicitação (e suas partes -p…), nunca pedido-/cotacao- nem nº de pedido/cotação', () => {
  assert.deepEqual(ids({ ...baseF, solicitacaoExata:{ idGsb:'123', numero:'4567', filialSigla:'HGO' } }), ['123', '123-p1']);
  assert.deepEqual(ids({ ...baseF, solicitacaoExata:{ idGsb:'777', numero:'4567', filialSigla:'HGO' } }), [], 'com id, o nº não é usado');
});

test('filtro exato por nº: igualdade normalizada + filial; nunca "contém", nunca numeroPedido/numeroCotacao', () => {
  assert.deepEqual(ids({ ...baseF, solicitacaoExata:{ idGsb:'', numero:'4567', filialSigla:'HGO' } }), ['123', '123-p1']);
  assert.deepEqual(ids({ ...baseF, solicitacaoExata:{ idGsb:'', numero:'04567', filialSigla:'HGO' } }), ['123', '123-p1']);
  assert.deepEqual(ids({ ...baseF, filialSigla:'HBA', solicitacaoExata:{ idGsb:'', numero:'4567', filialSigla:'HBA' } }), ['903']);
  assert.deepEqual(ids({ ...baseF, solicitacaoExata:{ idGsb:'', numero:'456', filialSigla:'HGO' } }), [], '“456” não casa “4567”/“45678”');
  assert.deepEqual(ids({ ...baseF, solicitacaoExata:{ idGsb:'', numero:'45678', filialSigla:'HGO' } }), ['902'], 'cotação nº 45678 fica de fora');
  // contraste: a busca livre "contém" (#filtroNumero) continua igual e casa pedido/cotação
  assert.ok(ids({ ...baseF, numero:'4567' }).includes('900'));
  assert.ok(ids({ ...baseF, numero:'4567' }).includes('pedido-4567'));
  // sem alvo válido nada passa
  assert.equal(F.passaSolicitacaoExata(dadosHist[0], { idGsb:'', numero:'' }), false);
  assert.equal(F.passaSolicitacaoExata(dadosHist[0], null), false);
});

test('filtrosQueEscondem conhece o filtro exato (o "Ver" da duplicidade desfaz só ele)', () => {
  const f = { ...baseF, solicitacaoExata:{ idGsb:'123', numero:'4567', filialSigla:'HGO' } };
  assert.deepEqual(plain(F.filtrosQueEscondem(dadosHist[4], f)), ['solicitacaoExata']);
  assert.deepEqual(plain(F.filtrosQueEscondem(dadosHist[0], f)), []);
  assert.match(html, /solicitacaoExata:'Solicitação exata'/);
});

test('acharCardVinculoHistorico nunca devolve card só porque numeroPedido/numeroCotacao bate', () => {
  const G = ['aberto','em_cotacao','pedido_aberto'];
  assert.equal(F.acharCardVinculoHistorico(dadosHist.slice(2, 6), { idSolicitacaoCompra:'', numeroSolicitacao:'4567', filialSigla:'HGO' }, 'aberto', G), null);
});

test('estado do filtro exato: chip limpável, digitar/limpar o nº e Voltar limpam/restauram', () => {
  assert.match(html, /id="chipSolicitacaoExata"[^>]*hidden/);
  assert.match(html, /onclick="limparFiltroSolicitacaoExata\(\)"/);
  assert.match(extrair('onFiltroNumeroChange'), /if \(filtroSolicitacaoExata\) definirFiltroSolicitacaoExata\(null\)/);
  assert.match(extrair('capturarFiltrosHistorico'), /solicitacaoExata: filtroSolicitacaoExata/);
  assert.match(extrair('definirFiltrosHistorico'), /definirFiltroSolicitacaoExata\(v\.solicitacaoExata \|\| null\)/);
  assert.match(extrair('filtrosHistoricoAtuais'), /solicitacaoExata: filtroSolicitacaoExata/);
  assert.match(extrair('passaFiltrosHistorico'), /passaSolicitacaoExata\(s, f\.solicitacaoExata\)/);
  assert.match(extrair('voltarParaAbaVinculo'), /definirFiltrosHistorico\(v\.filtros\)/);
});

test('alerta legado "pedido" com origem: faixa ⚠, sugestão clara e botão para usar a solicitação certa', () => {
  const alerta = { tipo:'pedido', severidade:'alta', mensagem:'O nº 4567 é do pedido 4567 do GSB.', solicitacoesOrigem:[{ idSolicitacaoCompra:'321', numeroSolicitacao:'4560' }] };
  const h = F.htmlBlocoVinculoGsb(vinc(), F.estadoVinculoGsb(vinc(), { admin:false, podeMexer:true, alerta }));
  assert.match(h, /class="vinc-gsb vinc-gsb-ok vinc-gsb-alerta"/);
  assert.match(h, /⚠️ Solicitação GSB nº 4567/);
  assert.doesNotMatch(h, /✅/);
  assert.match(h, /class="vinc-gsb-alerta-faixa sev-alta" data-tipo="pedido"/);
  assert.match(h, /⚠ O nº 4567 é do pedido 4567 do GSB\./);
  assert.match(h, /Solicitação de origem sugerida: GSB nº 4560/);
  assert.match(h, /data-gsb="321" data-num="4560"[^>]*onclick="confirmarVinculoGsb\(this\)">Usar solicitação GSB nº 4560</);
  assert.match(h, /onclick="corrigirVinculoGsb\(this\)">Corrigir vínculo</);
  assert.match(h, /data-conferir="1"[^>]*>Ver no Histórico</);
  // sem permissão: vê a sugestão, mas sem botões de gravar
  const ver = F.htmlBlocoVinculoGsb(vinc(), F.estadoVinculoGsb(vinc(), { admin:false, alerta }));
  assert.match(ver, /Solicitação de origem sugerida: GSB nº 4560/);
  assert.doesNotMatch(ver, /Usar solicitação|Corrigir vínculo|Desfazer vínculo/);
  // origem só com números (sem id)
  assert.match(F.htmlAlertaVinculoGsb('10', { tipo:'pedido', solicitacoesOrigem:['4560', 4561] }, true), /GSB nº 4560, GSB nº 4561/);
});

test('alertas legados sem origem: pedido, ambiguo, nao_encontrado, texto_invalido, data_invalida (texto padrão, escapado)', () => {
  const faixa = (alerta) => F.htmlBlocoVinculoGsb(vinc(), F.estadoVinculoGsb(vinc(), { admin:true, alerta }));
  const p = faixa({ tipo:'pedido' });
  assert.match(p, /⚠ O nº gravado é de um PEDIDO do GSB, não de uma solicitação\./);
  assert.doesNotMatch(p, /origem sugerida|Usar solicitação/);
  assert.match(faixa({ tipo:'ambiguo' }), /casa com mais de uma solicitação do GSB/);
  assert.match(faixa({ tipo:'nao_encontrado' }), /data-tipo="nao_encontrado"[^]*Não achei essa solicitação no GSB\./);
  assert.match(faixa({ tipo:'texto_invalido' }), /não é um nº de solicitação válido/);
  assert.match(faixa({ tipo:'data_invalida' }), /data da solicitação GSB não combina/);
  assert.match(faixa({ tipo:'excluida' }), /foi excluída no GSB/);
  const mal = faixa({ tipo:'<x>', severidade:'"><b>', mensagem:'<img src=x>' });
  assert.doesNotMatch(mal, /<img|"><b>|<x>/);
  // sem alerta: nada de faixa
  assert.doesNotMatch(faixa(null), /vinc-gsb-alerta/);
});

test('vinculoPrecisaConferir: suspeitos abrem as candidatas em vez do Histórico; nao_encontrado navega', () => {
  ['pedido','ambiguo','texto_invalido','data_invalida','excluida'].forEach(tipo =>
    assert.equal(F.vinculoPrecisaConferir({ tipo }, '123', '4567'), true, tipo));
  assert.equal(F.vinculoPrecisaConferir({ tipo:'nao_encontrado' }, '123', '4567'), false);
  assert.equal(F.vinculoPrecisaConferir(null, '123', '4567'), false);
  assert.equal(F.vinculoPrecisaConferir(null, '', '4567'), false);
  assert.equal(F.vinculoPrecisaConferir(null, '', 'PED 4567'), true, 'sem id e nº não numérico');
  assert.equal(F.vinculoPrecisaConferir(null, '', ''), true);
  const ver = extrair('verVinculoNoHistorico');
  assert.ok(ver.indexOf('vinculoPrecisaConferir(') < ver.indexOf("setTab('historico')"));
  assert.match(ver, /abrirModalVinculoGsb\(d\.app, s && podeMexerLancada\(currentUser, s\) \? 'corrigir' : 'ver', alerta\)/);
});

test('duplicidades: "Também vinculada à solicitação do app nº …" no card vinculado', () => {
  const h = F.htmlBlocoVinculoGsb(vinc(), F.estadoVinculoGsb(vinc(), { admin:false, duplicidade:{ ids:['10', 11, '12'], mensagem:'x' } }));
  assert.match(h, /⚠ Também vinculada à solicitação do app nº 11, 12/);
  assert.match(F.htmlAvisoDuplicidadeVinculo('10', { ids:['10'], mensagem:'Mesmo nº GSB em <2>' }), /⚠ Mesmo nº GSB em &lt;2&gt;/);
  assert.equal(F.htmlAvisoDuplicidadeVinculo('10', null), '');
});

test('candidatas: jaVinculadaAosApps vira aviso (ignora o próprio id); selo do solicitante que bate', () => {
  const st = F.estadoVinculoGsb(pendente(), { admin:true, candidatas:[cand({ jaVinculadaAosApps:['10', 33], solicitanteBate:true })] });
  const h = F.htmlBlocoVinculoGsb(pendente(), st);
  assert.match(h, /⚠ Já vinculada à solicitação do app nº 33/);
  assert.match(h, /ANA <span class="vinc-gsb-selo"[^>]*>✓ mesmo solicitante<\/span>/);
  const so = F.htmlBlocoVinculoGsb(pendente(), F.estadoVinculoGsb(pendente(), { admin:true, candidatas:[cand({ jaVinculadaAosApps:['10'], solicitanteBate:false })] }));
  assert.doesNotMatch(so, /Já vinculada|mesmo solicitante/);
});

test('1 clique: pendente → "Confirmar e marcar lançada"; lançada → "É a mesma solicitação" (admin e pode_marcar_lancada)', () => {
  for (const ctxPerm of [{ admin:true }, { admin:false, podeMexer:true }]){
    const hp = F.htmlBlocoVinculoGsb(pendente(), F.estadoVinculoGsb(pendente(), { ...ctxPerm, candidatas:[cand()] }));
    assert.match(hp, /🔗 Possível solicitação GSB/);
    assert.match(hp, /data-status="pendente" onclick="confirmarVinculoGsb\(this\)">Confirmar e marcar lançada</);
    assert.doesNotMatch(hp, /É a mesma solicitação/);
    const hl = F.htmlBlocoVinculoGsb(lancada(), F.estadoVinculoGsb(lancada(), { ...ctxPerm, candidatas:[cand()] }));
    assert.match(hl, /data-status="lançada" onclick="confirmarVinculoGsb\(this\)">É a mesma solicitação</);
    assert.match(hl, />Ver no Histórico</);
  }
  // "Não é" e a nota de descarte só para admin
  const op = F.htmlBlocoVinculoGsb(lancada(), F.estadoVinculoGsb(lancada(), { admin:false, podeMexer:true, candidatas:[cand()], descarteDisponivel:false }));
  assert.doesNotMatch(op, />Não é<|ficará disponível/);
  // sem permissão (mesmo admin=false e podeMexer=false): nada
  assert.equal(F.estadoVinculoGsb(pendente(), { admin:false, podeMexer:false, candidatas:[cand()] }).tipo, 'nenhum');
  // admin de outra forma bloqueado por podeMexer:false explícito também não vê
  assert.equal(F.estadoVinculoGsb(pendente(), { admin:true, podeMexer:false, candidatas:[cand()] }).tipo, 'nenhum');
  // celular: sem "Ver no Histórico" nas candidatas
  assert.doesNotMatch(F.htmlBlocoVinculoGsb(lancada(), F.estadoVinculoGsb(lancada(), { admin:true, estreita:true, candidatas:[cand()] })), /Ver no Histórico/);
});

test('vinculado: Corrigir/Desfazer para quem pode mexer; "· vínculo automático" discreto', () => {
  const op = F.htmlBlocoVinculoGsb(vinc(), F.estadoVinculoGsb(vinc(), { admin:false, podeMexer:true }));
  assert.match(op, />Corrigir vínculo</); assert.match(op, />Desfazer vínculo</);
  const auto = vinc({ comprador_nome:'Automático (GSB)' });
  assert.match(F.htmlBlocoVinculoGsb(auto, F.estadoVinculoGsb(auto, { admin:false })), /✅ Solicitação GSB nº 4567 <span class="vinc-gsb-auto">· vínculo automático<\/span>/);
  assert.doesNotMatch(F.htmlBlocoVinculoGsb(vinc(), F.estadoVinculoGsb(vinc(), { admin:false })), /vínculo automático|Corrigir vínculo/);
});

test('garantirCandidatasVinculo: admin ou pode_marcar_lancada, abas Pendentes e Lançadas', () => {
  const g = extrair('garantirCandidatasVinculo');
  assert.match(g, /currentUser\.admin \|\| currentUser\.pode_marcar_lancada/);
  assert.match(g, /currentTab === 'lancada' \|\| currentTab === 'pendente'/);
  assert.match(extrair('render'), /if \(currentTab === 'lancada' \|\| currentTab === 'pendente'\) garantirCandidatasVinculo\(\)/);
  assert.match(extrair('htmlVinculoGsbDoCard'), /podeMexer: podeMexerLancada\(currentUser, s\)/);
});

test('modal "Marcar como lançada": sem prompt(), candidatas por idApp, sem vínculo ainda e nº manual rotulado', () => {
  const m = extrair('marcarLancada');
  assert.doesNotMatch(m, /prompt\(/);
  assert.match(m, /abrirModalVinculoGsb\(id, 'marcar'\)/);
  assert.match(html, /<div class="overlay" id="overlayVinculoGsb" onclick="closeOverlayBg\(event,'overlayVinculoGsb'\)">/);
  assert.match(html, /<details id="vincModalManual"[^>]*>\s*<summary>Ou informar nº da solicitação manualmente<\/summary>\s*<label for="vincModalNumero">Nº da solicitação no GSB \(não o nº do pedido\)<\/label>/);
  assert.match(html, /onclick="marcarLancadaSemVinculo\(\)">Marcar como lançada sem vínculo ainda</);
  assert.match(html, /id="vincModalErro" class="vinc-modal-erro" role="alert"/);
  assert.match(extrair('buscarCandidatasModalVinculo'), /\/gsb\/vinculo-candidatas\?idApp=' \+ encodeURIComponent\(m\.id\)/);
  assert.match(extrair('escolherCandidataModal'), /status:'lançada', id_comprador: currentUser\.id,\s*id_solicitacao_compra_gsb: idGsb, numero_solicitacao_gsb: num/);
  assert.match(extrair('marcarLancadaSemVinculo'), /\{ status:'lançada', id_comprador: currentUser\.id \}/);
  assert.match(extrair('salvarVinculoManual'), /\{ numero_solicitacao_gsb: num \}/); // corrigir uma já lançada
  assert.doesNotMatch(html, /prompt\('Número da solicitação no GSB/);
});

test('modal: estados e candidatas com 1 clique (marcar / corrigir / só ver)', () => {
  const F2 = F.htmlCandidatasModalVinculo;
  assert.match(F2('10', 'marcar', { buscando:true }), /Buscando solicitações parecidas no GSB…/);
  assert.match(F2('10', 'marcar', { carregando:true, candidatas:[] }), /Histórico do GSB carregando…/);
  assert.match(F2('10', 'marcar', { candidatas:[] }), /Nenhuma solicitação parecida no GSB\. Se ela foi lançada hoje/);
  assert.match(F2('10', 'marcar', { erro:'falhou' }), /Tentar de novo/);
  const r = { ok:true, idApp:'10', candidatas:[cand({ jaVinculadaAosApps:['44'] })] };
  const mk = F2('10', 'marcar', r);
  assert.match(mk, /Solicitação GSB nº 4567<\/strong>/);
  assert.match(mk, /data-gsb="123" data-num="4567" onclick="escolherCandidataModal\(this\)">Vincular e marcar lançada</);
  assert.match(mk, /⚠ Já vinculada à solicitação do app nº 44/);
  assert.match(mk, />Ver no Histórico</);
  assert.match(F2('10', 'corrigir', r), />Usar esta solicitação</);
  const so = F2('10', 'ver', r);
  assert.doesNotMatch(so, /escolherCandidataModal/);
  assert.match(so, />Ver no Histórico</);
  assert.doesNotMatch(F2('10', 'ver', r, true), /Ver no Histórico/);
  assert.match(F2('10', 'marcar', { candidatas:[cand({ itens:[], itensGsbResumo:'CIMENTO <50KG>' })] }), /Itens no GSB: CIMENTO &lt;50KG&gt;/);
});

test('modal: erros da API legíveis (409 pedido com origem, ambíguo, 400 texto/data)', () => {
  const e409 = { message:'É pedido', codigo:'NUMERO_EH_PEDIDO', dados:{ codigo:'NUMERO_EH_PEDIDO', numeroPedido:'8888', solicitacoesOrigem:[{ idSolicitacaoCompra:'321', numeroSolicitacao:'4560' }] } };
  const h = F.htmlErroModalVinculo('10', e409, 'marcar');
  assert.match(h, /O nº 8888 é de um PEDIDO do GSB, não de uma solicitação/);
  assert.match(h, /Solicitação de origem sugerida: GSB nº 4560/);
  assert.match(h, /data-gsb="321" data-num="4560"[^>]*onclick="escolherCandidataModal\(this\)">Usar solicitação GSB nº 4560</);
  assert.doesNotMatch(F.htmlErroModalVinculo('10', e409, 'ver'), /escolherCandidataModal/);
  assert.match(F.htmlErroModalVinculo('10', { message:'x', codigo:'VINCULO_AMBIGUO', dados:{ solicitacoesOrigem:['1', '2'] } }, 'marcar'), /mais de uma solicitação[^]*GSB nº 1, GSB nº 2/);
  assert.match(F.htmlErroModalVinculo('10', { message:'Texto <inválido>', codigo:'texto_invalido' }, 'marcar'), /Texto &lt;inválido&gt; Digite só o nº da solicitação/);
  assert.match(F.htmlErroModalVinculo('10', { message:'Data fora', codigo:'data_invalida' }, 'marcar'), /Data fora Confira se é a solicitação certa/);
  assert.match(F.htmlErroModalVinculo('10', { message:'Sem permissão' }, 'marcar'), /⚠ Sem permissão/);
  assert.match(html, /err\.dados = data;/);
});

test('avisos de sucesso: aviso (gsb-dw) e avisoDuplicidade entram no toast', () => {
  assert.deepEqual(plain(F.textoAvisosVinculo('Ok', { ok:true })), { texto:'Ok', temAviso:false });
  assert.deepEqual(plain(F.textoAvisosVinculo('Ok', { aviso:'Ainda não consta no GSB', avisoDuplicidade:{ ids:[1, 2], mensagem:'Também no app nº 2' } })),
    { texto:'Ok — Ainda não consta no GSB — Também no app nº 2', temAviso:true });
  assert.match(extrair('confirmarVinculoGsb'), /toastVinculoGsb\(/);
  assert.match(extrair('salvarModalVinculo'), /toastVinculoGsb\(base, r\)/);
});

test('historico-vinculos: guarda alertas e duplicidades por id; somem quando a resposta não traz', () => {
  const hv = F.novoHistoricoVinculos('HGO|0');
  const mudou = F.aplicarLoteHistoricoVinculos(hv, ['1', '2'], { resumos:{ '1': { numeroSolicitacao:'5' } }, naoEncontrados:['2'],
    alertas:{ '2': { tipo:'nao_encontrado', mensagem:'x' } }, duplicidades:{ '1': { ids:['1', '9'], mensagem:'y' } } }, 1000);
  assert.equal(mudou, true);
  assert.equal(hv.alertas['2'].tipo, 'nao_encontrado');
  assert.deepEqual(plain(hv.duplicidades['1'].ids), ['1', '9']);
  assert.equal(F.aplicarLoteHistoricoVinculos(hv, ['1', '2'], { resumos:{ '1': { numeroSolicitacao:'5' } }, naoEncontrados:['2'],
    alertas:{ '2': { tipo:'nao_encontrado', mensagem:'x' } }, duplicidades:{ '1': { ids:['1', '9'], mensagem:'y' } } }, 2000), false, 'igual → sem redesenho');
  F.aplicarLoteHistoricoVinculos(hv, ['1', '2'], { resumos:{ '1': { numeroSolicitacao:'5' } }, naoEncontrados:['2'] }, 3000);
  assert.equal(hv.alertas['2'], undefined); assert.equal(hv.duplicidades['1'], undefined);
  assert.match(extrair('htmlVinculoGsbDoCard'), /historicoVinculos\.alertas/);
  assert.match(extrair('htmlVinculoGsbDoCard'), /historicoVinculos\.duplicidades/);
});
