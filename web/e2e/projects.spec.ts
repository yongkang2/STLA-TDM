import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const operation = () => randomUUID().replaceAll('-', '')
const password = 'Glass-projects-2026!'
const description = 'Winter calibration\n低温复测范围'

function service(request: APIRequestContext, origin: string) {
  return async (method: string, path: string, data?: unknown) => {
    const session = await request.get('/api/session')
    const { csrfToken } = await session.json()
    return request.fetch(path, { method, data, headers: { Origin: origin, 'X-CSRF-TOKEN': csrfToken } })
  }
}

async function createOnPage(page: Page, name: string, details?: string) {
  const dialog = page.getByRole('dialog', { name: 'New project', exact: true })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill(name)
  if (details) await dialog.getByRole('textbox', { name: 'Project description (optional)' }).fill(details)
  await dialog.getByRole('button', { name: 'Create', exact: true }).click()
}

test('stores project descriptions and rejects renamed projects from members and stale administrators', async ({ page: admin, browser }, testInfo) => {
  const base = process.env.STLA_TDM_BROWSER_URL!
  const peerBase = process.env.STLA_TDM_BROWSER_PEER_URL!
  const sharedPath = join(process.env.STLA_TDM_BROWSER_SHARE!, 'project-descriptions')
  await mkdir(sharedPath)
  const peer = await browser.newContext({ baseURL: peerBase, locale: 'en-US', viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  const member = await peer.newPage()
  const adminApi = service(admin.request, base)
  const memberApi = service(member.request, peerBase)
  try {
    for (const [api, username] of [[adminApi, 'project-admin'], [memberApi, 'project-member']] as const) {
      await expect(await api('POST', '/api/account/register', { username, displayName: username, password })).toBeOK()
      await expect(await api('POST', '/api/session/login', { username, password })).toBeOK()
      await expect(await api('PUT', '/api/workspace', { sharedPath })).toBeOK()
    }
    await expect(await adminApi('POST', '/api/team/create')).toBeOK()
    await expect(await memberApi('POST', '/api/team/join')).toBeOK()
    const [request] = await (await adminApi('GET', '/api/team/requests')).json()
    await expect(await adminApi('POST', '/api/team/requests/' + request.key + '/approve', {})).toBeOK()

    await member.goto('/overview')
    await member.getByRole('button', { name: 'New project', exact: true }).click()
    // Deliver the create request to the real service, then simulate losing its result.
    await member.route('**/api/projects', async (route) => {
      expect((await route.fetch()).status()).toBe(201)
      await route.abort('connectionreset')
    }, { times: 1 })
    await createOnPage(member, 'Glacier', description)
    const interrupted = member.getByRole('dialog', { name: 'New project', exact: true })
    await expect(interrupted.getByRole('alert')).toBeVisible()
    await expect(interrupted.getByRole('textbox', { name: 'Project description (optional)' })).toHaveValue(description)
    await interrupted.getByRole('button', { name: 'Create', exact: true }).click()
    await expect(member.getByRole('heading', { name: 'Glacier', exact: true })).toBeVisible()
    const url = new URL(member.url())
    const id = url.pathname.split('/').at(-1)!
    await expect(member.getByText(/Winter calibration/)).toBeVisible()
    await expect(member.getByRole('button', { name: 'Project actions' })).toHaveCount(0)
    const denied = await memberApi('PATCH', '/api/projects/' + id, { opId: operation(), name: 'Denied', baseVersion: 1 })
    expect(denied.status()).toBe(403)

    await admin.goto('/overview')
    const cards = admin.getByRole('region', { name: 'Projects', exact: true })
    await expect(cards.getByRole('link', { name: /Glacier.*Winter calibration/ })).toBeVisible()
    await admin.getByRole('complementary').getByRole('button', { name: 'New project', exact: true }).click()
    await createOnPage(admin, 'Plain project')
    await expect(admin.getByText('No project description')).toBeVisible()
    await admin.goto('/overview')
    await expect(cards.getByRole('link', { name: /Plain project.*No project description/ })).toBeVisible()
    await expect(cards.getByRole('link', { name: /Glacier.*Winter calibration/ })).toHaveCount(1)
    await admin.screenshot({ path: testInfo.outputPath('projects-overview-en-1440.png'), fullPage: true })

    await cards.getByRole('link', { name: /Glacier.*Winter calibration/ }).click()
    await admin.getByRole('button', { name: 'Project actions' }).click()
    await admin.getByRole('menuitem', { name: 'Rename', exact: true }).click()
    const rename = admin.getByRole('dialog', { name: 'Rename project', exact: true })
    await expect(rename.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Glacier')
    await expect(rename.getByRole('textbox', { name: 'Name', exact: true })).toHaveAccessibleDescription('The shared folder keeps its current name.')
    await rename.getByRole('textbox', { name: 'Name', exact: true }).fill('Proposed stale name')
    await expect(await adminApi('PATCH', '/api/projects/' + id, { opId: operation(), name: 'Changed elsewhere', baseVersion: 1 })).toBeOK()
    await rename.getByRole('button', { name: 'Rename', exact: true }).click()
    await expect(rename.getByRole('alert')).toContainText('This project changed while you were editing.')
    await expect(rename.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Proposed stale name')
    await admin.screenshot({ path: testInfo.outputPath('project-conflict-en-1440.png') })
    await rename.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(admin.getByRole('heading', { name: 'Changed elsewhere' })).toBeVisible()
    await admin.getByRole('button', { name: 'Project actions' }).click()
    await admin.getByRole('menuitem', { name: 'Rename', exact: true }).click()
    await expect(rename.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Changed elsewhere')
    await rename.getByRole('textbox', { name: 'Name', exact: true }).fill('Glacier calibration')
    await rename.getByRole('button', { name: 'Rename', exact: true }).click()
    await expect(admin.getByRole('heading', { name: 'Glacier calibration' })).toBeVisible()
    expect(new URL(admin.url()).pathname).toBe(url.pathname)
    await admin.reload()
    await expect(admin.getByText(/Winter calibration/)).toBeVisible()
    await member.reload()
    await expect(member.getByRole('heading', { name: 'Glacier calibration' })).toBeVisible()
    await member.getByRole('button', { name: 'Switch language: 中文' }).click()
    await expect(member.getByText(/低温复测范围/)).toBeVisible()
    await expect(member.getByRole('button', { name: '项目操作' })).toHaveCount(0)
    expect(await member.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
    await member.screenshot({ path: testInfo.outputPath('project-member-zh-390.png'), fullPage: true })
  } finally {
    await peer.close()
  }
})
