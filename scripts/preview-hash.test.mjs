import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

test('fast preview tracks source edits and renames while ignoring generated output', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'tdm-preview-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const hash = () => execFileSync(process.execPath, [join(import.meta.dirname, 'preview-hash.mjs')], { cwd, encoding: 'utf8' })
  for (const dir of ['server/wwwroot', 'server/obj', 'web/src']) mkdirSync(join(cwd, dir), { recursive: true })
  const initial = hash()
  writeFileSync(join(cwd, 'server/wwwroot/index.html'), 'generated')
  writeFileSync(join(cwd, 'server/obj/cache'), 'generated')
  assert.equal(hash(), initial)
  writeFileSync(join(cwd, 'server/Program.cs'), 'api')
  const api = hash()
  assert.notEqual(api, initial)
  const css = join(cwd, 'web/src/theme.css')
  writeFileSync(css, 'blue')
  const first = hash()
  assert.notEqual(first, api)
  writeFileSync(css, 'navy')
  const second = hash()
  assert.notEqual(second, first)
  renameSync(css, join(cwd, 'web/src/glass.css'))
  assert.notEqual(hash(), second)
})
