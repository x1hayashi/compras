// Permissão "pode marcar lançada": quem vê "Marcar como lançada" / "Desmarcar lançada" nos cards.
// Admin (qualquer filial) ou pode_marcar_lancada com a solicitação da mesma filial do usuário.
// Filial da solicitação = filial_sigla; antigos → sigla única em filial_nome (igual a filialDoApp do proxy).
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
const ctx = vm.createContext({});
vm.runInContext(['filialDaSolicitacao', 'podeMexerLancada'].map(extrair).join('\n'), ctx);
const { podeMexerLancada, filialDaSolicitacao } = ctx;

const hba = { id: 1, filial_sigla: 'HBA', filial_nome: 'Bahia (HBA)' };
const hgo = { id: 2, filial_sigla: 'HGO', filial_nome: 'Goiás (HGO)' };
const antigoHgo = { id: 3, filial_nome: 'Filial HGO' };
const desconhecida = { id: 4, filial_nome: 'Matriz' };
const ambigua = { id: 5, filial_nome: 'HGO/HBA' };

test('admin pode em qualquer filial, inclusive desconhecida', () => {
  const admin = { admin: true, filial: 'HGO' };
  for (const s of [hba, hgo, antigoHgo, desconhecida, ambigua]) assert.equal(podeMexerLancada(admin, s), true);
  assert.equal(podeMexerLancada({ admin: true }, hba), true);
});

test('com permissão: só a mesma filial', () => {
  const u = { admin: false, pode_marcar_lancada: true, filial: 'HBA' };
  assert.equal(podeMexerLancada(u, hba), true);
  assert.equal(podeMexerLancada(u, hgo), false);
  assert.equal(podeMexerLancada({ ...u, filial: 'HGO' }, antigoHgo), true, 'antigo sem sigla usa filial_nome');
  assert.equal(podeMexerLancada({ ...u, filial: 'hgo' }, hgo), true, 'maiúsculas/minúsculas');
});

test('com permissão e filial desconhecida (da solicitação ou do usuário) → não', () => {
  const u = { pode_marcar_lancada: true, filial: 'HGO' };
  assert.equal(podeMexerLancada(u, desconhecida), false);
  assert.equal(podeMexerLancada(u, ambigua), false);
  assert.equal(podeMexerLancada({ pode_marcar_lancada: true, filial: null }, hgo), false);
  assert.equal(podeMexerLancada({ pode_marcar_lancada: true }, hgo), false);
});

test('sem permissão (ou campo ausente) → não', () => {
  assert.equal(podeMexerLancada({ admin: false, pode_marcar_lancada: false, filial: 'HBA' }, hba), false);
  assert.equal(podeMexerLancada({ filial: 'HBA' }, hba), false);
  assert.equal(podeMexerLancada(null, hba), false);
  assert.equal(podeMexerLancada({ admin: true }, null), false);
});

test('filialDaSolicitacao espelha filialDoApp do proxy', () => {
  assert.equal(filialDaSolicitacao(hba), 'HBA');
  assert.equal(filialDaSolicitacao({ filial_sigla: ' hgo ' }), 'HGO');
  assert.equal(filialDaSolicitacao(antigoHgo), 'HGO');
  assert.equal(filialDaSolicitacao(desconhecida), '');
  assert.equal(filialDaSolicitacao(ambigua), '');
});

test('render(): botões usam a regra; Desmarcar chama PUT status pendente', () => {
  const r = extrair('render');
  assert.match(r, /podeMexerLancada\(currentUser, s\)/);
  assert.match(r, /desmarcarLancada\(\$\{s\.id\}\)/);
  assert.match(r, /s\.status === 'pendente' \? `<button class="btn-danger btn-sm" onclick="cancelar/);
  const d = extrair('desmarcarLancada');
  assert.match(d, /Desmarcar esta solicitação\? Ela volta para Pendentes\./);
  assert.match(d, /status:'pendente'/);
  assert.match(d, /Voltou para Pendentes/);
  assert.match(d, /carregarSolicitacoes\(\)/);
});

test('admin: ícone 📝 e botão liberar/remover marcar lançada', () => {
  assert.match(html, /u\.pode_marcar_lancada \? '📝' : ''/);
  assert.match(html, /adminAcao\(\$\{u\.id\},\{pode_marcar_lancada:\$\{!u\.pode_marcar_lancada\}\}\)/);
  assert.match(html, /📝 Remover marcar lançada/);
  assert.match(html, /📝 Liberar marcar lançada/);
});
