import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test('the wordmark PNG declares the sRGB color space right after its header', async () => {
  const png = await readFile('src/assets/stellantis-wordmark-light.png')
  const afterHeader = 8 + 12 + png.readUInt32BE(8)
  expect(png.subarray(afterHeader + 4, afterHeader + 8).toString('latin1')).toBe('sRGB')
})

// FL-005 C & FL-011 C (superseding VD-007): velocity-preserving spring drawer and directional tab fade.
test('drawer motion keeps the confirmed timings', async () => {
  const layers = await readFile('src/app/Layers.tsx', 'utf8')
  const spring = await readFile('src/app/spring.ts', 'utf8')
  expect(layers).toContain('openSpring: springPresets.drawerOpen')
  expect(layers).toContain('closeSpring: springPresets.drawerClose')
  expect(spring).toContain('drawerOpen: { response: 0.26, dampingRatio: 0.95 }')
  expect(spring).toContain('drawerClose: { response: 0.20, dampingRatio: 0.95 }')
  const css = await readFile('src/index.css', 'utf8')
  expect(css).toContain('.record-tabs .ant-tabs-content-active { animation: record-tab-in 130ms cubic-bezier(0.22, 1, 0.36, 1); }')
  expect(css).not.toMatch(/\.layer-drawer[^{]*\.ant-drawer-header[^{]*\{[^}]*(mask-image|backdrop-filter)/)
})
