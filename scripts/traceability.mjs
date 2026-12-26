// Rastreabilidade: PRD x state.json x contratos. Somente APIs do Node (compatível com Node 18).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RULES = Array.from({ length: 13 }, (_, i) => `R${String(i + 1).padStart(2, '0')}`);
const ACTIVE = ['em_andamento', 'concluida'];
const STATUSES = ['pendente', ...ACTIVE];

/** Linhas de tabela Markdown como listas de células (sem cabeçalho separador). */
function tableRows(markdown) {
  return markdown
    .split(/\r?\n/)
    .filter((line) => line.trim().startsWith('|'))
    .map((line) => line.trim().slice(1, -1).split('|').map((cell) => cell.trim()));
}

function section(markdown, title) {
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === `## ${title}`);
  if (start < 0) return '';
  const end = lines.findIndex((line, i) => i > start && line.startsWith('## '));
  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n');
}

/** Critérios só contam quando definidos em linha de tabela (menções em prosa não valem). */
function parseCriteria(prd) {
  return tableRows(prd)
    .filter(([id]) => /^(CA-F\d{2}-\d{2}|XF-F\d{2}-F\d{2})$/.test(id ?? ''))
    .map(([id, rules]) => ({
      id,
      rules: (rules ?? '').match(/R\d{2}/g) ?? [],
      // Dono: a própria feature (CA) ou a consumidora (XF).
      owner: id.startsWith('CA-') ? id.slice(3, 6) : id.slice(7, 10),
    }));
}

function parseEdges(prd) {
  const blocks = prd.match(/```mermaid[\s\S]*?```/g) ?? [];
  return blocks.flatMap((block) =>
    block.split(/\r?\n/).flatMap((line) => {
      const nodes = line.replace(/\|[^|]*\|/g, '').split('-->').map((node) => node.match(/F\d{2}/)?.[0]);
      return nodes.slice(1).flatMap((to, i) => (nodes[i] && to ? [[nodes[i], to]] : []));
    }),
  );
}

function checkRules(criteria) {
  const covered = new Set(criteria.flatMap((c) => c.rules));
  return RULES.filter((rule) => !covered.has(rule)).map(
    (rule) => `Regra ${rule} não aparece na coluna Regras de nenhum critério do PRD.`,
  );
}

function checkEdges(prd, criteria) {
  const edges = parseEdges(prd);
  if (edges.length === 0) return ['Nenhuma aresta encontrada no grafo Mermaid do PRD.'];
  const ids = new Set(criteria.map((c) => c.id));
  return edges
    .filter(([from, to]) => !ids.has(`XF-${from}-${to}`))
    .map(([from, to]) => `Aresta ${from} --> ${to} sem o critério XF-${from}-${to} no PRD.`);
}

function checkContract(feature, required, contract) {
  if (required.length === 0) return [`${feature}: nenhum critério encontrado no PRD.`];
  if (contract === undefined) return [`${feature}: contrato não encontrado em docs/features/.`];
  const defined = new Set(
    tableRows(section(contract, 'Itens')).map(([id]) => id).filter((id) => /^[A-Z]+\d+$/.test(id ?? '')),
  );
  const mapping = new Map(tableRows(section(contract, 'Mapeamento')).map(([id, items]) => [id, items ?? '']));
  return required.flatMap(({ id }) => {
    if (!mapping.has(id)) return [`${feature}: ${id} não aparece no Mapeamento do contrato.`];
    const items = mapping.get(id).split(',').map((item) => item.trim()).filter(Boolean);
    if (items.length === 0) return [`${feature}: ${id} não aponta para nenhum item do contrato.`];
    return items
      .filter((item) => !defined.has(item))
      .map((item) => `${feature}: ${id} aponta para o item ${item}, que não está definido em Itens.`);
  });
}

function checkMapping(criteria, features, contracts) {
  const allDone = features.length > 0 && features.every((f) => f.status === 'concluida');
  const active = features.filter((f) => ACTIVE.includes(f.status)).map((f) => f.id);
  const owners = allDone ? [...new Set([...active, ...criteria.map((c) => c.owner)])] : active;
  return owners.flatMap((feature) =>
    checkContract(feature, criteria.filter((c) => c.owner === feature), contracts[feature]),
  );
}

// Um status digitado errado desligaria a cobrança do mapeamento.
function checkStatuses(features) {
  return features
    .filter((feature) => !STATUSES.includes(feature.status))
    .map((f) => `${f.id}: status desconhecido no state.json: ${f.status} (válidos: ${STATUSES.join(', ')}).`);
}

function checkReports(features, fileExists) {
  return features.flatMap((feature) =>
    [feature.relatorio, feature.relatorios]
      .flat()
      .filter(Boolean)
      .filter((path) => !fileExists(path))
      .map((path) => `${feature.id}: relatório citado no state.json não existe: ${path}`),
  );
}

/**
 * @param input.prd conteúdo de docs/PRD.md
 * @param input.state objeto de state.json
 * @param input.contracts conteúdo dos contratos por ID de feature
 * @param input.fileExists verifica um caminho relativo à raiz
 * @returns lista de falhas (vazia quando está tudo rastreado)
 */
export function checkTraceability({ prd, state, contracts, fileExists }) {
  const criteria = parseCriteria(prd);
  const features = state.features ?? [];
  if (features.length === 0) return ['state.json não lista nenhuma feature.'];
  return [
    ...checkStatuses(features),
    ...checkRules(criteria),
    ...checkEdges(prd, criteria),
    ...checkMapping(criteria, features, contracts),
    ...checkReports(features, fileExists),
  ];
}

function loadContracts(root) {
  const base = join(root, 'docs', 'features');
  if (!existsSync(base)) return {};
  return Object.fromEntries(
    readdirSync(base)
      .map((dir) => [dir.match(/^F\d{2}/)?.[0], join(base, dir, 'contrato.md')])
      .filter(([id, path]) => id && existsSync(path))
      .map(([id, path]) => [id, readFileSync(path, 'utf8')]),
  );
}

export function checkRepository(root) {
  return checkTraceability({
    prd: readFileSync(join(root, 'docs', 'PRD.md'), 'utf8'),
    state: JSON.parse(readFileSync(join(root, 'state.json'), 'utf8')),
    contracts: loadContracts(root),
    fileExists: (path) => existsSync(resolve(root, path)),
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const failures = checkRepository(fileURLToPath(new URL('..', import.meta.url)));
  if (failures.length === 0) {
    console.log('Rastreabilidade: OK.');
  } else {
    console.error(`Rastreabilidade: ${failures.length} falha(s).`);
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
  }
}
