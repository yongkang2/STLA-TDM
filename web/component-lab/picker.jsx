import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Button, SegmentedControl } from 'glisse'
import { sites, featured } from './locations.js'
import './picker.css'

const paths = {
  rail:'M5 5H19Q21 5 21 7V17Q21 19 19 19H5Q3 19 3 17V7Q3 5 5 5ZM9 5V19',
  gear:'M10 2H14L15 5L17 6L20 5L22 9L20 11V13L22 15L20 19L17 18L15 19L14 22H10L9 19L7 18L4 19L2 15L4 13V11L2 9L4 5L7 6L9 5ZM15.5 12A3.5 3.5 0 1 1 8.5 12A3.5 3.5 0 1 1 15.5 12',
  plus:'M5 12H19M12 5V19', close:'M6 6L18 18M6 18L18 6', prev:'M15 5L8 12L15 19',next:'M9 5L16 12L9 19',
  search:'M17 10A7 7 0 1 1 3 10A7 7 0 0 1 17 10M15 15L21 21',
  eye:'M2 12Q12 -3 22 12Q12 27 2 12M15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12',
  lang:'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M3 12H21M12 3Q4 12 12 21Q20 12 12 3',
  pen:'M4 16L16 4L20 8L8 20H4ZM14 6L18 10',
  clip:'M20 10L11 19A5.6 5.6 0 0 1 3 11L12 2A4 4 0 0 1 18 8L9 17A2.1 2.1 0 0 1 6 14L14 6',
}
function Icon({type}) {
  return <svg viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {type==='more' ? [5,12,19].map(x=><circle key={x} cx={x} cy="12" r="1.45" fill="currentColor" stroke="none"/>) : <path d={paths[type]}/>}
  </svg>
}
const variants = {
  link:['原色文字','悬停下划线','常显下划线','末尾箭头'],
  tool:['无底图标','悬停轻底','常驻柔底','细线轮廓'],
  tabs:['文字指示','滑动下划线','分段浅底','Glisse 分段'],
  text:['纯文字','悬停轻底','浅色填充','细线轮廓'],
  nav:['文字加深','左侧标记','浅色选区','强调选区'],
  main:['文字强调','浅色填充','实色平按','P2 内阴影'],
  risk:['红色文字','悬停浅红','浅红填充','红色轮廓'],
}
const reasons = {
  link:'这是内容入口。保留文字的阅读节奏，指针悬停时再提示可以打开。',
  tool:'高频工具靠图标识别。保留点击范围，悬停时再显出边界。',
  tabs:'这里切换同一区域的内容。让选中标记移动，标签本身保持稳定。',
  nav:'切换位置时保留选中状态，让人随时知道自己在哪里。',
  main:'只给当前任务的关键动作更多视觉分量。按下时尺寸不变。',
  text:'辅助操作需要容易发现，同时给主要操作留出视觉空间。',
  risk:'先提示风险，只有最后确认时才强调不可逆的操作。',
}
function kind(t) {
  if (t==='danger') return 'main'
  if (t==='menu') return 'nav'
  if (t==='sort') return 'link'
  if (t==='page'||t==='filter') return 'text'
  return variants[t]?t:'tool'
}
function recommended(t) {
  if (t==='danger') return 2
  if (['sort','more','clip','close','rail','plus','lang','link','risk'].includes(t)) return 0
  return { tool:1, text:1, main:3, nav:2, tabs:1 }[kind(t)]
}
const letters='ABCD'
const key='tdm-control-review-1'
const pages=['重点对比',...new Set(sites.map(s=>s.page)),'已选方案']
function Tabs({s,n}) {
  const [at,set]=useState(0)
  const labels=s.label.split('/')
  if(n===3)return <SegmentedControl aria-label={s.name} items={labels.map((label,i)=>({label,value:String(i)}))} value={String(at)} onValueChange={v=>set(Number(v))} size="sm"/>
  return <div className={'tabs v'+n} role="tablist" aria-label={s.name} style={{'--index':at,'--count':labels.length}}>
    {labels.map((label,i)=><button type="button" role="tab" key={label} tabIndex={i===at?0:-1} aria-selected={at===i} onClick={()=>set(i)} onKeyDown={e=>{
      if(!['ArrowLeft','ArrowRight','End','Home'].includes(e.key))return
      e.preventDefault()
      const dest=e.key==='Home'?0:e.key==='End'?labels.length-1:(i+(e.key==='ArrowRight'?1:-1)+labels.length)%labels.length
      set(dest)
      e.currentTarget.parentElement.children[dest].focus()
    }}>{label}</button>)}
  </div>
}
function Sample({s,n,held}) {
  const {type:t,name,label}=s
  const k=kind(t)
  const [active,set]=useState(t!=='menu')
  if(k==='tabs')return <Tabs s={s} n={n}/>
  const danger=t==='risk'||t==='danger'
  const icon=paths[t]||t==='more'
  const text=!icon||t==='lang'||t==='clip'
  if(k==='main'&&n===3)return <Button className="p2" data-held={held||undefined} variant="filled" destructive={danger}>{label}</Button>
  return <button className={['sample',k,'v'+n,danger?'danger':'',text?'':'symbol'].join(' ')}
    data-held={held||undefined} aria-label={name} title={name} aria-pressed={k==='nav'?active:undefined} onClick={()=>set(!active)}>
    {icon&&<Icon type={t}/>}{text&&label}{t==='filter'?' ﹀':t==='sort'?' ↓':k==='link'&&n===3?' ›':''}
  </button>
}
const idMap=new Map(sites.map(s=>[s.id,s]))
if(idMap.size!==sites.length||featured.some(id=>!idMap.has(id))) throw Error('Invalid control IDs')
function Scene({s,n,held}) {
  const sample=<Sample s={s} n={n} held={held}/>
  if(s.type==='tabs')return <div className="preview tabs-demo">{sample}</div>
  if(['151','152','153','155'].includes(s.id))return <div className="preview record">
    {s.id==='151'?sample:<span>低温冷启动验证</span>}
    {s.id==='152'?sample:<span>12 月 18 日</span>}
    {s.id==='153'||s.id==='155'?sample:<span className="valid">有效</span>}
  </div>
  if(['15','15b','63','21','24','51','83'].includes(s.id))return <div className="preview bar">
    <strong>{({'63':'项目','21':'林远 · 管理员','24':'STLA-TDM　 /　 概览','51':'STLA-TDM','83':'EVA · 热管理验证'})[s.id]||'STELLANTIS'}</strong>{sample}
  </div>
  if(kind(s.type)==='main'||s.id==='130')return <div className="preview pair">{s.id==='130'?sample:<span>取消</span>}{s.id==='130'?<span className="other">保存</span>:sample}</div>
  return <div className="preview">{sample}</div>
}
function Together({chosen}) {
  function sample(id) {
    const s=idMap.get(id)
    return <Sample key={id} s={s} n={chosen[id]??recommended(s.type)}/>
  }
  return <details className="together">
    <summary>组合预览 · 台账与登记详情 <small>未选位置先展示推荐效果</small></summary>
    <div className="desk">
      <div className="rail">
        <div className="line">STELLANTIS<span className="grow"/>{sample('15')}</div>
        <div className="line">项目<span className="grow"/>{sample('63')}</div>
        <strong>EVA · 热管理验证</strong>
        <div className="line">林远<span className="grow"/>{sample('21')}</div>
      </div>
      <div className="book">
        <div className="line">STLA-TDM　/　EVA<span className="grow"/>{sample('24')}</div>
        <div className="line"><b>EVA · 热管理验证</b><span className="grow"/>{sample('83')}</div>
        <div className="sheet">
          <div className="line">试验登记<span className="grow"/>{sample('138')}</div>
          <div className="line">{sample('151')}<span className="grow"/>{sample('152')}{sample('153')}{sample('155')}</div>
        </div>
        <div className="sheet">
          <div className="line">{sample('111')}<span className="grow"/>{sample('105')}</div>
          <div className="line"><span className="grow"/>{sample('130')}{sample('131')}</div>
        </div>
      </div>
    </div>
  </details>
}
function read(){
  try{return JSON.parse(localStorage.getItem(key))||{}}catch{return {}}
}
export function App(){
  const [page,go]=useState(pages[0]),[id,focus]=useState('151'),[query,search]=useState('')
  const [chosen,save]=useState(read),[held,hold]=useState(false),[status,report]=useState('')
  const list=query.trim()?sites.filter(s=>(s.page+s.name+s.label).toLowerCase().includes(query.trim().toLowerCase())):
    page===pages[0]?featured.map(k=>idMap.get(k)):sites.filter(s=>page===pages.at(-1)?chosen[s.id]!=null:s.page===page)
  const s=list.find(item=>item.id===id)||list[0]
  const k=s&&kind(s.type)
  const count=Object.keys(chosen).length
  function change(data){
    save(data)
    try{localStorage.setItem(key,JSON.stringify(data));report('已保存在本机')}catch{report('请导出选择以保存')}
  }
  function select(n){change({...chosen,[s.id]:n})}
  function move(next){
    focus(next);hold(false);report('')
    if(next)requestAnimationFrame(()=>document.querySelector('nav [aria-current=true]')?.scrollIntoView({block:'nearest',inline:'nearest'}))
  }
  function exportChoices(copy){
    const rows=sites.filter(x=>chosen[x.id]!=null).map(x=>[x.id,x.page,x.name,letters[chosen[x.id]],variants[kind(x.type)][chosen[x.id]]])
    const data=JSON.stringify(rows)
    if(copy&&navigator.clipboard)return navigator.clipboard.writeText(data).then(()=>report('选择已复制')).catch(()=>exportChoices(false))
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}))
    a.download='STLA-TDM-controls.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
  const at=list.indexOf(s)
  return <>
    <header><b>STLA-TDM</b><span className="divider"/>控件选样<span className="grow"/><small role="status">{status}</small><span>已选 {count} / {sites.length}</span>
      <button disabled={!count} onClick={()=>exportChoices(true)}>复制选择</button><button className="blue" disabled={!count} onClick={()=>exportChoices(false)}>导出方案</button></header>
    <div className="layout"><aside>
      <label>页面<select value={page} onChange={e=>{go(e.target.value);search('');move('')}}>{pages.map(p=><option key={p}>{p}</option>)}</select></label>
      <input aria-label="搜索所有控件" type="search" placeholder="搜索页面或控件" value={query} onChange={e=>{search(e.target.value);move('')}}/>
      <nav key={query+page}>{list.map(x=><button key={x.id} aria-current={x===s} onClick={()=>move(x.id)}><span>{x.name}<small>{x.page}</small></span><i>{letters[chosen[x.id]]||'·'}</i></button>)}
      {!list.length&&<p>暂无匹配的控件</p>}</nav>
    </aside>
    {s?<main>
      <div className="line"><small>{s.page}　/　{at+1} 共 {list.length} 项</small><span className="grow"/>
        <button disabled={at===0} onClick={()=>move(list[at-1].id)}>上一项</button>
        <button disabled={at===list.length-1} onClick={()=>move(list[at+1].id)}>下一项</button></div>
      <h1>{s.name}</h1><p>{reasons[k]}</p>
      <div className="line intro"><span>{k==='tabs'?'点击标签或用方向键切换，比较选中状态。':'试点样例，按住对比手感。不会执行真实操作。'}</span><span className="grow"/>
      {k!=='tabs'&&<label><input type="checkbox" checked={held} onChange={e=>hold(e.target.checked)}/> 定格按下</label>}</div>
      <section key={s.id}>{variants[k].map((name,n)=><article key={n} data-selected={chosen[s.id]===n}>
        <div className="line"><b>{letters[n]}　{name}</b>{n===recommended(s.type)&&<em>推荐</em>}<span className="grow"/>
          <button className="pick" aria-pressed={chosen[s.id]===n} onClick={()=>select(n)}>{chosen[s.id]===n?'✓ 已选':'选 '+letters[n]}</button></div>
        <Scene s={s} n={n} held={held}/>
      </article>)}</section>
      <footer className="line"><button disabled={chosen[s.id]==null} onClick={()=>{const data={...chosen};delete data[s.id];change(data)}}>撤销本项</button>
      <span className="grow"/><button onClick={()=>change(Object.fromEntries([...list.map(x=>[x.id,recommended(x.type)]),...Object.entries(chosen)]))}>未选项采用推荐（当前列表）</button></footer>
      <Together chosen={chosen}/>
      <p className="note">各位置独立保存。试验登记 / 项目文件切换保持原样。选好后复制或导出，未选位置保留待定。</p>
    </main>:<main>从左侧选择页面，或搜索控件名称。</main>}</div>
  </>
}
createRoot(document.getElementById('root')).render(<App/>)
