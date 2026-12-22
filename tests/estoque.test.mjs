// Testa as funções puras do painel de estoque (estoque.html, arquivo único).
// Rodar: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../estoque.html', import.meta.url), 'utf8');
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
const nomes = ['esc','num','normalizar','textoBusca','parseIsoLocal','diasDesde','maxIso','ehParado','diasParadoEfetivo',
  'passaFiltrosLinha','passaFiltrosEstado','comoLinhaLocal','agregarPorProduto','aplicarFiltros','calcularKpis',
  'valorPorGrupo','limitarGrupos','tipoCampo','valorOrdenacao','ordenarLinhas','fmtNum','fmtMoeda','fmtPct','fmtData',
  'fmtDataHora','classeCobertura','csvTexto','csvNum','gerarCsv','gerarCsvExtrato','rotuloOrigem','detectarLacunas',
  'ordenarMovsAsc','serieSaldo','caminhoDegraus','inicioPeriodo','estadoPadrao','estadoDeHash','hashDeEstado',
  'rotuloLocal','rotuloFilialLocal','ehInsumo','aplicarConsumo','sufixoBaseConsumo','nomeBaseConsumo','celula',
  'chaveFilialProduto','aplicarConsumoPorFilial','precisaConsumoFilial','garantirConsumoFilial','fonteConsumoDosItens',
  'textoLegendaConsumo','textoBaseConsumo','somarLinhas','agregarPorFilial','tituloCobertura','subCabecalhoConsumo',
  'posicaoCobertura','estadoCobertura','ehCritico','contarCriticos','htmlCobertura','htmlRotuloLocal','resumoFiltros',
  'mensagemVazio','mensagemErroCarga',
  // grupos de produtos equivalentes
  'cabecalhoCsv','linhaCsv','gerarCsvGrupos','indexarGrupos','unidadesDoGrupo','grupoEhInsumo','grupoMisturaInsumo',
  'somarGrupo','agruparLinhas','marcarGrupoEquiv','filtrarItensComGrupos','linhaParaEstado','aplicarFiltrosComGrupos',
  'agruparDeHash','hashComGrupos','validarNomeGrupo','validarSelecaoGrupo','estadoRecursoGrupos','mensagemErroGrupos',
  'produtosDoEstoque','buscarProdutosParaGrupo','iconeGrupo','htmlSeloGrupo','textoUnidadesDiferentes','htmlSubGrupo',
  'celulaGrupo','htmlNomeGrupo','normalizarUnidade','familiaUnidade','unidadesCompativeis','rotuloUnidadeGrupo',
  // selo 1:1 (kg + L)
  'somaUmPraUm','htmlSelo11','textoNota11'];
function extrairConst(nome){
  const ini = html.indexOf(`const ${nome} =`);
  assert.ok(ini >= 0, `const ${nome} não encontrada`);
  return html.slice(ini, html.indexOf(';\n', ini) + 1);
}
const ctx = vm.createContext({});
vm.runInContext([extrairConst('GRUPOS_INSUMO'), extrairConst('EQUIVALENCIA_UNIDADES'), ...nomes.map(extrair)].join('\n')
  + '\nthis.GRUPOS_INSUMO = GRUPOS_INSUMO; this.EQUIVALENCIA_UNIDADES = EQUIVALENCIA_UNIDADES; var S = { ver: "local" };', ctx);
const F = ctx;
const plain = (o) => JSON.parse(JSON.stringify(o));

const REF = new Date(2026, 11, 4, 12, 0, 0).getTime(); // 04/12/2026 12:00 local
function it(o){
  return { filial: 1, filialSigla: 'HGO', idLocal: 10, local: 'ALMOX CENTRAL', idProduto: 1, produto: 'ÓLEO 15W40',
    unidade: 'LT', idGrupo: 17, grupo: 'LUBRIFICANTES', saldo: 10, custoMedio: 20, valor: 200,
    ultMov: '2026-11-01T10:00:00', ultEntrada: '2026-10-01T08:00:00', ultSaida: '2026-11-01T10:00:00',
    consumo: 0, diasConsumo: 365, ...o };
}
const ITENS = [
  it({}),                                                                                           // HGO ALMOX, óleo
  it({ idLocal: 11, local: 'OFICINA', saldo: 5, valor: 110, custoMedio: 22, ultMov: '2026-01-10T09:00:00', ultSaida: null, ultEntrada: '2026-01-10T09:00:00', consumo: 73 }), // mesmo produto, outro local
  it({ filial: 2, filialSigla: 'HBA', idLocal: 20, local: 'ALMOX BA', idProduto: 2, produto: 'Filtro de ar', idGrupo: 5, grupo: 'PEÇAS', saldo: 3, valor: 900, custoMedio: 300, ultMov: '2025-01-01T00:00:00', ultEntrada: '2025-01-01T00:00:00', ultSaida: null }),
  it({ idProduto: 3, produto: 'Graxa azul', saldo: 0, valor: 0, custoMedio: 0, ultMov: '2026-12-01T00:00:00' }),
  it({ idProduto: 4, produto: 'Luva nitrílica', idGrupo: 6, grupo: 'EPI', saldo: 100, valor: 500, custoMedio: 5, ultMov: null, ultEntrada: null, ultSaida: null }),
];
const filtro = (o = {}) => ({ ...F.estadoPadrao().f, ...o });

test('normalizar: sem acento, sem caixa, espaços colapsados', () => {
  assert.equal(F.normalizar('  ÓLEO   Hidráulico '), 'oleo hidraulico');
  assert.equal(F.normalizar('Ração/Farelo'), 'racao/farelo');
  assert.equal(F.normalizar(null), '');
  assert.equal(F.textoBusca(it({})), 'oleo 15w40 lubrificantes 1');
});

test('filtros por linha: filial, local, grupo e busca (nome, grupo, código, vários termos)', () => {
  const nomesDe = (f) => ITENS.filter((x) => F.passaFiltrosLinha(x, f)).map((x) => `${x.idProduto}@${x.idLocal}`);
  assert.deepEqual(nomesDe(filtro({ filial: 'HBA' })), ['2@20']);
  assert.deepEqual(nomesDe(filtro({ local: '11' })), ['1@11']);
  assert.deepEqual(nomesDe(filtro({ grupo: '6' })), ['4@10']);
  assert.deepEqual(nomesDe(filtro({ q: 'oleo' })), ['1@10', '1@11']);
  assert.deepEqual(nomesDe(filtro({ q: 'PEÇAS' })), ['2@20']);          // grupo, com acento
  assert.deepEqual(nomesDe(filtro({ q: 'luva nitri' })), ['4@10']);     // todos os termos
  assert.deepEqual(nomesDe(filtro({ q: '4' })).includes('4@10'), true); // código
  assert.deepEqual(nomesDe(filtro({ filial: 'HGO', grupo: '17', q: 'graxa' })), ['3@10']);
});

test('filtros combinados com só com saldo e parados (produto + local)', () => {
  const ids = (f, ver = 'local') => F.aplicarFiltros(ITENS, f, ver, REF).map((x) => `${x.idProduto}@${x.idLocal}`);
  assert.deepEqual(ids(filtro()), ['1@10', '1@11', '2@20', '4@10']);          // só com saldo (padrão)
  assert.deepEqual(ids(filtro({ saldo: false })).length, 5);
  assert.deepEqual(ids(filtro({ parados: 180 })), ['1@11', '2@20', '4@10']);   // ultMov null conta como parado
  assert.deepEqual(ids(filtro({ parados: 365 })), ['2@20', '4@10']);
  assert.deepEqual(ids(filtro({ filial: 'HGO', local: '11', grupo: '17', q: 'óleo', parados: 90 })), ['1@11']);
  assert.deepEqual(ids(filtro({ filial: 'HGO', local: '11', grupo: '17', q: 'óleo', parados: 400 })), []);
});

test('agregação por produto: soma saldo/valor, custo médio, datas máximas, consumo e cobertura', () => {
  const ag = F.agregarPorProduto(ITENS.filter((x) => x.idProduto === 1));
  assert.equal(ag.length, 1);
  const a = ag[0];
  assert.equal(a.saldo, 15);
  assert.equal(a.valor, 310);
  assert.ok(Math.abs(a.custoMedio - 310 / 15) < 1e-9);
  assert.equal(a.ultMov, '2026-11-01T10:00:00');
  assert.equal(a.ultEntrada, '2026-10-01T08:00:00');
  assert.equal(a.ultSaida, '2026-11-01T10:00:00');
  assert.equal(a.consumo, 73);
  assert.ok(Math.abs(a.consumoMensal - 6) < 1e-9);         // 73 / (365/30)
  assert.equal(a.baseConsumo, 'mes');                      // lubrificante (grupo 17) não é insumo
  assert.ok(Math.abs(a.consumoMedio - 6) < 1e-9);
  assert.ok(Math.abs(a.coberturaDias - 75) < 1e-9);        // 15 / (73/365)
  assert.equal(a.nLocais, 2);
  assert.equal(a.locais[0].idLocal, 10);                   // local de maior valor primeiro
  assert.equal(a.local, '2 locais');
  // saldo 0 → custo médio null; sem consumo → cobertura null
  const z = F.agregarPorProduto([ITENS[3]])[0];
  assert.equal(z.custoMedio, null);
  assert.equal(z.coberturaDias, null);
  assert.equal(z.consumoMensal, 0);
  assert.equal(z.consumoMedio, 0);
  assert.equal(z.idLocal, 10);                              // 1 local: mantém filial/local
  // filtro de local antes da agregação
  const soOficina = F.aplicarFiltros(ITENS, filtro({ local: '11' }), 'produto', REF);
  assert.equal(soOficina.length, 1); assert.equal(soOficina[0].saldo, 5);
});

test('agregação: insumo usa consumo médio anual; cobertura igual', () => {
  const ins = ITENS.filter((x) => x.idProduto === 1).map((x) => ({ ...x, idGrupo: 3, grupo: 'ADUBOS / FERTILIZANTES' }));
  const [a] = F.agregarPorProduto(ins);
  assert.equal(a.consumo, 73);
  assert.equal(a.baseConsumo, 'ano');
  assert.equal(a.consumoMedio, 73);                        // 73 × 365/365
  assert.equal(a.consumoAnual, 73);
  assert.ok(Math.abs(a.consumoMensal - 6) < 1e-9);
  assert.ok(Math.abs(a.coberturaDias - 75) < 1e-9);
  assert.equal(a.idGrupo, 3); assert.equal(a.grupo, 'ADUBOS / FERTILIZANTES');
  assert.equal(F.sufixoBaseConsumo(a.baseConsumo), '/ano');
  assert.equal(F.sufixoBaseConsumo('mes'), '/mês');
  assert.equal(F.nomeBaseConsumo('ano'), 'anual'); assert.equal(F.nomeBaseConsumo('mes'), 'mensal');
  // produto + local: mesma regra, sem depender do proxy já mandar consumoMedio
  const [l] = F.aplicarFiltros([{ ...ITENS[1], idGrupo: '2' }], filtro(), 'local', REF);
  assert.equal(l.baseConsumo, 'ano'); assert.equal(l.consumoMedio, 73);
  assert.ok(Math.abs(l.coberturaDias - 25) < 1e-9);        // 5 / (73/365)
  const [m] = F.aplicarFiltros([ITENS[1]], filtro(), 'local', REF);
  assert.equal(m.baseConsumo, 'mes'); assert.ok(Math.abs(m.consumoMedio - 6) < 1e-9);
  // janela diferente: anual normaliza para 365 dias
  const j = F.aplicarConsumo({ idGrupo: 18, consumo: 90, diasConsumo: 180, saldo: 100 });
  assert.equal(j.consumoAnual, 182.5); assert.equal(j.consumoMensal, 15); assert.equal(j.coberturaDias, 200);
});

test('insumos: os 4 grupos por id', () => {
  assert.deepEqual(plain(F.GRUPOS_INSUMO.map((g) => g.id)), [2, 3, 13, 18]);
  for (const id of [2, 3, 13, 18, '13']) assert.equal(F.ehInsumo(id), true, String(id));
  for (const id of [1, 5, 12, 16, 17, 127, null, undefined, '', 'x']) assert.equal(F.ehInsumo(id), false, String(id));
});

