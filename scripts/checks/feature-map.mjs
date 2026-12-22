import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8')
export const features = JSON.parse(read('scripts/checks/feature-map.json'))
const labels = new Map([...read('docs/ACCEPTANCE.md').matchAll(/^\|\s*((?:AC|PILOT)\d+)\s*\|([^|]+)\|/gm)].map(m => [m[1], m[2].trim()]))

export function checkMap(map = features) {
  for (const id of labels.keys()) if (!map[id]) throw Error('Missing feature mapping: ' + id)
  for (const [id, entry] of Object.entries(map)) {
    if (!labels.has(id)) throw Error('Unknown acceptance ID: ' + id)
    const { api = [], browser = [], manual, deferred } = entry
    if (!api.length && !browser.length && !manual && !deferred) throw Error('No evidence specified: ' + id)
    if (deferred && (manual || api.length || browser.length)) throw Error('Deferred item has evidence: ' + id)
    for (const method of api) {
      if (!/^\w+Tests\.\w+$/.test(method)) throw Error('Invalid API test: ' + method)
      const [suite, name] = method.split('.')
      const source = read('tests/Api.Tests/' + suite + '.cs')
      if (!source.includes('class ' + suite) || !source.includes(' ' + name + '('))
        throw Error(id + ': missing API test ' + method)
    }
    for (const suite of browser) {
      if (!/^[a-z-]+$/.test(suite) || !read('web/e2e/' + suite + '.spec.ts').includes('test('))
        throw Error(id + ': missing browser suite ' + suite)
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  checkMap()
  const args = process.argv.slice(2)
  const selected = args.length ? args.map(id => id.toUpperCase()) : [...labels.keys()]
  const methods = new Set()
  const suites = new Set()
  for (const id of selected) {
    if (!labels.has(id)) throw Error('Unknown acceptance ID: ' + id)
    const { api = [], browser = [], manual, deferred, scope } = features[id]
    console.log(id, labels.get(id), scope ?? '')
    for (const method of api) methods.add('FullyQualifiedName~' + method)
    for (const suite of browser) suites.add(suite + '.spec.ts')
    if (manual) console.log('  Manual:', manual)
    if (deferred) console.log('  Deferred:', deferred)
  }
  if (methods.size) console.log('dotnet test tests/Api.Tests -c Release --filter "' + [...methods].join('|') + '"')
  if (suites.size) console.log('npm --prefix web run test:browser  # includes ' + [...suites].join(', '))
}
