import { test, expect, type APIRequestContext, type Locator, type Page } from '@playwright/test'
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'

const operation = () => randomUUID().replaceAll('-', '')

async function expectCenteredSelection(picker: Locator) {
  await expect(picker).toBeVisible()
  await expect.poll(() => picker.evaluate((track) => {
    const options = [...track.querySelectorAll('[role="radio"]')]
    const index = options.findIndex((option) => option.getAttribute('aria-checked') === 'true')
    const selected = options[index]!.getBoundingClientRect()
    const thumb = track.querySelector('.lg-segmented-thumb')!.getBoundingClientRect()
    const lensLabel = track.querySelectorAll('.lg-tab-lensed .lg-tab-copy')[index]!.getBoundingClientRect()
    const gaps = [thumb.left - selected.left, selected.right - thumb.right,
      thumb.top - selected.top, selected.bottom - thumb.bottom]
    return [...gaps, selected.x - lensLabel.x, selected.y - lensLabel.y].map(Math.round)
  })).toEqual([2, 2, 2, 2, 0, 0])
}

test('one workspace survives legacy links and interrupted uploads at desktop and narrow widths', async ({ page, request }, testInfo) => {
  const base = process.env.STLA_TDM_BROWSER_URL!
  let csrf = ''
  const call = async (method: string, path: string, data?: unknown) => {
    const response = await request.fetch(path, {
      method, data, headers: { Origin: base, 'X-CSRF-TOKEN': csrf },
    })
    expect(response.ok(), method + ' ' + path + ': ' + await response.text()).toBeTruthy()
    return response
  }
  csrf = (await (await call('GET', '/api/session')).json()).csrfToken
  await call('POST', '/api/account/register', {
    username: 'browser-check', displayName: 'Browser Engineer', password: 'Browser-check-2026',
  })
  await call('POST', '/api/session/login', { username: 'browser-check', password: 'Browser-check-2026' })
  csrf = (await (await call('GET', '/api/session')).json()).csrfToken
  await call('PUT', '/api/workspace', { sharedPath: process.env.STLA_TDM_BROWSER_SHARE })
  await call('POST', '/api/team/create')
  const project = await (await call('POST', '/api/projects', { opId: operation(), name: 'Workspace check' })).json()

  await page.clock.setFixedTime(new Date('2026-12-02T10:00:00+08:00'))
  await page.goto('/login')
  await page.getByRole('textbox', { name: 'Username', exact: true }).fill('browser-check')
  await page.getByLabel('Password', { exact: true }).fill('Browser-check-2026')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/overview$/)
  await expect(page.getByRole('link', { name: 'Workspace check', exact: true })).toBeVisible()

  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 })
    await checkNavigation(page, project.id, width)
    await expect(page.locator('.topbar')).toHaveCSS('min-height', '51px')
    await expect(page.locator('.topbar')).toHaveCSS('border-top-left-radius', '22px')
    const lens = page.locator('.topbar .material-lens')
    await expect(page.locator('.topbar > .lg-glass')).toHaveCount(1)
    await expect(lens).toHaveCSS('backdrop-filter', 'blur(10px) brightness(1) saturate(1.55)')
    await expect(lens).toHaveCSS('pointer-events', 'none')
    await expect(page.locator('.topbar')).toHaveCSS('backdrop-filter', 'none')
    if (width === 1440) {
      await expect(page.locator('.sidebar .material-lens')).toHaveCSS('backdrop-filter', 'blur(8px) brightness(1) saturate(1.55)')
      await expect(page.locator('.workspace-ambient-sidebar')).toHaveCSS('filter', /url\("#glisse-lens-/)
      await expect(page.locator('main')).toHaveCSS('filter', 'none')
      for (const selector of ['.calendar-card']) {
        await expect(page.locator(selector).first()).toHaveCSS('backdrop-filter', 'none')
      }
      await expect(page.locator('.account-avatar')).toHaveCSS('background-color', 'rgb(218, 230, 245)')
      await expect(page.locator('.account-avatar')).toHaveCSS('border-top-left-radius', '50%')
      await page.emulateMedia({ contrast: 'more' })
      await expect(lens).toHaveCount(0)
      await expect(page.locator('.sidebar .material-lens')).toHaveCount(0)
      await expect(page.locator('.sidebar')).toHaveCSS('backdrop-filter', 'none')
      await page.getByRole('combobox', { name: 'Project' }).click()
      const choices = page.locator('.ant-select-dropdown:visible')
      await expect(choices).toHaveCSS('backdrop-filter', 'none')
      await expect(choices).toHaveCSS('background-color', 'rgb(238, 243, 248)')
      await page.keyboard.press('Escape')
      await expect(choices).toBeHidden()
      await page.emulateMedia({ contrast: 'no-preference', forcedColors: 'active' })
      await expect(page.locator('.sidebar')).toHaveCSS('backdrop-filter', 'none')
      await expect(page.locator('.topbar')).toHaveCSS('backdrop-filter', 'none')
      await page.emulateMedia({ forcedColors: 'none' })
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] })
      expect(await page.evaluate(() => matchMedia('(prefers-reduced-transparency: reduce)').matches)).toBe(true)
      await expect(page.locator('.sidebar')).toHaveCSS('backdrop-filter', 'none')
      await expect(page.locator('.topbar')).toHaveCSS('backdrop-filter', 'none')
      await expect(lens).toHaveCount(0)
      await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'no-preference' }] })
      await expect(lens).toHaveCount(1)
      await expect(page.locator('.sidebar .material-lens')).toHaveCSS('backdrop-filter', 'blur(8px) brightness(1) saturate(1.55)')
      const strokes = await page.locator('svg[stroke="currentColor"]').evaluateAll((icons) => [...new Set(icons.map((icon) => icon.getAttribute('stroke-width')))])
      expect(strokes).toEqual(['1.65'])
      const glassText = await page.locator('.sidebar, .topbar').evaluateAll((roots) => [...new Set(roots.flatMap((root) =>
        [...root.querySelectorAll('*')].filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()))
          .map((el) => getComputedStyle(el).color)))])
      expect(glassText.filter((color) => !['rgb(22, 32, 51)', 'rgb(23, 41, 68)', 'rgb(28, 41, 64)', 'rgb(30, 49, 117)', 'rgb(35, 53, 76)', 'rgb(64, 84, 109)', 'rgb(71, 94, 121)', 'rgb(78, 92, 114)', 'rgb(102, 121, 141)', 'rgb(107, 122, 144)', 'rgb(36, 56, 130)', 'rgb(255, 255, 255)'].includes(color))).toEqual([])
    }
    await capture(page, testInfo.outputPath('overview-' + width + '.png'))
  }
  await page.setViewportSize({ width: 320, height: 844 })
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  // 200% zoom on a 1440 px window is a 720 px viewport; 390 px only checks overflow.
  for (const [width, height] of [[720, 500], [390, 844]]) {
    await page.setViewportSize({ width, height })
    for (const path of ['/overview', '/experiments/' + project.id]) {
      await page.goto(path)
      await expect(page.locator('.topbar')).toBeVisible()
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      if (width === 720) {
        const small = await page.evaluate(() => [...document.querySelectorAll('main *, .sidebar *')].filter((el) =>
          [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(getComputedStyle(el).fontSize) < 12).map((el) => el.className))
        expect(small).toEqual([])
      }
    }
  }
  await page.setViewportSize({ width: 1440, height: 1000 })
  for (const path of ['/overview', '/experiments/' + project.id]) {
    await page.goto(path)
    await expect(page.locator('.topbar')).toBeVisible()
    await page.waitForLoadState('networkidle')
    await expect(page.locator('main h1, main h2').first()).toBeVisible()
    await page.waitForTimeout(400)
    await auditMaterialsAndIcons(page)
      }  const record = await (await call('POST', '/api/projects/' + project.id + '/experiments', {
    opId: operation(), fields: { vin: 'A1', name: 'Cold start', testDate: '2026-12-02' },
  })).json()
  const original = Buffer.from('original bytes retained through the workspace')
  const uploaded = await begin(request, base, csrf, project.id, { experimentId: record.id }, 'capture.txt')
  await call('PUT', '/api/uploads/' + uploaded + '/files', original)
  // Binary content uses the same public streaming endpoint as the browser.
  await call('POST', '/api/uploads/' + uploaded + '/complete', {
    entries: [{ path: '', kind: 'file', size: original.length }],
  })
  const specs = await (await call('POST', '/api/projects/' + project.id + '/resource-folders', { opId: operation(), name: 'Specs' })).json()
  const pending = await begin(request, base, csrf, project.id, { folderId: specs.id }, 'resume.txt')
  const failed = await begin(request, base, csrf, project.id, { folderId: specs.id }, 'retry.txt')
  const incomplete = await request.post('/api/uploads/' + failed + '/complete', {
    headers: { Origin: base, 'X-CSRF-TOKEN': csrf },
    data: { entries: [{ path: '', kind: 'file', size: 10 }] },
  })
  expect(incomplete.status()).toBe(409)
  expect((await incomplete.json()).code).toBe('upload-incomplete')

  await page.setViewportSize({ width: 1440, height: 440 })
  const toolbar = page.locator('.topbar')
  const toolbarLens = toolbar.locator('.material-lens')
  const sidebarSurface = page.locator('.sidebar .material-lens')
  const ambient = page.locator('.workspace-ambient:not(.workspace-ambient-sidebar) > .workspace-ambient-dark')
  for (const [theme, toolbarTint, sidebarTint] of [
    ['Dark', 'rgba(28, 28, 30, 0.56)', 'rgba(28, 28, 30, 0.52)'],
    ['Light', 'rgba(247, 250, 255, 0.46)', 'rgba(245, 248, 255, 0.34)'],
  ] as const) {
    await page.goto('/experiments/' + project.id)
    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    await page.getByRole('tab', { name: 'This computer' }).click()
    const appearance = page.getByRole('radiogroup', { name: 'Appearance' })
    await expectCenteredSelection(appearance)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    const midFade = await appearance.getByRole('radio', { name: theme, exact: true }).evaluate((button: HTMLButtonElement) => {
      const workspace = document.querySelector('.prototype-workspace')!
      const backdrop = workspace.querySelector('.workspace-ambient-dark')!
      const signal = AbortSignal.timeout(2000)
      return new Promise<number>((resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('The workspace background did not transition')), { once: true })
        workspace.addEventListener('transitionrun', (event: Event) => {
          if ((event as TransitionEvent).propertyName !== '--workspace-darkness') return
          const transition = workspace.getAnimations().find((animation) =>
            animation instanceof CSSTransition && animation.transitionProperty === '--workspace-darkness')!
          transition.currentTime = 110
          resolve(Number(getComputedStyle(backdrop).opacity))
        }, { signal })
        button.click()
      })
    })
    expect(midFade).toBeGreaterThan(0)
    expect(midFade).toBeLessThan(1)
    await expect(ambient).toHaveCSS('opacity', theme === 'Dark' ? '1' : '0')
    await expectCenteredSelection(appearance)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    if (theme === 'Light') {
      await page.emulateMedia({ colorScheme: 'dark' })
      await appearance.getByRole('radio', { name: 'System', exact: true }).click()
      await expect(ambient).toHaveCSS('opacity', '1')
      await expect(page.locator('.prototype-workspace')).toHaveCSS('transition-duration', '0s')
      await appearance.getByRole('radio', { name: 'Light', exact: true }).click()
      await expect(ambient).toHaveCSS('opacity', '0')
      await page.emulateMedia({ colorScheme: null })
    }
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden()
    await expect(toolbarLens).toHaveCSS('background-color', toolbarTint)
    await expect(sidebarSurface).toHaveCSS('background-color', sidebarTint)
    const header = page.locator('.ledger-panel .ant-table-thead th').first()
    await expect(header).toHaveCSS('backdrop-filter', 'none')
    await expect(header).toHaveCSS('background-color', theme === 'Dark' ? 'rgb(38, 38, 42)' : 'rgb(244, 247, 250)')
    await expect(page.locator('.ledger-commands')).toHaveCSS('backdrop-filter', 'none')
    await page.evaluate(() => window.scrollTo(0, 100))
    await expect(toolbar).toHaveAttribute('data-scrolled', '')
    await expect(toolbarLens).toHaveCSS('background-color', toolbarTint)
    const recordButton = page.getByRole('button', { name: 'Cold start', exact: true })
    const scrollBefore = await page.evaluate(() => window.scrollY)
    await capture(page, testInfo.outputPath(`glass-${theme.toLowerCase()}-before.png`), false)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await recordButton.click()
    const details = page.getByRole('dialog', { name: /Cold start/ })
    await expect(details).toBeVisible()
    const sections = details.locator('.record-segments')
    await sections.getByRole('radio').nth(1).click()
    await expectCenteredSelection(sections)
    await expect(page.locator('.record-drawer [data-moving]')).toHaveCount(0)
    const handoff = await details.getByRole('button', { name: /close/i }).evaluate((closeButton: HTMLButtonElement) => {
      const mask = closeButton.closest('.record-drawer')!.querySelector<HTMLElement>('.ant-drawer-mask')!
      const chrome = document.querySelectorAll('.topbar .material-lens, .sidebar .material-lens')
      const filters = () => Array.from(chrome, (surface) => {
        const style = getComputedStyle(surface)
        return style.backdropFilter + ' ' + style.visibility
      }).join(' / ')
      const before = filters()
      const samples = new Set<string>()
      let frame = 0
      const sample = () => {
        samples.add(filters())
        frame = requestAnimationFrame(sample)
      }
      const animate = mask.animate.bind(mask)
      return new Promise<{ exitOpacity: number[]; before: string; sampled: string[] }>((resolve) => {
        mask.animate = (...args) => {
          samples.add(filters())
          const fade = animate(...args)
          const cancel = fade.cancel.bind(fade)
          fade.cancel = () => {
            // Read both sides of the handoff before the drawer unmounts.
            const opacity = Number(getComputedStyle(mask).opacity)
            cancel()
            cancelAnimationFrame(frame)
            resolve({ exitOpacity: [opacity, Number(getComputedStyle(mask).opacity)], before, sampled: [...samples] })
          }
          return fade
        }
        frame = requestAnimationFrame(sample)
        closeButton.click()
      })
    })
    expect(handoff.exitOpacity).toEqual([0, 0])
    expect(handoff.before).not.toContain('none')
    expect(handoff.sampled).toEqual([handoff.before])
    await expect(details).toBeHidden()
    await expect(recordButton).toBeFocused()
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore)
    await expect(toolbarLens).toHaveCSS('background-color', toolbarTint)
    await capture(page, testInfo.outputPath(`glass-${theme.toLowerCase()}-after.png`), false)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.emulateMedia({ contrast: 'more' })
    await page.getByRole('button', { name: 'Filter by Vehicle identifier' }).click()
    const popover = page.locator('.ant-popover:visible .ant-popover-container')
    await expect(popover).toHaveCSS('backdrop-filter', 'none')
    await page.keyboard.press('Escape')
    await expect(popover).toBeHidden()
    await page.getByRole('button', { name: 'New record', exact: true }).click()
    await expect(page.locator('.record-drawer .ant-drawer-mask')).toHaveCSS('backdrop-filter', 'none')
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Cancel', exact: true }))
      .toHaveCSS('background-color', theme === 'Dark' ? 'rgb(30, 30, 33)' : 'rgb(255, 255, 255)')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden()
    await page.emulateMedia({ contrast: 'no-preference' })
  }

  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 })
    await page.goto('/experiments/' + project.id)
    await expect(page.getByRole('button', { name: 'Cold start', exact: true })).toBeVisible()
    await checkProject(page)
    await capture(page, testInfo.outputPath('records-' + width + '.png'))
    if (width === 1440) {
      await expect(page.locator('.ledger-panel').first()).toHaveCSS('backdrop-filter', 'none')
      for (const selector of ['.ledger-panel .ant-table', '.ant-input']) {
        await expect(page.locator(selector).first()).toHaveCSS('backdrop-filter', 'none')
      }
      for (const selector of ['.record-name', '.record-date', '.ledger-attachment', '.project-actions',
        '.topbar .workspace-language', '.sidebar-toggle', '.account-gear']) {
        const control = page.locator(selector).first()
        await control.hover()
        const before = await control.boundingBox()
        await page.mouse.down()
        try {
          await expect(control).toHaveCSS('text-decoration-line', 'none')
          await expect(control).toHaveCSS('box-shadow', 'none')
          expect(await control.boundingBox()).toEqual(before)
        } finally {
          await page.mouse.move(1, 1)
          await page.mouse.up()
        }
      }
    }
    const newRecord = page.getByRole('button', { name: 'New record', exact: true })
    if (width === 1440) {
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      const picker = page.getByRole('radiogroup', { name: 'Project workspace' })
      const thumb = picker.locator(':scope > .lg-segmented-thumb')
      await expect(thumb).toBeVisible()
      await expectCenteredSelection(picker)
      const box = (await picker.boundingBox())!
      const x = box.x + box.width / 4
      const y = box.y + box.height / 2
      await page.mouse.move(x, y)
      await page.mouse.down()
      await expect.poll(async () => (await thumb.boundingBox())?.height).toBeCloseTo(28, 0)
      await page.mouse.move(x + box.width * .38, y, { steps: 8 })
      await expect(picker).toHaveAttribute('data-lensing', '')
      await expect(thumb).toHaveCSS('opacity', '1')
      await expect(picker.locator(':scope > .lg-tab-lens')).toHaveCSS('opacity', '0')
      await expect(picker.locator(':scope > .lg-tab-lensed')).toHaveCSS('visibility', 'hidden')
      await expect(picker.locator(':scope > .lg-tab-lensed')).toHaveCSS('filter', 'none')
      await expect(picker.locator(':scope > .lg-tab-labels:not(.lg-tab-lensed)')).toHaveCSS('mask-image', 'none')
      await page.mouse.up()
      // Track the moving marker as the router changes views.
      const centers = await picker.evaluate(async (track) => {
        const samples: number[] = []
        for (let i = 0; i < 40; i++) {
          await new Promise(requestAnimationFrame)
          const rect = track.querySelector('.lg-segmented-thumb')!.getBoundingClientRect()
          samples.push(rect.x + rect.width / 2)
        }
        return samples
      })
      expect(Math.max(...centers.slice(1).map((v, i) => centers[i] - v))).toBeLessThan(.5)
      await expect(page).toHaveURL(/\/resources\//)
      await picker.getByRole('radio').last().press('ArrowLeft')
      await expect(page).toHaveURL(/\/experiments\//)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await newRecord.hover()
      await expect(newRecord).toHaveCSS('background-color', 'rgb(47, 71, 158)')
      const beforePress = await newRecord.boundingBox()
      await page.mouse.down()
      await expect(newRecord).toHaveCSS('background-color', 'rgb(26, 42, 102)')
      await expect(newRecord).toHaveCSS('box-shadow', /inset/)
      expect(await newRecord.boundingBox()).toEqual(beforePress)
      await page.mouse.up()
    } else {
      await newRecord.click()
    }
    const drawer = page.getByRole('dialog')
    await expect(drawer).toHaveAccessibleName(/^Test records /)
    await expect(drawer.getByRole('textbox', { name: /Vehicle identifier$/ })).toBeVisible()
    await expect(drawer.getByRole('button', { name: /Switch language/ })).toHaveCount(0)
    await expect(drawer).toHaveCSS('border-top-left-radius', '22px')
    if (width === 1440) {
      const panel = page.locator('.layer-drawer .ant-drawer-section')
      await expect(panel).toHaveCSS('backdrop-filter', 'blur(26px) saturate(1.7)')
      expect(await panel.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgba(248, 250, 255, 0.9)')
    }
    await expect(page.locator('.layer-drawer .ant-drawer-content-wrapper')).toHaveCSS('box-shadow', 'none')
    await expect(page.locator('.layer-drawer .ant-drawer-mask')).toHaveCSS('background-color', 'rgba(34, 54, 75, 0.19)')
    await capture(page, testInfo.outputPath('record-drawer-' + width + '.png'))
    await drawer.getByRole('button', { name: /close/i }).click()
    await expect(drawer).toBeHidden()
  }

  for (const path of [
    '/experiments/' + project.id + '/legacy-category/legacy-test?test=' + record.id,
    '/resources/' + project.id + '/records?record=' + record.id,
  ]) {
    await page.goto(path)
    await expect(page).toHaveURL(base + '/experiments/' + project.id + '?test=' + record.id)
    await expect(page.getByRole('dialog').getByRole('radio', { name: 'Record history', exact: true })).toBeVisible()
  }
  for (const path of [
    '/experiments/' + project.id + '/import',
    '/experiments/' + project.id + '/legacy-category/legacy-test/import',
  ]) {
    await page.goto(path)
    await expect(page).toHaveURL(base + '/experiments/' + project.id)
    await checkProject(page)
  }

  await page.goto('/resources/' + project.id + '/records')
  await expect(page).toHaveURL(base + '/resources/' + project.id)
  await page.goto('/resources/' + project.id + '/' + specs.id)
  await expect(page.getByRole('listitem').filter({ hasText: 'resume.txt' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('listitem').filter({ hasText: 'resume.txt' }).getByRole('button', { name: 'Reselect file' })).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'retry.txt' }).getByRole('button', { name: 'Reselect file' })).toBeVisible()
  for (const [name, id] of [['resume.txt', pending], ['retry.txt', failed]]) {
    await page.getByRole('listitem').filter({ hasText: name }).locator('input[type=file]').setInputFiles({
      name: name!, mimeType: 'text/plain', buffer: Buffer.from('resumed original'),
    })
    await expect(page.getByRole('rowheader', { name: name!, exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Preview ' + name, exact: true }).click()
    const preview = page.getByRole('dialog', { name: name!, exact: true })
    await expect(preview.getByText('resumed original', { exact: true })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(preview).toBeHidden()
    const listed = await (await call('GET', '/api/projects/' + project.id + '/resource-folders/' + specs.id + '/uploads')).json()
    const matches = listed.filter((item: { rootName: string }) => item.rootName === name)
    expect(matches).toHaveLength(1)
    expect(matches[0]).toMatchObject({ itemId: id, state: 'published' })
  }

  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 })
    await checkProject(page)
    await expect(page.locator('.project-files .ant-table-thead th').first()).toHaveCSS('backdrop-filter', 'none')
    await capture(page, testInfo.outputPath('files-' + width + '.png'))
  }
  await page.goto('/resources/' + project.id)
  await expect(page.getByRole('rowheader', { name: 'resume.txt', exact: true })).toBeVisible()
  await expect(page.getByRole('rowheader', { name: 'capture.txt', exact: true })).toHaveCount(0)
  await expect(page.getByText('Test data', { exact: true })).toHaveCount(0)

  const second = await (await call('POST', '/api/projects', { opId: operation(), name: 'Aero pilot' })).json()
  const docs = await (await call('POST', '/api/projects/' + second.id + '/resource-folders', { opId: operation(), name: 'Docs' })).json()
  const fileName = 'Overview instructions.txt'
  const file = await begin(request, base, csrf, second.id, { folderId: docs.id }, fileName)
  await call('PUT', '/api/uploads/' + file + '/files', original)
  await call('POST', '/api/uploads/' + file + '/complete', {
    entries: [{ path: '', kind: 'file', size: original.length }],
  })
  await page.clock.setFixedTime(new Date())
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/overview')
  const activity = page.getByRole('region', { name: 'Daily activity' })
  await expect(activity.getByRole('link', { name: /^Cold start/ })).toBeVisible()
  await expect(activity.getByRole('link', { name: /Overview instructions/ })).toBeVisible()
  await capture(page, testInfo.outputPath('overview-populated-en-1440.png'))
  await expect(page.locator('.topbar .material-lens')).toHaveCSS('backdrop-filter', 'blur(10px) brightness(1) saturate(1.55)')
  await page.setViewportSize({ width: 1440, height: 480 })
  await page.evaluate(() => window.scrollTo(0, 120))
  await expect(page.locator('.topbar')).toHaveAttribute('data-scrolled', '')
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(page.locator('.topbar')).not.toHaveAttribute('data-scrolled', '')
  await page.setViewportSize({ width: 1440, height: 1000 })
  await activity.getByRole('link', { name: /^Cold start/ }).click()
  await expect(page).toHaveURL(base + '/experiments/' + project.id + '?test=' + record.id)
  await expect(page.getByRole('dialog').getByRole('radio', { name: 'Record history' })).toBeVisible()
  await page.goto('/overview')
  // Wait for both projects' activity before asserting the filter narrows it to one.
  await expect(activity.getByRole('link', { name: /^Cold start/ })).toBeVisible({ timeout: 15000 })
  await expect(activity.getByRole('link', { name: /Overview instructions/ })).toBeVisible()
  await page.getByRole('combobox', { name: 'Project' }).click()
  await page.getByTitle('Aero pilot', { exact: true }).click()
  await expect(activity.getByRole('link')).toHaveCount(1)
  await activity.getByRole('link', { name: /Overview instructions/ }).click()
  await expect(page).toHaveURL(base + '/resources/' + second.id + '/' + docs.id)
  await expect(page.getByRole('rowheader', { name: fileName })).toBeVisible()
  await page.goto('/overview')
  await page.locator('.calendar-day[aria-current="date"]').press('ArrowRight')
  await expect(activity.getByText('No changes on this day')).toBeVisible()
  await page.getByRole('button', { name: 'Today', exact: true }).click()
  await expect(activity.getByRole('link', { name: /Overview instructions/ })).toBeVisible()
  await page.goto('/projects')
  const cards = page.getByRole('region', { name: 'Projects', exact: true })
  await cards.getByRole('link', { name: /^Aero pilot/ }).click()
  await expect(page).toHaveURL(base + '/experiments/' + second.id)

  const sidebar = page.getByRole('complementary')
  const projectList = sidebar.getByRole('region', { name: 'Project list' })
  const initialOrder = await projectList.getByRole('link').allTextContents()
  expect(initialOrder).toHaveLength(2)
  const row = (name: string) => projectList.getByRole('link', { name, exact: true })
  await row(initialOrder[0]!).press('Alt+ArrowDown')
  await expect(row(initialOrder[0]!)).toBeFocused()
  await expect(projectList.getByRole('link')).toHaveText([...initialOrder].reverse())
  await page.reload()
  await expect(projectList.getByRole('link')).toHaveText([...initialOrder].reverse())
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const projects = sidebar.getByRole('button', { name: 'Projects', exact: true })
  const chevron = projects.locator('.project-chevron')
  await expect(chevron).toHaveCSS('transition-duration', '0.22s')
  await expect(chevron).toHaveCSS('transition-timing-function', 'cubic-bezier(0.22, 1.32, 0.32, 1)')
  // A project page already has the section selected. Its first press should collapse it.
  await expect(projects).toHaveAttribute('aria-expanded', 'true')
  await expect(sidebar.locator('.project-group-head')).toHaveAttribute('data-nav-active', 'true')
  const collapseSample = await projects.evaluate(async (button) => {
    const arrow = button.querySelector('.project-chevron')!
    const angle = () => {
      const matrix = new DOMMatrixReadOnly(getComputedStyle(arrow).transform)
      return Math.atan2(matrix.b, matrix.a) * 180 / Math.PI
    }
    const start = angle()
    arrow.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    angle() // Flush styles so Chromium creates the transition before it is sampled.
    const transition = arrow.getAnimations().find((animation) => animation instanceof CSSTransition && animation.transitionProperty === 'transform')!
    transition.pause()
    await transition.ready
    transition.currentTime = 132
    const overshoot = angle()
    transition.finish()
    return { start, overshoot, end: angle() }
  })
  expect(collapseSample.start).toBeCloseTo(90)
  expect(collapseSample.overshoot).toBeLessThan(0)
  expect(collapseSample.end).toBeCloseTo(0)
  await expect(projects).toHaveAttribute('aria-expanded', 'false')
  await projects.press('Enter')
  await expect(projects).toHaveAttribute('aria-expanded', 'true')
  await expect(chevron).toHaveCSS('transform', 'matrix(0, 1, -1, 0, 0, 0)')
  // VD-056: while dragging, the target shows a 2 px brand insertion line and the dragged row fades to 30 %.
  const navRow = (name: string) => row(name).locator('xpath=ancestor::*[contains(@class, "project-navigation-row")][1]')
  const dragData = await page.evaluateHandle(() => new DataTransfer())
  await row(initialOrder[0]!).dispatchEvent('dragstart', { dataTransfer: dragData })
  await row(initialOrder[1]!).dispatchEvent('dragover', { dataTransfer: dragData })
  await expect(navRow(initialOrder[1]!)).toHaveAttribute('data-drop-target', /^(before|after)$/)
  expect(await navRow(initialOrder[1]!).evaluate((element) => { const line = getComputedStyle(element, element.getAttribute('data-drop-target') === 'before' ? '::before' : '::after'); return [line.height, line.backgroundColor] })).toEqual(['2px', 'rgb(36, 56, 130)'])
  await expect(navRow(initialOrder[0]!)).toHaveCSS('opacity', '0.3')
  await row(initialOrder[0]!).dispatchEvent('dragend', { dataTransfer: dragData })
  await expect(navRow(initialOrder[1]!)).not.toHaveAttribute('data-drop-target')
  await row(initialOrder[0]!).dragTo(projectList.getByRole('link', { name: initialOrder[1]!, exact: true }))
  await expect(projectList.getByRole('link')).toHaveText(initialOrder)
  const hovered = projectList.getByRole('link', { name: 'Aero pilot', exact: true })
  await hovered.hover()
  await expect(hovered).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(hovered).toHaveCSS('box-shadow', 'none')
  await expect(hovered).toHaveCSS('color', 'rgb(18, 98, 189)')
  await expect(projectList.getByRole('link', { name: 'Aero pilot', exact: true })).toHaveCSS('text-decoration-line', 'none')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.locator('.navigation-highlight')).toHaveCount(0)
  await expect(chevron).toHaveCSS('transition-duration', '0s')

  const resize = sidebar.getByRole('separator', { name: 'Sidebar width' })
  const edge = (await resize.boundingBox())!
  await page.mouse.move(edge.x + edge.width / 2, edge.y + 50)
  await page.mouse.down()
  await page.mouse.move(edge.x + edge.width / 2 + 48, edge.y + 50)
  await page.mouse.up()
  await expect(resize).toHaveAttribute('aria-valuenow', '286')
  await resize.press('End')
  await expect(resize).toHaveAttribute('aria-valuenow', '360')
  await sidebar.getByRole('button', { name: 'Collapse sidebar' }).press('Enter')
  await expect(sidebar).toHaveCSS('width', '64px')
  const railCenter = (await sidebar.boundingBox())!
  for (const icon of await sidebar.locator('.sidebar-toggle > svg, .nav-item > svg, .project-group-toggle > svg, .account-row svg').all()) {
    const box = (await icon.boundingBox())!
    expect(box.x + box.width / 2).toBeCloseTo(railCenter.x + railCenter.width / 2)
    expect(box.width).toBe(18)
  }
  const gear = (await sidebar.getByRole('button', { name: 'Settings', exact: true }).boundingBox())!
  const avatar = (await sidebar.locator('.account-avatar').boundingBox())!
  expect(gear.width).toBe(40)
  expect(gear.height).toBe(40)
  expect(avatar.y + avatar.height / 2 - (gear.y + gear.height / 2)).toBe(42)
  await projects.press('Enter')
  await expect(projectList).toBeVisible()
  await expect(projectList).toHaveCSS('backdrop-filter', 'blur(24px) saturate(1.75)')
  await expect(projectList).toHaveCSS('background-color', 'rgba(246, 249, 255, 0.92)')
  await capture(page, testInfo.outputPath('overview-project-rail-1440.png'))
  await projectList.getByRole('link', { name: 'Workspace check', exact: true }).focus()
  await page.keyboard.press('Escape')
  await expect(projectList).toBeHidden()
  await expect(projects).toBeFocused()
  await projects.press('Enter')
  await projectList.getByRole('link', { name: 'Workspace check', exact: true }).press('Enter')
  await expect(page).toHaveURL(base + '/experiments/' + project.id)
  await expect(projectList).toBeHidden()
  await sidebar.getByRole('button', { name: 'Expand sidebar' }).press('Enter')
  await expect(sidebar).toHaveCSS('width', '360px')
  await expect(projectList.getByRole('link', { name: 'Workspace check', exact: true })).toHaveAttribute('aria-current', 'page')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await sidebar.evaluate((element) => {
    const links = [...element.querySelectorAll('a')]
    links.find((link) => link.textContent === 'Overview')?.click()
    links.find((link) => link.textContent === 'Workspace check')?.click()
    links.find((link) => link.textContent === 'Aero pilot')?.click()
  })
  await expect(page).toHaveURL(base + '/experiments/' + second.id)
  await expect(projectList.getByRole('link', { name: 'Aero pilot', exact: true })).toHaveAttribute('aria-current', 'page')
  const projectIcon = projects.locator(':scope > svg')
  await expect(projectIcon).toHaveCSS('color', 'rgb(36, 56, 130)')
  await expect(projectIcon).toHaveCSS('fill', 'none')
  await expect(projectIcon).toHaveCSS('transform', 'none')
  await expect(projects).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')

  const selected = projectList.getByRole('link', { name: 'Aero pilot', exact: true })
  await expect(selected).toHaveCSS('box-shadow', 'none')
  const longName = '低温冷却标定数据复核 Calibration'
  await call('POST', '/api/projects', { opId: operation(), name: longName })
  await page.goto('/overview')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const longLink = sidebar.getByRole('link', { name: longName, exact: true })
  const name = longLink.locator('.project-name')
  const clipped = () => name.evaluate((label) => label.scrollWidth > label.clientWidth)
  const fullName = page.getByRole('tooltip').filter({ hasText: longName })
  await resize.press('Home')
  await expect(sidebar.locator('.sidebar-project-actions')).toHaveCount(0)
  const mark = await sidebar.locator('.brand-mark').boundingBox()
  const toggle = await sidebar.locator('.sidebar-toggle').boundingBox()
  await expect(sidebar.locator('.sidebar-toggle .brand-mark')).toBeVisible()
  expect(Math.abs(mark!.x + mark!.width / 2 - toggle!.x - toggle!.width / 2)).toBeLessThan(1)
  await expect(name).toHaveCSS('white-space', 'nowrap')
  await expect(name).toHaveCSS('text-overflow', 'ellipsis')
  await expect.poll(clipped).toBe(true)
  await longLink.hover()
  await expect(fullName).toBeVisible()
  await capture(page, testInfo.outputPath('sidebar-truncated-1440.png'))
  await resize.press('End')
  await expect.poll(clipped).toBe(false)
  await longLink.focus()
  await expect(fullName).toBeHidden()
  await sidebar.getByRole('button', { name: 'Collapse sidebar' }).press('Enter')
  await projects.press('Enter')
  await expect(longLink).toBeVisible()
  await expect.poll(clipped).toBe(true)
  await longLink.focus()
  await expect(fullName).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(longLink).toBeHidden()

  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const labelOpacity = await sidebar.evaluate(async (element) => {
    const button = element.querySelector<HTMLButtonElement>('.sidebar-toggle')!
    const label = element.querySelector('.nav-item .navigation-label')!
    button.click()
    await new Promise(requestAnimationFrame)
    void getComputedStyle(label).opacity
    const fade = label.getAnimations().find((animation) => animation instanceof CSSTransition && animation.transitionProperty === 'opacity')!
    fade.pause()
    await fade.ready
    fade.currentTime = 40
    const beforeReveal = Number(getComputedStyle(label).opacity)
    fade.currentTime = 125
    const duringReveal = Number(getComputedStyle(label).opacity)
    fade.finish()
    return { beforeReveal, duringReveal }
  })
  expect(labelOpacity.beforeReveal).toBe(0)
  expect(labelOpacity.duringReveal).toBeGreaterThan(0)
  expect(labelOpacity.duringReveal).toBeLessThan(1)
  await expect(sidebar).toHaveCSS('width', '360px')

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/overview')
  await page.getByRole('button', { name: 'Switch language: 中文' }).click()
  await expect(page.getByRole('heading', { name: '概览' })).toBeVisible()
  const dailyChanges = page.getByRole('region', { name: '当日操作' })
  await expect(dailyChanges.getByRole('button', { name: /^查看全部/ })).toBeVisible()
  await dailyChanges.getByRole('button', { name: /^查看全部/ }).click()
  await expect(dailyChanges.getByRole('link', { name: /^Cold start/ })).toBeVisible()
  await capture(page, testInfo.outputPath('overview-populated-zh-390.png'))
  await page.getByRole('button', { name: '显示侧栏' }).press('Enter')
  const navigation = page.getByRole('dialog', { name: '试验与资源' })
  await expect(navigation.getByRole('link', { name: 'Aero pilot', exact: true })).toBeVisible()
  await navigation.getByRole('link', { name: longName, exact: true }).hover()
  await expect(fullName).toBeVisible()
  await capture(page, testInfo.outputPath('overview-navigation-zh-390.png'), false)
  await page.keyboard.press('Escape')
  await expect(fullName).toBeHidden()
  await expect(navigation).toBeVisible()
  // Wait for Ant Design's exiting tooltip portal to release its Escape handler.
  await expect(page.locator('.ant-tooltip').filter({ hasText: longName })).toHaveClass(/\bant-tooltip-hidden\b/)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: '显示侧栏' })).toBeFocused()

  await page.getByRole('button', { name: '切换语言：English' }).click()
  await page.setViewportSize({ width: 1440, height: 1000 })
  const targetFolder = await (await call('POST', '/api/projects/' + project.id + '/resource-folders', {
    opId: operation(), name: 'Endurance logs',
  })).json()
  await page.goto('/resources/' + project.id)
  const files = page.getByRole('region', { name: 'Project files', exact: true })
  const addFiles = files.locator('.resource-heading').getByRole('button', { name: 'Add files', exact: true })
  const tree = page.getByRole('navigation', { name: 'Project folders', exact: true })
  await expect(tree.getByRole('button', { name: 'New folder', exact: true })).toBeVisible()
  await page.setViewportSize({ width: 681, height: 900 })
  await expect(tree).toBeVisible()
  await page.setViewportSize({ width: 680, height: 900 })
  await expect(tree).toBeHidden()
  await expect(page.getByRole('button', { name: 'Folders', exact: true })).toBeVisible()
  await page.setViewportSize({ width: 1440, height: 1000 })
  await expect(files.getByRole('button', { name: 'New folder', exact: true })).toHaveCount(0)
  await expect(files.getByRole('columnheader', { name: 'Folder', exact: true })).toBeVisible()

  const transfer = await page.evaluateHandle(() => {
    const transfer = new DataTransfer()
    transfer.items.add(new File(['engine log'], 'endurance-1.txt'))
    transfer.items.add(new File(['temperature log'], 'endurance-2.txt'))
    return transfer
  })
  await files.dispatchEvent('dragenter', { dataTransfer: transfer })
  await expect(files.getByRole('status', { name: '' }).filter({ hasText: 'Choose a folder in the sidebar before dropping files.' })).toBeVisible()
  await expect(files).toHaveAttribute('data-file-drop', 'blocked')
  expect(await files.evaluate((element) => [getComputedStyle(element, '::after').borderTopStyle, getComputedStyle(element).cursor])).toEqual(['dashed', 'not-allowed'])
  await files.dispatchEvent('drop', { dataTransfer: transfer })
  await expect(files.getByRole('rowheader', { name: 'endurance-1.txt', exact: true })).toHaveCount(0)
  await addFiles.click()
  const destination = page.getByRole('dialog', { name: 'Choose an upload folder', exact: true })
  await expect(destination.getByRole('button', { name: 'Choose folder' })).toBeDisabled()
  await destination.getByRole('radio', { name: 'Endurance logs', exact: true }).check()
  await destination.getByRole('button', { name: 'Choose folder' }).click()
  await expect(page).toHaveURL(new RegExp('/resources/' + project.id + '/' + targetFolder.id + '$'))
  await expect(files.getByRole('button', { name: 'Add folder', exact: true })).toBeVisible()
  await expect(tree.getByRole('button', { name: 'Rename folder', exact: true })).toBeVisible()
  await addFiles.click()
  await files.dispatchEvent('dragenter', { dataTransfer: transfer })
  await expect(files).toHaveAttribute('data-file-drop', 'ready')
  await expect(files.getByText('Release to add 2 items')).toBeVisible()
  // VD-054: the valid drop area has a solid 1.5 px brand border; VD-055: the blocked one is dashed and not-allowed.
  const dropFrame = () => files.evaluate((element) => { const style = getComputedStyle(element, '::after'); return [style.borderTopStyle, style.borderTopWidth, style.borderTopColor, getComputedStyle(element).cursor] })
  expect(await dropFrame()).toEqual(['solid', expect.stringMatching(/^1(\.5)?px$/), 'rgb(36, 56, 130)', 'auto'])
  // Chromium snaps computed borders to whole device pixels, so the declared 1.5 px is read from the stylesheet.
  expect(await files.evaluate(() => [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).some((rule) => rule instanceof CSSStyleRule && rule.selectorText.includes('ready') && rule.selectorText.includes('::after') && rule.style.borderTopWidth === '1.5px'))).toBe(true)
  await capture(page, testInfo.outputPath('project-file-drop-en-1440.png'))
  await files.dispatchEvent('drop', { dataTransfer: transfer })
  for (const name of ['endurance-1.txt', 'endurance-2.txt'])
    await expect(files.getByRole('rowheader', { name, exact: true })).toBeVisible()
  await page.goto('/resources/' + project.id)
  const droppedFile = files.getByRole('row', { name: /endurance-1.txt/ })
  await expect(droppedFile.getByRole('link', { name: 'Endurance logs', exact: true })).toBeVisible()
  await droppedFile.getByRole('checkbox').check()
  const selectionLens = page.locator('.selection-bar .material-lens')
  await expect(selectionLens).toHaveAttribute('data-glisse-refraction', 'on')
  await expect(selectionLens).toHaveCSS('backdrop-filter', /url\(.*glisse-backdrop/)
  const scrollingFilter = await selectionLens.evaluate(el => {
    window.dispatchEvent(new Event('scroll'))
    return getComputedStyle(el).backdropFilter
  })
  expect(scrollingFilter).toBe('blur(6px) saturate(1.55)')
  await expect(selectionLens).toHaveCSS('backdrop-filter', /url\(.*glisse-backdrop/)
  await page.getByRole('button', { name: 'Clear selection' }).click()
  await expect(selectionLens).toHaveCount(0)
  await page.setViewportSize({ width: 390, height: 844 })
  await capture(page, testInfo.outputPath('project-file-summary-en-390.png'))

  await test.step('AC11: recover a dropped folder after interruption and reload', async () => {
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.goto('/resources/' + project.id + '/' + targetFolder.id)
    await expect(files.getByRole('rowheader', { name: 'endurance-1.txt' })).toBeVisible()
    const root = testInfo.outputPath('WLTC')
    await mkdir(testInfo.outputPath('WLTC', 'run', 'empty'), { recursive: true })
    const bytes = Buffer.from('measurement')
    await writeFile(testInfo.outputPath('WLTC', 'run', 'log.mf4'), bytes)
    await page.evaluate(() => {
      const input = document.createElement('input')
      input.type = 'file'
      input.webkitdirectory = true
      input.id = 'drop-source'
      document.body.append(input)
    })
    await page.locator('#drop-source').setInputFiles(root)
    await page.route(/\/api\/uploads\/[^/]+\/files\?/, route => route.abort(), { times: 1 })
    const started = page.waitForResponse(r => r.url() === base + '/api/uploads' && r.status() === 201)
    // Chromium exposes only files via the picker. Supply the directory reader shape of a drop.
    await files.evaluate(element => {
      const log = document.querySelector<HTMLInputElement>('#drop-source')!.files![0]!
      const folder = (name: string, children: unknown[]) => ({
        name, isDirectory: true, createReader: () => ({ readEntries: (next: (batch: unknown[]) => void) => next(children.splice(0)) }),
      })
      const entry = folder('WLTC', [folder('run', [folder('empty', []), { name: log.name, file: (next: (f: File) => void) => next(log) }])])
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(log)
      Object.defineProperty(dataTransfer, 'items', { value: [{ kind: 'file', webkitGetAsEntry: () => entry }] })
      element.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }))
    })
    const { itemId } = await (await started).json()
    await expect(files.getByRole('button', { name: 'Retry', exact: true })).toBeVisible()
    await page.reload()
    const pendingFolder = files.getByRole('listitem').filter({ hasText: 'WLTC' })
    await expect(pendingFolder.getByRole('button', { name: 'Reselect folder' })).toBeVisible()
    await pendingFolder.locator('input[type=file]').setInputFiles(root)
    await expect(files.getByRole('rowheader', { name: 'WLTC', exact: true })).toBeVisible()
    const items = await (await call('GET', '/api/projects/' + project.id + '/resource-folders/' + targetFolder.id + '/uploads')).json()
    expect(items.filter((i: { rootName: string }) => i.rootName === 'WLTC')).toMatchObject([{ itemId, state: 'published' }])
    const entries = await (await call('GET', '/api/projects/' + project.id + '/uploads/' + itemId + '/entries')).json()
    expect(entries).toHaveLength(2)
    expect(entries).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: 'run/empty', entryKind: 'directory', size: 0 }),
      expect.objectContaining({ path: 'run/log.mf4', sha256: createHash('sha256').update(bytes).digest('hex').toUpperCase() }),
    ]))
  })
})

