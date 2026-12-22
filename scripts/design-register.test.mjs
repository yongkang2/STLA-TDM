import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkDesignBlocks, checkRetainedDecisionIds } from './checks/design-register.mjs'

const fixture = `| B1 | Material | VD-001 to VD-002 | Done |
| VD-001 | Tint | none | Auto | Material | Done |
| VD-002 | Edge | none | Visual | Material | Done |`

test('closed blocks require every referenced decision to be complete', () => {
  assert.deepEqual(checkDesignBlocks(fixture), [])
  assert.match(checkDesignBlocks(fixture.replace('Material | Done |', 'Material | Pending |')).join('\n'), /unfinished/)
})
test('missing, unassigned, overlapping and reversed decision ranges fail', () => {
  assert.match(checkDesignBlocks(fixture.replace('VD-002 | Edge', 'VD-003 | Edge')).join('\n'), /missing VD-002/)
  assert.match(checkDesignBlocks(fixture.replace('VD-002 | Edge', 'VD-003 | Edge')).join('\n'), /no development block/)
  assert.match(checkDesignBlocks(fixture + '\n| B2 | Extra | VD-002 | Done |').join('\n'), /multiple block assignments/)
  assert.match(checkDesignBlocks(fixture.replace('VD-001 to VD-002', 'VD-002 to VD-001')).join('\n'), /reversed/)
})
test('a pending block may contain pending decisions', () => {
  assert.deepEqual(checkDesignBlocks(fixture.replaceAll('Done', 'Pending')), [])
  assert.match(checkDesignBlocks('').join('\n'), /No development blocks/)
})
test('existing decision IDs survive edits and additions', () => {
  assert.deepEqual(checkRetainedDecisionIds(fixture, fixture + '\n| VD-003 | New |'), [])
  assert.deepEqual(checkRetainedDecisionIds(fixture, fixture.replace('Tint', 'Approved new tint')), [])
  assert.match(checkRetainedDecisionIds(fixture, fixture.replace('VD-002 | Edge', 'VD-003 | Edge')).join('\n'), /VD-002: existing decision ID removed/)
})
