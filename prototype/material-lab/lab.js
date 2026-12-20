const scenes=[
 ['顶部工具栏','滚到页首再下滑，观察顶栏的透色、边缘和阴影。'],
 ['导航与概览','收起侧栏再展开。点 18 日，比较蓝色登记圆点。'],
 ['导航选中态','连续点不同项目，观察选中块落在文字下方的光影。'],
 ['分段选择器','切换试验登记与项目文件。C 还可按住滑块横向拖动。'],
 ['按钮按压','按住新建登记，再松开。对比高光、阴影和回弹。'],
 ['搜索与聚焦','输入“低温”，观察边框、焦点和清除按钮。'],
 ['项目菜单','比较菜单与背景的边界。按 Esc 关闭，点右上角省略号重开。'],
 ['记录抽屉','切换详情、附件和记录历史。注意抽屉下方透出的状态色。'],
 ['确认弹窗','比较遮罩和面板。按 Esc 退出，不会执行移除。'],
 ['开关与复选框','切换通知开关，再到文件页勾选条目。权限和数据均为模拟。'],
 ['文件操作栏','勾选文件后滚动列表，观察底部操作栏。'],
 ['浮动提示','移入提示可暂停消失，点重现可再看一次。'],
 ['实体表格','横滚查看列边界，纵滚观察表头与分页区。'],
 ['登录面板','观察光线与边缘，试试表单焦点。请只输入虚构内容。'],
 ['完整工作区','依次试选项目、查找登记、打开详情和浏览文件。']
]
const $=id=>document.getElementById(id),frame=$('view'),params=new URLSearchParams(location.search)
const num=n=>'M'+String(n).padStart(2,'0')
const defs={A:[50,10,0,0,82,40,21,0],B:[64,14,0,0,67,48,19,0],C:[38,6,172,34,86,64,21,24]}
const fields=[['tint','不透明度',18,94,'%'],['blur','磨砂',1,24,'px'],['bend','折射',0,300,'%'],['depth','边厚',5,75,'%'],['light','高光',0,100,'%'],['lift','投影',0,100,'%'],['radius','圆角',10,30,'px'],['prism','色散',0,150,'%']]
let scene=scenes[+params.get('scene')-1]?+params.get('scene'):15,variant=['A','B','C'].includes(params.get('variant'))?params.get('variant'):'C',solid=false
let values={},choices={},popup,timer,generation=0
const state=()=>values[scene+'-'+variant]??={toolbar:variant==='C'&&(params.has('toolbar')?params.get('toolbar')==='on':scene===1),...Object.fromEntries(fields.map(([k],i)=>[k,defs[variant][i]]))}
window.currentStudy=()=>({scene,variant,solid,...state()})
function flash(s,ms=2400){clearTimeout(timer);$('stamp').textContent=s;$('stamp').hidden=false;timer=setTimeout(()=>$('stamp').hidden=true,ms)}
function panel(id){
 for(let k of ['catalog','tools','notes']){const open=k===id&&popup!==k;$(k).hidden=!open;document.querySelector('[aria-controls='+k+']').setAttribute('aria-expanded',String(open))}
 popup=id&&!$(id).hidden?id:null
 if(popup==='notes')votes()
 if(popup==='tools')controls()
}
function update(){
 try{history.replaceState(null,'','?scene='+scene+'&variant='+variant+(variant==='C'?'&toolbar='+(state().toolbar?'on':'off'):''))}catch{}
 $('number').textContent='材质实验室  /  '+num(scene)
 $('title').textContent=scenes[scene-1][0]
 $('pick').classList.toggle('active',JSON.stringify(choices[scene])===JSON.stringify(currentStudy()))
 document.querySelector('[data-v=C] span').textContent=variant==='C'&&scene!==14?(state().toolbar&&state().bend?'含顶栏':'局部'):'液态'
 $('count').textContent=Object.keys(choices).length
 for(let btn of document.querySelectorAll('[data-v]'))btn.setAttribute('aria-pressed',String(variant===btn.dataset.v))
 $('paths').innerHTML=scenes.map(([s],i)=>'<button data-n="'+(i+1)+'" aria-current="'+(i+1===scene)+'"><small>'+num(i+1)+'</small>'+s+'<em>'+(choices[i+1]?.variant||'')+'</em></button>').join('')
 frame.contentWindow.applyStudy?.(currentStudy())
 if(popup==='tools')controls()
}
function focusScene(n,restore){
 panel()
 scene=n
 if(restore&&choices[n]){
  const {variant:v,solid:s,scene:_,...t}=choices[n]
  variant=v;solid=s;values[n+'-'+variant]=t
 }
 load()
}
function load(){
 let g=++generation
 update()
 frame.onload=async()=>{
  const w=frame.contentWindow,d=frame.contentDocument
  w.addEventListener('keydown',keys)
  w.addEventListener('pointerdown',()=>{if(popup!=='tools')panel()})
  const wait=ms=>new Promise(r=>setTimeout(r,ms))
  async function find(sel){
   for(let t=0;t<100&&g===generation;t++){let el=d.querySelector(sel);if(el)return el;await wait(40)}
   throw Error(sel)
  }
  try{
   await find(scene===14?'.auth-content':scene===11?'.file-row-actions':scene===2?'.calendar-day':'.record-name')
   if(g!==generation)return
   w.applyStudy(currentStudy())
   const narrow=w.innerWidth<1024
   if([3,10].includes(scene)&&narrow){(await find('.topbar button.icon')).click();await wait(350)}
   if(scene===1)w.scrollTo(0,104)
   if(scene===6)(await find('.project-search input')).focus()
   if(scene===7||scene===9){(await find('.project-actions')).click();await find('.ant-dropdown-menu-item');if(scene===9)d.querySelectorAll('.ant-dropdown-menu-item')[1].click()}
   if(scene===8)(await find('.record-name')).click()
   if(scene===10)(await find('.account-gear')).click()
   if(scene===11)(await find('.ant-table-row input[type=checkbox]')).click()
   if(scene===12)w.notice()
   if(g!==generation)return
   frame.dataset.ready=scene
   if(scene!==15&&scene!==11)flash(scenes[scene-1][1],3100)
   else $('stamp').hidden=true
  }catch(e){if(g===generation){console.warn('Scene',e);flash('请点重现，或直接在工作区操作。')}}
 }
 delete frame.dataset.ready
 frame.srcdoc='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="connect-src \'none\';form-action \'none\';object-src \'none\'"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="preview/workspace.css"><link rel="stylesheet" href="material.css"></head><body><div id="root"></div><script>window.study=parent.currentStudy()</script><script src="preview/workspace.js"></script></body></html>'
}
function change(v){variant=v;update()}
function cycle(step){change('ABC'[('ABC'.indexOf(variant)+step+3)%3])}
function keys(e){
 if(e.key==='Escape'&&popup){const b=document.querySelector('[aria-controls='+popup+']');panel();b.focus();return}
 if(e.altKey||e.metaKey||e.ctrlKey||e.defaultPrevented||e.target.closest?.('input,textarea,select,[contenteditable=true],[role=slider],[role=tablist],[role=menu],[role=radio],.calendar,.ant-select,.lg-segmented-control'))return
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();cycle(e.key==='ArrowRight'?1:-1)}
}
function controls(){
 $('tools').classList.toggle('left',[7,8,9,12].includes(scene))
 $('hint').textContent=variant==='A'?'A 保留当前版本的材质。切到 B 或 C 可调节。':scenes[scene-1][1]+' 参数作用于当前场景中的同类表面。'
 $('solid').checked=solid
 $('barOpt').hidden=variant!=='C'||scene===14
 $('barLens').checked=state().toolbar
 $('barLens').disabled=solid
 $('sliders').innerHTML=fields.filter(([k])=>variant!=='A'&&((variant==='C'&&scene!==14)||!['bend','depth','prism'].includes(k))).map(([k,t,min,max,u])=>'<label>'+t+'<input aria-label="'+t+'" type="range" min="'+min+'" max="'+max+'" value="'+state()[k]+'" data-k="'+k+'" data-unit="'+u+'"><output>'+state()[k]+u+'</output></label>').join('')
 $('reset').disabled=variant==='A'&&!solid
 requestAnimationFrame(showLens)
}
function showLens(){
 const d=frame.contentDocument,el=d?.querySelector('.selection-bar .study-lens,.topbar .study-lens')
 const filter=el&&frame.contentWindow.getComputedStyle(el).backdropFilter
 $('lens').textContent=solid||frame.contentWindow.study?.solid?'实色回退 · 已关闭光学层':variant==='C'?(el?((el.closest('.selection-bar')?'操作栏':'顶栏')+(filter.includes('url(')?'已启用 Glisse 折射':'保留磨砂与边缘光')+'。折射、边厚和色散用于光学层。'):'当前面板采用致密 CSS 材质。'):'CSS 材质 · 保持表格和表单实底'
}
$('sliders').oninput=e=>{
 const {k,unit}=e.target.dataset;state()[k]=+e.target.value;e.target.nextElementSibling.value=e.target.value+unit
 $('pick').classList.toggle('active',JSON.stringify(choices[scene])===JSON.stringify(currentStudy()))
 if(k==='bend')document.querySelector('[data-v=C] span').textContent=state().toolbar&&state().bend?'含顶栏':'局部'
 frame.contentWindow.applyStudy(currentStudy());requestAnimationFrame(showLens)
}
function pick(){choices[scene]=currentStudy();update();flash(num(scene)+' 已记录方案 '+variant+'，可从清单导出。',1500)}
function votes(){$('votes').innerHTML=Object.keys(choices).map(n=>'<button data-n="'+n+'"><small>'+num(n)+'</small>'+scenes[n-1][0]+'<em>'+choices[n].variant+' · 回看</em></button>').join('')||'<p>还没有记录。试好后，点击底部书签按钮。</p>'}
function report(){return ['STLA-TDM · Material Lab · 5e34e8c',...Object.values(choices).map(({scene:n,variant:v,solid:s,...rest})=>num(n)+' '+scenes[n-1][0]+'  '+v+(s?' · 实底':'')+(v==='A'?'':'  '+JSON.stringify(rest))),$('memo').value].join('\n')}
$('download').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([report()],{type:'text/plain;charset=utf-8'}));a.download='TDM-materials.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(report());flash('已复制清单')}catch{flash('浏览器不允许复制，请使用导出清单。')}}
$('reset').onclick=()=>{delete values[scene+'-'+variant];solid=false;update()}
$('solid').onchange=e=>{solid=e.target.checked;update()}
$('barLens').onchange=e=>{state().toolbar=e.target.checked;update()}
$('save').onclick=$('pick').onclick=pick
$('prev').onclick=()=>cycle(-1);$('next').onclick=()=>cycle(1)
$('play').onclick=()=>{panel();load()}
for(const b of document.querySelectorAll('[data-v]'))b.onclick=()=>change(b.dataset.v)
for(const b of document.querySelectorAll('[aria-controls]'))b.onclick=()=>panel(b.getAttribute('aria-controls'))
for(const b of document.querySelectorAll('.close'))b.onclick=()=>panel()
for(let k of ['paths','votes'])$(k).onclick=e=>{let n=e.target.closest('button')?.dataset.n;if(n)focusScene(+n,k==='votes')}
window.addEventListener('keydown',keys)
load()
