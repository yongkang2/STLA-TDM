import { expect, test, type Page } from '@playwright/test'
import { mkdir, rename } from 'node:fs/promises'
import { join } from 'node:path'

const password = 'Glass-team-local-2026'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const sharedFolder = (page: Page) => page.getByRole('textbox', { name: 'Shared folder', exact: true })

async function setAccountLanguage(page: Page, locale: 'zh-CN' | 'en-US') {
  const session = await (await page.request.get('/api/session')).json()
  const response = await page.request.put('/api/account/locale', {
    headers: { Origin: new URL(page.url()).origin, 'X-CSRF-TOKEN': session.csrfToken },
    data: { locale },
  })
  await expect(response).toBeOK()
  await page.reload()
}

async function registerAndSignIn(page: Page, username: string, name: string) {
  await page.goto('/login')
  await button(page, 'Register').click()
  await page.getByLabel('Username', { exact: true }).fill(username)
  await page.getByLabel('Name', { exact: true }).fill(name)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await button(page, 'Register').click()
  await expect(page.getByRole('status')).toHaveText('Account created. Sign in to continue.')
  await page.getByLabel('Password', { exact: true }).fill(password)
  await button(page, 'Sign in').click()
  await expect(page).toHaveURL(/\/(join|setup)$/)
}