test('rotuloLocal: "SIGLA - Nome", sem hífen solto', () => {
  assert.equal(F.rotuloLocal('ALMX', 'Almoxarifado Central'), 'ALMX - Almoxarifado Central');
  assert.equal(F.rotuloLocal('ALMOX', 'almox'), 'almox');
  assert.equal(F.rotuloLocal(' OF ', '  Oficina '), 'OF - Oficina');
  assert.equal(F.rotuloLocal(null, 'Oficina'), 'Oficina');
  assert.equal(F.rotuloLocal('  ', 'Oficina'), 'Oficina');
  assert.equal(F.rotuloLocal('OF', ''), 'OF');
  assert.equal(F.rotuloLocal('OF', null), 'OF');
  assert.equal(F.rotuloLocal('', ''), '');
  assert.equal(F.rotuloLocal(undefined, undefined), '');
  for (const [a, b] of [['A', ' '], [' ', 'B'], [null, null], ['', 'X']]) assert.doesNotMatch(F.rotuloLocal(a, b), /^\s*-|-\s*$/);
  assert.equal(F.rotuloFilialLocal({ filialSigla: 'HGO', siglaLocal: 'ALMX', local: 'Almoxarifado Central' }), 'HGO · ALMX - Almoxarifado Central');
  assert.equal(F.rotuloFilialLocal({ filialSigla: 'HGO', local: 'Almoxarifado' }), 'HGO · Almoxarifado');
  // agregação de 1 local mantém a sigla; vários locais não inventam sigla
  const [u] = F.agregarPorProduto([{ ...ITENS[0], siglaLocal: 'ALMX' }]);
  assert.equal(u.siglaLocal, 'ALMX');
  const [v] = F.agregarPorProduto([{ ...ITENS[0], siglaLocal: 'ALMX' }, { ...ITENS[1], siglaLocal: 'OF' }]);
  assert.equal(v.siglaLocal, null); assert.equal(F.rotuloLocal(v.siglaLocal, v.local), '2 locais');
  // célula da tabela e ordenação por local usam o rótulo
  // sigla em destaque leve; o texto continua "HGO · ALMX - Almox <1>" (escapado)
  assert.equal(F.celula({ filialSigla: 'HGO', siglaLocal: 'ALMX', local: 'Almox <1>' }, 'local'), '<span class="loc-fil">HGO</span> · <span class="loc-sig">ALMX</span> - Almox &lt;1&gt;');
  assert.equal(F.valorOrdenacao({ filialSigla: 'HGO', siglaLocal: 'ALMX', local: 'Almox' }, 'local'), 'HGO ALMX - Almox');
});

test('consumo médio: célula com /ano ou /mês e base explícita; ordenação pela taxa da janela', () => {
  const ano = F.celula({ consumoMedio: 73, baseConsumo: 'ano', unidade: 'KG' }, 'consumoMedio');
  assert.match(ano, /73 <span class="muted">KG\/ano<\/span>/);
  assert.match(ano, /title="Consumo médio anual da filial"/);
  assert.match(F.celula({ consumoMedio: 73, baseConsumo: 'ano', unidade: 'KG', filialSigla: 'HGO' }, 'consumoMedio'), /title="Consumo médio anual da filial HGO"/);
  const mes = F.celula({ consumoMedio: 6, baseConsumo: 'mes', unidade: 'LT' }, 'consumoMedio');
  assert.match(mes, /6 <span class="muted">LT\/mês<\/span>/);
  assert.match(mes, /aria-label="Consumo médio mensal da filial: 6 LT\/mês"/);
  assert.match(F.celula({ consumoMedio: 0, baseConsumo: 'ano' }, 'consumoMedio'), /Consumo médio anual da filial: sem consumo/);
  // insumo exibe 100/ano (taxa 100/365) e outro exibe 20/mês (taxa 243/365): o segundo consome mais
  const L = [
    { produto: 'Adubo', idGrupo: 3, consumo: 100, diasConsumo: 365 },
    { produto: 'Óleo', idGrupo: 17, consumo: 243.33, diasConsumo: 365 },
    { produto: 'Parado', idGrupo: 17, consumo: 0, diasConsumo: 365 },
  ].map((x) => F.aplicarConsumo({ ...x }));
  assert.ok(L[0].consumoMedio > L[1].consumoMedio);       // número exibido maior…
  assert.deepEqual(L.length, 3);
  assert.deepEqual(F.ordenarLinhas(L, 'consumoMedio', 'desc').map((x) => x.produto).join(), 'Óleo,Adubo,Parado'); // …mas taxa menor
  assert.deepEqual(F.ordenarLinhas(L, 'consumoMedio', 'asc').map((x) => x.produto).join(), 'Parado,Adubo,Óleo');
});

test('KPIs: itens com saldo, valor total, parados e valor parado', () => {
  const linhas = F.aplicarFiltros(ITENS, filtro({ saldo: false }), 'produto', REF);
  const k = F.calcularKpis(linhas, 180, REF);
  assert.equal(k.comSaldo, 3);              // óleo (15), filtro (3), luva (100); graxa tem 0
  assert.equal(k.valorTotal, 1710);
  assert.equal(k.parados, 2);               // filtro (2025) e luva (nunca); óleo mexeu em nov
  assert.equal(k.valorParado, 1400);
  assert.ok(Math.abs(k.pctParado - 1400 / 1710 * 100) < 1e-9);
  const kl = F.calcularKpis(F.aplicarFiltros(ITENS, filtro(), 'local', REF), 180, REF);
  assert.equal(kl.comSaldo, 4);
  assert.equal(kl.parados, 3);              // a OFICINA do óleo está parada desde jan
  assert.equal(F.diasParadoEfetivo(filtro()), 180);
  assert.equal(F.diasParadoEfetivo(filtro({ parados: 90 })), 90);
  assert.equal(F.calcularKpis([], 180, REF).pctParado, 0);
});

test('valor por grupo ignora o filtro de grupo e ordena desc; Outros agrupa os pequenos', () => {
  const f = filtro({ grupo: '6' });
  const semGrupo = F.aplicarFiltros(ITENS, { ...f, grupo: '' }, 'produto', REF);
  const { total, grupos } = F.valorPorGrupo(semGrupo);
  assert.equal(total, 1710);
  assert.deepEqual(plain(grupos.map((g) => [g.grupo, g.valor])), [['PEÇAS', 900], ['EPI', 500], ['LUBRIFICANTES', 310]]);
  assert.ok(Math.abs(grupos.reduce((s, g) => s + g.pct, 0) - 100) < 1e-9);
  const muitos = Array.from({ length: 14 }, (_, i) => ({ idGrupo: i, grupo: 'G' + i, valor: 100 - i, pct: 1, itens: 1 }));
  const lim = F.limitarGrupos(muitos, 10, '13');
  assert.equal(lim.length, 12);              // 10 + selecionado + Outros
  assert.equal(lim[10].idGrupo, 13);
  assert.equal(lim[11].outros, true);
  assert.equal(lim[11].valor, (100 - 10) + (100 - 11) + (100 - 12));
  assert.equal(F.limitarGrupos(muitos.slice(0, 11), 10, '').length, 11); // 11 grupos: não vale um "Outros" de 1
});

test('ordenação: números, datas nulas por último, texto pt-BR', () => {
  const L = [
    { produto: 'Óleo', saldo: 5, ultSaida: '2026-01-01T00:00:00', coberturaDias: null },
    { produto: 'abacaxi', saldo: 50, ultSaida: null, coberturaDias: 10 },
    { produto: 'Zinco', saldo: 1, ultSaida: '2026-06-01T00:00:00', coberturaDias: 400 },
    { produto: 'Égua', saldo: 10, ultSaida: '2025-06-01T00:00:00', coberturaDias: 30 },
  ];
  const p = (arr) => arr.map((x) => x.produto);
  assert.deepEqual(p(F.ordenarLinhas(L, 'saldo', 'desc')), ['abacaxi', 'Égua', 'Óleo', 'Zinco']);
  assert.deepEqual(p(F.ordenarLinhas(L, 'saldo', 'asc')), ['Zinco', 'Óleo', 'Égua', 'abacaxi']);
  assert.deepEqual(p(F.ordenarLinhas(L, 'ultSaida', 'desc')), ['Zinco', 'Óleo', 'Égua', 'abacaxi']);
  assert.deepEqual(p(F.ordenarLinhas(L, 'ultSaida', 'asc')), ['Égua', 'Óleo', 'Zinco', 'abacaxi']);
  assert.deepEqual(p(F.ordenarLinhas(L, 'coberturaDias', 'asc')), ['abacaxi', 'Égua', 'Zinco', 'Óleo']);
  assert.deepEqual(p(F.ordenarLinhas(L, 'produto', 'asc')), ['abacaxi', 'Égua', 'Óleo', 'Zinco']);
  assert.deepEqual(p(F.ordenarLinhas(L, 'produto', 'desc')), ['Zinco', 'Óleo', 'Égua', 'abacaxi']);
});

test('formatação pt-BR', () => {
  assert.equal(F.fmtMoeda(1234.5), 'R$ 1.234,50');
  assert.equal(F.fmtMoeda(45462958.39), 'R$ 45.462.958,39');
  assert.equal(F.fmtMoeda(null), '—');
  assert.equal(F.fmtNum(1234.5678), '1.234,57');
  assert.equal(F.fmtNum(10), '10');
  assert.equal(F.fmtNum('2.5'), '2,5');
  assert.equal(F.fmtData('2026-03-07T10:20:00'), '07/03/2026');
  assert.equal(F.fmtData(null), '—');
  assert.equal(F.fmtDataHora('2026-03-07T10:20:00'), '07/03/2026 10:20');
  assert.equal(F.fmtPct(12.345), '12,3%');
  assert.deepEqual(plain(F.classeCobertura(null)), { cls: 'cob-sem', txt: 'sem consumo' });
  assert.equal(F.classeCobertura(29.6).cls, 'cob-verm');
  assert.equal(F.classeCobertura(30).cls, 'cob-ambar');
  assert.equal(F.classeCobertura(90).cls, 'cob-ambar');
  assert.equal(F.classeCobertura(200).cls, 'cob-verde');
  assert.equal(F.classeCobertura(365).cls, 'cob-verde');
  assert.equal(F.classeCobertura(1200).cls, 'cob-excesso');
  assert.equal(F.classeCobertura(1200).txt, '1.200 d · excesso');
  assert.equal(F.esc('<b a="1">&\''), '&lt;b a=&quot;1&quot;&gt;&amp;&#39;');
});

test('CSV: BOM, ponto e vírgula, vírgula decimal, aspas e injeção de fórmula', () => {
  const linhas = [
    { produto: 'Tubo 1/2" "PVC"', idProduto: 7, grupo: '=HYPERLINK("x")', nLocais: 2, saldo: 1234.5, unidade: 'UN', custoMedio: 2.25,
      valor: 2777.63, ultEntrada: '2026-01-02T00:00:00', ultSaida: null, ultMov: '2026-01-02T00:00:00', consumoMedio: 0, baseConsumo: 'ano', coberturaDias: null },
    { produto: '+cmd', idProduto: 8, grupo: '-x', nLocais: 1, saldo: -0.5, unidade: '@u', custoMedio: null, valor: 0,
      ultEntrada: null, ultSaida: null, ultMov: null, consumoMedio: 3.333, baseConsumo: 'mes', coberturaDias: 45.6 },
  ];
  const csv = F.gerarCsv(linhas, 'produto');
  assert.equal(csv.charCodeAt(0), 0xFEFF);
  const ls = csv.slice(1).trimEnd().split('\r\n');
  assert.equal(ls.length, 3);
  assert.ok(ls[0].startsWith('"Produto";"Código";"Grupo";"Locais";"Saldo"'));
  assert.ok(ls[0].endsWith('"Última movimentação";"Consumo médio (da filial)";"Base do consumo";"Cobertura (dias)"'));
  assert.ok(!ls[0].includes('mensal'));
  assert.equal(ls[1], '"Tubo 1/2"" ""PVC""";"7";"\'=HYPERLINK(""x"")";2;1234,5;"UN";2,25;2777,63;"02/01/2026";"";"02/01/2026";0;"ano";');
  assert.equal(ls[2], '"\'+cmd";"8";"\'-x";1;-0,5;"\'@u";;0;"";"";"";3,33;"mês";46');
  // insumo × não-insumo a partir da agregação real
  const agr = F.agregarPorProduto([ITENS[1], { ...ITENS[1], idProduto: 9, produto: 'Ureia', idGrupo: 3, grupo: 'ADUBOS / FERTILIZANTES' }]);
  const cAgr = F.gerarCsv(agr, 'produto').slice(1).trimEnd().split('\r\n');
  assert.ok(cAgr.some((l) => l.startsWith('"ÓLEO 15W40"') && l.endsWith(';6;"mês";25')));
  assert.ok(cAgr.some((l) => l.startsWith('"Ureia"') && l.endsWith(';73;"ano";25')));
  const csvLocal = F.gerarCsv(linhas.map((l) => ({ ...l, filialSigla: 'HGO', local: 'ALMOX; 1' })), 'local');
  assert.ok(csvLocal.includes('"Filial";"Local"'));
  assert.ok(csvLocal.includes('"HGO";"ALMOX; 1"'));
  const csvSigla = F.gerarCsv([{ ...linhas[0], filialSigla: 'HGO', siglaLocal: 'ALMX', local: 'Almoxarifado' }], 'local');
  assert.ok(csvSigla.includes('"HGO";"ALMX - Almoxarifado"'));
  const ext = F.gerarCsvExtrato([{ data: '2026-01-02T08:30:00', documento: '=1+1', origem: 'F_UTIL', tipo: 'Saida', quantidade: -2, valorUnitario: 1.5, valorOperacao: -3, saldo: 8, custoMedio: 1.5, valorTotal: 12, lacuna: true }]);
  assert.equal(ext.charCodeAt(0), 0xFEFF);
  assert.ok(ext.includes('"02/01/2026 08:30";"\'=1+1";"Utilização (consumo)";"Saída";-2;1,5;-3;8;1,5;12;"sim"'));
  assert.ok(ext.split("\r\n")[0].endsWith('"Falta movimento antes"'));
});

