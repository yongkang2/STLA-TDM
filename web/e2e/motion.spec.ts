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
  await page.waitForFunction(() => Array.from(document.querySelectorAll('.login-field-control')).every((field) => field.getAnimations().length === 0))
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
  // The transient inert press replica is not the interactive submit button.
  const submit = page.locator('.auth-submit:not([inert])')
  const idleWidth = (await submit.boundingBox())!.width
  await submit.click()
  await expect(submit).toHaveAttribute('data-phase', 'busy')
  expect((await submit.boundingBox())!.width).toBe(idleWidth)
  await expect(submit).toHaveAttribute('aria-disabled', 'true')
  await expect(submit.locator('.ant-spin, .ant-btn-loading-icon')).toHaveCount(0)

  // Phase 6 keeps the login surface until navigation commits.
  await expect(page).toHaveURL(/\/overview$/)
  await expect(page.getByRole('link', { name: 'Motion check', exact: true })).toBeVisible()

  await page.goto('/projects')
  const projectCard = page.locator('.project-card').filter({ hasText: 'Motion check' })
  await projectCard.hover()
  await expect(projectCard).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, -1)')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(projectCard).toHaveCSS('transform', 'none')
  await live(page)
  await page.goto('/overview')
  await page.locator('.calendar-title').hover()

  const overviewIcon = page.locator('.sidebar .nav-item[aria-current="page"] > svg')
  await expect(overviewIcon).toHaveCSS('color', 'rgb(36, 56, 130)')
  await expect(overviewIcon).toHaveCSS('fill', 'none')
  await overviewIcon.click()
  expect(await overviewIcon.evaluate(icon => icon.getAnimations().some(animation =>
    (animation.effect as KeyframeEffect).getKeyframes().some(frame => 'transform' in frame || 'scale' in frame)
  ))).toBe(false)
  await expect(page.locator('.navigation-highlight')).toHaveCount(0)

  // A transform on a fixed toolbar's ancestor makes it move with the table.
  for (const name of ['Collapse sidebar', 'Expand sidebar']) {
    const drift = await page.getByRole('button', { name, exact: true }).evaluate(async button => {
      const bar = document.querySelector('.topbar')!
      const rail = document.querySelector('.sidebar')!
      const measure = () => {
        const { top, right, left } = bar.getBoundingClientRect()
        return [top, right, left - rail.getBoundingClientRect().right]
      }
      const start = measure()
      if (!(button instanceof HTMLButtonElement)) throw Error('Expected a sidebar button')
      button.click()
      let max = 0
      const until = performance.now() + 240
      do {
        await new Promise(requestAnimationFrame)
        max = Math.max(max, ...measure().map((v, i) => Math.abs(v - start[i]!)))
      } while (performance.now() < until)
      return max
    })
    expect(drift).toBeLessThan(1)
  }

  // FL-006: switching page uses persistent chrome and a local reveal.
  await page.getByRole('link', { name: 'Motion check', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Test records' })).toBeVisible()

  // VD-023 and VD-036: the ledger lists three rows.
  const rows = page.locator('.ledger-panel tr[data-row-key]')
  await expect(rows).toHaveCount(3)

  // VD-033: the record opens from its name.
  await rows.first().getByRole('button').first().click()

  // FL-001 & FL-014 C: deleting slides remaining rows without cloning detached .row-ghost nodes and shows a glass notice toast without undo.
  await page.getByRole('button', { name: 'Move to recycle bin' }).first().click()
  await page.getByRole('button', { name: 'Move to recycle bin' }).last().click()
  const toast = page.locator('.toast')
  await expect(toast).toHaveCount(1)
  await expect(toast).toContainText('to the recycle bin')
  await expect(toast.getByRole('button')).toHaveCount(0)
  await expect(rows).toHaveCount(2)
  await expect(page.locator('.row-ghost')).toHaveCount(0)
  expect(await toast.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgba(245, 249, 255, 0.8)')

  // Locale changes must never fade the whole application.
  // Complete the modal focus handoff before driving a keyboard-only toolbar action.
  await expect(page.locator('.record-drawer .ant-drawer-content-wrapper')).toBeHidden()
  await page.locator('.workspace-language').focus()
  await expect(page.locator('.workspace-language')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('.workspace-language')).toBeFocused()
  expect(await animations(page, '#root')).toEqual([])
  await expect(page.locator('#root')).toHaveCSS('opacity', '1')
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
