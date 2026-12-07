// Minhas/Todas para qualquer usuário logado: escopoMeus, persistência em localStorage e botões por perfil.
// Testa funções extraídas do index.html num contexto vm com document/localStorage falsos.
// Rodar: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
function extrair(nome){
  const m = html.match(new RegExp(`(async )?function ${nome}\\(`));
  assert.ok(m, `função ${nome} não encontrada`);
  const ini = m.index;
  let i = html.indexOf('{', html.indexOf(')', ini)), prof = 0;
  for (; i < html.length; i++){
    if (html[i] === '{') prof++;
    else if (html[i] === '}' && --prof === 0) return html.slice(ini, i + 1);
  }
  throw new Error(`fim de ${nome} não encontrado`);
}

function elemento(classes = []){
  const set = new Set(classes);
  return {
    value: 'x',
    classList: {
      contains: (c) => set.has(c),
      add: (c) => set.add(c),
      remove: (c) => set.delete(c),
      toggle: (c, f) => { const on = f === undefined ? !set.has(c) : !!f; on ? set.add(c) : set.delete(c); return on; },
    },
  };
}
function montar({ user = null, salvo, lsQuebrado = false } = {}){
  const ids = ['escopoBox', 'btnAdminIcon', 'btnAbrirPagamentos', 'boxFiltroFuncionario'];
  const els = Object.fromEntries(ids.map((id) => [id, elemento(['hidden'])]));
  els.escopoMinhas = elemento(['ativo']); els.escopoTodas = elemento(); els.filtroFuncionario = elemento();
  const store = new Map(salvo === undefined ? [] : [['compras_escopo', salvo]]);
  const localStorage = {
    getItem: (k) => { if (lsQuebrado) throw new Error('bloqueado'); return store.has(k) ? store.get(k) : null; },
    setItem: (k, v) => { if (lsQuebrado) throw new Error('bloqueado'); store.set(k, String(v)); },
  };
  const ctx = vm.createContext({
    document: { getElementById: (id) => els[id] },
    localStorage,
    carregarSolicitacoes: async () => {}, carregarHistorico: () => {}, ehTelaEstreita: () => true,
  });
  vm.runInContext(`var currentUser = null; var filtroFuncionarioAtual = 'Fulano'; var currentTab = 'pendente';
    let escopo = 'minhas';
    ${['escopoMeus', 'lerEscopoSalvo', 'aplicarPermissoesNaTela', 'aplicarEscopoNaTela', 'setEscopo'].map(extrair).join('\n')}
    // mesmo fluxo do init() depois do /me
    function simularInit(u){ currentUser = u; aplicarPermissoesNaTela(currentUser); escopo = lerEscopoSalvo(); aplicarEscopoNaTela(); }
    globalThis.__get = () => ({ escopo, currentUser, filtroFuncionarioAtual });
    globalThis.__setEscopo = (v) => { escopo = v; };`, ctx);
  if (user) ctx.simularInit(user);
  const oculto = (id) => els[id].classList.contains('hidden');
  return { ctx, els, store, oculto };
}

const comum = { id: 7, nome: 'Fulano', admin: false };
const financeiro = { id: 8, nome: 'Ciclana', admin: false, acesso_financeiro: true };
const admin = { id: 1, nome: 'Admin', admin: true };

test('não-admin logado: #escopoBox aparece; sem ⚙️ Administração e sem Pagamentos', () => {
  const { oculto } = montar({ user: comum });
  assert.equal(oculto('escopoBox'), false);
  assert.equal(oculto('btnAdminIcon'), true);
  assert.equal(oculto('btnAbrirPagamentos'), true);
});

test('não-admin com acesso_financeiro: escopo + Pagamentos, sem ⚙️ Administração', () => {
  const { oculto } = montar({ user: financeiro });
  assert.equal(oculto('escopoBox'), false);
  assert.equal(oculto('btnAdminIcon'), true);
  assert.equal(oculto('btnAbrirPagamentos'), false);
});

test('admin: escopo, ⚙️ Administração e Pagamentos visíveis', () => {
  const { oculto } = montar({ user: admin });
  assert.equal(oculto('escopoBox'), false);
  assert.equal(oculto('btnAdminIcon'), false);
  assert.equal(oculto('btnAbrirPagamentos'), false);
});

test('escopoMeus honra a escolha para não-admin e admin', () => {
  for (const u of [comum, financeiro, admin]){
    const { ctx } = montar({ user: u });
    ctx.__setEscopo('minhas'); assert.equal(ctx.escopoMeus(), true, u.nome);
    ctx.__setEscopo('todas');  assert.equal(ctx.escopoMeus(), false, u.nome);
  }
});

test('sem currentUser (antes do login) → sempre "Minhas" (fail-safe)', () => {
  const { ctx } = montar();
  ctx.__setEscopo('todas');
  assert.equal(ctx.escopoMeus(), true);
});

test('default "minhas" sem valor salvo, com valor inválido ou localStorage bloqueado', () => {
  for (const opts of [{}, { salvo: 'qualquer' }, { salvo: '' }, { lsQuebrado: true }]){
    const { ctx } = montar({ user: comum, ...opts });
    assert.equal(ctx.__get().escopo, 'minhas', JSON.stringify(opts));
    assert.equal(ctx.escopoMeus(), true);
  }
});

test('não-admin: "todas" salvo no aparelho é restaurado no init e o filtro de solicitante aparece', () => {
  const { ctx, oculto, els } = montar({ user: comum, salvo: 'todas' });
  assert.equal(ctx.__get().escopo, 'todas');
  assert.equal(ctx.escopoMeus(), false);
  assert.equal(oculto('boxFiltroFuncionario'), false);
  assert.equal(els.escopoTodas.classList.contains('ativo'), true);
  assert.equal(els.escopoMinhas.classList.contains('ativo'), false);
});

test('não-admin: setEscopo grava em localStorage e alterna a tela', async () => {
  const { ctx, store, oculto } = montar({ user: comum });
  await ctx.setEscopo('todas');
  assert.equal(store.get('compras_escopo'), 'todas');
  assert.equal(ctx.escopoMeus(), false);
  assert.equal(oculto('boxFiltroFuncionario'), false);
  await ctx.setEscopo('minhas');
  assert.equal(store.get('compras_escopo'), 'minhas');
  assert.equal(ctx.escopoMeus(), true);
  assert.equal(oculto('boxFiltroFuncionario'), true);
  assert.equal(ctx.__get().filtroFuncionarioAtual, '');
});

test('init chama aplicarPermissoesNaTela + lerEscopoSalvo sem ramo exclusivo de admin', () => {
  const init = extrair('init');
  assert.match(init, /aplicarPermissoesNaTela\(currentUser\);\s*escopo = lerEscopoSalvo\(\);\s*aplicarEscopoNaTela\(\);/);
  assert.doesNotMatch(init, /if \(currentUser\.admin\)\{[^}]*escopoBox/);
});

test('chamadas continuam passando ?meus=1/0 pelo escopo', () => {
  assert.match(html, /api\('\/solicitacoes' \+ \(escopoMeus\(\) \? '\?meus=1' : '\?meus=0'\)\)/);
  assert.match(html, /\/gsb\/historico-solicitacoes\?[^`]*&meus=\$\{escopoMeus\(\) \? 1 : 0\}/);
  assert.match(html, /'&meus=' \+ \(escopoMeus\(\) \? 1 : 0\)/);
});
