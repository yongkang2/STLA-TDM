import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDesignBlocks, checkRetainedDecisionIds } from './checks/design-register.mjs';
import { execFileSync } from 'node:child_process';
import { checkMap } from './checks/feature-map.mjs';
import { checkErrorCodes } from './checks/error-codes.mjs';

checkMap();
checkErrorCodes();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = p => fs.readFileSync(p, 'utf8');
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
const files = ['README.md', 'README.zh-CN.md', 'AGENTS.md', '.github/PULL_REQUEST_TEMPLATE.md'].map(p => path.join(root, p))
  .concat(walk(path.join(root, 'docs')).filter(p => p.endsWith('.md')));
const errors = [];
// Phase 4 batches have a separate numbering space from Glass register blocks.
const materialPlan = read(path.join(root, 'docs/MATERIAL-PLAN.md'));
const planRows = [...materialPlan.matchAll(/^\|\s*(4\.\d+|[A-F]|B\d+)\s*\|(.+)\|\s*$/gm)];
const expectedRows = [
  ...Array.from({ length: 8 }, (_, i) => '4.' + i),
  ...'ABCDEF',
  ...Array.from({ length: 22 }, (_, i) => 'B' + String(i + 1).padStart(2, '0')),
];
if (planRows.map(row => row[1]).join() !== expectedRows.join())
  errors.push('MATERIAL-PLAN must retain stages 4.0–4.7, material checks A–F and batches B01–B22 in order');
for (const [, id, row] of planRows) {
  const fields = row.split('|').map(field => field.trim());
  const batch = id.startsWith('B') && id.length > 1;
  if (fields.length !== (batch ? 3 : 2) || fields.includes(''))
    errors.push('MATERIAL-PLAN ' + id + ' needs scope and status');
  if (batch) {
    const n = Number(id.slice(1));
    const stage = n <= 4 ? '4.3 P0' : n <= 6 ? '4.3 P1' : n <= 13 ? '4.4' : '4.5';
    if (fields[0] !== stage) errors.push('MATERIAL-PLAN ' + id + ' belongs to ' + stage);
  }
}
const acceptance = read(path.join(root, 'docs/ACCEPTANCE.md'));
const ids = [...acceptance.matchAll(/^\|\s*((?:AC|PILOT)\d+)\s*\|/gm)].map(m => m[1]);
if (new Set(ids).size !== ids.length) errors.push('Duplicate acceptance IDs');
for (let i = 1; i <= 7; i++) if (!ids.includes('PILOT' + String(i).padStart(2, '0'))) errors.push('Missing PILOT' + i);
for (let i = 1; i <= 18; i++) if (!ids.includes('AC' + String(i).padStart(2, '0'))) errors.push('Missing AC' + i);
function anchors(content) {
  const result = new Set();
  const counts = new Map();
  for (const match of content.matchAll(/^#{1,6}\s+(.+?)\s*#*\s*$/gm)) {
    const base = match[1].toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
    const n = counts.get(base) ?? 0;
    counts.set(base, n + 1);
    result.add(n ? base + '-' + n : base);
  }
  return result;
}
let links = 0;
for (const file of files) {
  const content = read(file).replace(/^```[\s\S]*?^```[^\n]*/gm, '');
  const label = path.relative(root, file);
  for (const match of content.matchAll(/\]\(([^)\s]+)\)/g)) {
    const url = match[1];
    if (/^[a-z][a-z\d+.-]*:/i.test(url)) continue;
    links++;
    const [target, fragment] = url.split('#');
    const dest = target ? path.resolve(path.dirname(file), decodeURIComponent(target)) : file;
    if (!fs.existsSync(dest)) errors.push(label + ': missing ' + url);
    else if (fragment && dest.endsWith('.md') && !anchors(read(dest)).has(decodeURIComponent(fragment))) errors.push(label + ': missing anchor ' + url);
  }
  for (const match of content.matchAll(/\b(?:AC|PILOT)\d{2}\b/g))
    if (!ids.includes(match[0])) errors.push(label + ': unknown acceptance ID ' + match[0]);
}
let boundaryFiles = 0;
const register = read(path.join(root, 'docs/DESIGN-DECISIONS.md'));
errors.push(...checkDesignBlocks(register));
const baseline = process.env.STLA_TDM_DOCS_BASE || 'HEAD';
try {
  const previous = execFileSync('git', ['show', baseline + ':docs/DESIGN-DECISIONS.md'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  errors.push(...checkRetainedDecisionIds(previous, register));
} catch (error) {
  errors.push('Cannot verify retained decision IDs against ' + baseline + ': ' + error.message);
}
const cases = new Set([...acceptance.matchAll(/^\|\s*([^|\n]+?)\s*\|/gm)].map(m => m[1]));
const decisionIds = [];
for (const row of register.matchAll(/^\|\s*(VD-\d{3})\s*\|(.*)\|\s*$/gm)) {
  const cells = row[2].split('|').map(c => c.trim());
  const [, preview, check, testCase, status] = cells;
  decisionIds.push(row[1]);
  if (!cases.has(testCase)) errors.push('DESIGN-DECISIONS ' + row[1] + ': no acceptance case "' + testCase + '"');
  if (!/^(Auto|Visual|Auto \+ Visual)$/.test(check)) errors.push('DESIGN-DECISIONS ' + row[1] + ': invalid check type');
  if (!/^(Pending|Done)$/.test(status)) errors.push('DESIGN-DECISIONS ' + row[1] + ': invalid status');
  const file = preview.match(/tdm-[\w-]+\.html/)?.[0];
  if (file ? !fs.existsSync(path.join(root, 'prototype/glass/previews', file)) : preview !== 'none')
    errors.push('DESIGN-DECISIONS ' + row[1] + ': missing preview ' + (file ?? preview));
}
if (new Set(decisionIds).size !== decisionIds.length) errors.push('Duplicate design decision IDs');
if (!decisionIds.length) errors.push('No design decisions found');
for (const layer of ['api', 'i18n']) {
  for (const file of walk(path.join(root, 'web/src', layer)).filter(p => /\.tsx?$/.test(p) && !/\.test\./.test(p))) {
    boundaryFiles++;
    for (const match of read(file).matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)['"]([^'"]+)['"]/g)) {
      if (!match[1].startsWith('.')) continue;
      const dest = path.relative(path.join(root, 'web/src'), path.resolve(path.dirname(file), match[1]));
      if (dest === 'features' || dest.startsWith('features' + path.sep))
        errors.push(path.relative(root, file) + ': lower-layer import of feature ' + match[1]);
    }
  }
}
console.log('Checked ' + boundaryFiles + ' API/i18n source files for feature imports.');
console.log('Checked ' + files.length + ' documents, ' + links + ' local links, ' + ids.length + ' acceptance IDs and ' + decisionIds.length + ' design decisions.');
if (errors.length) { console.error([...new Set(errors)].join('\n')); process.exitCode = 1; }
