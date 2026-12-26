import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkTraceability } from './traceability.mjs';

const rules = Array.from({ length: 13 }, (_, i) => `R${String(i + 1).padStart(2, '0')}`).join(', ');

const prd = [
  '```mermaid',
  'graph LR',
  '  F01 --> F02',
  '```',
  'O critério XF-F01-F02 é citado em prosa.',
  '| ID | Regras | Critério |',
  '|---|---|---|',
  `| CA-F01-01 | ${rules} | a |`,
  '| CA-F02-01 | — | b |',
  '| XF-F01-F02 | R13 | c |',
].join('\n');

const contract = (mapping) =>
  ['## Itens', '| Item | Verificação |', '|---|---|', '| C01 | x |', '## Mapeamento', '| Critério | Itens |', '|---|---|', ...mapping].join('\n');

const base = () => ({
  prd,
  state: {
    features: [
      { id: 'F01', status: 'em_andamento', relatorio: null },
      { id: 'F02', status: 'pendente', relatorio: null },
    ],
  },
  contracts: { F01: contract(['| CA-F01-01 | C01 |']) },
  fileExists: () => true,
});

const expectFailure = (input, pattern) => {
  const failures = checkTraceability(input);
  assert.ok(failures.some((f) => pattern.test(f)), `esperava ${pattern}, veio: ${failures.join(' | ')}`);
};

test('aceita entrada completa', () => {
  assert.deepEqual(checkTraceability(base()), []);
});

test('falha quando uma regra não tem critério', () => {
  expectFailure({ ...base(), prd: prd.replace('R07, ', '').replace('| R13 | c |', '| — | c |') }, /R07/);
});

test('falha quando uma aresta não tem XF, mesmo citado em prosa', () => {
  expectFailure({ ...base(), prd: prd.replace('| XF-F01-F02 | R13 | c |', '') }, /XF-F01-F02/);
});

test('falha quando o PRD não tem grafo', () => {
  expectFailure({ ...base(), prd: prd.replace('  F01 --> F02', '') }, /aresta/i);
});

test('falha quando um CA não está mapeado', () => {
  expectFailure({ ...base(), contracts: { F01: contract([]) } }, /CA-F01-01 não aparece/);
});

test('falha quando o mapeamento aponta para item inexistente', () => {
  expectFailure({ ...base(), contracts: { F01: contract(['| CA-F01-01 | C99 |']) } }, /C99/);
});

test('falha quando falta o contrato de feature iniciada', () => {
  expectFailure({ ...base(), contracts: {} }, /contrato não encontrado/);
});

test('exige o XF no contrato da consumidora iniciada', () => {
  const input = base();
  input.state.features[1].status = 'em_andamento';
  input.contracts.F02 = contract(['| CA-F02-01 | C01 |']);
  expectFailure(input, /XF-F01-F02 não aparece/);
});

test('com tudo concluído, cobra todos os critérios', () => {
  const input = base();
  for (const feature of input.state.features) feature.status = 'concluida';
  expectFailure(input, /F02: contrato não encontrado/);
});

test('falha quando um relatório citado não existe', () => {
  const input = base();
  input.state.features[0].relatorio = 'docs/avaliacao/x.md';
  expectFailure({ ...input, fileExists: () => false }, /docs\/avaliacao\/x\.md/);
});

test('falha com status desconhecido no state.json', () => {
  for (const status of ['em andamento', undefined]) {
    const input = base();
    input.state.features[0].status = status;
    input.contracts = {};
    expectFailure(input, /F01: status desconhecido/);
  }
});
