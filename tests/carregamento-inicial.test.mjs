// Carregamento da tela inicial: aviso "Carregando…", pré-carga de /solicitacoes, só 401 desloga,
// contador do chip "Atualizando…". Testa funções extraídas do index.html. Rodar: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
function extrair(nome){
  const re = new RegExp(`(async )?function ${nome}\\(`);
  const m = html.match(re);
  assert.ok(m, `função ${nome} não encontrada`);
  const ini = m.index;
  let i = html.indexOf('{', html.indexOf(')', ini)), prof = 0;
  for (; i < html.length; i++){
    if (html[i] === '{') prof++;
    else if (html[i] === '}' && --prof === 0) return html.slice(ini, i + 1);
  }
  throw new Error(`fim de ${nome} não encontrado`);
}
const ctx = vm.createContext({});
vm.runInContext(['const PRE_CARGA_MAX_MS = 60 * 1000;',
  ...['estadoAvisoCarregamento','acaoErroInit','escolherPreCarga','criarContadorSegundoPlano','linhaPerf','htmlEstadoLista'].map(extrair)].join('\n'), ctx);
const F = ctx;

test('aviso: "Carregando…" até 5 s; depois avisa que o servidor pode estar acordando', () => {
  assert.equal(F.estadoAvisoCarregamento(0, false).texto, 'Carregando…');
  assert.equal(F.estadoAvisoCarregamento(4999, false).texto, 'Carregando…');
  const longo = F.estadoAvisoCarregamento(5000, false);
  assert.equal(longo.texto, 'Ainda carregando… o servidor pode estar acordando (leva até 1 minuto na primeira vez)');
  assert.equal(longo.tentarDeNovo, false);
  assert.equal(longo.spinner, true);
});

test('aviso em erro: mensagem + "Tentar de novo", sem spinner (qualquer tempo)', () => {
  for (const ms of [0, 8000]){
    const e = F.estadoAvisoCarregamento(ms, true);
    assert.equal(e.texto, 'Não consegui falar com o servidor.');
    assert.equal(e.tentarDeNovo, true);
    assert.equal(e.spinner, false);
  }
});

test('erro no init: só 401 desloga; rede/timeout/500/502/503 → tentar de novo', () => {
  assert.equal(F.acaoErroInit({ status: 401 }), 'deslogar');
  for (const e of [{ status: 500 }, { status: 502 }, { status: 503 }, { status: 403 }, new TypeError('Failed to fetch'), {}, null, undefined]){
    assert.equal(F.acaoErroInit(e), 'tentar_de_novo', JSON.stringify(e));
  }
});

test('pré-carga: usa a promessa se mesmo escopo, sem erro e recente (ou em andamento)', () => {
  const promessa = Promise.resolve([]);
  const pre = (o) => ({ escopo: 1, criadoEm: 1000, promessa, erro: false, pronta: false, ...o });
  assert.equal(F.escolherPreCarga(pre(), 1, 2000), promessa);
  assert.equal(F.escolherPreCarga(pre({ pronta: true }), 1, 1000 + 59000), promessa);
  assert.equal(F.escolherPreCarga(pre({ pronta: false }), 1, 1000 + 120000), promessa); // ainda em voo: espera ela
  assert.equal(F.escolherPreCarga(pre({ pronta: true }), 1, 1000 + 61000), null);      // velha → busca de novo
  assert.equal(F.escolherPreCarga(pre(), 0, 2000), null);                             // escopo mudou
  assert.equal(F.escolherPreCarga(pre({ erro: true }), 1, 2000), null);               // deu erro
  assert.equal(F.escolherPreCarga(null, 1, 2000), null);
});

test('contador de segundo plano: soma por rótulo, some em zero, nunca negativo', () => {
  const c = F.criarContadorSegundoPlano();
  assert.equal(c.total(), 0);
  assert.equal(c.iniciar('cadastros'), 1);
  assert.equal(c.iniciar('solicitações'), 2);
  assert.equal(c.iniciar('cadastros'), 3);
  assert.deepEqual([...c.rotulos()], ['cadastros', 'solicitações']);
  assert.equal(c.fim('cadastros'), 2);
  assert.deepEqual([...c.rotulos()], ['cadastros', 'solicitações']);
  assert.equal(c.fim('cadastros'), 1);
  assert.deepEqual([...c.rotulos()], ['solicitações']);
  assert.equal(c.fim('solicitações'), 0);
  assert.equal(c.fim('solicitações'), 0);
  assert.deepEqual([...c.rotulos()], []);
});

test('lista: esqueleto com "Carregando solicitações…" (3 cartões) e erro com "Tentar de novo"', () => {
  const car = F.htmlEstadoLista('carregando');
  assert.match(car, /Carregando solicitações…/);
  assert.equal((car.match(/class="card esqueleto"/g) || []).length, 3);
  assert.doesNotMatch(car, /Nenhuma solicitação aqui/);
  const err = F.htmlEstadoLista('erro');
  assert.match(err, /Não foi possível carregar as solicitações\./);
  assert.match(err, /onclick="recarregarSolicitacoes\(\)"[^>]*>Tentar de novo</);
});