test('extrato: rótulos de origem e detecção de lacunas', () => {
  assert.equal(F.rotuloOrigem('F_UTIL'), 'Utilização (consumo)');
  assert.equal(F.rotuloOrigem('F_NF_COMPRA'), 'Entrada por NF de compra');
  assert.equal(F.rotuloOrigem('F_UTIL_TR_SAIDA'), 'Transferência (saída)');
  assert.equal(F.rotuloOrigem('F_TICK_ENTRADA'), 'Ticket (entrada)');
  assert.equal(F.rotuloOrigem('FABRICA_SAIDA'), 'Fábrica (saída)');
  assert.equal(F.rotuloOrigem('DEV_TICKET'), 'Devolução de ticket');
  assert.equal(F.rotuloOrigem('XYZ_NOVO'), 'XYZ_NOVO');
  assert.equal(F.rotuloOrigem('toString'), 'toString');
  const movs = [
    { data: '2026-01-01T00:00:00', quantidade: 10, saldo: 10 },
    { data: '2026-01-05T00:00:00', quantidade: -3, saldo: 7 },
    { data: '2026-01-09T00:00:00', quantidade: -2, saldo: 4 },        // esperado 5 → lacuna
    { data: '2026-01-10T00:00:00', quantidade: 1.0004, saldo: 5.0001 }, // dentro da tolerância
    { data: '2026-01-11T00:00:00', quantidade: '-1', saldo: '4.0001' },
  ];
  const r = F.detectarLacunas(movs);
  assert.deepEqual(plain(r.map((m) => m.lacuna)), [false, false, true, false, false]);
  assert.equal(r[2].saldoEsperado, 5);
  assert.equal(movs[2].lacuna, undefined); // não altera a entrada
});

test('extrato: ordem cronológica, série do gráfico e caminho em degraus', () => {
  const movs = [
    { data: '2026-02-01T00:00:00', saldo: 4, quantidade: -1 },
    { data: '2026-01-01T00:00:00', saldo: 5, quantidade: 5 },
    { data: null, saldo: 9 },
    { data: '2026-02-01T00:00:00', saldo: 3, quantidade: -1 },
  ];
  const asc = F.ordenarMovsAsc(movs);
  assert.deepEqual(plain(asc.map((m) => m.saldo)), [5, 4, 3, 9]);    // estável no empate; sem data por último
  const s = F.serieSaldo(asc);
  assert.equal(s.length, 3);
  assert.deepEqual(plain(s.map((p) => p.saldo)), [5, 4, 3]);
  assert.ok(s[0].t < s[1].t && s[1].t === s[2].t);
  assert.equal(F.caminhoDegraus([{ x: 0, y: 50 }, { x: 10, y: 40 }, { x: 25.55, y: 60 }], 100), 'M0 50 H10 V40 H25.6 V60 H100');
  assert.equal(F.caminhoDegraus([], 10), '');
  assert.equal(F.inicioPeriodo('12', REF), '2025-12-04');
  assert.equal(F.inicioPeriodo('24', REF), '2024-12-04');
  assert.equal(F.inicioPeriodo('tudo', REF), null);
});

test('estado ↔ URL (hash)', () => {
  const e = F.estadoDeHash('#filial=HGO&grupo=3&q=%C3%B3leo%20hid&saldo=1&parados=180&ver=produto');
  assert.deepEqual(plain(e), { f: { filial: 'HGO', local: '', grupo: '3', q: 'óleo hid', saldo: true, parados: 180, critico: false }, ver: 'produto', ord: 'valor', dir: 'desc' });
  assert.equal(F.hashDeEstado(e), '#filial=HGO&grupo=3&q=%C3%B3leo%20hid&saldo=1&parados=180&ver=produto');
  const lixo = F.estadoDeHash('#filial=<script>&local=1;drop&grupo=abc&parados=-5&ver=x&ord=__proto__&dir=up&q=%E0%A4%A');
  assert.deepEqual(plain(lixo), plain(F.estadoPadrao()));
  const e2 = F.estadoDeHash('#saldo=0&ver=local&ord=produto&dir=asc&local=12');
  assert.equal(e2.f.saldo, false); assert.equal(e2.ver, 'local'); assert.equal(e2.f.local, '12');
  assert.equal(F.hashDeEstado(e2), '#local=12&saldo=0&ver=local&ord=produto&dir=asc');
  // coluna "Consumo médio": campo novo e compatibilidade com hashes antigos
  assert.equal(F.estadoDeHash('#ord=consumoMedio&dir=asc').ord, 'consumoMedio');
  assert.equal(F.estadoDeHash('#ord=consumoMensal&dir=asc').ord, 'consumoMedio');
  assert.equal(F.estadoDeHash('#ord=consumoAnual').ord, 'consumoMedio');
  assert.equal(F.estadoDeHash('#ord=hasOwnProperty').ord, 'valor');
  assert.equal(F.hashDeEstado(F.estadoDeHash('#ord=consumoMensal&dir=asc')), '#saldo=1&ver=filial&ord=consumoMedio&dir=asc');
});

// ── consumo e cobertura POR FILIAL ──
const perto = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test('aplicarConsumoPorFilial (proxy antigo): soma o F_UTIL dos locais da filial; filiais não se misturam; não muta', () => {
  const copia = plain(ITENS);
  const r = F.aplicarConsumoPorFilial(ITENS);
  assert.deepEqual(plain(ITENS), copia);
  const oleo = r.filter((x) => x.idProduto === 1);
  for (const x of oleo){ assert.equal(x.consumoFilial, 73); assert.equal(x.saldoFilial, 15); assert.equal(x.fonteConsumoFilial, 'kardex'); }
  assert.equal(oleo[0].consumo, 0);                        // consumo do local preservado
  const outra = F.aplicarConsumoPorFilial([it({ consumo: 10 }), it({ filial: 2, filialSigla: 'HBA', idLocal: 20, consumo: 30 })]);
  assert.equal(outra[0].consumoFilial, 10); assert.equal(outra[1].consumoFilial, 30);
  assert.equal(outra[0].saldoFilial, 10);
  assert.deepEqual(plain(F.aplicarConsumoPorFilial(null)), []);
  assert.equal(F.chaveFilialProduto('1', '500'), F.chaveFilialProduto(1, 500));
});

test('aplicarConsumoPorFilial (RPC nova): consumoFilial vence a soma e não é somado por local; 0 sem destino → sem consumo', () => {
  const r = F.aplicarConsumoPorFilial([it({ consumo: 999, consumoFilial: 365 }), it({ idLocal: 11, consumo: 999, consumoFilial: '365' })]);
  for (const x of r){ assert.equal(x.consumoFilial, 365); assert.equal(x.fonteConsumoFilial, 'rpc'); }
  const [z] = F.aplicarFiltros([it({ consumo: 500, consumoFilial: 0 })], filtro(), 'filial', REF);
  assert.equal(z.consumoMedio, 0); assert.equal(z.coberturaDias, null);
  // já calculado pelo proxy: mantém a fonte (idempotente)
  const doProxy = [it({ consumo: 73, consumoFilial: 73, saldoFilial: 10, fonteConsumoFilial: 'kardex' })];
  assert.equal(F.precisaConsumoFilial(doProxy), false);
  assert.equal(F.aplicarConsumoPorFilial(doProxy)[0].fonteConsumoFilial, 'kardex');
  assert.equal(F.precisaConsumoFilial([it({})]), true);
});

test('transferências nunca contam: só consumo (F_UTIL) / consumoFilial são lidos', () => {
  const [x] = F.aplicarConsumoPorFilial([it({ consumo: 0, F_UTIL_TR_SAIDA: 50, F_UTIL_TR_ENTRADA: 50, transferencias: 50, saidas: 50 })]);
  assert.equal(x.consumoFilial, 0);
  const fn = html.slice(html.indexOf('function aplicarConsumoPorFilial('), html.indexOf('function precisaConsumoFilial('));
  const lidos = [...new Set([...fn.matchAll(/\bit\.([A-Za-z_]+)/g)].map((m) => m[1]))].sort();
  assert.deepEqual(lidos, ['consumo', 'consumoFilial', 'filial', 'fonteConsumoFilial', 'idProduto', 'saldo']);
});

test('modo "Produto por filial": agrupa os locais da mesma filial; filiais separadas', () => {
  const extra = it({ filial: 2, filialSigla: 'HBA', idLocal: 20, local: 'ALMOX BA', saldo: 4, valor: 80, consumo: 365 });
  const L = F.aplicarFiltros([...ITENS, extra], filtro(), 'filial', REF);
  const oleo = L.filter((x) => x.idProduto === 1);
  assert.equal(oleo.length, 2);
  const hgo = oleo.find((x) => x.filialSigla === 'HGO'), hba = oleo.find((x) => x.filialSigla === 'HBA');
  assert.equal(hgo.saldo, 15); assert.equal(hgo.valor, 310); assert.equal(hgo.nLocais, 2);
  assert.equal(hgo.local, '2 locais'); assert.equal(hgo.siglaLocal, null);
  perto(hgo.consumoMedio, 6); perto(hgo.coberturaDias, 75);
  assert.equal(hba.saldo, 4); assert.equal(hba.local, 'ALMOX BA'); assert.equal(hba.consumoMedio, 30);
  assert.equal(hba.coberturaDias, 4);
  assert.equal(F.celula({ ...hgo }, 'local'), '<span class="loc-fil">HGO</span> · 2 locais');
  const [um] = F.agregarPorFilial([{ ...ITENS[0], siglaLocal: 'ALMX' }]);
  assert.equal(F.rotuloLocal(um.siglaLocal, um.local), 'ALMX - ALMOX CENTRAL');
});

test('cobertura usa o saldo da FILIAL completo mesmo com filtro de local', () => {
  const [f] = F.aplicarFiltros(ITENS, filtro({ local: '11' }), 'filial', REF);
  assert.equal(f.saldo, 5);                                // saldo: só os locais filtrados
  assert.equal(f.saldoFilial, 15);
  perto(f.coberturaDias, 75);                              // 15 / (73/365), não 5 / (73/365)
  // produto + local: saldo do local; consumo/cobertura da filial daquele local
  const L = F.aplicarFiltros(ITENS, filtro({ q: 'oleo' }), 'local', REF);
  const alm = L.find((x) => x.idLocal === 10), ofi = L.find((x) => x.idLocal === 11);
  assert.equal(alm.saldo, 10); assert.equal(alm.consumo, 0);
  perto(alm.consumoMedio, 6); perto(ofi.consumoMedio, 6);  // local sem utilização mostra o da filial
  perto(alm.coberturaDias, 75); perto(ofi.coberturaDias, 75);
  // filtro de local no modo produto também usa o saldoFilial
  const [p] = F.aplicarFiltros(ITENS, filtro({ local: '11' }), 'produto', REF);
  assert.equal(p.saldo, 5); perto(p.coberturaDias, 75);
});

