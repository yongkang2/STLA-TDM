import assert from 'node:assert/strict'
import test from 'node:test'
import { compare, workload } from './test/load-performance.mjs'

test('smoke comparison flags regressions and refuses missing or incompatible measurements', () => {
  const requests = Object.fromEntries(['query', 'register', 'visibility', 'upload-file', 'upload-folder']
    .map(name => [name, { total: 10, failed: 0, p95: 100 }]))
  const sample = { options: workload, requests }
  assert.ok(compare(sample).every(r => r.status === 'ok'))
  requests.query.p95 = 250
  assert.equal(compare(sample)[0].status, 'slower')
  requests.query.total = 3
  assert.equal(compare(sample)[0].status, 'low sample count')
  assert.throws(() => compare({ ...sample, options: { ...workload, Clients: 12 } }), /Incompatible/)
  delete requests.visibility
  assert.throws(() => compare(sample), /visibility/)
})
