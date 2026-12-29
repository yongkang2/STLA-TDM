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

async function createOnPage(page: Page, name: string, details?: string, icon?: string) {
  const dialog = page.getByRole('dialog', { name: 'New project', exact: true })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill(name)
  if (details) await dialog.getByRole('textbox', { name: 'Project description (optional)' }).fill(details)
  if (icon) await dialog.getByRole('radio', { name: icon, exact: true }).check()
  await dialog.getByRole('button', { name: 'Create', exact: true }).click()
}

test('project fields keep their theme on hover and focus', async ({ page }, testInfo) => {
  const sharedPath = join(process.env.STLA_TDM_BROWSER_SHARE!, 'project-field-appearance')
  await mkdir(sharedPath)
  const api = service(page.request, process.env.STLA_TDM_BROWSER_URL!)
  const username = 'project-field-owner'
  await expect(await api('POST', '/api/account/register', { username, displayName: username, password })).toBeOK()
  await expect(await api('POST', '/api/session/login', { username, password })).toBeOK()
  await expect(await api('PUT', '/api/workspace', { sharedPath })).toBeOK()
  await expect(await api('POST', '/api/team/create')).toBeOK()

  for (const theme of ['dark', 'light'] as const) {
    await page.goto('/projects')
    await page.evaluate(appearance => localStorage.setItem('stla-tdm-appearance', JSON.stringify(appearance)), theme)
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    const projects = page.getByRole('region', { name: 'Projects', exact: true })
    const newProject = projects.getByRole('button', { name: 'New project', exact: true })
    await expect(newProject).toBeVisible()
    await expect(page.locator('.topbar .material-lens')).toHaveAttribute('data-rim', '')
    await expect(page.locator('.sidebar .material-lens')).toHaveAttribute('data-rim', '')
    await page.screenshot({ path: testInfo.outputPath(`project-edges-${theme}.png`) })
    await newProject.click()
    const dialog = page.getByRole('dialog', { name: 'New project', exact: true })
    const name = dialog.getByRole('textbox', { name: 'Name', exact: true })
    const description = dialog.getByRole('textbox', { name: 'Project description (optional)' })
    await name.fill('Calibration')
    await name.press('End')
    await name.hover()
    await expect(name).toBeFocused()
    await expect(name).toHaveCSS('background-color', theme === 'dark' ? 'rgb(46, 46, 51)' : 'rgba(255, 255, 255, 0.94)')
    await expect(name).toHaveCSS('box-shadow', /0px 0px 0px 3px/)
    await dialog.screenshot({ path: testInfo.outputPath(`project-fields-${theme}.png`) })
    await description.hover()
    await expect(description).toHaveCSS('background-color', theme === 'dark' ? 'rgb(46, 46, 51)' : 'rgba(255, 255, 255, 0.94)')
    await page.keyboard.press('Tab')
    await expect(description).toBeFocused()
    await expect(description).toHaveCSS('box-shadow', /0px 0px 0px 3px/)
    await name.clear()
    await dialog.getByRole('button', { name: 'Create', exact: true }).click()
    await expect(name).toHaveAttribute('aria-invalid', 'true')
    await name.hover()
    await expect(name).toBeFocused()
    await expect.poll(() => name.evaluate(field => {
      const [red, green, blue] = getComputedStyle(field).borderTopColor.match(/\d+/g)!.map(Number)
      return red - Math.max(green, blue)
    })).toBeGreaterThan(100)
  }
})