test('modo "Produto (todas as filiais)": consumo somado uma vez por filial; cobertura = Σ saldoFilial ÷ Σ consumo', () => {
  const rows = [
    it({ idLocal: 10, saldo: 10, consumoFilial: 100 }),
    it({ idLocal: 11, saldo: 20, consumoFilial: 100 }),    // mesma filial: não soma de novo
    it({ filial: 2, filialSigla: 'HBA', idLocal: 20, saldo: 15, consumoFilial: 50 }),
  ];
  const [p] = F.aplicarFiltros(rows, filtro(), 'produto', REF);
  assert.equal(p.consumoFilial, 150);                      // não 250
  assert.equal(p.saldoFilial, 45);
  assert.equal(p.saldo, 45); assert.equal(p.nLocais, 3); assert.equal(p.nFiliais, 2);
  assert.equal(p.filialSigla, 'HGO/HBA'); assert.equal(p.variasFiliais, true);
  perto(p.consumoMensal, 150 / (365 / 30));
  perto(p.coberturaDias, 45 / (150 / 365));
  assert.match(F.celula(p, 'consumoMedio'), /soma das filiais HGO\/HBA/);
  assert.match(F.celula(p, 'coberturaDias'), /saldo das filiais ÷ consumo das filiais/);
  // filtro de filial: só a filial filtrada entra no consumo
  const [h] = F.aplicarFiltros(rows, filtro({ filial: 'HGO' }), 'produto', REF);
  assert.equal(h.consumoFilial, 100); assert.equal(h.saldoFilial, 30);
});

test('base da filial: insumo anual e demais mensal; célula e cobertura com rótulos da filial', () => {
  const rows = [it({ idGrupo: 3, idLocal: 10, consumo: 60, diasConsumo: 180 }), it({ idGrupo: 3, idLocal: 11, saldo: 190, consumo: 30, diasConsumo: 180 })];
  const [f] = F.aplicarFiltros(rows, filtro(), 'filial', REF);
  assert.equal(f.baseConsumo, 'ano'); assert.equal(f.consumoMedio, 182.5); assert.equal(f.coberturaDias, 400);
  const loc = F.aplicarFiltros(rows, filtro(), 'local', REF);
  for (const l of loc){ assert.equal(l.consumoMedio, 182.5); assert.equal(l.coberturaDias, 400); }
  const [m] = F.aplicarFiltros(rows.map((r) => ({ ...r, idGrupo: 17 })), filtro(), 'filial', REF);
  assert.equal(m.baseConsumo, 'mes'); assert.equal(m.consumoMedio, 15);
  const cel = F.celula(f, 'consumoMedio');
  assert.match(cel, /title="Consumo médio anual da filial HGO"/);
  assert.match(cel, /LT\/ano/);
  assert.match(F.celula(f, 'coberturaDias'), /title="cobertura = saldo da filial ÷ consumo da filial"/);
  assert.equal(F.subCabecalhoConsumo('local'), 'da filial');
  assert.equal(F.subCabecalhoConsumo('filial'), 'da filial');
  assert.equal(F.subCabecalhoConsumo('produto'), 'soma das filiais');
  // ordenação por consumo médio usa a taxa diária da FILIAL
  const ord = F.ordenarLinhas([{ produto: 'A', consumo: 999, consumoFilial: 1, diasConsumo: 365 }, { produto: 'B', consumo: 0, consumoFilial: 10, diasConsumo: 365 }], 'consumoMedio', 'desc');
  assert.equal(ord.map((x) => x.produto).join(), 'B,A');
});

test('hash: ver=filial é o padrão; ver=produto e ver=local seguem valendo', () => {
  assert.equal(F.estadoPadrao().ver, 'filial');
  assert.equal(F.estadoDeHash('').ver, 'filial');
  assert.equal(F.estadoDeHash('#saldo=1').ver, 'filial');
  assert.equal(F.estadoDeHash('#ver=filial').ver, 'filial');
  assert.equal(F.estadoDeHash('#ver=produto').ver, 'produto');
  assert.equal(F.estadoDeHash('#ver=local').ver, 'local');
  assert.equal(F.estadoDeHash('#ver=xyz').ver, 'filial');
  assert.equal(F.hashDeEstado(F.estadoPadrao()), '#saldo=1&ver=filial');
  assert.match(html, /data-ver="filial" aria-pressed="true">Produto por filial</);
  assert.match(html, /data-ver="produto"[^>]*>Produto \(todas as filiais\)</);
  assert.match(html, /data-ver="local"[^>]*>Produto \+ local</);
});

test('CSV: modo filial com Filial/Local e consumo da filial; modo local mostra o valor da filial', () => {
  const lf = F.aplicarFiltros(ITENS, filtro({ q: 'oleo' }), 'filial', REF);
  const c = F.gerarCsv(lf, 'filial').slice(1).trimEnd().split('\r\n');
  assert.ok(c[0].includes('"Filial";"Local"') && c[0].includes('"Consumo médio (da filial)";"Base do consumo"'));
  assert.ok(c[1].startsWith('"ÓLEO 15W40";"1";"LUBRIFICANTES";"HGO";"2 locais";15;'));
  assert.ok(c[1].endsWith(';6;"mês";75'));
  const ll = F.aplicarFiltros(ITENS, filtro({ q: 'oleo' }), 'local', REF);
  const cl = F.gerarCsv(ll, 'local').slice(1).trimEnd().split('\r\n');
  assert.equal(cl.length, 3);
  for (const l of cl.slice(1)) assert.ok(l.endsWith(';6;"mês";75'), l);   // os dois locais com o consumo da filial
});

test('legenda e fonte do consumo: utilização com destino × F_UTIL', () => {
  assert.equal(F.fonteConsumoDosItens('utilizacao-com-destino', []), 'utilizacao-com-destino');
  assert.equal(F.fonteConsumoDosItens('kardex-f_util', [{ fonteConsumoFilial: 'rpc' }]), 'kardex-f_util');
  assert.equal(F.fonteConsumoDosItens(undefined, [{ fonteConsumoFilial: 'rpc' }]), 'utilizacao-com-destino');
  assert.equal(F.fonteConsumoDosItens(undefined, [{ fonteConsumoFilial: 'kardex' }]), 'kardex-f_util');
  assert.equal(F.fonteConsumoDosItens('<x>', null), 'kardex-f_util');
  const nova = F.textoLegendaConsumo('utilizacao-com-destino', 365);
  const antiga = F.textoLegendaConsumo('kardex-f_util', 180);
  assert.match(nova, /utilização em ano\/área de plantio ou equipamento/);
  assert.doesNotMatch(nova, /F_UTIL\)/);
  assert.match(antiga, /saídas por utilização \(F_UTIL\)/);
  assert.match(antiga, /últimos 180 dias/);
  for (const t of [nova, antiga]){
    assert.match(t, /Consumo médio é da filial/);
    assert.match(t, /soma de todos os locais/);
    assert.match(t, /Transferências entre estoques não contam/);
    assert.match(t, /DEFENSIVOS, ADUBOS \/ FERTILIZANTES, CORRETIVOS DE SOLO e OUTROS INSUMOS AGRICOLAS/);
    assert.match(t, /por ano para os insumos/); assert.match(t, /por mês para os demais/);
    assert.match(t, /Cobertura = saldo da filial ÷ consumo diário da filial/);
  }
  assert.match(html, /id="legendaConsumo"/);
});

// ── redesenho de UX: cobertura crítica, medidor, rótulos e estados ──
const semTags = (h) => h.replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

test('cobertura crítica: < 30 d ou sem saldo com consumo; sem consumo e excesso não são críticos', () => {
  assert.equal(F.ehCritico({ coberturaDias: 12 }), true);
  assert.equal(F.ehCritico({ coberturaDias: 29.9 }), true);
  assert.equal(F.ehCritico({ coberturaDias: 30 }), false);
  assert.equal(F.ehCritico({ coberturaDias: 400 }), false);
  assert.equal(F.ehCritico({ coberturaDias: null, consumoMedio: 0, saldo: 10 }), false);   // parado/sem consumo ≠ crítico
  assert.equal(F.ehCritico({ coberturaDias: null, consumoMedio: 5, saldo: 0 }), true);     // tem consumo e acabou
  assert.equal(F.ehCritico(null), false);
  assert.deepEqual(plain(F.estadoCobertura({ coberturaDias: null, consumoMedio: 5 })), { cls: 'cob-verm', txt: 'sem saldo', critico: true, pos: 0 });
  assert.equal(F.estadoCobertura({ coberturaDias: null }).txt, 'sem consumo');
  assert.equal(F.estadoCobertura({ coberturaDias: 500 }).txt, '500 d · excesso');
  assert.equal(F.contarCriticos([{ coberturaDias: 5 }, { coberturaDias: 50 }, { coberturaDias: null, consumoMedio: 1 }, {}]), 2);
  assert.equal(F.contarCriticos(null), 0);
});

test('medidor de cobertura: faixas 30/90/365 em 25/50/100 %', () => {
  assert.equal(F.posicaoCobertura(null), 0);
  assert.equal(F.posicaoCobertura(0), 0);
  assert.equal(F.posicaoCobertura(15), 12.5);
  assert.equal(F.posicaoCobertura(30), 25);
  assert.equal(F.posicaoCobertura(90), 50);
  assert.equal(F.posicaoCobertura(365), 100);
  assert.equal(F.posicaoCobertura(9999), 100);
});

test('célula de cobertura: texto sempre presente, "crítico" escrito, title/aria-label com a base da filial', () => {
  const crit = F.celula({ coberturaDias: 12, filialSigla: 'HGO' }, 'coberturaDias');
  assert.match(crit, />crítico</);
  assert.match(crit, />12 d</);
  assert.match(crit, /aria-label="12 d, crítico — cobertura = saldo da filial ÷ consumo da filial"/);
  assert.match(crit, /class="cob-meter" aria-hidden="true"/);
  const ok = F.celula({ coberturaDias: 311 }, 'coberturaDias');
  assert.match(ok, />311 d</); assert.doesNotMatch(ok, /crítico/); assert.match(ok, /cob-verde/);
  assert.match(F.celula({ coberturaDias: 800 }, 'coberturaDias'), /800 d · excesso/);
  const sem = F.celula({ coberturaDias: null }, 'coberturaDias');
  assert.match(sem, />sem consumo</); assert.doesNotMatch(sem, /cob-meter/);
  assert.match(F.celula({ coberturaDias: null, consumoMedio: 3 }, 'coberturaDias'), />sem saldo</);
});

test('local com sigla em destaque mantém o texto "SIGLA - Nome" de rotuloLocal', () => {
  const casos = [['ALMX', 'Almoxarifado'], ['', 'Oficina'], ['OF', ''], ['ALMX', 'almx'], [null, null], [' A ', ' B '], ['X', '<b>']];
  for (const [s, n] of casos) assert.equal(semTags(F.htmlRotuloLocal(s, n)), F.rotuloLocal(s, n), `${s}|${n}`);
  const l = { filialSigla: 'HGO', siglaLocal: 'ALMX', local: 'Almoxarifado Central' };
  assert.equal(semTags(F.celula(l, 'local')), F.rotuloFilialLocal(l));
  assert.equal(semTags(F.celula({ local: 'Oficina' }, 'local')), 'Oficina');            // sem filial: sem " · " solto
  assert.doesNotMatch(F.htmlRotuloLocal('', 'Oficina'), /-/);
});

test('filtro "só cobertura crítica": estado, hash retrocompatível e aplicação', () => {
  assert.equal(F.estadoPadrao().f.critico, false);
  assert.equal(F.estadoDeHash('#ver=local').f.critico, false);              // hash antigo
  assert.equal(F.estadoDeHash('#critico=1').f.critico, true);
  assert.equal(F.estadoDeHash('#critico=0').f.critico, false);
  assert.equal(F.estadoDeHash('#critico=sim').f.critico, false);
  assert.equal(F.hashDeEstado(F.estadoDeHash('#critico=1&ver=local&ord=coberturaDias&dir=asc')), '#saldo=1&critico=1&ver=local&ord=coberturaDias&dir=asc');
  assert.equal(F.hashDeEstado(F.estadoPadrao()), '#saldo=1&ver=filial');     // padrão não muda
  const rows = [
    it({ idProduto: 1, produto: 'A', saldo: 1, consumo: 365 }),            // 1 d → crítico
    it({ idProduto: 2, produto: 'B', saldo: 100, consumo: 365 }),          // 100 d
    it({ idProduto: 3, produto: 'C', saldo: 5, consumo: 0 }),              // sem consumo
    it({ idProduto: 4, produto: 'D', saldo: 0, valor: 0, consumo: 50 }),   // sem saldo, com consumo
  ];
  const p = (f) => F.aplicarFiltros(rows, filtro(f), 'filial', REF).map((x) => x.produto).join();
  assert.equal(p({ critico: true }), 'A');
  assert.equal(p({ critico: true, saldo: false }), 'A,D');
  assert.equal(p({}), 'A,B,C');
  assert.equal(F.passaFiltrosEstado({ saldo: 3, coberturaDias: 300 }, filtro({ critico: true }), REF), false);
});

