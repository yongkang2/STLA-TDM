import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = p => fs.readFileSync(p, 'utf8');
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
const files = ['README.md', 'AGENTS.md', '.github/PULL_REQUEST_TEMPLATE.md'].map(p => path.join(root, p))
  .concat(walk(path.join(root, 'docs')).filter(p => p.endsWith('.md')));
const errors = [];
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
console.log('Checked ' + files.length + ' documents, ' + links + ' local links and ' + ids.length + ' acceptance IDs.');
if (errors.length) { console.error([...new Set(errors)].join('\n')); process.exitCode = 1; }
