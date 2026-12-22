import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

function gh(...args) {
  return execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim()
}

export function guard(api, ref, sha, tag) {
  assert.equal(ref, 'refs/heads/main', 'Dispatch from main only')
  assert.equal(api('git/ref/heads/main').object.sha, sha, 'main moved')
  const [run] = api('actions/workflows/ci.yml/runs?branch=main&event=push&head_sha=' + sha + '&per_page=1').workflow_runs
  assert.equal(run?.head_sha, sha, 'No main CI for this commit')
  assert.equal(run.conclusion, 'success', 'Wait for a successful main CI run')
  const { jobs } = api('actions/runs/' + run.id + '/jobs')
  for (const name of ['build', 'package', 'load-smoke']) {
    assert.equal(jobs.find(j => j.name === name)?.conclusion, 'success', name + ' must pass')
  }
  assert.ok(!api('git/matching-refs/tags/' + tag).some(r => r.ref === 'refs/tags/' + tag), 'Tag already exists')
}

async function digest(path) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex')
}

export function releaseNotes(version) {
  const file = join('docs', 'releases', version + '.md')
  const changes = existsSync(file) ? readFileSync(file, 'utf8').trim() + '\n\n' : ''
  const zip = 'STLA-TDM-' + version + '-win-x64.zip'
  return changes + `## Windows x64

Choose one download under **Assets**. Both open STLA-TDM in your browser.

- **Run directly** — Save \`STLA-TDM.exe\` in a folder you plan to keep and double-click it.
- **Install with a desktop shortcut** — Extract \`${zip}\` and run \`Install STLA-TDM.cmd\`.

**Upgrading?** Finish transfers and end \`STLA-TDM.exe\` in Task Manager before replacing it. Closing the browser leaves the app running.

## 下载与升级

在 **Assets** 下任选一个文件。两种方式都会在浏览器中打开 STLA-TDM。

- **直接使用** — 将 \`STLA-TDM.exe\` 保存到准备长期保留的文件夹，双击运行。
- **安装并创建桌面快捷方式** — 解压 \`${zip}\`，双击 \`Install STLA-TDM.cmd\`。

**从旧版升级时**，请等文件传输完成，在任务管理器中结束 \`STLA-TDM.exe\`，再替换旧版。只关闭浏览器，程序仍会在后台运行。`
}

export async function publish(version, env, run = gh) {
  assert.match(version, /^\d+\.\d+\.\d+$/)
  const tag = 'v' + version
  const sha = env.GITHUB_SHA
  assert.match(sha, /^[0-9a-f]{40}$/)
  const api = (path, ...args) => JSON.parse(run('api', 'repos/{owner}/{repo}/' + path, ...args))
  const check = () => guard(api, env.GITHUB_REF, sha, tag)
  check()
  const files = ['STLA-TDM.exe', 'STLA-TDM-' + version + '-win-x64.zip']
  const assets = files.flatMap(f => [f, f + '.sha256'])
  const local = name => join('artifacts', 'release', name)
  for (const name of files) {
    const sum = readFileSync(local(name + '.sha256'), 'ascii').trim()
    assert.equal(sum.toLowerCase(), (await digest(local(name))) + '  ' + name.toLowerCase())
  }
  const tags = run('api', '--paginate', 'repos/{owner}/{repo}/releases?per_page=100', '--jq', '.[].tag_name')
  assert.ok(!tags.split(/\r?\n/).includes(tag), 'Release or draft already exists')
  run('release', 'create', tag, '--draft', '--target', sha, '--title', 'STLA-TDM ' + version,
    '--notes', releaseNotes(version),
    ...assets.map(local))
  const { databaseId } = JSON.parse(run('release', 'view', tag, '--json', 'databaseId'))
  assert.ok(Number.isSafeInteger(databaseId))
  const path = 'releases/' + databaseId
  const draft = api(path)
  assert.ok(draft.draft && draft.target_commitish === sha && draft.tag_name === tag)
  assert.deepEqual(draft.assets.map(a => a.name).sort(), [...assets].sort())
  const dir = mkdtempSync(join(tmpdir(), 'release-'))
  run('release', 'download', tag, '--dir', dir)
  for (const name of assets) {
    assert.equal(await digest(join(dir, name)), await digest(local(name)), name + ' download mismatch')
  }
  check()
  const verified = api(path)
  assert.ok(verified.draft && verified.tag_name === tag && verified.target_commitish === sha)
  const identity = release => release.assets.map(a => [a.id, a.name, a.size, a.updated_at]).sort()
  assert.deepEqual(identity(verified), identity(draft),
    'Draft assets changed during verification')
  const published = api(path, '-X', 'PATCH', '-F', 'draft=false')
  assert.equal(published.draft, false)
  assert.equal(published.tag_name, tag)
  assert.deepEqual(identity(published), identity(draft), 'Published assets differ from verified draft')
  assert.equal(api('git/ref/tags/' + tag).object.sha, sha, 'Published tag differs from main')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await publish(process.argv[2], process.env)
  console.log('Published', process.argv[2], process.env.GITHUB_SHA)
}