test('textos de estado: resumo dos filtros, lista vazia e erro de carga', () => {
  assert.equal(F.resumoFiltros([]), 'Só itens com saldo');
  assert.equal(F.resumoFiltros(['Filial: HGO', 'Busca: “óleo”']), 'Filial: HGO, Busca: “óleo”');
  assert.equal(F.mensagemVazio(0, 0).limpar, false);
  assert.match(F.mensagemVazio(0, 2).titulo, /Nenhum item de estoque/);
  assert.equal(F.mensagemVazio(600, 2).limpar, true);
  assert.match(F.mensagemVazio(600, 2).titulo, /filtros/);
  assert.equal(F.mensagemVazio(600, 0).limpar, false);
  assert.match(F.mensagemErroCarga(new Error('Failed to fetch')), /Não consegui falar com o servidor/);
  assert.match(F.mensagemErroCarga({ status: 502, message: 'Erro na requisição' }), /^O servidor do estoque teve um problema \(erro 502\)\.$/);
  assert.match(F.mensagemErroCarga({ status: 403 }), /permissão/);
  assert.equal(F.mensagemErroCarga({ status: 400, message: 'Filial inválida' }), 'Filial inválida (erro 400).');
});

test('marcação do redesenho: landmarks, estados, toggles e atalho de crítico', () => {
  assert.match(html, /<header class="app">[\s\S]*<a class="voltar" href="index.html">← Voltar ao Compras<\/a>[\s\S]*<h1>📦 Estoque — itens de uso<\/h1>/);
  assert.match(html, /<main id="conteudo">/);
  assert.match(html, /class="pular" href="#tTabela"/);
  assert.match(html, /id="fSaldo" aria-pressed="true"/);
  assert.match(html, /id="fCritico" aria-pressed="false"/);
  assert.match(html, /id="fBuscaLimpar" aria-label="Limpar busca"/);
  assert.match(html, /id="resumoFiltros"/);
  assert.match(html, /id="btnLimpar"/);
  assert.match(html, /id="contador" role="status" aria-live="polite"/);
  assert.match(html, /id="telaErro"[^>]*role="alert"/);
  assert.match(html, /id="btnTentarDeNovo"/);
  assert.match(html, /id="avisoErro"[^>]*role="alert"/);
  assert.match(html, /id="carregando"[\s\S]*?role="status" aria-live="polite"[\s\S]*?class="sk-kpis"/);
  assert.match(html, /data-kpi="critico"/);
  assert.match(html, /prefers-reduced-motion: reduce/);
  assert.match(html, /th\{position:sticky/);
  assert.match(html, /aria-sort="\$\{sort\}"/);
  assert.match(html, /localStorage\.getItem\("compras_token"\)/);
  assert.match(html, /'\/gsb\/estoque\/saldos'/); assert.match(html, /'\/gsb\/estoque\/extrato\?'/);
  assert.match(html, /if \(e\.status === 401\)\{ mostrar\('login'\); return; \}/);
  assert.doesNotMatch(html, /<script[^>]+src=/);                                // sem dependência nova
  assert.equal((html.match(/https:\/\/fonts\.googleapis\.com\/css2/g) || []).length, 1);
});

// ═════════════ GRUPOS DE PRODUTOS EQUIVALENTES ═════════════
// Dados fictícios: duas marcas de fungicida (DEFENSIVOS = insumo, LT) em duas filiais; um grupo com unidades
// diferentes; um grupo que mistura insumo e não-insumo.
const fung = (o) => it({ idGrupo: 2, grupo: 'DEFENSIVOS', unidade: 'LT', custoMedio: 10, ...o });
const GI = [
  fung({ idProduto: 101, produto: 'FUNGICIDA BRAVO 500', idLocal: 10, saldo: 20, valor: 200, consumo: 0, consumoFilial: 365 }),   // HGO
  fung({ idProduto: 101, produto: 'FUNGICIDA BRAVO 500', idLocal: 11, local: 'OFICINA', saldo: 10, valor: 100, consumo: 0, consumoFilial: 365 }), // HGO, outro local
  fung({ idProduto: 102, produto: 'DACONIL 720', idLocal: 10, saldo: 0, valor: 0, consumo: 0, consumoFilial: 730 }),               // HGO, sem saldo
  fung({ idProduto: 102, produto: 'DACONIL 720', filial: 2, filialSigla: 'HBA', idLocal: 20, local: 'ALMOX BA', saldo: 50, valor: 600, consumo: 0, consumoFilial: 0 }),
  it({ idProduto: 201, produto: 'LUVA NITRILICA M', idGrupo: 5, grupo: 'EPI', unidade: 'UN', saldo: 100, valor: 300, consumo: 0, consumoFilial: 120 }),
  it({ idProduto: 202, produto: 'LUVA NITRILICA CX', idGrupo: 5, grupo: 'EPI', unidade: 'CX', saldo: 4, valor: 80, consumo: 0, consumoFilial: 2 }),
  it({ idProduto: 301, produto: 'ADJUVANTE X', idGrupo: 18, grupo: 'OUTROS INSUMOS AGRICOLAS', unidade: 'LT', saldo: 5, valor: 50, consumo: 0, consumoFilial: 365 }),
  it({ idProduto: 302, produto: 'DETERGENTE Y', idGrupo: 9, grupo: 'MATERIAIS DE OFICINA', unidade: 'lt ', saldo: 5, valor: 25, consumo: 0, consumoFilial: 365 }),
  it({ idProduto: 401, produto: 'GRAXA SOLTA', saldo: 3, valor: 30 }),
];
const GRUPOS = [
  { id: 1, nome: 'Fungicida clorotalonil', produtos: [101, 102] },
  { id: 2, nome: 'Luva nitrílica', produtos: [201, '202'] },
  { id: 3, nome: 'Mistura', produtos: [301, 302] },
  { id: 4, nome: 'Só um presente', produtos: [401, 999] },
];
const IDX = () => F.indexarGrupos(GRUPOS, GI);
const fg = (o = {}) => filtro({ saldo: false, ...o });

test('grupos: indexarGrupos só ativa grupo com 2+ produtos presentes; ignora lixo', () => {
  const idx = IDX();
  assert.equal(idx.nAtivos, 3);
  assert.equal(idx.porProduto.get(101).nome, 'Fungicida clorotalonil');
  assert.equal(idx.porProduto.get(202).id, 2);          // id em texto vira número
  assert.equal(idx.porId.get(4).ativo, false);          // 999 não está no estoque
  assert.deepEqual(plain(idx.porId.get(4).presentes), [401]);
  const lixo = F.indexarGrupos([null, { id: 'x' }, { id: 9, nome: '  ', produtos: 'a' }, { id: 9, nome: 'dup' }], GI);
  assert.equal(lixo.porId.size, 1); assert.equal(lixo.porId.get(9).nome, 'Grupo 9');
  assert.equal(F.indexarGrupos(undefined, undefined).porId.size, 0);
});

test('grupos: modo filial soma saldo/valor/consumo por filial; cobertura do grupo e base anual (todos insumos)', () => {
  const ls = F.aplicarFiltrosComGrupos(GI, fg(), 'filial', REF, IDX(), true);
  const hgo = ls.find((l) => l.tipo === 'grupo' && l.grupoEquiv.id === 1 && l.filialSigla === 'HGO');
  const hba = ls.find((l) => l.tipo === 'grupo' && l.grupoEquiv.id === 1 && l.filialSigla === 'HBA');
  assert.ok(hgo && hba, 'uma linha do grupo por filial');
  assert.equal(hgo.produto, 'Fungicida clorotalonil');
  assert.equal(hgo.nProdutos, 2); assert.equal(hba.nProdutos, 1);
  assert.equal(hgo.saldo, 30); assert.equal(hgo.valor, 300); assert.equal(hgo.unidade, 'LT');
  assert.equal(hgo.consumoFilial, 1095);                 // 365 + 730 (consumo da filial de cada produto, uma vez)
  assert.equal(hgo.saldoFilial, 30);
  assert.equal(hgo.baseConsumo, 'ano');
  perto(hgo.consumoMedio, 1095);
  perto(hgo.coberturaDias, 30 / (1095 / 365));            // 10 d
  assert.equal(F.ehCritico(hgo), true);
  assert.equal(hgo.misturaInsumo, false);
  assert.equal(hgo.ultMov, '2026-11-01T10:00:00');
  // produtos do grupo NÃO aparecem soltos
  assert.ok(!ls.some((l) => l.tipo !== 'grupo' && (l.idProduto === 101 || l.idProduto === 102)));
  // e o KPI de crítico conta o grupo como UM item
  const soltos = F.aplicarFiltros(GI, fg(), 'filial', REF);
  assert.equal(F.contarCriticos(ls.filter((l) => l.grupoEquiv && l.grupoEquiv.id === 1)), 1);
  // soltos: BRAVO tem 30 d (não crítico) e DACONIL está sem saldo (crítico); juntos o grupo tem 10 d (crítico)
  assert.equal(F.contarCriticos(soltos.filter((l) => l.filialSigla === 'HGO' && (l.idProduto === 101 || l.idProduto === 102))), 1);
  assert.equal(F.ehCritico(soltos.find((l) => l.idProduto === 101)), false);
});

test('grupos: modo "todas as filiais" soma por filial de cada produto (uma vez por filial)', () => {
  const ls = F.aplicarFiltrosComGrupos(GI, fg(), 'produto', REF, IDX(), true);
  const g = ls.filter((l) => l.tipo === 'grupo' && l.grupoEquiv.id === 1);
  assert.equal(g.length, 1);
  assert.equal(g[0].saldo, 80); assert.equal(g[0].valor, 900);
  assert.equal(g[0].consumoFilial, 365 + 730 + 0);
  assert.equal(g[0].saldoFilial, 30 + 50);
  assert.equal(g[0].variasFiliais, true); assert.equal(g[0].filialSigla, 'HGO/HBA');
  perto(g[0].coberturaDias, 80 / (1095 / 365));
  assert.equal(F.tituloCobertura(g[0]), 'cobertura = saldo das filiais ÷ consumo das filiais');
});

test('grupos: mistura de insumo com outros itens → consumo mensal + aviso; unidades com caixa/espaço iguais somam', () => {
  const ls = F.aplicarFiltrosComGrupos(GI, fg(), 'filial', REF, IDX(), true);
  const m = ls.find((l) => l.tipo === 'grupo' && l.grupoEquiv.id === 3);
  assert.equal(m.unidadesDiferentes, false);             // 'LT' e 'lt ' são a mesma unidade
  assert.equal(m.misturaInsumo, true);
  assert.equal(m.baseConsumo, 'mes');
  perto(m.consumoMedio, 730 / (365 / 30));
  assert.equal(F.grupoEhInsumo(m.membros), false);
  assert.equal(F.grupoMisturaInsumo(m.membros), true);
  assert.match(F.htmlSubGrupo(m), /grupo mistura insumo e outros itens: consumo mostrado por mês/);
  assert.equal(F.grupoEhInsumo([]), false);
  const f = ls.find((l) => l.tipo === 'grupo' && l.grupoEquiv.id === 1);
  assert.doesNotMatch(F.htmlSubGrupo(f), /mistura/);
});

test('grupos: unidades diferentes não somam saldo/consumo/cobertura, não ficam críticos e seguem expansíveis', () => {
  const ls = F.aplicarFiltrosComGrupos(GI, fg(), 'filial', REF, IDX(), true);
  const u = ls.find((l) => l.tipo === 'grupo' && l.grupoEquiv.id === 2);
  assert.deepEqual(plain(F.unidadesDoGrupo(u.membros)), ['UN', 'CX']);
  assert.equal(u.unidadesDiferentes, true);
  assert.equal(u.saldo, null); assert.equal(u.consumoMedio, null); assert.equal(u.coberturaDias, null); assert.equal(u.custoMedio, null);
  assert.equal(u.saldoBruto, 104); assert.equal(u.valor, 380);
  assert.equal(F.ehCritico(u), false);
  assert.equal(u.membros.length, 2);
  assert.match(F.celulaGrupo(u, 'saldo'), /⚠<\/span> unidades diferentes \(UN, CX\)/);
  assert.match(F.celulaGrupo(u, 'saldo'), /title="[^"]*não soma/);
  assert.match(F.celulaGrupo(u, 'consumoMedio'), />—</);
  assert.match(F.celulaGrupo(u, 'coberturaDias'), />—</);
  // "só com saldo" usa a soma bruta para dizer se o grupo tem saldo
  assert.ok(F.aplicarFiltrosComGrupos(GI, filtro(), 'filial', REF, IDX(), true).some((l) => l.grupoEquiv && l.grupoEquiv.id === 2 && l.tipo === 'grupo'));
  assert.equal(F.linhaParaEstado(u).saldo, 104);
  assert.equal(F.linhaParaEstado(GI[0]), GI[0]);
  // ordenação por saldo/consumo/cobertura: o grupo sem soma vai para o fim
  const ord = F.ordenarLinhas(ls, 'saldo', 'desc');
  assert.equal(ord[ord.length - 1].grupoEquiv.id, 2);
});

