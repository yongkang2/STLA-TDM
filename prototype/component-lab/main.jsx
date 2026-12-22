import React,{useEffect,useState,useRef,createContext,useContext} from 'react'
import {createRoot} from 'react-dom/client'
import {Slider,Stepper,Button,Checkbox,Switch,RadioGroup,Input,SearchField,Select,Combobox,Menu,ContextMenu,Dialog,Modal,Spinner,Progress} from 'glisse'
import {Selector} from './Selector.jsx'
import inventory from './baseline.json'
import '../../web/src/app/glass.css'
import './lab.css'

const desktop=__DESKTOP_LAB__
const amplitudes={A:1,A1:.15,A2:.25,A3:.40}
const Lab=createContext(null)
function DesktopSamples(){
 const {mode,t,notify}=useContext(Lab)
 return <Card n={5} wide>
  <p>{t('按住保存或编辑，拖动滑块后松开。四组独立可试，百分比表示额外放大幅度相对原版的比例。','Hold Save or Edit, then drag and release the selector. Percentages compare added growth with the original.')}</p>
  <div className="desktop-samples project-toolbar">
   {Object.entries(amplitudes).map(([key,ratio],i)=>
    <div key={key} className="sample" data-amplitude={ratio} data-active={mode===key}>
     <div className="sample-title"><b>{key}　{[t('原生','Original'),t('轻柔','Subtle'),t('均衡 · 推荐','Balanced · Pick'),t('鲜明','Expressive')][i]}</b><span>{ratio*100}%</span></div>
     <div className="row">
      <Button variant="filled" onClick={()=>notify(key+' · '+t('已保存','Saved'))}>{t('保存','Save')}</Button>
      <Button onClick={()=>notify(key+' · '+t('已取消','Cancelled'))}>{t('取消','Cancel')}</Button>
      <Button icon={<Icon name="edit"/>} aria-label={key+' '+t('编辑','Edit')} onClick={()=>notify(key+' · '+t('编辑','Edit'))}/>
      <Switch defaultChecked aria-label={key+' '+t('通知','Notifications')}/>
     </div>
     <Choices version={key}/>
    </div>)}
  </div>
 </Card>
}
const exhibits=[
 ['九类按钮','Button roles'],['尺寸与图标','Sizes & icons'],['成组操作','Action groups'],['快捷操作','Icon controls'],
 ['左右切换','Project switch'],['选择与开关','Choices'],['文本与搜索','Text & search'],['下拉选择','Pickers'],
 ['操作菜单','Menus'],['视图导航','Navigation'],['确认与编辑','Dialogs'],['加载与反馈','Feedback'],
 ['日历与分页','Dates & pages'],['项目工作区','Workspace'],['版本对照','Comparison'],['控件清单','Inventory']]
const paths={plus:'M5 12h14M12 5v14',close:'M6 6l12 12M18 6L6 18',left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',
 download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',edit:'M4 16L16 4l4 4L8 20H4zM14 6l4 4',more:'M5 12h.5M12 12h.5M19 12h.5',
 eye:'M2 12Q12 -2 22 12Q12 26 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',refresh:'M20 10a8 8 0 1 0 0 5M20 4v6h-6'}
