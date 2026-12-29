import { expect, test, type Page } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const password = 'Glass-account-local-2026'
const username = (page: Page) => page.getByLabel('Username', { exact: true })
const passwordInput = (page: Page) => page.getByLabel('Password', { exact: true })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function register(page: Page, name: string) {
  await button(page, 'Register').click()
  await username(page).fill(name)
  await page.getByLabel('Name', { exact: true }).fill('Glass Account')
  await passwordInput(page).fill(password)
}

test('registers, reports errors, and remembers sign-in to Overview', async ({ page, browser }) => {
  await page.goto('/login')
  await register(page, 'glass-account')
  await button(page, 'Register').click()
  await expect(page.getByRole('status')).toHaveText('Account created. Sign in to continue.')
  await expect(username(page)).toHaveValue('glass-account')
  await expect(passwordInput(page)).toBeFocused()

  await passwordInput(page).fill('incorrect')
  await button(page, 'Sign in').click()
  await expect(page.getByRole('alert')).toHaveText('The username or password is incorrect.')
  // VD-012: the alert icon is a line icon, not a filled glyph.
  const alertIcon = page.getByRole('alert').locator('svg.status-icon')
  await expect(alertIcon).toHaveCount(1)
  await expect(alertIcon).toHaveCSS('fill', 'none')
  await expect(username(page)).toHaveValue('glass-account')
  await passwordInput(page).fill(password)
  await page.getByRole('checkbox', { name: 'Remember me' }).check()
  await button(page, 'Sign in').click()
  await expect(page).toHaveURL(/\/(setup|join)$/)

  // Provision only the approved destination needed for the account journey.
  const sharedPath = join(process.env.STLA_TDM_BROWSER_SHARE!, 'glass-account')
  await mkdir(sharedPath)
  const session = await (await page.request.get('/api/session')).json()
  const headers = { Origin: process.env.STLA_TDM_BROWSER_URL!, 'X-CSRF-TOKEN': session.csrfToken }
  await expect(await page.request.put('/api/workspace', { headers, data: { sharedPath } })).toBeOK()
  await expect(await page.request.post('/api/team/create', { headers })).toBeOK()
  await page.goto('/login')
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible()

  const storageState = await page.context().storageState()
  expect(storageState.cookies.some((cookie) => cookie.httpOnly && cookie.expires > Date.now() / 1000)).toBe(true)
  const reopened = await browser.newContext({
    baseURL: process.env.STLA_TDM_BROWSER_URL,
    locale: 'en-US',
    storageState: { ...storageState, cookies: storageState.cookies.filter((cookie) => cookie.expires > 0) },
  })
  try {
    const nextPage = await reopened.newPage()
    await nextPage.goto('/login')
    await expect(nextPage).toHaveURL(/\/overview$/)
    await button(nextPage, 'Settings').click()
    await nextPage.getByRole('tab', { name: 'Personal account' }).click()
    await nextPage.getByRole('button', { name: 'Sign out' }).click()
    await expect(nextPage).toHaveURL(/\/login$/)
    await nextPage.goto('/overview')
    await expect(nextPage).toHaveURL(/\/login$/)
    await username(nextPage).fill('glass-account')
    await passwordInput(nextPage).fill(password)
    await button(nextPage, 'Sign in').click()
    await expect(nextPage).toHaveURL(/\/overview$/)
  } finally {
    await reopened.close()
  }
})

for (const interruption of ['connection reset', 'missing response body']) {
  test(`signs in after the real registration response is interrupted by ${interruption}`, async ({ page }) => {
    const name = interruption === 'connection reset' ? 'glass-interrupted' : 'glass-incomplete'
    await page.goto('/login')
    await register(page, name)
    await page.route('**/api/account/register', async (route) => {
      const saved = await route.fetch({ maxRetries: 0 })
      expect(saved.status()).toBe(201)
      if (interruption === 'connection reset') await route.abort('connectionreset')
      else await route.fulfill({ response: saved, body: '' })
    }, { times: 1 })
    await button(page, 'Register').click()
    await expect(page.getByRole('alert')).toContainText('Registration was interrupted.')
    await expect(username(page)).toHaveValue(name)
    await expect(passwordInput(page)).toHaveValue(password)
    await button(page, 'Register').click()
    await expect(username(page)).toHaveAccessibleDescription('That username is already registered.')
    await expect(username(page)).toBeFocused()
    await button(page, 'Sign in').click()
    await expect(username(page)).toHaveValue(name)
    await expect(passwordInput(page)).toHaveValue('')
    await passwordInput(page).fill(password)
    await button(page, 'Sign in').click()
    await expect(page).toHaveURL(/\/(setup|join)$/)
  })
}

