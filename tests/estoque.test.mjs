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
  'textoLegendaConsumo','textoBaseConsumo','somarLinhas','agregarPorFilial','tituloCobertura','subCabecalhoConsumo'];
function extrairConst(nome){
  const ini = html.indexOf(`const ${nome} =`);
  assert.ok(ini >= 0, `const ${nome} não encontrada`);
  return html.slice(ini, html.indexOf(';\n', ini) + 1);
}
const ctx = vm.createContext({});
vm.runInContext([extrairConst('GRUPOS_INSUMO'), ...nomes.map(extrair)].join('\n') + '\nthis.GRUPOS_INSUMO = GRUPOS_INSUMO; var S = { ver: "local" };', ctx);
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
  assert.equal(F.celula({ filialSigla: 'HGO', siglaLocal: 'ALMX', local: 'Almox <1>' }, 'local'), '<span class="nowrap">HGO</span> · ALMX - Almox &lt;1&gt;');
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
  assert.deepEqual(plain(e), { f: { filial: 'HGO', local: '', grupo: '3', q: 'óleo hid', saldo: true, parados: 180 }, ver: 'produto', ord: 'valor', dir: 'desc' });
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
  assert.equal(F.celula({ ...hgo }, 'local'), '<span class="nowrap">HGO</span> · 2 locais');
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
