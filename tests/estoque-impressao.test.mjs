// Impressão da lista de estoque para conferência (estoque.html): botão, bloco #impressaoConferencia,
// CSS de @media print e as funções puras linhasImpressao / htmlImpressao.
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
function extrairConst(nome){
  const ini = html.indexOf(`const ${nome} =`);
  assert.ok(ini >= 0, `const ${nome} não encontrada`);
  return html.slice(ini, html.indexOf(';\n', ini) + 1);
}
const nomes = ['esc', 'num', 'fmtNum', 'fmtMoeda', 'rotuloLocal', 'rotuloFilialLocal', 'normalizarUnidade', 'familiaUnidade',
  'unidadesCompativeis', 'somaUmPraUm', 'textoUnidadesDiferentes', 'textoOuTraco', 'linhasImpressao', 'htmlImpressao', 'fmtAgora'];
const ctx = vm.createContext({});
vm.runInContext([extrairConst('EQUIVALENCIA_UNIDADES'), extrairConst('ROTULO_VER'), ...nomes.map(extrair)].join('\n')
  + '\nthis.ROTULO_VER = ROTULO_VER;', ctx);
const F = ctx;
const plain = (o) => JSON.parse(JSON.stringify(o));

// bloco <style> principal (o único do estoque.html) e o trecho @media print
const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
const ini = css.indexOf('@media print{');
let fim = css.indexOf('{', ini), prof = 0;
for (; fim < css.length; fim++){ if (css[fim] === '{') prof++; else if (css[fim] === '}' && --prof === 0) break; }
const print = css.slice(ini, fim + 1);

const prod = (o) => ({ produto: 'ÓLEO 15W40', idProduto: 1, filialSigla: 'HGO', siglaLocal: 'ALMX', local: 'Almoxarifado',
  saldo: 10, unidade: 'LT', custoMedio: 20, ...o });

