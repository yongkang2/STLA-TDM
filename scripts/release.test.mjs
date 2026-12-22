import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { publish, releaseNotes } from './release/release.mjs'

test('manual releases verify main, CI and the downloaded draft before publication', async t => {
  const workflow = readFileSync(new URL('../.github/workflows/release-package.yml', import.meta.url), 'utf8')
  assert.match(workflow, /node scripts\/release\/release.mjs \$version/)
  assert.doesNotMatch(workflow, /--clobber/)
  const cwd = process.cwd()
  const dir = mkdtempSync(join(tmpdir(), 'release-test-'))
  t.after(() => {
    process.chdir(cwd)
    rmSync(dir, { recursive: true, force: true })
  })
  process.chdir(dir)
  const fallback = releaseNotes('1.2.3')
  assert.ok(fallback.includes('STLA-TDM-1.2.3-win-x64.zip'))
  assert.ok(fallback.includes('Task Manager') && fallback.includes('任务管理器'))
  mkdirSync('docs/releases', { recursive: true })
  writeFileSync('docs/releases/1.2.3.md', 'New search\n\n新版搜索\n')
  mkdirSync('artifacts/release', { recursive: true })
  const sha = 'a'.repeat(40)
  const env = { GITHUB_REF: 'refs/heads/main', GITHUB_SHA: sha }
  const names = ['STLA-TDM.exe', 'STLA-TDM-1.2.3-win-x64.zip']
  for (const name of names) {
    writeFileSync('artifacts/release/' + name, name)
    writeFileSync('artifacts/release/' + name + '.sha256', createHash('sha256').update(name).digest('hex') + '  ' + name)
  }
  const assets = names.flatMap(name => [name, name + '.sha256']).map((name, id) => ({ name, id }))
  const actions = []
  let scenario
  function fake(command, op, ...args) {
    if (command === 'release') {
      actions.push(op)
      if (op === 'create') {
        assert.ok(args.includes('--draft'))
        assert.equal(args[args.indexOf('--notes') + 1], 'New search\n\n新版搜索\n\n' + fallback)
        return
      }
      if (op === 'view') return '{"databaseId":7}'
      if (op === 'download') {
        const target = args.at(-1)
        t.after(() => rmSync(target, { recursive: true, force: true }))
        for (const { name } of assets) copyFileSync('artifacts/release/' + name, join(target, name))
        if (scenario === 'corrupt') writeFileSync(join(target, names[0]), 'bad')
        return
      }
    }
    assert.equal(command, 'api')
    if (op === '--paginate') return scenario === 'draft' ? 'v1.2.3' : ''
    if (op.includes('git/ref/')) {
      const moved = scenario === 'moved' && actions.includes('download')
      return JSON.stringify({ object: { sha: moved ? 'new' : sha } })
    }
    if (op.includes('workflows/')) return JSON.stringify({ workflow_runs: [{ id: 1, head_sha: sha, conclusion: 'success' }] })
    if (op.endsWith('/jobs')) return JSON.stringify({ jobs: ['build', 'package', 'load-smoke'].map(name =>
      ({ name, conclusion: scenario === 'skipped' && name === 'package' ? 'skipped' : 'success' })) })
    if (op.includes('matching-refs')) return scenario === 'tag' ? '[{"ref":"refs/tags/v1.2.3"}]' : '[]'
    assert.ok(op.endsWith('/releases/7'))
    if (!args.length) {
      const changed = scenario === 'replaced' && actions.includes('download')
      return JSON.stringify({ draft: true, tag_name: 'v1.2.3', target_commitish: sha, assets: changed ? [] : assets })
    }
    assert.ok(args.includes('draft=false'))
    actions.push('publish')
    return JSON.stringify({ draft: false, tag_name: 'v1.2.3', assets })
  }
  await assert.rejects(publish('1.2.3', { ...env, GITHUB_REF: 'refs/heads/test' }, fake), /main only/)
  for (const [name, expected] of Object.entries({
    tag: /Tag already exists/, skipped: /package must pass/, draft: /draft already exists/,
    corrupt: /download mismatch/, moved: /main moved/, replaced: /Draft assets changed/,
  })) {
    scenario = name
    actions.length = 0
    await assert.rejects(publish('1.2.3', env, fake), expected)
    assert.ok(!actions.includes('publish'))
  }
  scenario = 'ok'
  actions.length = 0
  await publish('1.2.3', env, fake)
  assert.deepEqual(actions, ['create', 'view', 'download', 'publish'])
})
