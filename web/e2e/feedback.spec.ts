import { expect, test, type Page } from '@playwright/test'

// Drag and drop, data entry and feedback block B4 (VD-056 and VD-058 to VD-063). Checks read real computed values.
const username = (page: Page) => page.getByLabel('Username', { exact: true })
const passwordInput = (page: Page) => page.getByLabel('Password', { exact: true })
const submit = (page: Page) => page.getByRole('button', { name: 'Sign in', exact: true })

test('data entry: validates on blur, never disables submit, summarizes and focuses the first error', async ({ page }) => {
  await page.goto('/login')
  await expect(username(page)).toBeVisible()

  // A fresh field shows no error while typing; leaving it empty shows the error next to it.
  await username(page).focus()
  await expect(page.getByText('Enter your username')).toHaveCount(0)
  await passwordInput(page).focus()
  await expect(username(page)).toHaveAttribute('aria-invalid', 'true')
  // A field with an error re-validates while typing and clears when valid.
  await username(page).fill('a')
  await expect(username(page)).not.toHaveAttribute('aria-invalid', 'true')

  await username(page).fill('')
  await expect(submit(page)).not.toBeDisabled()
  await submit(page).click()
  await expect(username(page)).toBeFocused()
  await expect(username(page)).toHaveCSS('border-color', 'rgb(145, 61, 55)')
  const summary = page.locator('.form-summary')
  await expect(summary).toHaveText('2 items need changes: Username, Password.')

  // VD-061: the banner is a tinted-glass callout with a uniform 1 px semantic hairline border and body-color text.
  const banner = await summary.evaluate((element) => {
    const style = getComputedStyle(element)
    return [style.borderInlineStartWidth, style.borderTopWidth, style.color, style.backdropFilter !== 'none']
  })
  expect(banner).toEqual(['1px', '1px', 'rgb(22, 32, 51)', true])

  // VD-060: the show-password icon uses the 1.65 line weight.
  const stroke = await page.getByRole('button', { name: 'Show password' }).locator('svg').evaluate((svg) => getComputedStyle(svg).strokeWidth)
  expect(stroke).toBe('1.65px')
})

test('startup wait: wordmark and one static status line under reduced motion', async ({ page }) => {
  await page.route('**/api/health', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    await route.continue()
  })
  await page.goto('/login', { waitUntil: 'commit' })
  const startup = page.locator('.startup-screen')
  const wordmark = startup.locator('.brand-glyph')
  await expect(wordmark).toBeVisible()
  expect(await wordmark.evaluate(el => {
    const rect = el.getBoundingClientRect()
    // Match the sign-in card's content area, excluding the reserved scrollbar gutter.
    const screen = el.parentElement!.getBoundingClientRect()
    return Math.abs(rect.x + rect.width / 2 - screen.x - screen.width / 2)
  })).toBeLessThanOrEqual(1)
  await expect(startup.getByRole('status')).toHaveText('Connecting to the shared drive…')
  await expect(page.locator('.ant-spin')).toHaveCount(0)
})