async function begin(request: APIRequestContext, base: string, csrf: string, projectId: string, scope: { folderId?: string; experimentId?: string }, name: string) {
  const response = await request.post('/api/uploads', {
    headers: { Origin: base, 'X-CSRF-TOKEN': csrf },
    data: { itemId: operation(), projectId, ...scope, name, kind: 'file' },
  })
  expect(response.ok(), await response.text()).toBeTruthy()
  return (await response.json()).itemId as string
}

async function checkNavigation(page: Page, projectId: string, width: number) {
  if (width === 390) await page.getByRole('button', { name: 'Show sidebar', exact: true }).click()
  const scope = width === 390 ? page.getByRole('dialog') : page.getByRole('complementary')
  await expect(scope.getByRole('link')).toHaveCount(5)
  expect(await scope.getByRole('link').evaluateAll(links => links.map(link => link.getAttribute('href')))).toEqual([
    '/overview', '/experiments/' + projectId, '/board', '/reports', '/team',
  ])
  if (width === 390) {
    await page.keyboard.press('Escape')
    await expect(scope).toBeHidden()
    await expect(page.getByRole('button', { name: 'Show sidebar', exact: true })).toBeFocused()
  }
}

async function checkProject(page: Page) {
  await expect(page.getByRole('searchbox', { name: 'Search this project', exact: true })).toBeVisible()
  await expect(page.getByRole('searchbox')).toHaveCount(1)
  await expect(page.getByRole('radiogroup', { name: 'Project workspace', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /^(Import Excel|Export Excel|Consistency check|More filters|New category|New subcategory|New test|Move folder|Organization history)$/ })).toHaveCount(0)
}

