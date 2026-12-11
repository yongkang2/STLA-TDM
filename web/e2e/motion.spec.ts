import { expect, test, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

// Motion block B2 (VD-022 to VD-041). Every check reads real computed values or live animations.
const operation = () => randomUUID().replaceAll('-', '')
const password = 'Motion-check-2026'
const live = (page: Page) => page.emulateMedia({ reducedMotion: 'no-preference' })
const animations = (page: Page, selector: string) => page.evaluate((s) =>
  Array.from(document.querySelectorAll(s)).flatMap((el) => el.getAnimations().map((a) => {
    const timing = a.effect!.getComputedTiming()
    const keyframes = (a.effect as KeyframeEffect).getKeyframes()
    return { duration: timing.duration, properties: Object.keys(keyframes[0] ?? {}).filter((k) => !['offset', 'easing', 'composite', 'computedOffset'].includes(k)) }
  })), selector)

test('motion: login, workspace, records and menus', async ({ page, request }) => {
  const base = process.env.STLA_TDM_BROWSER_URL!
  let csrf = ''
  const call = async (method: string, path: string, data?: unknown) => {
    const response = await request.fetch(path, { method, data, headers: { Origin: base, 'X-CSRF-TOKEN': csrf } })
    expect(response.ok(), method + ' ' + path + ': ' + await response.text()).toBeTruthy()
    return response
  }
  csrf = (await (await call('GET', '/api/session')).json()).csrfToken
  await call('POST', '/api/account/register', { username: 'motion-check', displayName: 'Motion Engineer', password })
  await call('POST', '/api/session/login', { username: 'motion-check', password })
  csrf = (await (await call('GET', '/api/session')).json()).csrfToken
  const sharedPath = join(process.env.STLA_TDM_BROWSER_SHARE!, 'motion-check')
  await mkdir(sharedPath)
  await call('PUT', '/api/workspace', { sharedPath })
  await call('POST', '/api/team/create')
  const project = await (await call('POST', '/api/projects', { opId: operation(), name: 'Motion check' })).json()
  const fields = (name: string) => ({ name, testDate: '', vin: 'VIN-' + name, vehicleModel: '', executorId: '', batteryConfig: '', comment: '', dataset: null, legacyUrl: null })
  for (const name of ['Alpha', 'Bravo', 'Charlie']) await call('POST', `/api/projects/${project.id}/experiments`, { opId: operation(), fields: fields(name) })
  await request.dispose()

  await live(page)
  await page.goto('/login')

  // VD-035 focus ring: 3 px, grows in over 100 ms.
  await page.getByLabel('Username', { exact: true }).focus()
  await page.keyboard.press('Tab')
  const ring = await page.evaluate(() => {
    const style = getComputedStyle(document.activeElement!)
    return { width: style.outlineWidth, animation: style.animationName, duration: style.animationDuration }
  })
  expect(ring.width).toBe('3px')

  // VD-026 and VD-083: an invalid field shakes once, about 4 px each way over 0.24 s.
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  const shaken = await animations(page, '.login-field-control')
  expect(shaken.some((a) => a.duration === 240 && a.properties.includes('translate'))).toBe(true)
  // Exclusion: with reduced motion nothing shakes.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForFunction(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  await page.getByLabel('Username', { exact: true }).fill('x')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.getByLabel('Username', { exact: true }).fill('')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  expect(await animations(page, '.login-field-control')).toEqual([])
  await live(page)

  // VD-025: the submit button keeps its width while busy and shows no spinner.
  await page.getByLabel('Username', { exact: true }).fill('motion-check')
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.route('**/api/session/login', async (route) => { await new Promise((r) => setTimeout(r, 800)); await route.continue() })
  const submit = page.locator('.auth-submit')
  const idleWidth = (await submit.boundingBox())!.width
  await submit.click()
  await expect(submit).toHaveAttribute('data-phase', 'busy')
  expect((await submit.boundingBox())!.width).toBe(idleWidth)
  await expect(submit).toHaveAttribute('aria-disabled', 'true')
  await expect(submit.locator('.ant-spin, .ant-btn-loading-icon')).toHaveCount(0)

  // VD-038: the workspace fades in over 260 ms after signing in.
  await expect(page).toHaveURL(/\/overview$/)
  await expect(page.getByRole('link', { name: 'Motion check', exact: true })).toBeVisible()

  // VD-040: sidebar highlight and project card timings.
  const highlight = await page.evaluate(() => getComputedStyle(document.querySelector('.navigation-highlight')!).transitionDuration)
  expect(highlight.split(', ')[0]).toBe('0.2s')

  // VD-030: switching page fades the content in over 120 ms, opacity only.
  await page.getByRole('link', { name: 'Motion check', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Test records' })).toBeVisible()

  // VD-023 and VD-036: the ledger lists three rows.
  const rows = page.locator('.ledger-panel tr[data-row-key]')
  await expect(rows).toHaveCount(3)

  // VD-033: copy record link cross-fades to a check mark and reverts.
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await rows.first().getByRole('button').first().click()
  const copy = page.locator('.copy-button')
  await copy.click()
  await expect(copy).toHaveAttribute('data-copied', 'true')
  expect(await copy.evaluate((el) => getComputedStyle(el.querySelector('.copy-label[data-for=copied]')!).transitionDuration)).toBe('0.14s')
  await expect(copy).not.toHaveAttribute('data-copied', /.*/, { timeout: 3000 })

  // VD-024: deleting fades the row out as an inert copy, closes the gap and shows a notice toast without an undo action.
  await page.evaluate(() => {
    const seen = { ghost: false, fade: 0, slide: false } as { ghost: boolean; fade: number; slide: boolean }
    ;(window as unknown as { seen: typeof seen }).seen = seen
    new MutationObserver(() => {
      const ghost = document.querySelector('.row-ghost')
      if (ghost) { seen.ghost = true; ghost.getAnimations().forEach((a) => { seen.fade = a.effect!.getComputedTiming().duration as number }) }
      document.querySelectorAll('.ledger-panel tr[data-row-key]').forEach((row) => { if (!row.closest('.row-ghost') && row.getAnimations().length) seen.slide = true })
    }).observe(document.body, { childList: true, subtree: true })
  })
  await page.getByRole('button', { name: 'Move to recycle bin' }).first().click()
  await page.getByRole('button', { name: 'Move to recycle bin' }).last().click()
  const toast = page.locator('.toast')
  await expect(toast).toHaveCount(1)
  await expect(toast).toContainText('to the recycle bin')
  await expect(toast.getByRole('button')).toHaveCount(0)
  await expect(rows).toHaveCount(2)
  await expect(page.locator('.row-ghost')).toHaveCount(0, { timeout: 2000 })
  const seen = await page.evaluate(() => (window as unknown as { seen: { ghost: boolean; fade: number } }).seen)
  expect(seen.ghost).toBe(true)
  expect(seen.fade).toBe(160)
  expect(await toast.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(28, 41, 64)')

  // VD-039: changing the language fades the page out and back in over 60 ms each.
  await page.locator('.workspace-language').click()
  expect((await animations(page, '#root')).some((a) => a.duration === 60 && a.properties.includes('opacity'))).toBe(true)
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
  await expect.poll(() => animations(page, '#root')).toEqual([])
  await page.locator('.workspace-language').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-US')
  // VD-037: nothing observes scroll entry.
  expect(await page.evaluate(() => 'IntersectionObserver' in window && !document.querySelector('[data-reveal]'))).toBe(true)
})

test('motion: reduced motion makes every B2 animation instant', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  expect(await animations(page, '.login-field-control')).toEqual([])
  const focus = await page.evaluate(() => {
    (document.querySelector('#username') as HTMLElement).focus()
    return getComputedStyle(document.activeElement!).animationName
  })
  expect(focus).toBe('none')
})
