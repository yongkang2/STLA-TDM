import assert from 'node:assert/strict'
import test from 'node:test'
import { jobsFromFolderPicker } from '../web/src/features/uploads/collect.ts'

function pick(path) {
  return Object.defineProperty(new File(['x'], path.split('/').at(-1)), 'webkitRelativePath', { value: path })
}

test('folder selection preserves root order, nested paths, metadata and file identity', () => {
  const files = [pick('A/试验 1/log.mf4'), pick('B/data'), pick('A/z'), pick('plain.txt')]
  const jobs = jobsFromFolderPicker(files, 'comment')
  assert.deepEqual(jobs.map(j => [j.name, j.comment, j.entries.map(e => e.path)]),
    [['A', 'comment', ['试验 1/log.mf4', 'z']], ['B', 'comment', ['data']]])
  assert.equal(jobs[0].entries[1].file, files[2])
  assert.equal(jobs[0].entries[1].size, 1)
})

test('12,000 files under one root do not repeatedly spread prior entries', () => {
  const files = Array.from({ length: 12000 }, (_, i) => pick('WLTC/' + i + '.mf4'))
  // Count iterator visits in this isolated Node test process, independent of runner speed.
  const original = Array.prototype[Symbol.iterator]
  let visits = 0
  let jobs
  try {
    Array.prototype[Symbol.iterator] = function* () {
      for (let i = 0; i < this.length; i++) {
        if (++visits > 100 * files.length) throw Error('Repeated array copies in folder collection')
        yield this[i]
      }
    }
    jobs = jobsFromFolderPicker(files, null)
  } finally {
    Array.prototype[Symbol.iterator] = original
  }
  assert.equal(jobs[0].entries.length, files.length)
  assert.equal(jobs[0].entries.at(-1).file, files.at(-1))
})
