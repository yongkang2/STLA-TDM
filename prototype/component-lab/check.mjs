import { webImport } from './web-import.mjs'
const { chromium } = (await webImport('@playwright/test')).default
import assert from 'node:assert/strict'

const b=await chromium.launch({channel:process.argv[2]||undefined})
try {
 const p=await b.newPage({viewport:{width:1280,height:865},offline:true,hasTouch:true})
 p.setDefaultTimeout(6500)
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
 await p.goto(new URL('../../artifacts/preview/component-lab/index.html',import.meta.url).href)
 const $=s=>p.locator(s)
 await $('#s1').waitFor()
 await p.waitForTimeout(420)
 await p.screenshot({path:'../artifacts/preview/component-lab/desktop.png'})
 assert.equal(await $('section').count(),16)
 assert.equal(await $('#s16 tbody tr').count(),339)
 for(const w of [1280,390,720]){
  await p.setViewportSize({width:w,height:850})
  for(let i=0;i<2;i++){
   for(const m of [0,2,1]){
    await $('.modes button').nth(m).click()
    await p.waitForTimeout(150)
    const bad=await p.evaluate(()=>Array.from(document.querySelectorAll('section,.row,.fields,.bar,.sample,body')).filter(e=>e.scrollWidth-e.clientWidth>2).map(e=>[e.closest('section')?.id,e.className,e.scrollWidth-e.clientWidth]))
    if(bad.length)console.log(w,i,m,bad)
    errors.push(...bad)
   }
   await $('.locale').click()
  }
 }
 await p.setViewportSize({width:1280,height:855})
 const snap=async(id,label)=>{
  await $(id).evaluate(e=>e.scrollIntoView())
  await p.waitForTimeout(280)
  await p.screenshot({path:'../artifacts/preview/component-lab/'+label+'.png'})
 }
 await snap('#s2','controls')
 await snap('#s11','feedback')
 await snap('#s15','comparison')
 assert.equal((await $('#s15 .project-glass-segments').boundingBox()).width,
              (await $('#s5 .project-glass-segments').boundingBox()).width)
 await snap('#s5','tuned')
 for(const mode of ['B','C']){
  const track=$('#s5 .track.'+mode)
  const buttons=track.locator('button')
  const {x,y,width}=await track.boundingBox()
  const box=()=>track.locator('.marker').boundingBox()
  const base=await box()
  await p.mouse.move(x+45,y+15)
  await p.waitForTimeout(230)
  assert.equal((await box()).width,base.width)
  await p.mouse.down()
  await p.mouse.move(x+118,y+15,{steps:6})
  assert.equal(await buttons.first().getAttribute('aria-checked'),'true')
  await p.mouse.up()
  const trace=await track.evaluate(async el=>{
    const a=[]
    for(let i=0;i<30;i++){
      await new Promise(requestAnimationFrame)
      a.push(el.firstElementChild.getBoundingClientRect().x)
    }
    return a
  })
  console.log(mode,trace[0],trace.at(-1))
  assert(trace.every((v,i)=>!i||v>=trace[i-1]-.1))
  assert(Math.abs(trace.at(-1)-base.x-(width-6)/2)<1)
  await buttons.last().press('ArrowLeft')
  assert.equal(await buttons.first().getAttribute('aria-checked'),'true')
  await buttons.last().click()
  await buttons.first().click()
  await p.waitForTimeout(300)
  assert(Math.abs((await box()).x-base.x)<1)
  await p.mouse.move(x+45,y+15)
  await p.mouse.down()
  await p.mouse.move(x+150,y+15,{steps:4})
  await p.mouse.move(x+45,y+15,{steps:4})
  await p.mouse.up()
  assert.equal(await buttons.first().getAttribute('aria-checked'),'true')
 }
 await p.emulateMedia({reducedMotion:'reduce'})
 const tuned=$('#s5 .track.B')
 await tuned.locator('button').last().tap()
 assert.equal(await tuned.locator('button').last().getAttribute('aria-checked'),'true')
 assert.equal(await tuned.locator('.marker').evaluate(e=>getComputedStyle(e).transitionDuration),'0s')
 await p.emulateMedia({reducedMotion:'no-preference'})
 assert.equal(await $('#s1 .k5').evaluate(e=>getComputedStyle(e).color),'rgb(147, 32, 46)')
 await $('#s1 [role=switch]').click()
 assert.equal(await $('#s1 .action:disabled').count(),9)
 await $('#s1 [role=switch]').click()
 await $('#s11 .k5').click()
 await $('dialog[open]').waitFor()
 await p.keyboard.press('Escape')
 await $('dialog[open]').waitFor({state:'hidden'})
 await $('#s11 .k3').click()
 await $('dialog[open] input').fill('')
 assert(await $('dialog[open] .k1').isDisabled())
 await $('dialog[open] input').fill('ABC')
 await $('dialog[open] .k1').click()
 await $('dialog[open]').waitFor({state:'hidden'})
 assert((await $('#s11').innerText()).includes('ABC'))
 await $('#s9 .target').click({button:'right'})
 await $('[role=menu]').first().waitFor()
 await p.keyboard.press('Escape')
 await $('#s13 .lg-stepper button').last().click()
 assert.equal(await $('#s13 output').first().textContent(),'5')
 await $('#s12 .k1').click()
 await $('#s12 .k8').click()
 await $('#s12').getByText('重试').click()
 await $('#s12').getByText('上传成功').waitFor()
 await $('#s14 .track button').last().click()
 await $('#s14 input[type=checkbox]').first().check()
 await $('#s14 .k8').click()
 await $('#s16 input').fill('A07')
 assert.equal(await $('#s16 tbody tr').count(),9)
 console.log('All interactions checked')
 assert.deepEqual(errors,[])
}finally{await b.close()}