function Icon({name}){return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name==='more'?3:1.8} strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>}
function Action({kind=3,size='md',icon,children,run,disabled,busy,only=false}){
 const {mode,notify}=useContext(Lab)
 const props={className:'action k'+kind+' '+size,disabled:disabled||busy,'aria-label':only?children:undefined,
   title:only?children:undefined,'aria-busy':busy||undefined,onClick:run??(()=>notify(children))}
 const image=icon?<Icon name={icon}/>:null
 if(mode==='C'||kind===8)return <button {...props}>{busy?<Spinner size="sm"/>:image}{!only&&children}</button>
 return <Button {...props} size={size} variant={kind===1||kind===4?'filled':'glass'} destructive={kind===4||kind===5}
   icon={image} loading={busy}>{only?undefined:children}</Button>
}
function Card({n,children,wide=false}){
 const {t}=useContext(Lab)
 return <section className={wide?'wide':''} id={'s'+n}><h2><small>{String(n).padStart(2,'0')}</small>{t(...exhibits[n-1])}</h2>{children}</section>
}
function Choices({version}){
 const {mode,t}=useContext(Lab)
 const [i,set]=useState(0)
 return <Selector mode={version??mode} labels={[t('试验登记','Test records'),t('项目文件','Project files')]} value={i} change={set} name={t('项目视图','Project view')}/>
}
function Simulate(){
 const {t,notify}=useContext(Lab)
 const [progress,set]=useState(0)
 useEffect(()=>{
   if(progress<=0||progress===100)return
   const timer=setTimeout(()=>set(progress+5),100)
   return ()=>clearTimeout(timer)
 },[progress])
 return <><div className="row"><Action kind={1} busy={progress>0&&progress<100} run={()=>set(5)}>{t('上传文件','Upload')}</Action>
 <span role="status">{progress===100?t('上传成功','Uploaded'):progress<0?t('连接中断','Connection lost'):progress+'%'}</span></div>
 <Progress aria-label={t('进度','Progress')} value={Math.max(0,progress)} max={100}/>
 <div className="row">{progress<0?<Action kind={8} run={()=>{set(5);notify(t('正在重试','Retrying'))}}>{t('重试','Retry')}</Action>:<Action kind={8} run={()=>set(-1)}>{t('模拟中断','Simulate interruption')}</Action>}</div></>
}
function Workspace(){
 const {t,mode,notify}=useContext(Lab)
 const [tab,set]=useState(0),[q,search]=useState(''),[chosen,choose]=useState([])
 const rows=tab?['WLTP-04.csv','RDE-02.pdf','OBD-12.zip']:[t('低温启动试验','Cold start'),t('道路排放测试','Road emissions'),t('排放诊断验证','Emission diagnostics')]
 return <div className="workspace"><div className="row"><b>STLA · P54</b><Selector mode={mode} labels={[t('试验登记','Test records'),t('项目文件','Project files')]} value={tab} change={v=>{search('');set(v)}} name={t('工作区视图','Workspace view')}/>
 <SearchField aria-label={t('项目搜索','Project search')} placeholder={t('搜索项目','Search project')} value={q} onValueChange={search}/>
 <Action kind={1} icon="plus" run={()=>notify(tab?t('模拟添加文件','Add file demo'):t('模拟新建记录','New record demo'))}>{tab?t('添加文件','Add file'):t('新建记录','New record')}</Action></div>
 {rows.filter(r=>r.toLowerCase().includes(q.toLowerCase())).map(r=><div className="entry" key={r}>
 {tab===1&&<Checkbox aria-label={r} checked={chosen.includes(r)} onCheckedChange={v=>choose(v?[...chosen,r]:chosen.filter(a=>a!==r))}/>}
 <strong>{r}</strong><span>2026-12-18</span><Action only kind={6} icon={tab?'download':'edit'}>{tab?t('下载','Download'):t('编辑','Edit')}</Action></div>)}
 {!rows.some(r=>r.toLowerCase().includes(q.toLowerCase()))&&<p>{t('未找到结果','No matches')}</p>}
 {tab===1&&!!chosen.length&&<div className="row">{chosen.length} {t('项已选','selected')}<Action icon="download">{t('下载','Download')}</Action><Action kind={8} run={()=>choose([])}>{t('清除选择','Clear selection')}</Action></div>}</div>
}
function Dates(){
 const {t}=useContext(Lab)
 const [month,set]=useState(11),[page,go]=useState(1),[tag,toggle]=useState(true)
 const date=new Date(2026,month,1)
 return <><div className="row"><Action kind={9} icon="left" only run={()=>set(month-1)}>{t('上个月','Previous month')}</Action>
 <b>{date.getFullYear()} / {String(date.getMonth()+1).padStart(2,'0')}</b>
 <Action kind={9} icon="right" only run={()=>set(month+1)}>{t('下个月','Next month')}</Action>
 <Action run={()=>set(11)}>{t('本月','This month')}</Action></div>
 <div className="row"><Action kind={9} size="sm" icon="left" only disabled={page===1} run={()=>go(page-1)}>{t('上一页','Previous page')}</Action>{page} / 5
 <Action kind={9} size="sm" icon="right" only disabled={page===5} run={()=>go(page+1)}>{t('下一页','Next page')}</Action>
 <button className="tag" onClick={()=>toggle(!tag)}>WLTP {tag?'×':'+'}</button></div></>
}
function Inventory(){
 const {t}=useContext(Lab)
 const [q,set]=useState('')
 const rows=inventory.filter(r=>r.join(' ').toLowerCase().includes(q.toLowerCase()))
 return <Card n={16} wide><div className="row"><SearchField placeholder={t('查找文件、类型或编号','File, type or ID')} aria-label={t('筛选清单','Filter inventory')} value={q} onValueChange={set}/>{rows.length} / {inventory.length}</div>
 <p>{t('源码位置含共享容器、菜单配置和控件自动生成的操作。共 99 处直接按钮声明，数量不等于界面上的按钮个数。','Source sites include wrappers and generated actions. The 99 direct button declarations can render multiple instances.')}</p>
 <div className="scroll"><table><thead><tr>{[t('位置','Source'),t('当前实现','Current'),t('归类','Target'),t('代码线索','Source hint')].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{rows.map(([f,l,tag,role,h],i)=><tr key={i}><td>{f}:{l}</td><td>{tag}</td><td>{role}</td><td>{h}</td></tr>)}</tbody></table></div></Card>
}
function Exhibits(){
 const {mode,t,notify}=useContext(Lab)
 const [modal,open]=useState(''),[visible,show]=useState(false),[name,setName]=useState('P54'),[draft,edit]=useState('')
 const [tab,select]=useState(0),[disabled,disable]=useState(false)
 const [count,step]=useState(4),[ratio,slide]=useState(60)
 const save=t('保存','Save'),cancel=t('取消','Cancel'),del=t('删除','Delete'),close=t('关闭','Close'),title=t('项目名称','Project name')
 const items=[t('试验工程师','Engineer'),t('管理员','Administrator')].map((label,i)=>({label,value:String(i)}))
 const options=['P54','P21','WLTP','RDE'].map(value=>({value,label:value}))
 const menus=[{label:t('下载','Download'),onSelect:()=>notify(t('模拟下载','Download demo'))},{label:t('重命名','Rename'),onSelect:()=>openEdit()},'separator',{label:del,destructive:true,onSelect:()=>open('delete')}]
 function openEdit(){edit(name);open('edit')}
 const actions=[save,cancel,t('导出','Export'),t('确认删除','Delete'),t('移除','Remove'),t('编辑','Edit'),close,t('查看详情','Details'),t('下一页','Next page')]
 const names=[t('主操作','Primary'),t('次操作','Secondary'),t('常规','Utility'),t('危险确认','Destructive'),t('危险入口','Danger'),t('图标','Icon'),close,t('文字','Inline'),t('方向','Direction')]
 return <>
 {desktop?<DesktopSamples/>:<Card n={5} wide><p>{t('拖动滑块，再松开。也可以点按、快速折返或使用方向键。A 为当前项目使用的 Glisse 控件。','Drag and release, reverse quickly, click or use arrow keys. A uses the current Glisse selector.')}</p>
 <div className="triples project-toolbar">{['A','B','C'].map((v,i)=><div className="sample" data-active={v===mode} key={v}>
 <b>{v}　{[t('原生液态','Original'),t('克制液态','Tuned glass'),t('稳定磨砂','Quiet frost')][i]}</b>
 <Choices version={v}/><small>{[t('保留原生抬起和回弹','Native lift and spring'),t('高光跟随，单次吸附','Light rim, one settle'),t('轻量滑动，无镜片','Simple slide, no lens')][i]}</small></div>)}</div></Card>}
 <Card n={1} wide><div className="row"><label><Switch checked={disabled} onCheckedChange={disable} aria-label={t('禁用按钮','Disable buttons')}/>{t('查看禁用状态','Show disabled state')}</label></div>
 <div className="roles">{actions.map((a,i)=><div key={i}><span><small>A0{i+1}</small> {names[i]}</span><Action disabled={disabled} kind={i+1} icon={({5:'edit',6:'close',8:'right'})[i]} only={[5,6,8].includes(i)} run={i===3||i===4?()=>open('delete'):undefined}>{a}</Action></div>)}</div></Card>
 <Card n={2}><div className="row">{['sm','md','lg'].map((s,i)=><Action kind={1} key={s} size={s} icon="plus">{t('新建','Add')+' · '+'SML'[i]}</Action>)}</div>
 <div className="row"><Action disabled>{t('不可用','Disabled')}</Action><Action kind={1} busy>{save}</Action><Spinner aria-label={t('加载中','Loading')}/></div></Card>
 <Card n={3}><div className="row"><Action kind={2}>{cancel}</Action><Action kind={1} run={openEdit}>{t('编辑项目','Edit project')}</Action></div><div className="row"><Action kind={2}>{cancel}</Action><Action kind={4} run={()=>open('delete')}>{t('永久删除','Delete forever')}</Action></div></Card>
 <Card n={4}><div className="row">{['edit','download','refresh','more','close','left','right'].map((icon,i)=><Action key={icon} kind={i<4?6:i===4?7:9} icon={icon} only>{[t('编辑','Edit'),t('下载','Download'),t('刷新','Refresh'),t('更多','More'),close,t('上一项','Previous'),t('下一项','Next')][i]}</Action>)}</div></Card>
 <Card n={6}><div className="row"><label><Switch defaultChecked aria-label={t('通知','Notify')}/>{t('通知','Notify')}</label><label><Checkbox defaultChecked/>{t('保留选择','Remember')}</label></div>
 <RadioGroup items={items} defaultValue="0" aria-label={t('身份','Role')} orientation="horizontal"/></Card>
 <Card n={7}><div className="fields"><Input aria-label={title} placeholder={title} clearable/>
 <Input aria-label={t('演示密码','Sample password')} type={visible?'text':'password'} readOnly value="P54-demo" trailing={<Action only size="sm" kind={6} icon="eye" run={()=>show(!visible)}>{t('切换显示','Show or hide')}</Action>}/>
 <SearchField aria-label={t('搜索记录','Find records')} placeholder={t('搜索记录','Find records')}/></div></Card>
 <Card n={8}><div className="fields"><Select items={options} aria-label={title}/><Combobox items={options} placeholder={t('输入 P 查找项目','Type P to find projects')} aria-label={t('选择项目','Pick project')} empty={t('未找到','No match')}/>
 <Input aria-label={t('禁用字段','Disabled field')} disabled value={t('权限不足','Access restricted')}/></div></Card>
 <Card n={9}><div className="row"><Menu items={menus} aria-label={t('文件操作','File menu')}/><ContextMenu items={menus} aria-label={t('右键菜单','Context menu')}><div className="target">WLTP.csv · {t('右键操作','Right-click')}</div></ContextMenu></div></Card>
 <Card n={10}><Selector mode={mode} value={tab} change={select} name={t('筛选','Filter')} labels={[t('全部','All'),t('记录','Records'),t('文件','Files')]}/><p>{[18,12,6][tab]} {t('条匹配结果','results')}</p></Card>
 <Card n={11}><b>{title} · {name}</b><div className="row"><Action run={openEdit}>{t('修改名称','Rename')}</Action><Action kind={5} run={()=>open('delete')}>{del}</Action></div></Card>
 <Card n={12}><Simulate/></Card>
 <Card n={13} wide><div className="pair"><div><Dates/></div><div><b>{t('数字调整','Numeric controls')}</b><div className="row"><Stepper aria-label={t('数量','Count')} min={0} max={20} value={count} onValueChange={step}/><output>{count}</output><output>{ratio}%</output><Slider aria-label={t('比例','Ratio')} min={0} max={100} value={ratio} onValueChange={slide}/></div></div></div></Card>
 <Card n={14} wide><Workspace/></Card>
 <Card n={15} wide><div className="pair"><div><b>{t('现有样式 · 4.x','Current · 4.x')}</b><div className="row project-toolbar" data-amplitude="1"><button className="glass-button" onClick={()=>notify(cancel)}>{cancel}</button><button className="glass-button glass-button-primary" onClick={()=>notify(save)}>{save}</button><Choices version="A"/></div></div>
 <div><b>{t('候选方案','Candidate')} · {mode}</b><div className="row"><Action kind={2}>{cancel}</Action><Action kind={1}>{save}</Action><Choices/></div></div></div></Card>
 <Inventory/>
 <Dialog title={t('删除此项目？','Delete project?')} open={modal==='delete'} onOpenChange={v=>{if(!v)open('')}} description={t('演示操作，不会删除任何数据。','Demo only. No data will be deleted.')}
 actions={<><Action kind={2} run={()=>open('')}>{cancel}</Action><Action kind={4} run={()=>{open('');notify(t('已模拟删除','Simulated deletion'))}}>{del}</Action></>}/>
 <Modal title={t('修改名称','Rename')} closeButton open={modal==='edit'} onOpenChange={v=>{if(!v)open('')}} footer={<div className="row"><Action kind={2} run={()=>open('')}>{cancel}</Action><Action kind={1} disabled={!draft.trim()} run={()=>{setName(draft.trim());open('');notify(t('已保存','Saved'))}}>{save}</Action></div>}>
 <Modal.Body><label>{title}<Input value={draft} maxLength={32} aria-invalid={!draft.trim()} onValueChange={edit}/></label>{!draft.trim()&&<p role="alert" className="error">{t('项目名称不能为空','Enter a project name')}</p>}</Modal.Body></Modal>
 </>
}

export function LabApp(){
 const [mode,set]=useState(desktop?'A2':'B'),[en,lang]=useState(false),[toast,say]=useState(''),[active,pick]=useState(5)
 const timer=useRef()
 const t=(zh,eng)=>en?eng:zh
 function notify(message){say(message);clearTimeout(timer.current);timer.current=setTimeout(()=>say(''),1400)}
 useEffect(()=>{document.documentElement.lang=en?'en':'zh-CN'},[en])
 useEffect(()=>{
   if(!desktop)return
   document.documentElement.classList.add('desktop')
   document.body.dataset.amplitude=amplitudes[mode]
 },[mode])
 useEffect(()=>{
  const onScroll=()=>{const cards=[...document.querySelectorAll('section')]
    const current=cards.find(el=>el.getBoundingClientRect().bottom>146)
    if(current)pick(+current.id.slice(1))}
  window.addEventListener('scroll',onScroll)
  return ()=>window.removeEventListener('scroll',onScroll)
 },[])
 return <Lab.Provider value={{t,mode,notify}}>
 <header><div className="bar"><b>STLA<span>·</span>TDM</b><span>{desktop?'Glisse　/　A+':'Component Lab　/　05.1'}</span>
 <div className="modes">{(desktop?Object.keys(amplitudes):['A','B','C']).map((m,i)=><button aria-pressed={mode===m} key={m} onClick={()=>set(m)}>{m} {!desktop&&[t('原生','Original'),t('精调','Tuned'),t('轻量','Quiet')][i]}</button>)}</div>
 <button className="locale" onClick={()=>lang(!en)}>{en?'中文':'EN'}</button></div></header>
 <div className="layout"><aside><strong>{t('体验目录','Contents')}</strong>
 {[5,1,2,3,4,6,7,8,9,10,11,12,13,14,15,16].map(n=><a key={n} aria-current={active===n?'location':undefined} href={'#s'+n}><small>{String(n).padStart(2,'0')}</small>{t(...exhibits[n-1])}</a>)}</aside>
 <main><h1>{desktop?t('桌面动效对比','Desktop motion'):t('组件体验室','Component lab')}</h1><p>{desktop?t('推荐 A2。顶部选择会同步应用到下方各展区。所有操作仅在本页模拟。','Try A2 first. The top bar controls the exhibits below. All actions are simulated.'):t('建议先试 B。顶部切换按钮和选择器方案，其他控件共用同一基准。所有操作仅在此页模拟。','Start with B. Switch button and selector treatments above. Other controls share one baseline. All actions are simulated.')}</p>
 <select className="jump" aria-label={t('跳到展区','Go to')} value={active} onChange={e=>document.getElementById('s'+e.target.value).scrollIntoView()}>{exhibits.map((s,i)=><option key={i} value={i+1}>{i+1} · {t(...s)}</option>)}</select>
 <div className="grid" data-amplitude={desktop?amplitudes[mode]:undefined} data-mode={desktop?'A':mode}><Exhibits/></div></main></div>
 <div role="status" className="toast">{toast}</div></Lab.Provider>
}
createRoot(document.getElementById('root')).render(<LabApp/>)
