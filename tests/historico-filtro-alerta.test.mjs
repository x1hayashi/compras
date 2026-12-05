// Testa o filtro "Só com ⚠️" do Histórico extraindo as funções puras do index.html (arquivo único).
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
const nomes = ['mensagemDuplicata','cardTemAlertaDuplicata','passaFiltrosHistorico','contagensHistorico',
  'solicitacaoNoSetor','solicitacaoTemFornecedor','solicitacaoTemNumero','normalizarNome','tokensNome','ehSubsequencia','mesmaPessoa'];
const ctx = vm.createContext({});
vm.runInContext(nomes.map(extrair).join('\n'), ctx);
const { contagensHistorico, cardTemAlertaDuplicata } = ctx;

const GRUPOS = ['aberto','aprovada_sem_cotacao','em_cotacao','cotacao_aprovada','pedido_aberto','pedido_aprovado_aberto','pedido_aguardando_pagamento','pedido_aguardando_cartao','pedido_aprovado_concluido'];
const base = { filialSigla:'HGO', funcionario:'', produto:'', fornecedor:'', numero:'', setor:'', soAlerta:false };
const card = (o) => ({ filialSigla:'HGO', itens:[], ...o });
const dup = { mensagem:'Possível duplicidade com Solicitação Nº 2' };
const dados = [
  card({ grupo:'aberto', numeroSolicitacao:1, alertaDuplicata: dup, setorNome:'Lavoura' }),
  card({ grupo:'aberto', numeroSolicitacao:2 }),
  card({ grupo:'em_cotacao', numeroCotacao:30, alertaDuplicata:{ rotuloPar:'Cotação nº 31' }, setorNome:'Oficina' }),
  card({ grupo:'pedido_aberto', numeroPedido:50, alertaDuplicata:{ mensagem:'  ' } }), // mensagem vazia → sem ícone
  card({ grupo:'pedido_aberto', numeroPedido:51, alertaDuplicata: dup, filialSigla:'HBA' }), // outra filial
];

test('cardTemAlertaDuplicata segue mensagemDuplicata', () => {
  assert.equal(cardTemAlertaDuplicata(dados[0]), true);
  assert.equal(cardTemAlertaDuplicata(dados[1]), false);
  assert.equal(cardTemAlertaDuplicata(dados[2]), true);  // só rotuloPar
  assert.equal(cardTemAlertaDuplicata(dados[3]), false); // mensagem em branco
});

test('toggle desligado: badges iguais ao comportamento antigo; contagem soma todas as etapas', () => {
  const r = contagensHistorico(dados, base, GRUPOS);
  assert.equal(r.porGrupo.aberto, 2);
  assert.equal(r.porGrupo.em_cotacao, 1);
  assert.equal(r.porGrupo.pedido_aberto, 1); // o da HBA fica de fora
  assert.equal(r.comAlerta, 2);
});

test('toggle ligado: badges só com ⚠️; contagem do filtro não muda', () => {
  const r = contagensHistorico(dados, { ...base, soAlerta:true }, GRUPOS);
  assert.deepEqual({ ...r.porGrupo }, { ...Object.fromEntries(GRUPOS.map(g => [g, 0])), aberto:1, em_cotacao:1 });
  assert.equal(r.comAlerta, 2);
});

test('combina com os outros filtros (setor, número)', () => {
  assert.equal(contagensHistorico(dados, { ...base, setor:'Oficina' }, GRUPOS).comAlerta, 1);
  assert.equal(contagensHistorico(dados, { ...base, numero:'1' }, GRUPOS).comAlerta, 1);
  assert.equal(contagensHistorico(dados, { ...base, numero:'99', soAlerta:true }, GRUPOS).comAlerta, 0);
});

test('etapa "Aguardando cartão de crédito": GRUPOS_HISTORICO, GRUPOS_PEDIDO_HISTORICO e stepper 8/9', () => {
  const lista = (nome) => {
    const m = html.match(new RegExp(`const ${nome} = (\\[[^\\]]*\\]);`));
    assert.ok(m, `${nome} não encontrado`);
    return JSON.parse(m[1].replace(/'/g, '"'));
  };
  assert.deepEqual(lista('GRUPOS_HISTORICO'), GRUPOS);
  assert.deepEqual(lista('GRUPOS_PEDIDO_HISTORICO'),
    ['pedido_aberto','pedido_aprovado_aberto','pedido_aguardando_pagamento','pedido_aguardando_cartao','pedido_aprovado_concluido']);
  assert.match(html, /data-grupo="pedido_aguardando_cartao"[\s\S]*?step-circle">8<[\s\S]*?Aguardando cartão de crédito/);
  assert.match(html, /data-grupo="pedido_aprovado_concluido"[\s\S]*?step-circle">9</);
  const r = contagensHistorico([card({ grupo:'pedido_aguardando_cartao', numeroSolicitacao:7 })], base, GRUPOS);
  assert.equal(r.porGrupo.pedido_aguardando_cartao, 1);
});
