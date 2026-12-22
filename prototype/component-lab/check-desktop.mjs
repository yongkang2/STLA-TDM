import { webImport } from './web-import.mjs'
const { chromium } = (await webImport('@playwright/test')).default
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const channel=process.argv[2]
const b=await chromium.launch({channel})
const file=name=>new URL('../../artifacts/preview/component-lab/'+name,import.meta.url)
try {
 const p=await b.newPage({viewport:{width:1440,height:980},offline:true})
 p.setDefaultTimeout(5000)
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
 await p.goto(file('desktop.html').href)
 const $=s=>p.locator(s)
 await $('.sample').first().waitFor()
 await p.waitForTimeout(450)
 await p.screenshot({path:'../artifacts/preview/component-lab/plus.png'})
 const stats=[]
 for(const [i,ratio] of [1,.15,.25,.4].entries()){
  const sample=$('.sample').nth(i)
  const result={ratio}
  for(const [type,sel,part] of [
    ['save','.lg-button',null],['icon','.lg-button[aria-label]',null],
    ['switch','.lg-switch','.lg-switch-thumb'],['lens','.lg-segmented','.lg-tab-lens']
  ]){
   const trigger=sample.locator(sel).first()
   const target=part?sample.locator(part):trigger
   const rest=await target.boundingBox()
   const {x,y,width,height}=await trigger.boundingBox()
   const left=x+width*(type==='lens'?.25:.5)
   const mid=y+height*.5
   await p.mouse.move(left,mid)
   await p.waitForTimeout(90)
   const hover=await target.boundingBox()
   assert(Math.abs(hover.width-rest.width)<.2)
   await p.mouse.down()
   await p.waitForTimeout(620)
   const hold=await target.boundingBox()
   result[type]=[rest.width,rest.height,hold.width,hold.height].map(v=>+v.toFixed(2))
   if(type==='lens'){
     await p.mouse.move(left+72,mid,{steps:8})
     await p.waitForTimeout(100)
   }
   await p.mouse.up()
   if(type==='lens'){
     const trace=await target.evaluate(async el=>{
       const frames=[]
       for(let j=0;j<40;j++){
         await new Promise(requestAnimationFrame)
         const r=el.getBoundingClientRect()
         frames.push(r.x+r.width/2)
       }
       return frames
     })
     result.reversal=Math.max(0,...trace.slice(1).map((v,k)=>trace[k]-v))
     assert(Math.abs(trace.at(-1)-left-width/2)<.6)
     if(i)assert(result.reversal<.15)
   }
  }
  console.log(result)
  stats.push(result)
 }
 for(const r of stats){
  for(const k of ['save','icon','switch','lens']){
   const a=stats[0][k],v=r[k]
   for(const j of [0,1])assert(Math.abs((v[j+2]-v[j])-(a[j+2]-a[j])*r.ratio)<.4,k+' '+r.ratio)
  }
 }
 for(const w of [1440,720,390]){
  await p.setViewportSize({width:w,height:930})
  for(let i=0;i<2;i++){
   for(const m of [0,1,3,2]){
    await $('.modes button').nth(m).click()
    const bad=await p.evaluate(()=>[...document.querySelectorAll('body,section,.row,.bar,.sample')].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>[e.closest('section')?.id,e.className,e.scrollWidth-e.clientWidth]))
    if(bad.length)console.log(w,i,m,bad)
    errors.push(...bad)
   }
   await $('.locale').click()
  }
 }
 await p.setViewportSize({width:1440,height:980})
 await $('#s1').evaluate(e=>e.scrollIntoView())
 const save=$('#s1 .k1')
 await save.focus()
 await p.keyboard.down('Space')
 await p.waitForTimeout(310)
 assert(Math.abs((await save.boundingBox()).width-55.5)<.4)
 await p.keyboard.up('Space')
 await p.waitForTimeout(450)
 await p.emulateMedia({reducedMotion:'reduce'})
 await save.hover()
 await p.mouse.down()
 assert.equal((await save.boundingBox()).width,54)
 await p.mouse.up()
 await p.emulateMedia({reducedMotion:'no-preference'})
 await p.evaluate(()=>scrollTo(0,0))
 await p.waitForTimeout(500)
 // Matched sequences exercise the same real components. RAF is not GPU time.
 for(const n of [0,1,2,3,3,2,1,0]){
  await $('.modes button').nth(n).click()
  const sample=$('.sample').nth(n)
  const coords=await sample.evaluate(s=>['.lg-button','.lg-switch','.lg-tab'].map(sel=>{
    const r=s.querySelector(sel).getBoundingClientRect()
    return [r.x+r.width/2,r.y+r.height/2]
  }))
  await p.evaluate(()=>{
    const times=window.labTimes=[]
    requestAnimationFrame(function tick(t){
      times.push(t)
      if(times.length<151)requestAnimationFrame(tick)
    })
  })
  for(let j=0;j<6;j++){
    const [x,y]=coords[j%3]
    await p.mouse.move(x+(j===5?99:0),y)
    await p.mouse.down()
    if(j%3===2)await p.mouse.move(x+(j===5?27:72),y,{steps:4})
    await p.waitForTimeout(75)
    await p.mouse.up()
    await p.waitForTimeout(90)
  }
  await p.waitForFunction(()=>window.labTimes.length===151,null,{timeout:18000})
  const values=await p.evaluate(()=>window.labTimes.slice(31).map((v,i)=>v-window.labTimes[i+30]))
  const r=stats[n]
  r.frames=(r.frames??[]).concat(values)
 }
 for(const r of stats){
  const sorted=r.frames.slice().sort((a,b)=>a-b)
  r.ms=[.5,.95,.99].map(q=>+sorted[Math.ceil(q*sorted.length)-1].toFixed(2))
  console.log(r.ratio,r.ms)
 }
 assert.deepEqual(errors,[])
 await writeFile(file((channel||'chromium')+'-desktop.json'),JSON.stringify({version:b.version(),stats}))
}finally{await b.close()}
