import { appendFileSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Local six-client smoke run on 2026-12-09 (1.0.1). Timing warnings do not change the smoke verdict.
export const workload = {
  Clients: 6, Queriers: 3, Registrars: 2, Uploaders: 1, Tests: 60, DurationSeconds: 40,
  RegisterIntervalSeconds: 6, UploadMegabytes: 8, UploadSmallFiles: 20, Smoke: true,
}
const baseline = { query: 169.69, register: 4723.18, visibility: 6161.36, 'upload-file': 1257.66, 'upload-folder': 7374.99 }

export function compare({ options, requests }) {
  for (const [key, value] of Object.entries(workload))
    if (options[key] !== value) throw Error('Incompatible smoke workload: ' + key)
  return Object.entries(baseline).map(([name, reference]) => {
    const sample = requests[name]
    if (!sample || !Number.isInteger(sample.total) || sample.total < 1 || !Number.isFinite(sample.p95) || sample.p95 < 0)
      throw Error('Missing or invalid load sample: ' + name)
    const delta = (sample.p95 / reference - 1) * 100
    const status = sample.failed ? 'request failure' : sample.total < 5 ? 'low sample count' : delta > 30 ? 'slower' : 'ok'
    return { name, reference, count: sample.total, p95: sample.p95, delta, status }
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const rows = compare(JSON.parse(readFileSync(process.argv[2], 'utf8')))
  const lines = ['### Six-client smoke timing (advisory)', '', '| Request | Samples | Baseline p95 ms | Current p95 ms | Change | Status |',
    '| --- | ---: | ---: | ---: | ---: | --- |']
  for (const r of rows) {
    lines.push('| ' + [r.name, r.count, r.reference, r.p95.toFixed(2), r.delta.toFixed(1) + '%', r.status].join(' | ') + ' |')
    if (r.status !== 'ok') console.log('::warning::' + r.name + ' - ' + r.status + ' (p95 ' + r.p95.toFixed(2) + ' ms)')
  }
  const summary = lines.join('\n') + '\n'
  console.log(summary)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary)
}