test('grupos: filtros valem por produto antes de agrupar (soma só quem passou; cobertura com saldoFilial completo)', () => {
  const ls = F.aplicarFiltrosComGrupos(GI, fg({ local: '10' }), 'filial', REF, IDX(), true);
  const g = ls.find((l) => l.tipo === 'grupo' && l.grupoEquiv.id === 1 && l.filialSigla === 'HGO');
  assert.equal(g.saldo, 20);                              // só o local 10 (BRAVO 20 + DACONIL 0)
  assert.equal(g.saldoFilial, 30);                        // cobertura com o saldo da filial inteiro
  perto(g.coberturaDias, 10);
  // filial filtrada: só a linha da filial
  const hba = F.aplicarFiltrosComGrupos(GI, fg({ filial: 'HBA' }), 'filial', REF, IDX(), true).filter((l) => l.grupoEquiv && l.grupoEquiv.id === 1);
  assert.equal(hba.length, 1); assert.equal(hba[0].nProdutos, 1); assert.equal(hba[0].saldo, 50);
  // grupo GSB: aparece se ao menos um membro passa
  const epi = F.aplicarFiltrosComGrupos(GI, fg({ grupo: '9' }), 'filial', REF, IDX(), true);
  assert.equal(epi.length, 1); assert.equal(epi[0].tipo, 'grupo'); assert.equal(epi[0].nProdutos, 1); assert.equal(epi[0].produto, 'Mistura');
  // só com saldo olha o saldo SOMADO do grupo (DACONIL com 0 continua dentro)
  const comSaldo = F.aplicarFiltrosComGrupos(GI, filtro(), 'filial', REF, IDX(), true).find((l) => l.tipo === 'grupo' && l.grupoEquiv.id === 1 && l.filialSigla === 'HGO');
  assert.equal(comSaldo.nProdutos, 2);
  // só crítico: o grupo crítico entra como uma linha
  const crit = F.aplicarFiltrosComGrupos(GI, fg({ critico: true }), 'filial', REF, IDX(), true);
  assert.ok(crit.some((l) => l.tipo === 'grupo' && l.grupoEquiv.id === 1 && l.filialSigla === 'HGO'));
});

test('grupos: busca casa o nome do grupo (traz todos) ou um produto membro (traz só ele)', () => {
  const porNome = F.aplicarFiltrosComGrupos(GI, fg({ q: 'clorotalonil' }), 'produto', REF, IDX(), true);
  assert.equal(porNome.length, 1); assert.equal(porNome[0].nProdutos, 2);
  const porMembro = F.aplicarFiltrosComGrupos(GI, fg({ q: 'daconil' }), 'produto', REF, IDX(), true);
  assert.equal(porMembro.length, 1); assert.equal(porMembro[0].tipo, 'grupo'); assert.equal(porMembro[0].nProdutos, 1);
  const misto = F.aplicarFiltrosComGrupos(GI, fg({ q: 'fungicida bravo' }), 'produto', REF, IDX(), true);
  assert.equal(misto[0].nProdutos, 1);
  // sem agrupar: o nome do grupo também acha os produtos (soltos, com selo)
  const solto = F.aplicarFiltrosComGrupos(GI, fg({ q: 'clorotalonil' }), 'produto', REF, IDX(), false);
  assert.deepEqual(plain(solto.map((l) => l.idProduto).sort()), [101, 102]);
  assert.ok(solto.every((l) => l.grupoEquiv && l.grupoEquiv.nome === 'Fungicida clorotalonil'));
  // sem grupos: igual ao aplicarFiltros de antes
  assert.deepEqual(plain(F.aplicarFiltrosComGrupos(ITENS, filtro({ q: 'oleo' }), 'filial', REF, F.indexarGrupos([], ITENS), true)),
    plain(F.aplicarFiltros(ITENS, filtro({ q: 'oleo' }), 'filial', REF)));
});

test('grupos: toggle desligado lista soltos com selo; modo local nunca agrupa; grupo com 1 presente fica solto', () => {
  const off = F.aplicarFiltrosComGrupos(GI, fg(), 'filial', REF, IDX(), false);
  assert.ok(!off.some((l) => l.tipo === 'grupo'));
  assert.equal(off.filter((l) => l.grupoEquiv && l.grupoEquiv.id === 1).length, 3);   // 101 HGO, 102 HGO, 102 HBA
  assert.match(F.htmlSeloGrupo(off.find((l) => l.idProduto === 101)), /Fungicida clorotalonil/);
  assert.equal(F.htmlSeloGrupo({ produto: 'x' }), '');
  const loc = F.aplicarFiltrosComGrupos(GI, fg(), 'local', REF, IDX(), true);
  assert.ok(!loc.some((l) => l.tipo === 'grupo'));
  assert.equal(loc.length, GI.length);
  assert.ok(loc.filter((l) => l.idProduto === 101).every((l) => l.grupoEquiv.id === 1));
  const on = F.aplicarFiltrosComGrupos(GI, fg(), 'filial', REF, IDX(), true);
  const graxa = on.find((l) => l.idProduto === 401);
  assert.ok(graxa && graxa.tipo !== 'grupo' && graxa.grupoEquiv.id === 4);   // grupo inativo: solto com selo
  assert.deepEqual(plain(F.agruparLinhas([{ idProduto: 101 }], IDX(), 'local')), [{ idProduto: 101 }]);
});

test('grupos: hash retrocompatível (grupos=0 desliga; sem parâmetro = ligado)', () => {
  assert.equal(F.agruparDeHash(''), true);
  assert.equal(F.agruparDeHash('#saldo=1&ver=filial'), true);
  assert.equal(F.agruparDeHash('#saldo=1&ver=filial&grupos=0'), false);
  assert.equal(F.agruparDeHash('#grupos=0'), false);
  assert.equal(F.agruparDeHash('#grupos=1'), true);
  assert.equal(F.agruparDeHash('#q=grupos=0x'), true);
  assert.equal(F.hashComGrupos('#saldo=1&ver=filial', true), '#saldo=1&ver=filial');
  assert.equal(F.hashComGrupos('#saldo=1&ver=filial', false), '#saldo=1&ver=filial&grupos=0');
  assert.equal(F.hashComGrupos('#', false), '#grupos=0');
  // o estado antigo não muda com o parâmetro novo
  assert.deepEqual(plain(F.estadoDeHash('#saldo=1&ver=filial&grupos=0')), plain(F.estadoPadrao()));
  const h = F.hashComGrupos(F.hashDeEstado(F.estadoDeHash('#ver=produto&grupos=0')), F.agruparDeHash('#ver=produto&grupos=0'));
  assert.equal(h, '#saldo=1&ver=produto&grupos=0');
});

// ── Unidades equivalentes 1:1 (KG ≡ LT) ──
test('unidades: normalizarUnidade e familiaUnidade (aliases de massa/volume; desconhecida = classe própria)', () => {
  assert.equal(F.normalizarUnidade(' kg. '), 'KG');
  assert.equal(F.normalizarUnidade('Lt'), 'LT');
  assert.equal(F.normalizarUnidade(null), '');
  for (const u of ['KG', 'Kg', 'kgs', 'QUILO', 'quilos', 'Kilo', 'KILOS', ' kg ']) assert.deepEqual(plain(F.familiaUnidade(u)).rotulo, 'kg', u);
  for (const u of ['L', 'l', 'LT', 'lt ', 'LITRO', 'Litros', 'LTS', 'Lt.']) assert.deepEqual(plain(F.familiaUnidade(u)).rotulo, 'L', u);
  assert.equal(F.familiaUnidade('KG').classe, F.familiaUnidade('LT').classe);
  assert.equal(F.familiaUnidade('LT').classe, F.familiaUnidade('lt ').classe);
  assert.notEqual(F.familiaUnidade('UN').classe, F.familiaUnidade('CX').classe);
  assert.notEqual(F.familiaUnidade('ML').classe, F.familiaUnidade('LT').classe);   // ML não é 1:1 com L
  assert.notEqual(F.familiaUnidade('TN').classe, F.familiaUnidade('KG').classe);
  assert.equal(F.familiaUnidade('un').rotulo, 'UN');
});

test('unidades: unidadesCompativeis (mesma classe soma; rótulos canônicos na ordem da tabela)', () => {
  const uc = (xs) => plain(F.unidadesCompativeis(xs));
  assert.deepEqual(uc(['KG']), { ok: true, rotulo: 'kg' });
  assert.deepEqual(uc(['LT']), { ok: true, rotulo: 'L' });
  assert.deepEqual(uc(['KG', 'LT']), { ok: true, rotulo: 'kg/L' });
  assert.deepEqual(uc(['litro', 'Kg']), { ok: true, rotulo: 'kg/L' });          // ordem da tabela, não da lista
  assert.deepEqual(uc(['KG', 'QUILO', 'kgs']), { ok: true, rotulo: 'kg' });
  assert.deepEqual(uc(['LT', 'LITRO', 'LTS', ' l ']), { ok: true, rotulo: 'L' });
  assert.deepEqual(uc(['UN', 'un ']), { ok: true, rotulo: 'UN' });
  assert.deepEqual(uc(['KG', 'UN']), { ok: false, rotulo: null });
  assert.deepEqual(uc(['UN', 'CX']), { ok: false, rotulo: null });
  assert.deepEqual(uc(['LT', 'ML']), { ok: false, rotulo: null });
  assert.deepEqual(uc(['KG', '']), { ok: false, rotulo: null });
  assert.deepEqual(uc([]), { ok: true, rotulo: '' });
});

test('unidades: rotuloUnidadeGrupo preserva a grafia única, usa o canônico se misturar e null se incompatível', () => {
  const r = (...us) => F.rotuloUnidadeGrupo(us.map((unidade) => ({ unidade })));
  assert.equal(r('LT', 'lt '), 'LT');           // mesma grafia normalizada → a do 1º membro
  assert.equal(r('Lt', 'LT'), 'Lt');
  assert.equal(r('LT', 'LITRO', 'LTS'), 'L');
  assert.equal(r('KG', 'QUILO'), 'kg');
  assert.equal(r('KG', 'LT'), 'kg/L');
  assert.equal(r('KG', 'UN'), null);
  assert.equal(r('UN', 'CX'), null);
  assert.equal(F.rotuloUnidadeGrupo([]), '');
});

