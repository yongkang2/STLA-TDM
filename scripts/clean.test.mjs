import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

test('cleanup only removes old compiler output in the chosen group', { skip: process.platform !== 'win32' }, t => {
  const root = mkdtempSync(join(realpathSync.native(tmpdir()), 'tdm-clean-test-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  mkdirSync(join(root, 'scripts'))
  const script = join(root, 'scripts', 'clean.ps1')
  copyFileSync(new URL('./clean.ps1', import.meta.url), script)
  const run = (...args) => execFileSync('powershell.exe', [
    '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, ...args,
  ], { encoding: 'utf8' })
  const old = new Date(Date.now() - 14 * 86400000)
  function cache(name) {
    const dir = join(root, 'artifacts', name)
    const bin = join(dir, 'bin')
    const file = join(bin, 'sample.dll')
    mkdirSync(bin, { recursive: true })
    writeFileSync(file, 'example')
    for (const path of [file, bin, dir]) utimesSync(path, old, old)
    return dir
  }
  const pkg = cache('release/.build')
  const preview = cache('build/preview/' + 'a'.repeat(64))
  const linked = cache('build/preview/' + 'b'.repeat(64))
  const recent = cache('acceptance/verify-' + 'c'.repeat(32) + '/.build')
  writeFileSync(join(recent, 'bin', 'new.dll'), 'new')
  const archive = cache('archive/.build')
  symlinkSync(archive, join(linked, 'obj'), 'junction')
  utimesSync(linked, old, old)
  assert.match(run('-Group', 'Package'), /7 bytes/)
  assert.ok(existsSync(pkg))
  // Keep a checkout process visible to the cleaner until its child returns.
  const blocked = spawnSync(process.execPath, ['-e', [
    "const { spawnSync } = require('node:child_process')",
    "const result = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', process.argv[1], '-Apply'])",
    "process.stderr.write(result.stderr)",
    "process.exit(result.status)",
  ].join('\n'), script], { encoding: 'utf8' })
  assert.equal(blocked.status, 1)
  assert.match(blocked.stderr, /Stop active checkout processes/)
  assert.ok(existsSync(pkg))
  run('-Group', 'Package', '-Apply')
  assert.ok(!existsSync(pkg) && existsSync(preview))
  run('-Apply')
  assert.ok(!existsSync(preview))
  for (const dir of [linked, recent, archive]) assert.ok(existsSync(join(dir, 'bin', 'sample.dll')))
})
