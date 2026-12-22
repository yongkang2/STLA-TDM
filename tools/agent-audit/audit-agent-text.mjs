import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'

const root = path.resolve(import.meta.dirname, '../..')
const output = process.argv[2] ?? path.join(root, 'artifacts/agent-text-audit')
fs.mkdirSync(output, { recursive: true })
const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean)
const selected = files.filter(p => /\.(md|mdc)$/i.test(p) || /(^|\/)(\.cursorrules|[^/]*\.rules|SKILL\.md)$/i.test(p))
const inventory = selected.map(p => {
  const bytes = fs.readFileSync(path.join(root, p))
  return { path: p, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'),
    sections: [...bytes.toString('utf8').matchAll(/^(#{1,6})\s+(.+)$/gm)].map(m => ({ line: bytes.toString('utf8').slice(0, m.index).split('\n').length, title: m[2] })) }
})
fs.writeFileSync(path.join(output, 'inventory.json'), JSON.stringify(inventory, null, 2) + '\n')
console.log(`${inventory.length} documents, ${inventory.reduce((n, f) => n + f.bytes, 0)} bytes; ${output}`)