// Fixture local: KG + LT (ureia líquida × ureia), só massa, só volume e KG + UN.
const GU = [
  it({ idProduto: 501, produto: 'UREIA GRANULADA', idGrupo: 18, grupo: 'OUTROS INSUMOS AGRICOLAS', unidade: 'Kg', saldo: 40, valor: 400, consumo: 0, consumoFilial: 365 }),
  it({ idProduto: 502, produto: 'UREIA LIQUIDA', idGrupo: 18, grupo: 'OUTROS INSUMOS AGRICOLAS', unidade: ' LT ', saldo: 20, valor: 100, consumo: 0, consumoFilial: 365 }),
  it({ idProduto: 503, produto: 'UREIA LIQUIDA 2', idGrupo: 18, grupo: 'OUTROS INSUMOS AGRICOLAS', unidade: 'litro', saldo: 30, valor: 150, consumo: 0, consumoFilial: 730 }),
  it({ idProduto: 601, produto: 'CAL A', idGrupo: 18, grupo: 'OUTROS INSUMOS AGRICOLAS', unidade: 'KG', saldo: 10, valor: 10, consumo: 0, consumoFilial: 365 }),
  it({ idProduto: 602, produto: 'CAL B', idGrupo: 18, grupo: 'OUTROS INSUMOS AGRICOLAS', unidade: 'QUILO', saldo: 5, valor: 5, consumo: 0, consumoFilial: 365 }),
  it({ idProduto: 701, produto: 'OLEO A', unidade: 'LT', saldo: 4, valor: 40, consumo: 0, consumoFilial: 365 }),
  it({ idProduto: 702, produto: 'OLEO B', unidade: 'lt ', saldo: 6, valor: 60, consumo: 0, consumoFilial: 365 }),
  it({ idProduto: 703, produto: 'OLEO C', unidade: 'LTS', saldo: 1, valor: 10, consumo: 0, consumoFilial: 365 }),
  it({ idProduto: 801, produto: 'SEMENTE KG', unidade: 'KG', saldo: 8, valor: 80, consumo: 0, consumoFilial: 365 }),
  it({ idProduto: 802, produto: 'SEMENTE SACO', unidade: 'UN', saldo: 2, valor: 20, consumo: 0, consumoFilial: 12 }),
];
const GRUPOS_U = [
  { id: 11, nome: 'Ureia', produtos: [501, 502, 503] },
  { id: 12, nome: 'Cal', produtos: [601, 602] },
  { id: 13, nome: 'Óleo', produtos: [701, 702] },
  { id: 14, nome: 'Óleo misto', produtos: [703] },
  { id: 15, nome: 'Semente', produtos: [801, 802] },
];

test('grupos: KG + LT somam 1:1 (saldo, consumo, cobertura) e mostram "kg/L" sem aviso', () => {
  const ls = F.aplicarFiltrosComGrupos(GU, fg(), 'filial', REF, F.indexarGrupos(GRUPOS_U, GU), true);
  const g = ls.find((l) => l.tipo === 'grupo' && l.grupoEquiv.id === 11);
  assert.equal(g.unidadesDiferentes, false);
  assert.equal(g.unidade, 'kg/L');
  assert.deepEqual(plain(g.unidades), ['KG', 'LT', 'LITRO']);
  assert.equal(g.saldo, 90); assert.equal(g.valor, 650);
  assert.equal(g.consumoFilial, 365 + 365 + 730); assert.equal(g.saldoFilial, 90);
  assert.equal(g.baseConsumo, 'ano');                       // grupo 18 é insumo
  perto(g.consumoMedio, 1460);
  perto(g.coberturaDias, 90 / (1460 / 365));                // 22,5 d
  assert.equal(F.ehCritico(g), true);
  const cel = F.celulaGrupo(g, 'saldo');
  assert.match(cel, /90/); assert.match(cel, /kg\/L/); assert.doesNotMatch(cel, /⚠|unidades diferentes/);
  assert.doesNotMatch(F.celulaGrupo(g, 'consumoMedio'), />—</);
  assert.doesNotMatch(F.htmlSubGrupo(g), /unidades diferentes/);
  const csv = F.gerarCsvGrupos(ls, 'filial');
  assert.ok(csv.includes('"Grupo equivalente: Ureia";"";"OUTROS INSUMOS AGRICOLAS";"HGO";"3 locais";90;"kg/L"'));
});

test('grupos: só massa → "kg"; só volume com a mesma grafia preserva; grafias de volume misturadas → "L"', () => {
  const idx = F.indexarGrupos([...GRUPOS_U.slice(0, 2), { id: 13, nome: 'Óleo', produtos: [701, 702, 703] }, GRUPOS_U[4]], GU);
  const ls = F.aplicarFiltrosComGrupos(GU, fg(), 'filial', REF, idx, true);
  const cal = ls.find((l) => l.tipo === 'grupo' && l.grupoEquiv.id === 12);
  assert.equal(cal.unidadesDiferentes, false); assert.equal(cal.unidade, 'kg'); assert.equal(cal.saldo, 15);
  const oleo = ls.find((l) => l.tipo === 'grupo' && l.grupoEquiv.id === 13);
  assert.equal(oleo.unidadesDiferentes, false); assert.equal(oleo.unidade, 'L'); assert.equal(oleo.saldo, 11);
  // LT + 'lt ' (mesma grafia normalizada) → mantém a do 1º membro
  const so = F.aplicarFiltrosComGrupos(GU, fg(), 'filial', REF, F.indexarGrupos(GRUPOS_U, GU), true)
    .find((l) => l.tipo === 'grupo' && l.grupoEquiv.id === 13);
  assert.equal(so.unidade, 'LT'); assert.equal(so.saldo, 10);
});

test('1:1: somaUmPraUm só quando o grupo soma kg com L', () => {
  assert.equal(F.somaUmPraUm(['KG', 'LT']), true);
  assert.equal(F.somaUmPraUm(['Kg', ' LT ', 'litro']), true);
  assert.equal(F.somaUmPraUm(['KG', 'QUILO']), false);           // só massa
  assert.equal(F.somaUmPraUm(['LT', 'LTS']), false);             // só volume
  assert.equal(F.somaUmPraUm(['KG', 'UN']), false);              // incompatível
  assert.equal(F.somaUmPraUm(['LT', 'ML']), false);
  assert.equal(F.somaUmPraUm(['KG', 'TN']), false);
  assert.equal(F.somaUmPraUm(['KG', '']), false);                // sem unidade
  assert.equal(F.somaUmPraUm(['KG', null]), false);
  assert.equal(F.somaUmPraUm([]), false);
  assert.equal(F.somaUmPraUm(undefined), false);
});

test('1:1: rótulo visível "soma 1:1" no saldo do grupo KG + LT (tabela e card usam celulaGrupo)', () => {
  const ls = F.aplicarFiltrosComGrupos(GU, fg(), 'filial', REF, F.indexarGrupos(GRUPOS_U, GU), true);
  const g = ls.find((l) => l.tipo === 'grupo' && l.grupoEquiv.id === 11);
  const cel = F.celulaGrupo(g, 'saldo');
  assert.match(cel, /90 <span class="muted">kg\/L<\/span> <span class="selo-11"[^>]*>soma 1:1/);
  assert.match(cel, /1 L = 1 kg/);                               // explicação (title + leitor de tela)
  assert.match(F.htmlSelo11(g), /class="selo-11"/);
  // desktop: a linha do grupo usa celulaGrupo(l, c.campo); celular: o card usa celulaGrupo(l, 'saldo')
  assert.match(html, /c\.campo === 'produto' \? htmlNomeGrupo\(l, ab, String\(i\)\) : celulaGrupo\(l, c\.campo\)/);
  assert.match(html, /<span class="k">Saldo somado<\/span><span class="v">\$\{celulaGrupo\(l, 'saldo'\)\}/);
  // membros (expandido) mantêm a unidade original
  const kg = g.membros.find((m) => m.idProduto === 501), lt = g.membros.find((m) => m.idProduto === 502);
  assert.match(F.celula(kg, 'saldo'), /<span class="muted">Kg<\/span>/);
  assert.match(F.celula(lt, 'saldo'), /<span class="muted"> LT <\/span>|<span class="muted">LT<\/span>/);
  assert.doesNotMatch(F.celula(kg, 'saldo'), /1:1/);
});

test('1:1: sem selo em grupos de unidade única ou incompatíveis; nunca NaN', () => {
  const idx = F.indexarGrupos([...GRUPOS_U.slice(0, 2), { id: 13, nome: 'Óleo', produtos: [701, 702, 703] }, GRUPOS_U[4]], GU);
  const ls = F.aplicarFiltrosComGrupos(GU, fg(), 'filial', REF, idx, true);
  for (const id of [12, 13, 15]){
    const g = ls.find((l) => l.tipo === 'grupo' && l.grupoEquiv.id === id);
    assert.ok(g, 'grupo ' + id);
    assert.equal(F.htmlSelo11(g), '');
    assert.doesNotMatch(F.celulaGrupo(g, 'saldo'), /1:1/);
    for (const c of ['saldo', 'custoMedio', 'consumoMedio', 'coberturaDias']) assert.doesNotMatch(F.celulaGrupo(g, c), /NaN|undefined/);
  }
  assert.match(F.celulaGrupo(ls.find((l) => l.grupoEquiv && l.grupoEquiv.id === 15 && l.tipo === 'grupo'), 'saldo'), /unidades diferentes \(KG, UN\)/);
  assert.equal(F.htmlSelo11(null), '');
  assert.equal(F.htmlSelo11(it({ unidade: 'KG' })), '');           // produto solto nunca leva selo
});

test('1:1: modal de grupos, legenda e "O que está fora?" explicam a soma', () => {
  assert.match(F.textoNota11(['KG', 'LT']), /mistura massa e volume \(KG, LT\).*1 L = 1 kg.*kg\/L/);
  assert.match(html, /else if \(somaUmPraUm\(linhas\.map\(p => p\.unidade\)\)\) h \+= `<p class="g-nota-11"/);
  assert.match(html, /somaUmPraUm\(presentes\.map\(p => p\.unidade\)\)\) h \+= `<p class="g-nota-11"/);
  assert.match(html, /class="legenda-11"><span class="selo-11">soma 1:1<\/span>[^<]*1 L = 1 kg/);
  assert.match(html, /id="legendaUmPraUm"><strong>Grupos equivalentes com kg e L somam 1:1<\/strong> \(1 L = 1 kg\)/);
});

test('grupos: KG + UN continua com aviso, sem soma e sem crítico', () => {
  const ls = F.aplicarFiltrosComGrupos(GU, fg(), 'filial', REF, F.indexarGrupos(GRUPOS_U, GU), true);
  const s = ls.find((l) => l.tipo === 'grupo' && l.grupoEquiv.id === 15);
  assert.equal(s.unidadesDiferentes, true);
  assert.equal(s.unidade, null);
  assert.equal(s.saldo, null); assert.equal(s.consumoMedio, null); assert.equal(s.coberturaDias, null);
  assert.equal(s.saldoBruto, 10);
  assert.equal(F.ehCritico(s), false);
  assert.match(F.celulaGrupo(s, 'saldo'), /⚠<\/span> unidades diferentes \(KG, UN\)/);
});

