import { createHash } from 'node:crypto'
import { globSync, readFileSync, statSync } from 'node:fs'

// Include paths as well as contents so renames and removals invalidate the preview.
const files = globSync([
  'web/src/**', 'web/public/**', 'web/*.json', 'web/index.html', 'web/vite.config.ts',
  'web/.env*', 'server/**', 'Directory.Build.*', 'global.json', '.node-version',
  'scripts/run-source.ps1', 'scripts/preview-hash.mjs',
], { exclude: ['server/bin/**', 'server/obj/**', 'server/wwwroot/**'] })
const hash = createHash('sha256')
for (const path of files.sort()) {
  if (!statSync(path).isFile()) continue
  hash.update(path).update('\0').update(createHash('sha256').update(readFileSync(path)).digest())
}
console.log(hash.digest('hex'))
