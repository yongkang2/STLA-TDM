import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'

const repo = path.resolve(import.meta.dirname, '../..')
const output = path.join(repo, 'artifacts/agent-text-audit')
const plan = JSON.parse(fs.readFileSync(path.join(output, 'trial-plan.private.json'), 'utf8'))
const config = path.join(output, 'evaluator.config.mjs')
fs.writeFileSync(config, `export default ${JSON.stringify({
  resolve: { alias: { vitest: path.join(repo, 'web/node_modules/vitest/dist/index.js').replaceAll('\\', '/') } },
  test: { include: ['src/features/uploads/collect.test.ts'], environment: 'node', maxWorkers: 1, testTimeout: 30000 },
})}\n`)
const results = []
for (const trial of plan.plan) {
  const run = spawnSync(process.execPath, [path.join(repo, 'web/node_modules/vitest/vitest.mjs'), 'run', '--root', path.join(trial.dir, 'web'), '--config', config], { cwd: repo, encoding: 'utf8', timeout: 60000 })
  fs.writeFileSync(path.join(output, 'specimens', trial.id + '.test.log'), (run.stdout ?? '') + (run.stderr ?? ''))
  results.push({ id: trial.id, exit: run.status, error: run.error?.message ?? null })
}
fs.writeFileSync(path.join(output, 'artifact-tests.json'), JSON.stringify(results, null, 2) + '\n')
console.log(results)
