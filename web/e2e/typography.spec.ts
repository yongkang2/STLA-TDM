import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

// Typography and copy block B3 (VD-042, VD-045 to VD-053). Checks read real computed values.
const operation = () => randomUUID().replaceAll('-', '')
const password = 'Typography-check-2026'
const longName = 'Long project name used to check that truncated text shows its full wording on hover and focus '.repeat(2).trim()

const luminance = (rgb: number[]) => {
  const [r, g, b] = rgb.map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: number[], b: number[]) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
const channels = (css: string) => (css.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number)

test('typography: tracking, eyebrow, minimum size, truncation tips and copy', async ({ page, request }, testInfo) => {
  const base = process.env.STLA_TDM_BROWSER_URL!
  let csrf = ''
  const call = async (method: string, path: string, data?: unknown) => {
    const response = await request.fetch(path, { method, data, headers: { Origin: base, 'X-CSRF-TOKEN': csrf } })
    expect(response.ok(), method + ' ' + path + ': ' + await response.text()).toBeTruthy()
    return response
  }
  csrf = (await (await call('GET', '/api/session')).json()).csrfToken
  await call('POST', '/api/account/register', { username: 'type-check', displayName: 'Type Engineer With A Very Long Display Name For Truncation', password })
  await call('POST', '/api/session/login', { username: 'type-check', password })
  csrf = (await (await call('GET', '/api/session')).json()).csrfToken
  const sharedPath = join(process.env.STLA_TDM_BROWSER_SHARE!, 'type-check')
  await mkdir(sharedPath)
  await call('PUT', '/api/workspace', { sharedPath })
  await call('POST', '/api/team/create')
  const project = await (await call('POST', '/api/projects', { opId: operation(), name: longName })).json()
  const comment = 'Comment that is longer than eighty characters so the ledger cell must show it in full on hover. '.repeat(2).trim()
  await call('POST', `/api/projects/${project.id}/experiments`, { opId: operation(), fields: { name: 'Alpha', testDate: '', vin: 'VIN-A', vehicleModel: '', executorId: '', batteryConfig: '', comment, dataset: null, legacyUrl: null } })
  const trail: { id: string; name: string }[] = []
  for (const name of ['2026 season', 'Winter testing', 'Cold chamber', 'Batch three', 'Raw data']) {
    const folder = await (await call('POST', `/api/projects/${project.id}/resource-folders`, { opId: operation(), name, parentId: trail.at(-1)?.id })).json()
    trail.push(folder)
  }
  await request.dispose()

  await page.goto('/login')
  await page.getByLabel('Username', { exact: true }).fill('type-check')
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.locator('.overview-eyebrow')).toBeVisible()

  const gear = page.locator('.sidebar .account-gear')
  await gear.hover()
  const gearTip = page.getByRole('tooltip', { name: 'Settings' })
  await expect(gearTip).toBeVisible()
  await expect(gearTip).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('Escape')
  await expect(gearTip).toHaveCount(0)

  // VD-045 and VD-046: title tracking unchanged, eyebrow 12 px with 0.06 em tracking and readable contrast.
  expect(await page.locator('h1').first().evaluate((el) => parseFloat(getComputedStyle(el).letterSpacing) / parseFloat(getComputedStyle(el).fontSize))).toBeCloseTo(-0.045, 3)
  const eyebrow = await page.locator('.overview-eyebrow').evaluate((el) => {
    const style = getComputedStyle(el)
    return { size: style.fontSize, tracking: parseFloat(style.letterSpacing) / parseFloat(style.fontSize), color: style.color }
  })
  expect(eyebrow.size).toBe('13px')
  expect(eyebrow.tracking).toBeCloseTo(0.06, 3)
  // VD-042: the eyebrow stays at 4.5:1 against the lightest glass (white).
  expect(contrast(channels(eyebrow.color), [255, 255, 255])).toBeGreaterThanOrEqual(4.5)

  // VD-047: nothing visible renders below 12 px, on the overview and on a project page.
  const smallest = () => page.evaluate(() => {
    const small: string[] = []
    for (const el of document.body.querySelectorAll('*')) {
      const text = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent?.trim())
      if (!text || !(el as HTMLElement).offsetParent) continue
      const size = parseFloat(getComputedStyle(el).fontSize)
      if (size < 12) small.push(`${el.tagName}.${(el as HTMLElement).className}: ${size}`)
    }
    return small
  })
  expect(await smallest()).toEqual([])
  await page.route('**/experiments?*', (route) => route.abort('failed'), { times: 1 })
  await page.goto(`/experiments/${encodeURIComponent(project.id)}`)
  await expect(page.getByRole('alert')).toContainText('Cannot reach the local service')
  await expect(page.getByRole('button', { name: 'Add first record' })).toHaveCount(0)
  await expect(page.locator('.ledger-toolbar .search-count')).toHaveCount(0)
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByRole('table')).toBeVisible()
  expect(await smallest()).toEqual([])

  // VD-048: a truncated label shows its full text on hover and on keyboard focus; the comment cell too.
  await page.setViewportSize({ width: 900, height: 700 })
  const clipped = page.locator('.toolbar-crumb span:last-child')
  await clipped.hover()
  await expect(page.getByRole('tooltip')).toHaveText(longName)
  await page.mouse.move(0, 0)
  await expect(page.getByRole('tooltip')).toHaveCount(0)
  await page.setViewportSize({ width: 1280, height: 800 })
  const link = page.locator('.account-trigger')
  await link.focus()
  await expect(page.getByRole('tooltip')).toContainText('Type Engineer With')
  await page.keyboard.press('Escape')
  await page.goto(`/resources/${project.id}/${trail.at(-1)!.id}`)
  await page.setViewportSize({ width: 390, height: 844 })
  const path = page.getByRole('navigation', { name: 'Folder path' })
  const parents = path.getByRole('button')
  await expect(parents).toHaveText('…')
  await parents.click()
  await expect(page.getByRole('menuitem')).toHaveText(trail.slice(0, -2).map((folder) => folder.name))
  await page.getByRole('menuitem', { name: 'Winter testing' }).click()
  await expect(page).toHaveURL(new RegExp(trail[1]!.id))
  await page.goto(`/experiments/${encodeURIComponent(project.id)}`)
  await expect(page.getByRole('table')).toBeVisible()
  await expect(page.getByRole('tooltip')).toHaveCount(0)
  const note = page.locator('td span[data-full^="Comment that is longer"]')
  await note.focus()
  await expect(page.getByRole('tooltip')).toHaveText(comment)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('tooltip')).toHaveCount(0)

  // B9 Auto evidence reads actual overflow and hit geometry, rather than a screenshot.
  await page.setViewportSize({ width: 900, height: 700 })
  const region = page.getByRole('region', { name: 'Test records', exact: true })
  const sort = region.getByRole('button', { name: 'Test date', exact: true })
  await sort.press('Enter')
  await expect(region.locator('th[aria-sort]')).toHaveAttribute('aria-sort', 'ascending')
  await expect(sort).toBeFocused()
  await page.getByRole('button', { name: 'New record', exact: true }).focus()
  for (let step = 0; step < 11; step++) {
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest('[aria-hidden=true]')))).toBe(false)
  }
  await expect(page.getByRole('button', { name: 'Alpha', exact: true })).toBeFocused()
  await expect(region).toHaveAttribute('data-more-columns', '')
  await region.locator('.ant-table-content').evaluate((el) => { el.scrollLeft = el.scrollWidth })
  await expect(region).not.toHaveAttribute('data-more-columns', '')
  const hit = await page.locator('.topbar button.icon').evaluate((el) => {
    const style = getComputedStyle(el), target = getComputedStyle(el, '::after')
    return { width: style.width, height: style.height, top: target.top, right: target.right }
  })
  expect(hit).toEqual({ width: '30px', height: '30px', top: '-3px', right: '-3px' })
  await expect(page.getByRole('button', { name: 'File actions: Alpha' })).toHaveCount(0)
  const vehicle = region.locator('thead th').first()
  expect(await vehicle.evaluate((cell) => {
    const rect = cell.getBoundingClientRect()
    return cell.contains(document.elementFromPoint(rect.left + 10, rect.top + 10))
  })).toBe(true)
  await note.hover()
  await expect(page.getByRole('tooltip')).toHaveText(comment)
  const row = region.locator('tr[data-row-key]')
  await row.click({ button: 'right' })
  const actionMenu = page.locator('.ant-dropdown .ant-dropdown-menu')
  await expect(actionMenu).toHaveCSS('backdrop-filter', 'blur(24px) saturate(1.75)')
  await expect(actionMenu).toHaveCSS('background-color', 'rgba(250, 252, 255, 0.84)')
  await expect(page.getByRole('menuitem')).toHaveText(['View details', 'Move to recycle bin…', 'Favorite record'])
  await page.keyboard.press('Escape')
  await expect(row).toBeFocused()

  // Workspace chrome applies its optical filters through its decorative layers.
  await page.setViewportSize({ width: 1440, height: 1000 })
  await expect(page.locator('.sidebar')).toBeVisible()
  const material = await page.locator('.topbar, .sidebar').evaluateAll((surfaces) => surfaces.map((el) => {
    const style = getComputedStyle(el)
    return { edge: style.boxShadow, filter: style.backdropFilter, radius: style.borderRadius }
  }))
  expect(material).toHaveLength(2)
  for (const surface of material) {
    expect(surface.edge).toContain('rgba(255, 255, 255, 0.92) 0px 1px 0px 0px inset')
    expect(surface.radius).toBe('22px')
  }
  expect(material.map((surface) => surface.filter)).toEqual(['none', 'none'])
  await expect(page.locator('.topbar > .material-lens')).toHaveCSS('backdrop-filter', 'blur(10px) brightness(1) saturate(1.55)')
  await expect(page.locator('.sidebar > .material-lens')).toHaveCSS('backdrop-filter', 'blur(8px) brightness(1) saturate(1.55)')
  const headers = await region.locator('thead th').evaluateAll((cells) => cells.map((el) => {
    const style = getComputedStyle(el)
    return { filter: style.backdropFilter, background: style.backgroundColor, position: style.position, color: style.color }
  }))
  for (const header of headers) {
    expect(header.filter).toBe('none')
    expect(header.background).toBe('rgb(244, 247, 250)')
    expect(header.position).toBe('sticky')
    expect(contrast(channels(header.color), channels(header.background))).toBeGreaterThanOrEqual(4.5)
  }
  expect(await region.locator('tbody tr').evaluateAll((rows) => rows.every((row) => getComputedStyle(row).backdropFilter === 'none'))).toBe(true)
  await page.screenshot({ path: testInfo.outputPath('b10-material-desktop.png') })
  await page.getByRole('button', { name: 'Alpha', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(await page.locator('.layer-drawer .ant-drawer-section').evaluate((el) => getComputedStyle(el).boxShadow)).toContain('rgba(255, 255, 255, 0.92) 0px 1px 0px 0px inset')
  await page.getByRole('dialog').getByRole('button', { name: /close/i }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.emulateMedia({ forcedColors: 'active' })
  expect(await region.locator('thead th').first().evaluate((el) => getComputedStyle(el).backdropFilter)).toBe('none')
  await page.emulateMedia({ forcedColors: 'none' })
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByRole('button', { name: 'Show sidebar', exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: testInfo.outputPath('b10-material-narrow.png') })
})
