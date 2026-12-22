// Cross-client verification against the disposable fixture and a fresh peer profile.
const { chromium, request } = require('../../web/node_modules/playwright')
const { randomUUID, createHash } = require('node:crypto')
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')

const [primary, peer, root] = process.argv.slice(2)
if (![primary, peer].every((url) => /^http:\/\/127\.0\.0\.1:\d+$/.test(url ?? '')) || !root)
  throw new Error('Usage: node scripts/test/measure-multi-client.cjs PRIMARY_URL PEER_URL SYNTHETIC_ROOT')
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8').replace(/^\uFEFF/, ''))
const projects = Array.isArray(manifest) ? manifest : manifest.projects
const project = projects[0]
if (!project || !project.name.startsWith('Acceptance project '))
  throw new Error('The root must contain the synthetic multi-project fixture.')

async function run() {
  const browser = await chromium.launch({ channel: 'msedge' })
  const peerApi = await request.newContext({ baseURL: peer })
  let transferRequest
  try {
    const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1440, height: 1000 } })
    const page = await context.newPage()
    await page.goto(primary + '/login')
    await page.getByLabel(/^(账号|Username)$/).fill('demo_admin')
    await page.getByLabel(/^(密码|Password)$/).fill('Demo-pass-123')
    await page.getByRole('button', { name: /^(登录|Sign in)$/ }).click()
    await page.waitForURL('**/overview')
    const adminApi = page.request
    async function call(api, origin, method, endpoint, data) {
      const session = await (await api.get(origin + '/api/session')).json()
      const response = await api.fetch(origin + endpoint, {
        method, data, headers: { Origin: origin, 'X-CSRF-TOKEN': session.csrfToken },
      })
      if (!response.ok()) throw new Error(method + ' ' + endpoint + ' ' + response.status() + ' ' + await response.text())
      return response
    }
    const suffix = randomUUID().slice(0, 8)
    const username = 'peer_' + suffix
    const password = 'Local-peer-2026!'
    await call(peerApi, peer, 'POST', '/api/account/register', { username, displayName: username, password })
    await call(peerApi, peer, 'POST', '/api/session/login', { username, password })
    await call(peerApi, peer, 'PUT', '/api/workspace', { sharedPath: path.join(path.resolve(root), 'share') })
    await call(peerApi, peer, 'POST', '/api/team/join')
    const requests = await (await call(adminApi, primary, 'GET', '/api/team/requests')).json()
    const pending = requests.find((item) => item.displayName === username)
    if (!pending) throw new Error('The peer approval request is missing.')
    await call(adminApi, primary, 'POST', '/api/team/requests/' + encodeURIComponent(pending.key) + '/approve', {})
    await page.goto(primary + '/experiments/' + project.projectId)
    const existing = await (await call(peerApi, peer, 'GET', '/api/projects/' + project.projectId + '/experiments?pageSize=1')).json()
    if (!existing.items.length) throw new Error('The synthetic project has no registration for the concurrent upload.')
    const bytes = Buffer.alloc(8 * 1024 * 1024, 0x5a)
    const itemId = randomUUID().replaceAll('-', '')
    await call(peerApi, peer, 'POST', '/api/uploads', {
      projectId: project.projectId, experimentId: existing.items[0].id,
      itemId, name: 'peer-original-' + suffix + '.bin', kind: 'file',
    })
    const peerSession = await (await peerApi.get(peer + '/api/session')).json()
    const cookies = (await peerApi.storageState()).cookies.map((cookie) => cookie.name + '=' + cookie.value).join('; ')
    transferRequest = http.request(peer + '/api/uploads/' + itemId + '/files', {
      method: 'PUT',
      headers: {
        Origin: peer,
        Cookie: cookies,
        'X-CSRF-TOKEN': peerSession.csrfToken,
        'Content-Type': 'application/octet-stream',
        'Content-Length': bytes.length,
      },
    })
    const transfer = new Promise((resolve, reject) => {
      transferRequest.on('response', (response) => {
        response.resume()
        response.on('end', () => response.statusCode >= 200 && response.statusCode < 300
          ? resolve() : reject(new Error('Transfer failed with ' + response.statusCode)))
      })
      transferRequest.on('error', reject)
    })
    transferRequest.write(bytes.subarray(0, 1024 * 1024))
    const opId = randomUUID().replaceAll('-', '')
    const name = 'Cross-client ' + suffix
    const vin = 'PEER' + suffix.toUpperCase()
    const body = { opId, fields: { vin, name, testDate: '2026-12-09' } }
    const start = performance.now()
    const saved = await (await call(peerApi, peer, 'POST', '/api/projects/' + project.projectId + '/experiments', body)).json()
    const transferPendingAfterRegistration = !transferRequest.writableEnded
    const query = await (await call(adminApi, primary, 'GET', '/api/projects/' + project.projectId + '/experiments?pageSize=100')).json()
    if (!query.items.some((item) => item.id === existing.items[0].id))
      throw new Error('The existing registration disappeared during transfer.')
    const retried = await (await call(peerApi, peer, 'POST', '/api/projects/' + project.projectId + '/experiments', body)).json()
    if (saved.id !== retried.id) throw new Error('Retry produced a second registration.')
    await page.getByRole('button', { name, exact: true }).waitFor({ timeout: 65_000 })
    const visibleMs = performance.now() - start

    transferRequest.end(bytes.subarray(1024 * 1024))
    await transfer
    await call(peerApi, peer, 'POST', '/api/uploads/' + itemId + '/complete', { entries: [{ path: '', kind: 'file', size: bytes.length }] })
    const download = await call(adminApi, primary, 'GET', '/api/projects/' + project.projectId + '/uploads/' + itemId + '/download')
    const expected = createHash('sha256').update(bytes).digest('hex')
    const actual = createHash('sha256').update(await download.body()).digest('hex')
    if (expected !== actual) throw new Error('Cross-client download hash differs.')
    const list = await (await call(adminApi, primary, 'GET', '/api/projects/' + project.projectId + '/experiments?pageSize=100')).json()
    if (list.items.filter((item) => item.id === saved.id).length !== 1) throw new Error('Registration is missing or duplicated.')
    const extraFolder = await (await call(adminApi, primary, 'POST', '/api/projects/' + project.projectId + '/resource-folders', {
      opId: randomUUID().replaceAll('-', ''), name: 'Partial read ' + suffix,
    })).json()
    const failedUrl = '**/resource-folders/' + extraFolder.id + '/uploads'
    await page.route(failedUrl, (route) => route.abort('failed'), { times: 1 })
    await page.goto(primary + '/resources/' + project.projectId)
    const files = page.getByRole('region', { name: 'Files', exact: true })
    await files.getByRole('alert').waitFor()
    await files.getByRole('rowheader').first().waitFor()
    const beforeRetry = await files.getByRole('rowheader').allTextContents()
    const retryRequests = []
    const captureRetry = (entry) => {
      if (entry.url().includes('/resource-folders/') && entry.url().endsWith('/uploads')) retryRequests.push(entry.url())
    }
    page.on('request', captureRetry)
    await files.getByRole('button', { name: 'Retry', exact: true }).click()
    await files.getByRole('alert').waitFor({ state: 'hidden' })
    page.off('request', captureRetry)
    const afterRetry = await files.getByRole('rowheader').allTextContents()
    if (retryRequests.length !== 1 || !retryRequests[0].includes('/' + extraFolder.id + '/') ||
      JSON.stringify(beforeRetry) !== JSON.stringify(afterRetry))
      throw new Error('Partial read retry changed successful results or reread other folders.')
    const result = { project: project.name, recordId: saved.id, visibleMs, retryPreservedId: true,
      uploadedBytes: bytes.length, transferPendingAfterRegistration, downloadedSha256: actual,
      partialReadPreservedRows: beforeRetry.length, retriedOnlyFailedFolder: true,
      environment: 'two isolated local profiles sharing a simulated local folder' }
    fs.writeFileSync(path.join(root, 'cross-client-report.json'), JSON.stringify(result, null, 2))
    console.log(JSON.stringify(result, null, 2))
  } finally {
    transferRequest?.destroy()
    await peerApi.dispose()
    await browser.close()
  }
}
run().catch((error) => { console.error(error); process.exitCode = 1 })