// VD-008, 012, 014 and 015: deep blue only on interactive or selected items, line icons only, and no nudged text-button icons.
async function auditMaterialsAndIcons(page: Page) {
  const report = await page.evaluate(() => {
    const interactive = 'a,button,[role=tab],[role=radio],[role=menuitem],[role=link],[aria-current],[aria-selected=true],label,.account-avatar,[class*=avatar],[class*=-icon],[class*=icon-]'
    const staticBlue = [...document.querySelectorAll('body *')].filter((el) =>
      [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) &&
      getComputedStyle(el).color === 'rgb(36, 56, 130)' && !el.closest(interactive)).map((el) => el.tagName + '.' + el.className)
    const selectedGlyph = document.querySelector('.sidebar [data-nav-active=true] > button > svg')
      ?? document.querySelector('.sidebar .nav-item[aria-current=page] > svg')
      ?? document.querySelector('.sidebar .project-link[aria-current=page] svg')
    const filled = [...document.querySelectorAll('svg')].filter((svg) => svg !== selectedGlyph && !svg.hasAttribute('data-project-icon') && !svg.closest('.project-actions') && svg.getBoundingClientRect().width > 0 &&
      getComputedStyle(svg).fill !== 'none' && !svg.querySelector('text')).map((svg) => svg.parentElement?.parentElement?.className + ' ' + svg.outerHTML.slice(0, 60))
    const nudged = [...document.querySelectorAll('button svg, a svg')].filter((svg) => {
      const host = svg.closest('button,a')!
      const hasText = !!host.textContent?.trim()
      const style = getComputedStyle(svg)
      return hasText && (style.translate !== 'none' || (style.transform !== 'none' && (new DOMMatrix(style.transform).e !== 0 || new DOMMatrix(style.transform).f !== 0)))
    }).map((svg) => String(svg.getAttribute('class')))
    const current = document.querySelector('.sidebar [aria-current="page"]')
    const other = [...document.querySelectorAll('.sidebar a:not([aria-current])')][0]
    const navCue = !current || !other || (current.matches('.project-link')
      ? getComputedStyle(current, '::before').width === '3px' || getComputedStyle(current).color === 'rgb(36, 56, 130)' || getComputedStyle(current).color === 'rgb(30, 49, 117)'
      : selectedGlyph && getComputedStyle(selectedGlyph).color === 'rgb(36, 56, 130)')
    return { staticBlue, filled, nudged, navCue }
  })
  expect(report).toEqual({ staticBlue: [], filled: [], nudged: [], navCue: true })
}

async function capture(page: Page, path: string, fullPage = true) {
  // The browser calendar is fixed; retain real service audit times in the evidence.
  await page.evaluate(() => document.fonts.ready)
  if (fullPage) await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path, fullPage, animations: 'disabled' })
  expect(await page.locator('html').evaluate(element => element.scrollWidth <= window.innerWidth)).toBe(true)
}
