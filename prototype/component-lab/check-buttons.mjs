import { webImport } from './web-import.mjs'
const { chromium } = (await webImport('@playwright/test')).default
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const channel = process.argv[2]
const browser = await chromium.launch({ channel })
const file = name => new URL('../../artifacts/preview/component-lab/'+name, import.meta.url)
try {
  const page = await browser.newPage({ offline:true, viewport:{width:1366,height:800} })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', r => { if (/^https?:/.test(r.url())) errors.push(r.url()) })
  page.setDefaultTimeout(3500)
  await page.goto(file('buttons.html').href)
  // Glisse briefly nests inert copies inside controls while prewarming the lens.
  const buttons = page.locator('.actions > button')
  await buttons.first().waitFor()
  assert.equal(await buttons.count(),33)
  const read = () => buttons.evaluateAll(list => list.map(el => {
    const { x, y, width, height } = el.getBoundingClientRect()
    const style = getComputedStyle(el)
    return { cx:x+width/2, cy:y+height/2, width, height, bg:style.backgroundColor, shadow:style.boxShadow }
  }))
  const check = (rest, pressed, i, reduce=false) => {
    const scale = i>=22 && !reduce ? .985 : 1
    assert(Math.abs(rest.cx-pressed.cx)<.05 && Math.abs(rest.cy-pressed.cy)<.05, 'center '+i+JSON.stringify([rest,pressed]))
    assert(Math.abs(rest.width*scale-pressed.width)<.05 && Math.abs(rest.height*scale-pressed.height)<.05, 'size '+i)
    assert.notEqual(rest.bg,pressed.bg,'color '+i)
    if (i<11) assert.equal(rest.shadow,pressed.shadow)
    else assert.notEqual(rest.shadow,pressed.shadow)
  }
  await page.waitForTimeout(300)
  const rest = await read()
  await page.screenshot({path:fileURLToPath(file('buttons.png'))})
  const compare = page.locator('.compare')
  await compare.click()
  await page.waitForTimeout(240)
  const held = await read()
  await page.screenshot({path:fileURLToPath(file('pressed.png'))})
  assert.equal(held.length,33)
  held.forEach((v,i)=>check(rest[i],v,i))
  await compare.click()
  await page.waitForTimeout(200)
  for (const i of [0,1,5,11,12,16,22,23,27]) {
    const el = buttons.nth(i)
    await el.hover()
    await page.mouse.down()
    await page.waitForTimeout(170)
    check(rest[i],(await read())[i],i)
    await page.mouse.move(rest[i].cx+6,rest[i].cy+3)
    await page.waitForTimeout(80)
    check(rest[i],(await read())[i],i)
    await page.mouse.up()
    await page.waitForTimeout(220)
    assert(Math.abs((await read())[i].width-rest[i].width)<.05)
  }
  for (const i of [1,12,23]) {
    await buttons.nth(i).focus()
    await page.keyboard.down('Space')
    await page.waitForTimeout(170)
    check(rest[i],(await read())[i],i)
    await page.keyboard.up('Space')
  }
  assert.match(await page.locator('[role=status]').innerText(),/12$/)
  await page.emulateMedia({reducedMotion:'reduce'})
  await compare.click()
  await page.waitForTimeout(200)
  ;(await read()).forEach((v,i)=>check(rest[i],v,i,true))
  await compare.click()
  for (const width of [1440,1024,900,390]) {
    await page.setViewportSize({width,height:850})
    for (let n=0;n<2;n++) {
      assert(await page.evaluate(()=>[document.body,...document.querySelectorAll('section,.actions,.bar')].every(el=>el.scrollWidth<=el.clientWidth+1)))
      await page.locator('header button').click()
    }
  }
  assert.deepEqual(errors,[])
  console.log(channel??'chromium','passed')
} finally {
  await browser.close()
}