test('uses two independent profiles to connect, approve, decline, revoke and recover', async ({ page: admin, browser }, testInfo) => {
  const peerUrl = process.env.STLA_TDM_BROWSER_PEER_URL
  if (!peerUrl) throw new Error('Run npm run test:browser to start an independent applicant service.')
  const peer = await browser.newContext({ baseURL: peerUrl, locale: 'en-US', viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  const share = join(process.env.STLA_TDM_BROWSER_SHARE!, 'team-setup')
  await mkdir(share)

  try {
    await registerAndSignIn(admin, 'team-glass-admin', 'Team Admin')
    await admin.goto('/SETUP/')
    const missing = join(share, 'missing')
    await sharedFolder(admin).fill(missing)
    await button(admin, 'Connect').click()
    await expect(sharedFolder(admin)).toHaveAttribute('aria-invalid', 'true')
    await expect(sharedFolder(admin)).toHaveValue(missing)
    await expect(sharedFolder(admin)).toBeFocused()
    await expect(sharedFolder(admin)).toHaveAccessibleDescription(/cannot be reached|unreachable|connect/i)
    await expect(admin.getByRole('navigation')).toHaveCount(0)
    await admin.screenshot({ path: testInfo.outputPath('setup-error-en-1440.png') })

    await sharedFolder(admin).fill(share)
    await button(admin, 'Connect').click()
    await expect(admin.getByRole('heading', { name: 'No team yet' })).toBeVisible()
    await button(admin, 'Create team and become administrator').click()
    await admin.getByRole('dialog').getByRole('button', { name: 'Create team', exact: true }).click()
    await expect(admin).toHaveURL(/\/overview$/)

    const applicant = await peer.newPage()
    await registerAndSignIn(applicant, 'team-glass-applicant', 'Team Applicant')
    const statuses = await Promise.all([admin, applicant].map(async (page) => (await page.request.get('/api/team')).json()))
    expect(statuses[0].deviceId).not.toBe(statuses[1].deviceId)
    await applicant.goto('/setup')
    await expect(applicant.getByRole('button', { name: /Switch language/ })).toHaveCount(0)
    await setAccountLanguage(applicant, 'zh-CN')
    await applicant.getByRole('textbox', { name: '共享目录', exact: true }).fill(share)
    await expect(applicant.getByRole('textbox', { name: '共享目录', exact: true })).toHaveValue(share)
    expect(await applicant.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
    await applicant.screenshot({ path: testInfo.outputPath('setup-zh-390.png') })
    await expect(applicant.getByRole('button', { name: /切换语言/ })).toHaveCount(0)
    await setAccountLanguage(applicant, 'en-US')
    await sharedFolder(applicant).fill(share)
    await button(applicant, 'Connect').click()
    await expect(applicant.getByRole('heading', { name: 'Join the team' })).toBeVisible()
    const moved = share + '-offline'
    await rename(share, moved)
    try {
      await applicant.goto('/overview')
      await expect(applicant.getByRole('heading', { name: 'Cannot verify access' })).toBeVisible()
    } finally {
      await rename(moved, share)
    }
    await button(applicant, 'Check again').click()
    await button(applicant, 'Send request').click()
    await expect(applicant.getByRole('heading', { name: 'Waiting for approval' })).toBeVisible()
    await applicant.goto('/overview')
    await expect(applicant).toHaveURL(/\/join$/)
    expect((await applicant.request.get('/api/catalog')).status()).toBe(403)
    await applicant.screenshot({ path: testInfo.outputPath('awaiting-approval-en-390.png') })

    await button(admin, 'Settings').click()
    await admin.getByRole('menuitem', { name: 'Team approval' }).click()
    await expect(admin.getByText('Team Applicant', { exact: true })).toBeVisible()
    await admin.screenshot({ path: testInfo.outputPath('team-requests-en-1440.png') })
    await button(admin, 'Approve').press('Enter')
    await admin.getByRole('dialog').getByRole('button', { name: 'Approve', exact: true }).click()
    await expect(admin.getByText('No pending requests')).toBeVisible()
    await button(applicant, 'Check again').click()
    await expect(applicant).toHaveURL(/\/overview$/)
    await expect(await applicant.request.get('/api/catalog')).toBeOK()
    expect((await applicant.request.get('/api/team/requests')).status()).toBe(403)
    const approvedMember = (await (await applicant.request.get('/api/team')).json()).memberId
    expect(approvedMember).toBeTruthy()

    await button(applicant, 'Show sidebar').click()
    await applicant.getByRole('dialog').getByRole('button', { name: 'Settings', exact: true }).click()
    await applicant.getByRole('menuitem', { name: 'Sign out' }).click()
    await expect(applicant).toHaveURL(/\/login$/)
    await registerAndSignIn(applicant, 'team-glass-declined', 'Team Declined')
    await button(applicant, 'Send request').click()
    await expect(applicant.getByRole('heading', { name: 'Waiting for approval' })).toBeVisible()
    await admin.reload()
    await button(admin, 'Decline').click()
    await admin.getByRole('dialog').getByRole('button', { name: 'Decline', exact: true }).click()
    await expect(admin.getByText('No pending requests')).toBeVisible()
    await button(applicant, 'Check again').click()
    await expect(applicant.getByRole('heading', { name: 'Request declined' })).toBeVisible()
    expect((await applicant.request.get('/api/catalog')).status()).toBe(403)
    await applicant.goto('/overview')
    await expect(applicant).toHaveURL(/\/join$/)
    await expect(applicant.getByRole('heading', { name: 'Request declined' })).toBeVisible()

    const member = admin.getByRole('region', { name: 'Members' }).getByRole('listitem').filter({ hasText: 'Team Applicant' })
    await member.getByRole('button', { name: 'Revoke', exact: true }).click()
    await admin.getByRole('dialog').getByRole('button', { name: 'Revoke', exact: true }).click()
    await expect(member.getByText('Revoked', { exact: true })).toBeVisible()
    await button(applicant, 'Sign out').click()
    await expect(applicant).toHaveURL(/\/login$/)
    await applicant.getByLabel('Username', { exact: true }).fill('team-glass-applicant')
    await applicant.getByLabel('Password', { exact: true }).fill(password)
    await button(applicant, 'Sign in').click()
    await expect(applicant.getByRole('heading', { name: 'Access removed' })).toBeVisible()
    await applicant.goto('/overview')
    await expect(applicant).toHaveURL(/\/join$/)
    expect((await applicant.request.get('/api/catalog')).status()).toBe(403)

    await button(applicant, 'Send a new request').click()
    await expect(applicant.getByRole('heading', { name: 'Waiting for approval' })).toBeVisible()
    await admin.reload()
    await button(admin, 'Approve').click()
    const approval = admin.getByRole('dialog')
    await approval.getByRole('combobox').click()
    await admin.locator('.ant-select-dropdown').getByText('Team Applicant', { exact: true }).click()
    await approval.getByRole('button', { name: 'Approve', exact: true }).click()
    await expect(admin.getByText('No pending requests')).toBeVisible()
    await button(applicant, 'Check again').click()
    await expect(applicant).toHaveURL(/\/overview$/)
    expect((await (await applicant.request.get('/api/team')).json()).memberId).toBe(approvedMember)

    await button(admin, 'Settings').click()
    await admin.getByRole('menuitem', { name: 'Shared drive' }).click()
    const drawer = admin.getByRole('dialog', { name: 'Shared drive' })
    await drawer.getByRole('button', { name: 'Check now' }).click()
    await expect(drawer.getByText('Connected', { exact: true })).toBeVisible()
    await rename(share, moved)
    try {
      await drawer.getByRole('button', { name: 'Check now' }).click()
      await expect(drawer.getByText('Disconnected', { exact: true })).toBeVisible()
    } finally {
      await rename(moved, share)
    }
    await drawer.getByRole('button', { name: 'Check now' }).click()
    await expect(drawer.getByText('Connected', { exact: true })).toBeVisible()
    await admin.screenshot({ path: testInfo.outputPath('connection-restored-en-1440.png') })
  } finally {
    await peer.close()
  }
})
