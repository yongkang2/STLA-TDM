import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test('the wordmark PNG declares the sRGB color space right after its header', async () => {
  const png = await readFile('src/assets/stellantis-wordmark-light.png')
  const afterHeader = 8 + 12 + png.readUInt32BE(8)
  expect(png.subarray(afterHeader + 4, afterHeader + 8).toString('latin1')).toBe('sRGB')
})

// VD-007: the confirmed drawer motion is frozen; the live panel motion is covered by the workspace journey.
test('drawer motion keeps the confirmed timings', async () => {
  const layers = await readFile('src/app/Layers.tsx', 'utf8')
  expect(layers).toContain('drawerTiming: LayerTiming = { open: 0.3, close: 0.22, fade: 0.2,')
  expect(layers).toContain("rightDrawerFrom = { xPercent: 40, scale: 0.985, transformOrigin: '100% 50%' }")
  expect(layers).toContain("leftDrawerFrom = { xPercent: -40, scale: 0.985, transformOrigin: '0% 50%' }")
  const css = await readFile('src/index.css', 'utf8')
  expect(css).toContain('.record-tabs .ant-tabs-content-active { animation: record-tab-in 100ms ease-out; }')
  expect(css).not.toMatch(/\.layer-drawer[^{]*\.ant-drawer-header[^{]*\{[^}]*(mask-image|backdrop-filter)/)
})