test('medição: uma linha "[perf] etapa: Nms" sem dados pessoais', () => {
  assert.equal(F.linhaPerf('init→filial visível', 123.6), '[perf] init→filial visível: 124ms');
});

// ── init() com DOM falso: 401 desloga; outros erros mostram "Tentar de novo" sem apagar o token ──
function domFalso(){
  const els = {};
  const el = (id) => els[id] || (els[id] = { id, value: '', textContent: '', innerHTML: '', title: '',
    classList: { _s: new Set(['hidden']), add(c){ this._s.add(c); }, remove(c){ this._s.delete(c); }, contains(c){ return this._s.has(c); },
      toggle(c, f){ (f === undefined ? !this._s.has(c) : f) ? this._s.add(c) : this._s.delete(c); } } });
  return { els, document: { getElementById: el } };
}
async function rodarInit(respostaMe){
  const { els, document } = domFalso();
  const removidos = [];
  const chamadas = [];
  const c = vm.createContext({
    document, window: {}, console: { info(){} }, performance: { mark(){}, measure(){}, getEntriesByName: () => [] },
    setInterval: () => 1, clearInterval(){}, Date,
    localStorage: { removeItem: (k) => removidos.push(k), getItem: () => null },
    api: async (p) => { chamadas.push(p); if (respostaMe instanceof Error) throw respostaMe; return respostaMe; },
    aplicarEscopoNaTela(){}, carregarCadastros: () => chamadas.push('cadastros'), preCarregarSolicitacoes: () => chamadas.push('pre-solicitacoes'),
  });
  vm.runInContext(['let token = "abc"; let currentUser = null; let escopo = "minhas";',
    'let avisoCarregamento = { erro: false, timer: null };',
    ...['estadoAvisoCarregamento','acaoErroInit','pintarAvisoCarregamento','mostrarCarregandoApp','esconderCarregandoApp',
      'mostrarErroCarregandoApp','perfMarcar','perfMedir','linhaPerf','lerEscopoSalvo','aplicarPermissoesNaTela','init'].map(extrair),
    'this.rodar = init; this.lerToken = () => token;'].join('\n'), c);
  c.window.__perf = {};
  await c.rodar();
  return { els, removidos, chamadas, token: c.lerToken() };
}
const comStatus = (st) => Object.assign(new Error('x'), { status: st });

test('init: 401 apaga o token e mostra o login', async () => {
  const r = await rodarInit(comStatus(401));
  assert.deepEqual(r.removidos, ['compras_token']);
  assert.equal(r.token, '');
  assert.equal(r.els.loginView.classList.contains('hidden'), false);
  assert.equal(r.els.carregandoApp.classList.contains('hidden'), true);
});

test('init: erro de rede/500 NÃO desloga; mostra "Não consegui falar com o servidor." + Tentar de novo', async () => {
  for (const e of [comStatus(500), new TypeError('Failed to fetch')]){
    const r = await rodarInit(e);
    assert.deepEqual(r.removidos, []);
    assert.equal(r.token, 'abc');
    assert.equal(r.els.carregandoApp.classList.contains('hidden'), false);
    assert.equal(r.els.carregandoTexto.textContent, 'Não consegui falar com o servidor.');
    assert.equal(r.els.btnTentarDeNovoInit.classList.contains('hidden'), false);
    assert.equal((r.els.loginView || { classList: { contains: () => true } }).classList.contains('hidden'), true);
  }
});

test('init: depois do /me mostra a filial na hora e dispara cadastros + pré-carga sem esperar', async () => {
  const r = await rodarInit({ id: 1, nome: 'Ana', admin: false });
  assert.deepEqual(r.chamadas, ['/me', 'cadastros', 'pre-solicitacoes']);
  assert.equal(r.els.filialScreen.classList.contains('hidden'), false);
  assert.equal(r.els.carregandoApp.classList.contains('hidden'), true);
  // Minhas/Todas para qualquer logado; ⚙️ e Pagamentos não
  assert.equal(r.els.escopoBox.classList.contains('hidden'), false);
  assert.equal(r.els.btnAdminIcon.classList.contains('hidden'), true);
  assert.equal(r.els.btnAbrirPagamentos.classList.contains('hidden'), true);
});

test('HTML: aviso aparece antes do JS principal quando há token, e respeita reduced-motion', () => {
  const iAviso = html.indexOf('id="carregandoApp"');
  const iScriptPrincipal = html.indexOf('const API = ');
  assert.ok(iAviso > 0 && iAviso < iScriptPrincipal);
  assert.match(html, /<div id="carregandoApp" class="carregando-app hidden" role="status" aria-live="polite">/);
  assert.match(html, /localStorage\.getItem\('compras_token'\)\) document\.getElementById\('carregandoApp'\)\.classList\.remove\('hidden'\)/);
  assert.match(html, /@media \(prefers-reduced-motion: reduce\)\{ \.spinner, \.bg-chip-icone, \.esqueleto\{animation:none !important;\} \}/);
  assert.match(html, /\.carregando-app\{[^}]*font-size:16px/);
  assert.match(html, /Carregando histórico… \(pode levar alguns segundos\)/);
});
