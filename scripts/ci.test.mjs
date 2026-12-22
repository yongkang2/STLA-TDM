import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8').replaceAll('\r', '')
const required = [
  'node --test scripts/*.test.mjs', 'node scripts/check-docs.mjs', 'npm ci',
  './scripts/checks/check-environment.ps1', 'npm run lint', 'npm test', 'npm run build',
  'dotnet test StlaTdm.slnx --logger "trx;LogFileName=api.trx" --results-directory artifacts/acceptance',
  'npx playwright install chromium', 'npm run test:browser', './scripts/checks/check-evidence.ps1',
]

function checkSteps(source) {
  const build = source.split('\n  build:\n')[1].split(/\n  [\w-]+:\n/)[0]
  const steps = build.split(/^      - /m)
  for (const command of required) {
    const step = steps.find(s => s.split('\n').includes('        run: ' + command))
    assert.ok(step, 'Use a separate CI step for ' + command)
    assert.doesNotMatch(step, /^        (?:continue-on-error|if):/m, command)
  }
}

test('each required build command determines its own CI step result', () => {
  checkSteps(workflow)
  assert.throws(() => checkSteps(workflow.replace('run: npm test\n', 'run: |\n          npm test\n          npm run build\n')), /npm test/)
  assert.throws(() => checkSteps(workflow.replace('run: npm test\n', 'continue-on-error: true\n        run: npm test\n')), /npm test/)
})