test('a single click on the sign-in background replays the orbit', async ({ page }) => {
  await page.clock.install()
  await page.goto('/login')
  await expect(username(page)).toBeVisible()
  const orbit = page.locator('canvas.auth-scene')
  const picture = () => orbit.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const still = await picture()

  await username(page).click()
  await page.clock.runFor(32)
  expect(await picture()).toBe(still)

  for (let replay = 0; replay < 2; replay++) {
    await page.mouse.click(1, 1)
    await page.clock.runFor(32)
    expect((await picture()) !== still, 'The background starts moving after one click').toBe(true)
    await page.clock.fastForward(2300)
    expect(await picture()).toBe(still)
  }
})

test('glass account forms fit both widths and languages and honor reduced motion', async ({ page }, testInfo) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 1440 ? 1000 : 844 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/login')
    const capture = async (name: string) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      for (const input of await page.locator('.login-field input').all()) {
        await expect(input).toHaveCSS('border-top-left-radius', '14px')
        expect(await input.evaluate((field: HTMLInputElement) =>
          field.getBoundingClientRect().top - field.labels![0]!.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(4)
      }
      await page.screenshot({ path: testInfo.outputPath(`${name}-${width}.png`), fullPage: true })
    }
    await username(page).press('Tab')
    await page.keyboard.press('Shift+Tab')
    await expect(username(page)).toBeFocused()
    await expect(username(page)).toHaveCSS('outline-offset', '-2px')
    await capture('sign-in-en')
    const orbit = page.locator('canvas.auth-scene')
    const still = await orbit.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())
    await page.mouse.click(1, 1)
    expect(await orbit.evaluate(async (canvas: HTMLCanvasElement) => {
      await new Promise(requestAnimationFrame)
      return canvas.toDataURL()
    })).toBe(still)
    await button(page, 'Register').click()
    await capture('register-en')
    await username(page).fill('glass-preview')
    await page.getByLabel('Name', { exact: true }).fill('Glass Preview')
    await passwordInput(page).fill(password)
    await passwordInput(page).press('Tab')
    const reveal = button(page, 'Show password')
    await expect(reveal).toBeFocused()
    await expect(reveal).toHaveCSS('outline-style', 'solid')
    await reveal.press('Space')
    await expect(reveal).toHaveAttribute('aria-pressed', 'true')
    await expect(passwordInput(page)).toHaveAttribute('type', 'text')
    await expect(page.getByRole('button', { name: /Switch language/ })).toHaveCount(1)
    await button(page, 'Sign in').click()
    await expect(username(page)).toHaveValue('glass-preview')
    await expect(passwordInput(page)).toHaveValue('')
    await page.evaluate(() => localStorage.setItem('stla-tdm-locale', 'zh-CN'))
    await page.reload()
    await button(page, '注册').click()
    await page.getByLabel('账号', { exact: true }).fill('glass-preview')
    await page.getByLabel('姓名', { exact: true }).fill('Glass Preview')
    const localizedPassword = page.getByLabel('密码', { exact: true })
    await expect(page.getByRole('button', { name: /切换语言/ })).toHaveCount(1)
    await localizedPassword.fill('')
    await button(page, '注册').click()
    await expect(localizedPassword).toHaveAccessibleDescription('请输入密码')
    await expect(localizedPassword).toBeFocused()
    await capture('register-zh')
    await button(page, '登录').click()
    await capture('sign-in-zh')

    const submit = button(page, '登录')
    // Release outside the button so this isolates press feedback from submitting the form.
    await submit.hover()
    await page.mouse.down()
    await expect(submit).toHaveCSS('scale', 'none')
    await expect(submit).toHaveCSS('transition-duration', '0s')
    await page.mouse.move(1, 1)
    await page.mouse.up()
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await submit.hover()
    await page.mouse.down()
    await expect(submit).toHaveCSS('scale', 'none')
    await expect(submit).toHaveCSS('box-shadow', /inset/)
    await page.mouse.move(1, 1)
    await page.mouse.up()
    await expect(submit).toHaveCSS('scale', 'none')
    await page.evaluate(() => localStorage.setItem('stla-tdm-locale', 'en-US'))
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.evaluate(() => localStorage.setItem('stla-tdm-appearance', '"dark"'))
  await page.reload()
  await expect(page.locator('.auth-content')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('.auth-backdrop')).toHaveAttribute('data-glisse-backdrop', '')
  await expect(page.locator('.auth-backdrop')).toHaveCSS('filter', /url\("#glisse-lens-/)
  await expect(username(page)).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('sign-in-dark.png') })
  await button(page, 'Register').click()
  await expect(page.getByLabel('Name', { exact: true })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('register-dark.png') })
  await page.emulateMedia({ contrast: 'more' })
  await expect(page.locator('.auth-language')).toHaveCSS('backdrop-filter', 'none')
  await expect(page.locator('.auth-content')).toHaveCSS('backdrop-filter', 'none')
})