test('grupos: aviso de unidades do modal usa unidadesCompativeis (KG + LT não avisa)', () => {
  // Estrutura tolerante a espaços: a condição do aviso no modal é unidadesCompativeis(...).ok.
  assert.match(html, /if\s*\(\s*!\s*unidadesCompativeis\s*\(\s*linhas\s*\.\s*map\s*\(\s*p\s*=>\s*p\s*\.\s*unidade\s*\)\s*\)\s*\.\s*ok\s*\)\s*h\s*\+=\s*`<p class="g-aviso">/);
  assert.doesNotMatch(html, /if\s*\(\s*unid\s*\.\s*length\s*>\s*1\s*\)/);
  // Comportamento da condição: KG + LT não avisa; KG + UN avisa.
  const avisa = (...us) => !F.unidadesCompativeis(us).ok;
  assert.equal(avisa('KG', 'LT'), false);
  assert.equal(avisa('Kg', ' LT ', 'litro'), false);
  assert.equal(avisa('KG', 'UN'), true);
});

test('grupos: CSV mantém os cabeçalhos e acrescenta "Grupo equivalente"; linha do grupo + produtos; injeção de fórmula', () => {
  const ls = F.aplicarFiltrosComGrupos(GI, fg({ filial: 'HGO' }), 'filial', REF, IDX(), true);
  const c = F.gerarCsvGrupos(ls, 'filial');
  assert.equal(c.charCodeAt(0), 0xFEFF);
  const linhas = c.slice(1).trimEnd().split('\r\n');
  const cabAntigo = F.gerarCsv([], 'filial').slice(1).trimEnd();
  assert.equal(linhas[0], cabAntigo + ';"Grupo equivalente"');
  const iG = linhas.findIndex((l) => l.startsWith('"Grupo equivalente: Fungicida clorotalonil";"";"DEFENSIVOS";"HGO";"3 locais";30;"LT"'));
  assert.ok(iG > 0, 'linha do grupo');
  assert.ok(linhas[iG].endsWith(';"ano";10;"Fungicida clorotalonil"'));
  assert.ok(linhas[iG + 1].endsWith(';"Fungicida clorotalonil"') && linhas[iG + 2].endsWith(';"Fungicida clorotalonil"'));
  assert.ok(linhas.some((l) => l.startsWith('"Grupo equivalente: Luva nitrílica";"";"EPI";"HGO";"2 locais";;"UN, CX";;380;')));
  assert.ok(linhas.some((l) => l.startsWith('"GRAXA SOLTA"') && l.endsWith(';"Só um presente"')));
  const inj = F.gerarCsvGrupos([{ produto: 'x', idProduto: 1, grupo: 'g', grupoEquiv: { id: 9, nome: '=cmd()' } }], 'produto');
  assert.ok(inj.includes(';"\'=cmd()"\r\n'));
  // sem grupos: mesmas colunas de antes + a nova vazia
  const sem = F.gerarCsvGrupos(F.aplicarFiltros(ITENS, filtro({ q: 'oleo' }), 'filial', REF), 'filial').slice(1).trimEnd().split('\r\n');
  const antes = F.gerarCsv(F.aplicarFiltros(ITENS, filtro({ q: 'oleo' }), 'filial', REF), 'filial').slice(1).trimEnd().split('\r\n');
  assert.deepEqual(sem.slice(1), antes.slice(1).map((l) => l + ';""'));
});

test('grupos: validação do nome no cliente (limites, espaços, caixa, duplicado)', () => {
  assert.deepEqual(plain(F.validarNomeGrupo('  Fungicida   novo ', GRUPOS)), { ok: true, nome: 'Fungicida novo', erro: '' });
  assert.equal(F.validarNomeGrupo('', GRUPOS).erro, 'Informe o nome do grupo.');
  assert.equal(F.validarNomeGrupo('   ', GRUPOS).ok, false);
  assert.match(F.validarNomeGrupo('a', GRUPOS).erro, /pelo menos 2/);
  assert.equal(F.validarNomeGrupo('ab', GRUPOS).ok, true);
  assert.equal(F.validarNomeGrupo('x'.repeat(80), GRUPOS).ok, true);
  assert.match(F.validarNomeGrupo('x'.repeat(81), GRUPOS).erro, /80/);
  assert.match(F.validarNomeGrupo(' FUNGICIDA  clorotalonil', GRUPOS).erro, /Já existe um grupo chamado “Fungicida clorotalonil”/);
  assert.equal(F.validarNomeGrupo('Fungicida Clorotalonil', GRUPOS, 1).ok, true);   // renomear o próprio (só caixa)
  assert.equal(F.validarNomeGrupo(null, []).ok, false);
});

test('grupos: validação da seleção (mínimo 2, dedupe, já agrupado, sugestão de adicionar ao existente)', () => {
  const idx = IDX();
  const ok = F.validarSelecaoGrupo([501, '502', 501], idx);
  assert.equal(ok.ok, true); assert.deepEqual(plain(ok.produtos), [501, 502]);
  const um = F.validarSelecaoGrupo([501], idx);
  assert.equal(um.ok, false); assert.equal(um.erro, 'Selecione pelo menos 2 produtos.');
  const sug = F.validarSelecaoGrupo([501, 101, 502], idx);
  assert.equal(sug.ok, false);
  assert.match(sug.erro, /já está no grupo “Fungicida clorotalonil”/);
  assert.equal(sug.sugestaoAdicionar.id, 1); assert.deepEqual(plain(sug.livres), [501, 502]);
  const dois = F.validarSelecaoGrupo([101, 201, 501], idx);
  assert.equal(dois.sugestaoAdicionar, null); assert.match(dois.erro, /2 produtos já estão em outros grupos/);
  const soAgrupados = F.validarSelecaoGrupo([101, 102], idx);
  assert.equal(soAgrupados.ok, false); assert.equal(soAgrupados.sugestaoAdicionar, null);
  assert.match(F.validarSelecaoGrupo(Array.from({ length: 51 }, (_, i) => 1000 + i), idx).erro, /máximo de 50|no máximo 50/);
});

test('grupos: permissões e tabela ausente (o que aparece para cada usuário)', () => {
  const base = { ok: true, tabelaDisponivel: true, podeEditar: false, nGrupos: 2, nAtivos: 2 };
  // não-admin: consulta (botão Grupos + toggle), sem seleção nem edição
  assert.deepEqual(plain(F.estadoRecursoGrupos(base)), { botaoGrupos: true, aviso: '', selecionar: false, editar: false, toggle: true });
  assert.equal(F.estadoRecursoGrupos({ ...base, nGrupos: 0, nAtivos: 0 }).botaoGrupos, false);
  // admin com tabela
  assert.deepEqual(plain(F.estadoRecursoGrupos({ ...base, podeEditar: true, nGrupos: 0, nAtivos: 0 })), { botaoGrupos: true, aviso: '', selecionar: true, editar: true, toggle: false });
  // tabela ausente: admin vê o aviso e não seleciona; os demais não veem nada
  const adm = F.estadoRecursoGrupos({ ...base, tabelaDisponivel: false, podeEditar: true, nGrupos: 0, nAtivos: 0 });
  assert.equal(adm.botaoGrupos, true); assert.equal(adm.selecionar, false); assert.equal(adm.editar, false);
  assert.equal(adm.aviso, 'Grupos de produtos equivalentes ainda não foram habilitados no servidor.');
  assert.deepEqual(plain(F.estadoRecursoGrupos({ ...base, tabelaDisponivel: false, nGrupos: 0, nAtivos: 0 })), { botaoGrupos: false, aviso: '', selecionar: false, editar: false, toggle: false });
  // GET falhou / proxy antigo: nada aparece
  assert.deepEqual(plain(F.estadoRecursoGrupos({ ok: false, podeEditar: true })), { botaoGrupos: false, aviso: '', selecionar: false, editar: false, toggle: false });
  assert.deepEqual(plain(F.estadoRecursoGrupos(undefined)), { botaoGrupos: false, aviso: '', selecionar: false, editar: false, toggle: false });
});

test('grupos: mensagens de erro da API em pt-BR', () => {
  const e = (status, message) => Object.assign(new Error(message || 'Erro na requisição'), { status });
  assert.equal(F.mensagemErroGrupos(e(403, 'Somente admin')), 'Somente administradores podem alterar grupos.');
  assert.equal(F.mensagemErroGrupos(e(503, 'Recurso ainda não habilitado')), 'Grupos de produtos equivalentes ainda não foram habilitados no servidor.');
  assert.equal(F.mensagemErroGrupos(e(409, 'O produto "X" (cód. 1) já está no grupo "Y".')), 'O produto "X" (cód. 1) já está no grupo "Y".');
  assert.equal(F.mensagemErroGrupos(e(400, 'Escolha pelo menos 2 produtos diferentes.')), 'Escolha pelo menos 2 produtos diferentes.');
  assert.match(F.mensagemErroGrupos(e(502)), /não conseguiu gravar agora \(erro 502\)/);
  assert.match(F.mensagemErroGrupos(new Error('Failed to fetch')), /Não consegui falar com o servidor/);
  assert.match(F.mensagemErroGrupos(e(401)), /sessão expirou/);
});

test('grupos: busca de produtos para adicionar (nome/código, sem os do próprio grupo, outro grupo desabilitado)', () => {
  const prods = F.produtosDoEstoque(GI);
  assert.equal(prods.size, 7);
  assert.equal(prods.get(101).saldo, 30);
  const r = F.buscarProdutosParaGrupo(prods, 'luva', IDX(), 1, 20);
  assert.deepEqual(plain(r.map((p) => p.idProduto)), [202, 201]);   // ordem pt-BR do nome (CX antes de M)
  assert.ok(r.every((p) => p.desabilitado && p.grupoAtual === 'Luva nitrílica'));
  assert.equal(F.buscarProdutosParaGrupo(prods, 'daconil', IDX(), 1, 20).length, 0);     // já é do próprio grupo
  const livres = F.buscarProdutosParaGrupo(F.produtosDoEstoque([...GI, it({ idProduto: 777, produto: 'GRAXA LIVRE' })]), 'graxa', IDX(), 1, 20);
  assert.deepEqual(plain(livres.map((p) => [p.idProduto, p.desabilitado])), [[777, false], [401, true]]);   // livres primeiro
  assert.deepEqual(plain(F.buscarProdutosParaGrupo(prods, '401', IDX(), 1, 20).map((p) => p.idProduto)), [401]);
  assert.equal(F.buscarProdutosParaGrupo(prods, 'g', IDX(), 1, 20).length, 0);           // 1 letra não busca
  assert.equal(F.buscarProdutosParaGrupo(prods, '  ', IDX(), 1, 20).length, 0);
});

test('grupos: marcação — linha do grupo com botão aria-expanded, ícone, nome e selo; sem extrato no grupo', () => {
  const ls = F.aplicarFiltrosComGrupos(GI, fg(), 'filial', REF, IDX(), true);
  const g = ls.find((l) => l.tipo === 'grupo' && l.grupoEquiv.id === 1 && l.filialSigla === 'HGO');
  const h = F.htmlNomeGrupo(g, false, '3');
  assert.match(h, /<button type="button" class="grp-toggle" data-tg="3" aria-expanded="false">/);
  assert.match(h, /class="grp-icone"/);
  assert.match(h, /<span class="prod-nome">Fungicida clorotalonil<\/span> <span class="selo-n">2 produtos<\/span>/);
  assert.match(F.htmlNomeGrupo(g, true, '3'), /aria-expanded="true"/);
  assert.match(F.htmlNomeGrupo({ ...g, produto: '<b>x</b>' }, false, '1'), /&lt;b&gt;x&lt;\/b&gt;/);
  assert.match(F.celulaGrupo(g, 'coberturaDias'), /cob-tag">crítico</);
  // marcação da página: barra de grupos, toggle, seleção e modal acessível
  assert.match(html, /id="fAgrupar" aria-pressed="true"/);
  assert.match(html, /id="btnGrupos" aria-haspopup="dialog"/);
  assert.match(html, /id="btnSelecionar" aria-pressed="false"/);
  assert.match(html, /id="barraSelecao" role="region"/);
  assert.match(html, /id="avisoGrupos" role="status" aria-live="polite"/);
  assert.match(html, /role="dialog" aria-modal="true" aria-labelledby="gTitulo"/);
  assert.match(html, /'\/gsb\/estoque\/grupos'/);
  assert.match(html, /grp-toggle-card" data-tg="\$\{i\}" aria-expanded=/);
  // a linha do grupo não é focável como linha de extrato (só o botão); os produtos são
  assert.match(html, /<tr class="grupo-linha\$\{/);
  assert.doesNotMatch(html, /<tr class="grupo-linha[^>]*tabindex/);
  // nenhuma chave nova no front
  assert.doesNotMatch(html, /service_role|apikey|eyJ[A-Za-z0-9_-]{20,}/i);
});

test('grupos: só admin com tabela vê controles de edição (o front só esconde; o servidor manda)', () => {
  // seleção e "Agrupar…" dependem de estadoRecursoGrupos(...).selecionar; edição no modal de .editar
  assert.match(html, /\$\('btnSelecionar'\)\.classList\.toggle\('hidden', !r\.selecionar\)/);
  assert.match(html, /if \(!estadoRecursoGrupos\(recursoGruposAtual\(\)\)\.selecionar\) return;/);
  assert.match(html, /if \(!r\.editar\) return h;/);
  assert.match(html, /if \(r\.editar\) h \+= `<button type="button" class="btn-x" data-g-acao="remover"/);
  // GET dos grupos em paralelo aos saldos e sem derrubar o painel
  assert.match(html, /const pGrupos = carregarGrupos\(\);/);
  assert.ok(html.indexOf('const pGrupos = carregarGrupos();') < html.indexOf("await api('/gsb/estoque/saldos')"));
});

test('extrato: aviso "falta movimento antes" (texto, não lacuna do GSB)', () => {
  // badge, tooltip do badge, nota, tooltip do gráfico e cabeçalho do CSV
  assert.match(html, />⚠ falta movimento antes<\/span>/);
  assert.match(html, /mas o GSB registrou ' \+ fmtNum\(m\.saldo, 3\) \+ ': algum movimento anterior a este não chegou à base do painel \(cópia do GSB\)\./);
  assert.match(html, /'movimento' : 'movimentos'\} com movimento faltando antes: o saldo registrado pelo GSB não bate com o saldo anterior \+ a quantidade porque algum lançamento não chegou à base do painel\. O saldo exibido é o do GSB; o consumo do período pode estar menor\./);
  assert.ok(html.includes("m.lacuna ? ' · ⚠ falta movimento antes' : ''"));
  assert.ok(html.includes("'Falta movimento antes'];"));
  // textos antigos não voltam
  assert.ok(!html.includes('O kardex do GSB tem ~5% de buracos'));
  assert.ok(!/lacuna no kardex/i.test(html));
  assert.ok(!html.includes("' · ⚠ lacuna'"));
});
