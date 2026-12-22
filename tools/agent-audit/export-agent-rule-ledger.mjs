import fs from 'node:fs'
import path from 'node:path'

const repo = path.resolve(import.meta.dirname, '../..')
const output = path.join(repo, 'artifacts/agent-text-audit')
const inventory = JSON.parse(fs.readFileSync(path.join(output, 'inventory.baseline.json'), 'utf8'))
const pilot = JSON.parse(fs.readFileSync(path.join(output, 'pilot-plan.private.json'), 'utf8'))
const ledger = []
const sizes = []
for (const file of inventory) {
  const original = fs.readFileSync(path.join(pilot.plan[0].dir, file.path), 'utf8').replaceAll('\r\n', '\n')
  const current = fs.readFileSync(path.join(repo, file.path), 'utf8').replaceAll('\r\n', '\n')
  sizes.push({ path: file.path, beforeBytes: file.bytes, afterBytes: fs.statSync(path.join(repo, file.path)).size, sha256Before: file.sha256 })
  let section = '', fence = false
  for (const [index, text] of original.split('\n').entries()) {
    if (/^\s*(```|~~~)/.test(text)) { fence = !fence; continue }
    if (fence || !text.trim() || /^\|[\s:|-]+\|$/.test(text)) continue
    if (/^#{1,6}\s/.test(text)) { section = text.replace(/^#+\s+/, ''); continue }
    const changed = !current.includes(text)
    const historical = /history|verification.*20\d\d|block B\d.*20\d\d/i.test(section)
    const decision = changed ? 'Condensed/replaced; inspect actual diff' : historical ? 'Retain provenance; not a current agent instruction' : 'Retain domain reference/judgment candidate; not justified for mandatory loading'
    ledger.push({ path: file.path, line: index + 1, section, text, decision,
      evidence: 'docs/audits/agent-text-dispositions.md (section-level source/test assessment)',
      limit: 'This exact line was not separately randomized. Runtime read evidence and task-level causal scores are separate.' })
  }
}
fs.writeFileSync(path.join(output, 'rule-ledger.json'), JSON.stringify(ledger, null, 2) + '\n')
fs.writeFileSync(path.join(output, 'byte-inventory.json'), JSON.stringify(sizes, null, 2) + '\n')
console.log(`${ledger.length} exact source-line entries; ${sizes.length} baseline documents`)
