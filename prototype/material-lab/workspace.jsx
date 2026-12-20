import {createRoot} from 'react-dom/client'
import {useContext,useEffect} from 'react'
import {AppProviders} from '../../web/src/app/AppProviders'
import {App} from '../../web/src/app/App'
import {ToastContext} from '../../web/src/app/toastContext'
import '../../web/src/index.css'
import data from './fixture.json'

// Replay only synthetic data. No real session, storage, permissions or network.
const root=document.documentElement
const prefers=matchMedia('(prefers-reduced-transparency: reduce), (forced-colors: active), (prefers-contrast: more)')
const scene=window.study.scene
const route=scene===14?'/login':scene===11?'/resources/'+data.pid:scene===2?'/overview':'/experiments/'+data.pid
let logged=scene!==14
let toast=()=>{}
function Bridge(){
 const api=useContext(ToastContext)
 useEffect(()=>{toast=message=>api.show(message);window.notice=()=>toast('已复制车辆标识 · LVX26EVA000002401')},[api])
 return <App/>
}
for(const name of ['localStorage','sessionStorage']){
 const map=new Map()
 Object.defineProperty(window,name,{value:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k),clear:()=>map.clear(),key:i=>[...map.keys()][i],get length(){return map.size}}})
}
Object.defineProperty(window,'Notification',{value:class{static permission='granted'}})
localStorage.setItem('stla-tdm-locale','zh-CN')
function page(items,n=1,size=25){return {items:items.slice((n-1)*size,n*size),page:n,total:items.length,pageSize:size,stale:false}}
const files=Object.entries(data).filter(([k])=>k.endsWith('/uploads')).flatMap(([,items])=>items)
function reply(url,method){
 const {pathname,searchParams:q}=new URL(url,'https://sample.invalid')
 if(pathname==='/api/session/login'){logged=true;return data['/api/session'].account}
 if(pathname==='/api/session/logout'){logged=false;return null}
 if(pathname==='/api/session')return logged?data[pathname]:data.login
 if(pathname==='/api/account/locale')return null
 if(method!=='GET'){toast('仅供预览，未写入数据');return undefined}
 if(data[url])return data[url]
 const [, , ,pid,type,id]=pathname.split('/')
 const records=data.rows[pid]||[]
 if(pathname.endsWith('/history')||pathname.endsWith('/uploads')||pathname.endsWith('/battery-options'))return []
 if(type==='experiments'){
  if(id)return records.find(x=>x.id===id)
  const rows=records.filter(x=>['validity','vin','vehicleModel','executorId'].every(k=>!q.get(k)||x[k]===q.get(k)))
  const key=q.get('sort'),col=key==='date'?'testDate':key
  if(col&&col in (rows[0]||{}))rows.sort((a,b)=>String(a[col]).localeCompare(String(b[col]))*(q.get('dir')==='desc'?-1:1))
  return page(rows,Number(q.get('page'))||1,Number(q.get('pageSize'))||25)
 }
 if(type==='search'){
  const query=q.get('q')||'',match=s=>s.toLowerCase().includes(query.toLowerCase())
  return {query,stale:false,records:page(records.filter(r=>match([r.name,r.vin,r.comment,r.vehicleModel].join(' '))),+q.get('recordPage')||1,10),files:page((pid===data.pid?files:[]).filter(f=>match(f.rootName)).map(item=>({item,source:'folder',folderId:item.folderId,folderPath:['冬季试验'],matches:[]})),+q.get('filePage')||1,10)}
 }
 return data[Object.keys(data).find(k=>k.split('?')[0]===pathname)]??[]
}
window.fetch=async(url,options={})=>{
 const method=options.method||'GET'
 const body=reply(String(url),method)
 if(body===null)return new Response(null,{status:204})
 if(method!=='GET'&&!String(url).endsWith('/login'))return new Response('{}',{status:403})
 return Response.json(body)
}
document.addEventListener('submit',e=>{if(!e.target.closest('.auth-content')){e.preventDefault();e.stopPropagation();toast('仅供预览，未写入数据')}},true)
document.addEventListener('click',e=>{
 const b=e.target.closest('button,a');if(!b)return
 if(b.matches('a[download],button[type=submit]:not(.auth-form button),.ant-modal-footer .ant-btn-primary,.ant-modal-footer .ant-btn-dangerous,.layer-actions .ant-btn-dangerous')||/^(下载|添加文件|导出|导入|Download|Add files|Export|Import)$/i.test(b.innerText.trim())){e.preventDefault();e.stopPropagation();toast('离线体验，不读写文件或业务数据')}
},true)
document.addEventListener('drop',e=>{e.preventDefault();e.stopPropagation()},true)
window.applyStudy=s=>{
 window.study={...s,route,solid:prefers.matches||s.solid}
 root.dataset.finish=s.variant
 root.dataset.theme='light'
 root.dataset.solid=String(window.study.solid)
 root.dataset.glisseRefraction=s.bend?'on':'off'
 for(const k of ['blur','radius','depth','light','lift','tint','bend','prism'])root.style.setProperty('--lab-'+k,s[k]+(['blur','radius'].includes(k)?'px':''))
 window.dispatchEvent(new Event('material'))
}
window.applyStudy(window.study)
prefers.onchange=()=>window.applyStudy(parent.currentStudy())
createRoot(document.getElementById('root')).render(<AppProviders><Bridge/></AppProviders>)
