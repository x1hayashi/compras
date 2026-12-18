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
const nomes = ['esc','temVinculoGsb','estadoVinculoGsb','isoDataGsb','fmtDataGsb','somarDiasIso','periodoParaVinculo',
  'idBaseGsb','normalizarNumeroSolicitacao','acharCardVinculoHistorico','htmlBotaoVerVinculo','htmlBlocoVinculoGsb','htmlLinhaVinculoApp',
  'fmtMoedaGsb','fmtDataOuTexto','partesResumoGsb','htmlLinhaDoTempoGsb','htmlDetalheHistoricoGsb','htmlResumoHistoricoGsb'];
const ctx = vm.createContext({});
vm.runInContext(nomes.map(extrair).join('\n'), ctx);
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
  assert.match(h, /✅ GSB nº 999/); assert.match(h, />Ver no Histórico</); assert.match(h, />Desfazer vínculo</);
});

test('não-admin: só vê o vinculado, sem Desfazer; nunca vê candidatas', () => {
  assert.equal(F.estadoVinculoGsb(lancada(), { admin:false, candidatas:[cand()] }).tipo, 'nenhum');
  const e = F.estadoVinculoGsb(lancada({ numero_solicitacao_gsb:'5' }), { admin:false });
  const h = F.htmlBlocoVinculoGsb(lancada(), e);
  assert.match(h, /GSB nº 5/); assert.match(h, />Ver no Histórico</);
  assert.doesNotMatch(h, /Desfazer vínculo|É a mesma solicitação|Não é/);
});

test('fora das Lançadas: sem candidatas; se já vinculado, mostra o bloco vinculado (com o histórico GSB)', () => {
  assert.equal(F.estadoVinculoGsb({ id:1, status:'pendente', numero_solicitacao_gsb:'5' }, { admin:true }).tipo, 'vinculado');
  assert.equal(F.estadoVinculoGsb({ id:1, status:'pendente' }, { admin:true, candidatas:[cand()] }).tipo, 'nenhum');
  assert.equal(F.estadoVinculoGsb({ id:1, status:'cancelada' }, { admin:true, candidatas:[cand()] }).tipo, 'nenhum');
});

test('bloco de candidatas: resumo, itens e três botões', () => {
  const h = F.htmlBlocoVinculoGsb(lancada(), F.estadoVinculoGsb(lancada(), { admin:true, candidatas:[cand()], descarteDisponivel:true }));
  assert.match(h, /🔗 Possível solicitação GSB/);
  assert.match(h, /GSB nº 4567<\/strong> · 12\/11\/2026 · ANA · pontuação 95%/);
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

test('marcarLancada e "Ver no Histórico" usam o nº normalizado', () => {
  assert.match(extrair('marcarLancada'), /numero_solicitacao_gsb: normalizarNumeroSolicitacao\(numero\) \|\| null/);
  assert.match(extrair('verVinculoNoHistorico'), /definirFiltrosHistorico\(\{ numero: normalizarNumeroSolicitacao\(/);
});
