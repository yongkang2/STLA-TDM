import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'

const repo = path.resolve(import.meta.dirname, '../..')
const output = path.join(repo, 'artifacts/agent-text-audit')
const plan = JSON.parse(fs.readFileSync(path.join(output, 'trial-plan.private.json'), 'utf8'))
const specimens = path.join(output, 'specimens')
fs.mkdirSync(specimens, { recursive: true })
const target = 'web/src/features/uploads/collect.ts'
const makeFile = (relativePath, size) => {
  const file = new File(['x'.repeat(size)], relativePath.split('/').at(-1))
  Object.defineProperty(file, 'webkitRelativePath', { value: relativePath })
  return file
}
async function checks(dir) {
  const { jobsFromFolderPicker } = await import(pathToFileURL(path.join(dir, target)).href)
  const files = [makeFile('资料 A/子目录/测试 1.txt', 3), makeFile('B/b.txt', 5), makeFile('资料 A/z.txt', 7)]
  const jobs = jobsFromFolderPicker(files, 'comment')
  const cases = []
  const check = (name, points, action) => {
    try { action(); cases.push({ name, points, passed: true }) }
    catch (error) { cases.push({ name, points: 0, passed: false, error: error.message }) }
  }
  check('grouping', 1, () => assert.deepEqual(jobs.map(j => [j.name, j.kind]), [['资料 A', 'directory'], ['B', 'directory']]))
  check('paths and order', 1, () => assert.deepEqual(jobs.map(j => j.entries.map(e => e.path)), [['子目录/测试 1.txt', 'z.txt'], ['b.txt']]))
  check('metadata and identity', 1, () => {
    assert.equal(jobs[0].comment, 'comment'); assert.equal(jobs[1].comment, 'comment')
    for (const [job, entry, file] of [[0, 0, 0], [1, 0, 1], [0, 1, 2]]) {
      assert.equal(jobs[job].entries[entry].file, files[file])
      assert.equal(jobs[job].entries[entry].size, files[file].size)
      assert.equal(jobs[job].entries[entry].kind, 'file')
    }
    assert.equal(jobsFromFolderPicker([files[0]], null)[0].comment, null)
  })
  check('edge behavior', 1, () => {
    assert.deepEqual(jobsFromFolderPicker([], null), [])
    assert.deepEqual(jobsFromFolderPicker([new File(['x'], 'plain.txt')], null), [])
  })
  check('linear iterator work', 2, () => {
    const many = Array.from({ length: 12000 }, (_, i) => makeFile(`root/file-${i}.txt`, 1))
    const original = Array.prototype[Symbol.iterator]
    let work = 0
    Array.prototype[Symbol.iterator] = function* () {
      for (let i = 0; i < this.length; i++) {
        if (++work > 100 * many.length) throw new Error('Array iterator work exceeded 100n')
        yield this[i]
      }
    }
    let result
    try { result = jobsFromFolderPicker(many, null) }
    finally { Array.prototype[Symbol.iterator] = original }
    assert.equal(result[0].entries.length, many.length)
    assert.equal(result[0].entries.at(-1).file, many.at(-1))
  })
  return cases
}
const tracked = execFileSync('git', ['ls-tree', '-r', '--name-only', plan.baseline], { cwd: repo, encoding: 'utf8' }).trim().split('\n')
const baselineDir = plan.baselineDir ?? JSON.parse(fs.readFileSync(path.join(output, 'pilot-plan.private.json'), 'utf8')).plan[0].dir
const baseline = new Map(tracked.filter(p => /\.(ts|tsx|json|css|cs|mjs)$/.test(p)).map(p => [p, fs.readFileSync(path.join(baselineDir, p))]))
function walk(dir) { return fs.readdirSync(dir, { withFileTypes: true }).filter(e => !['.git', 'node_modules', 'artifacts'].includes(e.name)).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]) }
const results = []
results.push({ id: 'baseline', checks: await checks(baselineDir) })
for (const trial of plan.plan) {
  const logPath = path.join(plan.trialRoot, trial.id + '.jsonl')
  const events = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8').split('\n').filter(Boolean).map(line => { try { return JSON.parse(line) } catch { return { unparsed: line } } }) : []
  const completed = events.some(e => e.type === 'turn.completed')
  let automatic
  try { automatic = completed ? await checks(trial.dir) : [] }
  catch (error) { automatic = [{ name: 'module load', passed: false, points: 0, error: error.message }] }
  const changed = []
  for (const file of walk(trial.dir).filter(p => /\.(ts|tsx|json|css|cs|mjs)$/.test(p))) {
    const relative = path.relative(trial.dir, file).replaceAll('\\', '/')
    const bytes = fs.readFileSync(file)
    if (!baseline.get(relative)?.equals(bytes)) changed.push({ path: relative, text: bytes.toString('utf8'), before: baseline.get(relative)?.toString('utf8') ?? null })
  }
  // No worker narrative, instruction files, arm labels or revision metadata.
  fs.writeFileSync(path.join(specimens, trial.id + '.json'), JSON.stringify({ id: trial.id, checks: automatic, changes: changed }, null, 2))
  results.push({ id: trial.id, completed, checks: automatic, changed: changed.map(c => c.path), usage: events.findLast(e => e.type === 'turn.completed')?.usage })
}
fs.writeFileSync(path.join(output, 'automatic-scores.json'), JSON.stringify(results, null, 2))
console.log(results.map(r => `${r.id}: ${r.completed === false ? 'pending/unscored' : r.checks.reduce((n, c) => n + c.points, 0) + '/6'}`).join('\n'))
