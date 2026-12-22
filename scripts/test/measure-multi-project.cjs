// Measure the local synthetic fixture produced by seed-local-demo.ps1.
const { chromium } = require('../../web/node_modules/playwright')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const os = require('node:os')

const [base, root, outputName = 'measure-report.json'] = process.argv.slice(2)
if (!base || !root || !/^http:\/\/127\.0\.0\.1:\d+$/.test(base)) {
  throw new Error('Usage: node scripts/test/measure-multi-project.cjs http://127.0.0.1:PORT SYNTHETIC_ROOT [REPORT_NAME]')
}
if (path.basename(outputName) !== outputName) throw new Error('The report name must be a file name.')
const saved = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8').replace(/^\uFEFF/, ''))
const projects = Array.isArray(saved) ? saved : saved.projects
if (!projects?.length) throw new Error('The synthetic manifest has no completed projects.')

function distribution(values) {
  const sorted = [...values].sort((a, b) => a - b)
  if (!sorted.length) return { count: 0 }
  return {
    count: sorted.length,
    p50: sorted[Math.ceil(sorted.length * 0.5) - 1],
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
    max: sorted.at(-1),
  }
}

async function run() {
  const browser = await chromium.launch({ channel: 'msedge' })
  try {
    const context = await browser.newContext({
      locale: 'en-US',
      viewport: { width: 1440, height: 1000 },
      reducedMotion: 'reduce',
    })
    const page = await context.newPage()
    await page.goto(base + '/login')
    await page.getByLabel(/^(账号|Username)$/).fill('demo_admin')
    await page.getByLabel(/^(密码|Password)$/).fill('Demo-pass-123')
    await page.getByRole('button', { name: /^(登录|Sign in)$/ }).click()
    await page.waitForURL('**/overview')
    const browserTimes = { records: [], files: [], search: [], vehicleQuery: [] }
    const apiTimes = { records: [], files: [], search: [] }
    const errors = []
    let verifiedItems = 0
    let verifiedBytes = 0
    let verifiedDownloads = 0
    const catalogResponse = await page.request.get(base + '/api/catalog')
    if (!catalogResponse.ok()) throw new Error('Could not read the synthetic catalog.')
    const catalog = await catalogResponse.json()
    let active = ''
    page.on('response', (response) => {
      if (!active || !response.url().includes('/api/')) return
      const category = active
      if (response.status() >= 400) errors.push({ path: new URL(response.url()).pathname, status: response.status() })
      response.finished().then(() => {
        const timing = response.request().timing()
        if (timing.responseEnd >= 0) apiTimes[category].push(timing.responseEnd)
      }).catch(() => {})
    })
    for (const project of projects) {
      const current = catalog.projects.find((item) => item.id === project.projectId)
      if (!current?.testDataFolderId) throw new Error('Missing synthetic project or default folder: ' + project.name)
      const recordsResponse = await page.request.get(base + '/api/projects/' + project.projectId + '/experiments?pageSize=1')
      const records = await recordsResponse.json()
      if (!recordsResponse.ok() || records.total !== project.registrations)
        throw new Error('Unexpected registration count for ' + project.name)
      const filesResponse = await page.request.get(base + '/api/projects/' + project.projectId + '/resource-folders/' + current.testDataFolderId + '/uploads')
      const files = await filesResponse.json()
      const published = files.filter((item) => item.state === 'published')
      if (!filesResponse.ok() || published.length !== project.uploadItems)
        throw new Error('Unexpected published item count for ' + project.name)
      verifiedItems += published.length
      verifiedBytes += published.reduce((sum, file) => sum + file.byteSize, 0)
      const item = published.find((file) => file.kind === 'file')
      const entriesResponse = await page.request.get(base + '/api/projects/' + project.projectId + '/uploads/' + item.itemId + '/entries')
      const entries = await entriesResponse.json()
      const original = await page.request.get(base + '/api/projects/' + project.projectId + '/uploads/' + item.itemId + '/download')
      if (!entriesResponse.ok() || !original.ok() ||
        createHash('sha256').update(await original.body()).digest('hex').toLowerCase() !== entries.find((entry) => entry.path === '').sha256.toLowerCase())
        throw new Error('Downloaded file hash differs for ' + project.name)
      verifiedDownloads++

      active = 'records'
      let start = performance.now()
      await page.goto(base + '/experiments/' + project.projectId)
      await page.getByRole('button', { name: 'Demo test ' + project.registrations, exact: true }).waitFor()
      browserTimes.records.push(performance.now() - start)

      const query = 'LVS' + String(projects.indexOf(project) + 1).padStart(3, '0') + String(project.registrations).padStart(9, '0')
      const searchBox = page.getByRole('searchbox', { name: 'Search this project' })
      await searchBox.fill(query)
      start = performance.now()
      await searchBox.press('Enter')
      await page.getByRole('link', { name: new RegExp(query) }).first().waitFor()
      browserTimes.vehicleQuery.push(performance.now() - start)

      active = 'files'
      start = performance.now()
      await page.goto(base + '/resources/' + project.projectId)
      const region = page.getByRole('region', { name: 'Files', exact: true })
      await region.getByRole('rowheader', { name: /capture-/ }).first().waitFor()
      if (await region.getByRole('rowheader').count() !== 25) throw new Error('Unexpected first-page file count.')
      browserTimes.files.push(performance.now() - start)

      active = 'search'
      start = performance.now()
      await page.goto(base + '/search/' + project.projectId + '?q=capture-001')
      await page.getByText('capture-001.txt', { exact: true }).first().waitFor()
      browserTimes.search.push(performance.now() - start)
    }
    active = ''
    const report = {
      revision: execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(),
      workingTree: execFileSync('git', ['status', '--short'], { encoding: 'utf8' }).trim(),
      environment: {
        os: os.type() + ' ' + os.release(),
        logicalProcessors: os.cpus().length,
        browser: 'Edge ' + browser.version(),
        viewport: '1440x1000',
        reducedMotion: true,
        share: 'local simulated share',
        method: 'sequential navigation using a signed-in profile, with a mixture of first and subsequent project opens',
        apiTiming: 'browser-observed response duration for API requests during each navigation',
      },
      data: {
        projects: projects.length,
        records: projects.reduce((sum, project) => sum + project.registrations, 0),
        uploadItems: projects.reduce((sum, project) => sum + project.uploadItems, 0),
        fileCount: saved.fileCount ?? null,
        totalBytes: saved.totalBytes ?? null,
        verifiedPublishedItems: verifiedItems,
        verifiedPublishedBytes: verifiedBytes,
        verifiedDownloads,
      },
      browserMs: Object.fromEntries(Object.entries(browserTimes).map(([key, values]) => [key, distribution(values)])),
      apiResponseMs: Object.fromEntries(Object.entries(apiTimes).map(([key, values]) => [key, distribution(values)])),
      errors,
    }
    const output = path.join(root, outputName)
    fs.writeFileSync(output, JSON.stringify(report, null, 2))
    console.log(JSON.stringify(report, null, 2))
    if (errors.length) process.exitCode = 1
  } finally {
    await browser.close()
  }
}

run().catch((error) => { console.error(error); process.exitCode = 1 })