test('shares project metadata and rejects edits from members and stale administrators', async ({ page: admin, browser }, testInfo) => {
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

    await member.goto('/projects')
    await member.getByRole('region', { name: 'Projects', exact: true })
      .getByRole('button', { name: 'New project', exact: true }).click()
    const create = member.getByRole('dialog', { name: 'New project', exact: true })
    await expect(create.getByRole('radio')).toHaveCount(12)
    // VD-013: twelve distinct pure line shapes, no characters.
    const shapes = await create.locator('svg[data-project-icon]').evaluateAll((icons) => icons.map((icon) => ({
      id: icon.getAttribute('data-project-icon'), text: icon.querySelector('text') !== null || !!icon.textContent?.trim(), fill: getComputedStyle(icon).fill,
    })))
    expect(new Set(shapes.map((shape) => shape.id)).size).toBe(12)
    expect(shapes.filter((shape) => shape.text || shape.fill !== 'none')).toEqual([])
    await expect(create.getByRole('group', { name: 'Project icon' })).toHaveText('Project icon')
    await member.screenshot({ path: testInfo.outputPath('project-icon-picker-en-390.png') })
    const coldIcon = create.getByRole('radio', { name: 'Cold test', exact: true })
    await coldIcon.focus()
    await expect(coldIcon).toBeFocused()
    await expect(member.getByRole('tooltip', { name: 'Cold test' })).toHaveCount(0)
    // Deliver the create request to the real service, then simulate losing its result.
    await member.route('**/api/projects', async (route) => {
      expect((await route.fetch()).status()).toBe(201)
      await route.abort('connectionreset')
    }, { times: 1 })
    await createOnPage(member, 'Glacier', description, 'Cold test')
    const interrupted = member.getByRole('dialog', { name: 'New project', exact: true })
    await expect(interrupted.getByRole('alert')).toBeVisible()
    await expect(interrupted.getByRole('textbox', { name: 'Project description (optional)' })).toHaveValue(description)
    await expect(interrupted.getByRole('radio', { name: 'Cold test', exact: true })).toBeChecked()
    await interrupted.getByRole('button', { name: 'Create', exact: true }).click()
    await expect(member.getByRole('heading', { name: 'Glacier', exact: true })).toBeVisible()
    const url = new URL(member.url())
    const id = url.pathname.split('/').at(-1)!
    await expect(member.getByText(/Winter calibration/)).toBeVisible()
    await expect(member.locator('.project-identity [data-project-icon]')).toHaveAttribute('data-project-icon', 'cold')
    await expect(member.getByRole('button', { name: 'Project actions' })).toHaveCount(0)
    const denied = await memberApi('PATCH', '/api/projects/' + id, { opId: operation(), name: 'Denied', baseVersion: 1 })
    expect(denied.status()).toBe(403)

    await admin.goto('/projects')
    const cards = admin.getByRole('region', { name: 'Projects', exact: true })
    await expect(cards.getByRole('link', { name: /Glacier.*Winter calibration/ })).toBeVisible()
    await admin.getByRole('complementary').getByRole('button', { name: 'Projects', exact: true }).click({ button: 'right' })
    await admin.getByRole('menuitem', { name: 'New project', exact: true }).click()
    await createOnPage(admin, 'Plain project')
    await expect(admin.getByText('No project description')).toBeVisible()
    await expect(admin.locator('.project-identity [data-project-icon]')).toHaveAttribute('data-project-icon', 'folder')
    await admin.goto('/projects')
    await expect(cards.getByRole('link', { name: /Plain project.*No project description/ })).toBeVisible()
    await expect(cards.getByRole('link', { name: /Glacier.*Winter calibration/ })).toHaveCount(1)
    await admin.screenshot({ path: testInfo.outputPath('projects-overview-en-1440.png'), fullPage: true })

    await cards.getByRole('link', { name: /Glacier.*Winter calibration/ }).click()
    await admin.locator('.project-heading').getByRole('button', { name: 'Project actions' }).click()
    await admin.getByRole('menuitem', { name: 'Edit project…', exact: true }).click()
    const edit = admin.getByRole('dialog', { name: 'Edit project', exact: true })
    await expect(edit.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Glacier')
    await expect(edit.getByRole('textbox', { name: 'Name', exact: true })).toHaveAccessibleDescription('The shared folder keeps its current name.')
    await expect(edit.getByRole('radio', { name: 'Cold test', exact: true })).toBeChecked()
    await edit.getByRole('radio', { name: 'Cold test', exact: true }).focus()
    // UX-006: Icon picker retains accessible radio labels with no floating text tooltip.
    await expect(admin.getByRole('tooltip', { name: 'Cold test' })).toHaveCount(0)
    await edit.getByRole('radio', { name: 'Energy', exact: true }).check()
    await edit.getByRole('textbox', { name: 'Project description (optional)' }).fill('Proposed stale description')
    await edit.getByRole('textbox', { name: 'Name', exact: true }).fill('Proposed stale name')
    await expect(await adminApi('PATCH', '/api/projects/' + id, { opId: operation(), name: 'Changed elsewhere', baseVersion: 1 })).toBeOK()
    await edit.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(edit.getByRole('alert')).toContainText('This project changed while you were editing.')
    await expect(edit.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Proposed stale name')
    await expect(edit.getByRole('radio', { name: 'Energy', exact: true })).toBeChecked()
    await expect(edit.getByRole('textbox', { name: 'Project description (optional)' })).toHaveValue('Proposed stale description')
    await admin.screenshot({ path: testInfo.outputPath('project-conflict-en-1440.png') })
    await edit.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(admin.getByRole('heading', { name: 'Changed elsewhere' })).toBeVisible()
    await admin.locator('.project-heading').getByRole('button', { name: 'Project actions' }).click()
    await admin.getByRole('menuitem', { name: 'Edit project…', exact: true }).click()
    await expect(edit.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Changed elsewhere')
    await expect(edit.getByRole('radio', { name: 'Cold test', exact: true })).toBeChecked()
    await edit.getByRole('textbox', { name: 'Name', exact: true }).fill('Glacier calibration')
    await edit.getByRole('textbox', { name: 'Project description (optional)' }).fill('Revised winter sweep\n新的低温复测范围')
    await edit.getByRole('radio', { name: 'Calibration', exact: true }).check()
    await edit.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(admin.getByRole('heading', { name: 'Glacier calibration' })).toBeVisible()
    expect(new URL(admin.url()).pathname).toBe(url.pathname)
    await admin.reload()
    await expect(admin.getByText(/Revised winter sweep/)).toBeVisible()
    await expect(admin.locator('.project-identity [data-project-icon]')).toHaveAttribute('data-project-icon', 'calibration')
    await member.reload()
    await expect(member.getByRole('heading', { name: 'Glacier calibration' })).toBeVisible()
    await expect(member.locator('.project-identity [data-project-icon]')).toHaveAttribute('data-project-icon', 'calibration')
    await member.getByRole('button', { name: 'Switch language: 中文' }).click()
    await expect(member.getByText(/低温复测范围/)).toBeVisible()
    await expect(member.getByRole('button', { name: '项目操作' })).toHaveCount(0)
    expect(await member.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await member.screenshot({ path: testInfo.outputPath('project-member-zh-390.png'), fullPage: true })
  } finally {
    await peer.close()
  }
})
