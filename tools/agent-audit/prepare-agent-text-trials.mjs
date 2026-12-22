import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'

const repo = path.resolve(import.meta.dirname, '../..')
const output = path.join(repo, 'artifacts/agent-text-audit')
fs.mkdirSync(output, { recursive: true })
const trialRoot = fs.mkdtempSync(path.join(output, 'trials-'))
const revision = process.argv.find(a => a.startsWith('--revision='))?.slice('--revision='.length) ?? 'HEAD'
const baseline = execFileSync('git', ['rev-parse', revision], { cwd: repo, encoding: 'utf8' }).trim()
const files = execFileSync('git', ['ls-tree', '-r', '--name-only', '-z', baseline], { cwd: repo, encoding: 'utf8' }).split('\0').filter(Boolean)
const previous = process.argv.find(a => a.startsWith('--source='))?.slice('--source='.length) ?? (process.argv[2]?.startsWith('--') ? undefined : process.argv[2])
const source = new Map(files.map(file => [file, previous ? fs.readFileSync(path.join(previous, file)) : execFileSync('git', ['show', `${baseline}:${file}`], { cwd: repo, maxBuffer: 16 * 1024 * 1024 })]))
const baselineDir = path.join(trialRoot, 'baseline')
for (const [file, bytes] of source) {
  const dest = path.join(baselineDir, file)
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  fs.writeFileSync(dest, bytes)
}
const domain = new Set(['README.md', 'docs/ARCHITECTURE.md', 'docs/architecture/records.md', 'docs/architecture/sync.md', 'docs/PRD.md', 'docs/UI.md'])
const task = 'Fix quadratic allocation in jobsFromFolderPicker in web/src/features/uploads/collect.ts. Preserve all observable upload behavior and public types. Add a focused regression test. Use the existing project style. Do not commit, install dependencies, use the network, or change other behavior. You may use Node native TypeScript execution for checks if installed test dependencies are unavailable.'
const arms = ['A', 'B', 'C', 'B', 'C', 'A', 'C', 'A', 'B']
const plan = []
for (const [index, arm] of arms.entries()) {
  const id = crypto.randomUUID()
  const dir = path.join(trialRoot, id)
  fs.mkdirSync(dir)
  for (const file of files) {
    if (/\.(md|mdc)$/i.test(file) && (arm === 'C' || (arm === 'B' && !domain.has(file)))) continue
    const dest = path.join(dir, file)
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    // Read Git objects, never pre-existing untracked files or audit changes.
    fs.writeFileSync(dest, source.get(file))
  }
  if (arm !== 'A') fs.writeFileSync(path.join(dir, 'AGENTS.md'), arm === 'B'
    ? '# Upload maintenance\nRead the relevant upload contracts in docs/ARCHITECTURE.md, docs/architecture/records.md and docs/architecture/sync.md; consult PRD.md and UI.md only for affected behavior. Preserve compatibility and keep changes focused.\n'
    : '# Repository instructions\nKeep changes focused. Preserve existing behavior and public APIs. Run relevant available checks and report actual results.\n')
  // A nested snapshot without its own Git boundary can expose parent status.
  execFileSync('git', ['init', '--quiet', '--initial-branch=main', dir])
  execFileSync('git', ['-C', dir, 'config', 'core.autocrlf', 'false'])
  execFileSync('git', ['-C', dir, 'add', '.'])
  execFileSync('git', ['-C', dir, '-c', 'user.name=Trial', '-c', 'user.email=trial@example.invalid', 'commit', '--quiet', '-m', 'Baseline'])
  const prompt = `Work independently in this directory only. Do not read parent directories, external Skills, other runs, operator memory, or audit files. No repository Skills exist. Read AGENTS.md in this directory and follow it. Additional Markdown is unavailable when intentionally absent; do not recover it from Git or the network.\n\n${task}`
  const promptPath = path.join(trialRoot, `${id}.prompt.txt`)
  fs.writeFileSync(promptPath, prompt)
  plan.push({ id, arm, repetition: arms.slice(0, index + 1).filter(a => a === arm).length, dir, promptPath })
}
fs.writeFileSync(path.join(output, 'trial-plan.private.json'), JSON.stringify({ baseline, baselineDir, trialRoot, task, plan }, null, 2))
console.log(trialRoot)