test('botão 🖨 Imprimir ao lado do Exportar CSV, chamando a impressão', () => {
  const barra = html.slice(html.indexOf('<div class="tabela-barra">'), html.indexOf('id="gruposBarra"'));
  assert.match(barra, /id="btnCsv"[\s\S]*?<\/button>\s*<button type="button"[^>]*id="btnImprimir"/);
  assert.match(barra, /id="btnImprimir"[^>]*>[\s\S]*?🖨[\s\S]*?Imprimir<\/span><\/button>/);
  assert.match(html, /\$\('btnImprimir'\)\.addEventListener\('click', \(\) => \{ preencherImpressao\(\); window\.print\(\); \}\);/);
  assert.match(html, /window\.addEventListener\('beforeprint', preencherImpressao\);/);
  // o bloco é alimentado pela lista atual (filtrada/agrupada) e pelo modo "Ver por"
  assert.match(html, /htmlImpressao\(linhasImpressao\(S\.linhas, S\.ver\)/);
});

test('bloco #impressaoConferencia existe, fica fora do <main> e oculto na tela', () => {
  assert.match(html, /<\/main>\s*(<!--[^]*?-->\s*)?<div id="impressaoConferencia" class="impressao-conferencia"><\/div>/);
  const foraDoPrint = css.slice(0, ini) + css.slice(fim + 1);
  assert.match(foraDoPrint, /\.impressao-conferencia\{display:none;\}/);
});

test('@media print: A4, só o bloco aparece; controles ocultos; thead repetido e sem linha partida', () => {
  assert.ok(ini >= 0, '@media print ausente');
  assert.match(print, /@page\{size:A4;/);
  assert.match(print, /body > :not\(#impressaoConferencia\)\{display:none !important;\}/);
  for (const sel of ['header.app', '.filtros', '.chips', '.kpis', '.grafico', '.tabela-barra', '.grupos-barra', '.barra-selecao',
    '.tabela-wrap', '.cards-lista', '.mais-wrap', '.legenda', '.modal-fundo', '.aviso-erro', '.aviso-grupos', '#carregando']){
    const regra = print.slice(0, print.indexOf('{display:none !important;}', print.indexOf(sel)));
    assert.ok(print.includes(sel) && regra.length > 0, 'não oculta ' + sel);
  }
  assert.match(print, /\.impressao-conferencia\{display:block !important;/);
  assert.match(print, /color:#000 !important/);
  assert.match(print, /\.imp-tabela thead\{display:table-header-group;\}/);
  assert.match(print, /break-inside:avoid; page-break-inside:avoid;/);
  // Firefox só imprime a 1ª página com overflow escondido no html/body
  assert.match(print, /html, body\{overflow:visible !important;/);
});

test('htmlImpressao: cabeçalho de conferência e colunas Produto / Quantidade / Preço; rodapé de assinatura', () => {
  const h = F.htmlImpressao(F.linhasImpressao([prod({})], 'filial'),
    { filial: 'HGO', ver: F.ROTULO_VER.filial, filtros: 'Busca: “óleo”', geradoEm: '22/12/2026, 10:30' });
  assert.match(h, /<h1>Lista de estoque para conferência<\/h1>/);
  assert.match(h, /<dt>Filial<\/dt><dd>HGO<\/dd>/);
  assert.match(h, /<dt>Ver por<\/dt><dd>Produto por filial<\/dd>/);
  assert.match(h, /<dt>Filtros<\/dt><dd>Busca: “óleo”<\/dd>/);
  assert.match(h, /<dt>Gerado em<\/dt><dd>22\/12\/2026, 10:30<\/dd>/);
  assert.match(h, /<dt>Itens<\/dt><dd>1<\/dd>/);
  assert.match(h, /<thead><tr><th scope="col">Produto<\/th><th scope="col" class="imp-num">Quantidade<\/th><th scope="col" class="imp-num">Preço<\/th><\/tr><\/thead>/);
  assert.match(h, /<span class="imp-prod">ÓLEO 15W40<\/span><span class="imp-det">cód\. 1 · HGO · ALMX - Almoxarifado<\/span>/);
  assert.match(h, /<td class="imp-num">10 <span class="imp-unid">LT<\/span><\/td><td class="imp-num">R\$ 20,00<\/td>/);
  assert.match(h, /Conferente \(nome e assinatura\)/);
  assert.match(h, /Data da conferência/);
  assert.match(F.fmtAgora(new Date(2026, 11, 22, 9, 5)), /^22\/12\/2026,? 09:05$/);
});

test('lista vazia → mensagem; nunca tabela vazia', () => {
  assert.deepEqual(plain(F.linhasImpressao([], 'filial')), []);
  assert.deepEqual(plain(F.linhasImpressao(null, 'filial')), []);
  const h = F.htmlImpressao([], {});
  assert.match(h, /Nenhum item para conferência com os filtros atuais\./);
  assert.doesNotMatch(h, /<table/);
  assert.doesNotMatch(h, /undefined|NaN|null/);
  assert.match(h, /<dt>Filial<\/dt><dd>—<\/dd>/);
});

test('nulos e unidade ausente → "—" (nunca NaN/undefined); HTML escapado', () => {
  const ls = F.linhasImpressao([
    prod({ saldo: null, custoMedio: undefined }),
    prod({ produto: '<b>x</b>', unidade: '', saldo: 'abc', custoMedio: NaN }),
    prod({ produto: null, idProduto: null, unidade: null, saldo: 3, custoMedio: 1.5, filialSigla: null, siglaLocal: null, local: null }),
  ], 'filial');
  assert.equal(ls[0].quantidade, '—'); assert.equal(ls[0].preco, '—');
  assert.equal(ls[1].quantidade, '—'); assert.equal(ls[1].unidade, '—'); assert.equal(ls[1].preco, '—');
  assert.equal(ls[2].produto, '—'); assert.equal(ls[2].unidade, '—'); assert.equal(ls[2].quantidade, '3'); assert.equal(ls[2].preco, 'R$ 1,50');
  assert.equal(ls[2].detalhe, '');
  const h = F.htmlImpressao(ls, { filial: 'Todas', ver: 'x', filtros: 'y', geradoEm: 'z' });
  assert.doesNotMatch(h, /NaN|undefined|null/);
  assert.match(h, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.doesNotMatch(h, /<b>x<\/b>/);
  assert.match(h, /<td class="imp-num">—<\/td><td class="imp-num">—<\/td>/);
  assert.match(h, /<td class="imp-num">3 <span class="imp-unid">—<\/span><\/td><td class="imp-num">R\$ 1,50<\/td>/);
});

test('unidade original preservada no produto; modo "produto" mostra nº de locais', () => {
  const ls = F.linhasImpressao([prod({ unidade: 'Kg' }), prod({ idProduto: 2, unidade: ' LT ', nLocais: 3 })], 'produto');
  assert.equal(ls[0].unidade, 'Kg');
  assert.equal(ls[1].unidade, 'LT');
  assert.equal(ls[0].detalhe, 'cód. 1');
  assert.equal(ls[1].detalhe, 'cód. 2 · 3 locais');
  assert.ok(ls.every((x) => x.tipo === 'produto'));
});

test('grupo kg + L: linha do grupo "kg/L · soma 1:1" + membros com a unidade original, indentados', () => {
  const membros = [prod({ idProduto: 501, produto: 'UREIA GRANULADA', unidade: 'Kg', saldo: 40, custoMedio: 10 }),
    prod({ idProduto: 502, produto: 'UREIA LIQUIDA', unidade: 'LT', saldo: 20, custoMedio: 5 })];
  const grupo = { tipo: 'grupo', produto: 'Ureia', membros, unidades: ['KG', 'LT'], unidadesDiferentes: false, unidade: 'kg/L',
    saldo: 60, custoMedio: 500 / 60, filialSigla: 'HGO', local: '2 locais' };
  const ls = F.linhasImpressao([grupo, prod({ idProduto: 9 })], 'filial');
  assert.deepEqual(plain(ls.map((x) => x.tipo)), ['grupo', 'membro', 'membro', 'produto']);
  assert.equal(ls[0].quantidade, '60');
  assert.equal(ls[0].unidade, 'kg/L · soma 1:1');
  assert.equal(ls[0].nota, '1 L = 1 kg');
  assert.equal(ls[0].preco, 'R$ 8,33');
  assert.match(ls[0].detalhe, /^Grupo equivalente · 2 produtos · HGO/);
  assert.equal(ls[1].unidade, 'Kg'); assert.equal(ls[1].quantidade, '40');
  assert.equal(ls[2].unidade, 'LT'); assert.equal(ls[2].quantidade, '20');
  const h = F.htmlImpressao(ls, {});
  assert.match(h, /<tr class="imp-grupo"><td><span class="imp-prod">Ureia<\/span>[\s\S]*?60 <span class="imp-unid">kg\/L · soma 1:1<\/span>/);
  assert.match(h, /<tr class="imp-membro"><td><span class="imp-prod">UREIA GRANULADA<\/span>[\s\S]*?40 <span class="imp-unid">Kg<\/span>/);
  assert.match(h, /<dt>Itens<\/dt><dd>2<\/dd>/);              // grupo conta como um item; membros não
  assert.match(print, /\.imp-membro td:first-child\{padding-left:8mm;\}/);
});

test('grupo só kg / só L: sem nota 1:1; grupo incompatível: quantidade e preço "—", membros com as suas unidades', () => {
  const so = { tipo: 'grupo', produto: 'Cal', membros: [prod({ unidade: 'KG' }), prod({ unidade: 'QUILO' })], unidades: ['KG', 'QUILO'],
    unidadesDiferentes: false, unidade: 'kg', saldo: 15, custoMedio: 1 };
  const [g] = F.linhasImpressao([so], 'produto');
  assert.equal(g.unidade, 'kg'); assert.equal(g.nota, '');
  assert.doesNotMatch(F.htmlImpressao(F.linhasImpressao([so], 'produto'), {}), /1:1/);
  const dif = { tipo: 'grupo', produto: 'Semente', membros: [prod({ unidade: 'KG', saldo: 8 }), prod({ unidade: 'UN', saldo: 2 })],
    unidades: ['KG', 'UN'], unidadesDiferentes: true, unidade: null, saldo: null, custoMedio: null, saldoBruto: 10 };
  const ls = F.linhasImpressao([dif], 'filial');
  assert.equal(ls[0].quantidade, '—'); assert.equal(ls[0].preco, '—'); assert.equal(ls[0].unidade, '—');
  assert.equal(ls[0].nota, 'unidades diferentes (KG, UN): não somado');
  assert.equal(ls[1].unidade, 'KG'); assert.equal(ls[2].unidade, 'UN'); assert.equal(ls[2].quantidade, '2');
  const h = F.htmlImpressao(ls, {});
  assert.match(h, /<tr class="imp-grupo">[\s\S]*?<td class="imp-num">—<\/td><td class="imp-num">—<\/td>/);
  assert.doesNotMatch(h, /NaN|undefined|1:1/);
});
