// Phase 5.0 snapshot. Assignments follow source order within each component.
import { webImport } from './web-import.mjs'
const { parseSync, Visitor } = await webImport('rolldown/utils')
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'

const roles = {
  AppShell:'3 6 Menu 6 6 8', AuthField:'6', Calendar:'Date', CatalogSidebar:'6 Disclosure',
  CopyValueButton:'6', ExperimentDrawer:'1 4 3 5', ExperimentForm:'8 2',
  ExperimentsPanel:'1 3 3 1 8 8 6 6', FolderBreadcrumb:'6', InlineTip:'3',
  JoinPage:'1 1 3 3', LanguageToggle:'3', LoginPage:'1 2', MoveDialog:'3 8',
  OverviewPage:'3 Date 3 9 9 Date Disclosure 1', ProjectHeading:'6', ProjectSearchBar:'6 8 Option',
  RecoveryPage:'3 3 3 5', RecycleBinPage:'3 3', RecycleDialog:'2 4',
  ResourcesPanel:'6 6 6 1 3 3 6 3 3 8', SearchPage:'3 Segment',
  SettingsDialog:'3 3 3 Tab 1', SetupPage:'1', SharedStatus:'3 3 1', StatusScreen:'3',
  SubmitButton:'1', TableColumns:'Sort', TeamPage:'Disclosure 3 5 3 6 5 1 5',
  ToastProvider:'8', UploadItemRow:'3 Disclosure 3 8', UploadsSection:'3 3 3 2 3 3',
}
const groups = {
  Field:'input Input Input.TextArea AuthField AutoComplete ProjectSearchBar',
  Choice:'Switch GlassSwitch Checkbox Radio.Group Segmented SegmentedControl Select Tabs Tree',
  Navigation:'Link NavLink ProjectLink Pagination FolderBreadcrumb LanguageToggle',
  Disclosure:'summary', Date:'Calendar ToolbarDate', Sort:'Table SortHeader',
  Menu:'ActionMenu Dropdown', Layer:'Drawer Modal LayerDrawer LayerModal NameDialog MoveDialog SettingsDialog ExperimentDrawer Popconfirm RecycleDialog',
  Feedback:'Alert Spin Progress Tag Tooltip Empty InlineTip Toast StatusScreen SavedMark LoadingSkeleton PageLoading',
  Upload:'UploadDropTarget UploadItemRow UploadsSection', A01:'SubmitButton', A06:'CopyValueButton',
}
const lookup = new Map(Object.entries(groups).flatMap(([role,tags])=>tags.split(' ').map(tag=>[tag,role])))
const rows=[]
for(const file of readdirSync('src',{recursive:true}).filter(f=>f.endsWith('.tsx')&&!f.includes('.test.')).sort()){
  const src=readFileSync('src/'+file,'utf8')
  const name=file.split(/[\\/]/).pop().slice(0,-4)
  const queue=roles[name]?.split(' ')??[]
  const {program,errors}=parseSync(file,src)
  assert.equal(errors.length,0)
  function add(n,tag,role) {
    const line=src.slice(0,n.start).split('\n').length
    const code=src.slice(n.start,n.end).replace(/\s+/g,' ')
    const hint=code.match(/\bt\(['"]([\w.]+)['"]/)?.[1]??code.match(/(?:className|name|key)=["']([^"']+)/)?.[1]??code.slice(0,64)
    const label=tag.includes('.') && tag!=='Input.TextArea' && tag!=='Radio.Group'
      ? tag+' in '+name : hint
    rows.push([file.replaceAll('\\','/'),line,tag,role,label])
  }
  new Visitor({
    JSXElement(n){
      const el=n.openingElement, tag=src.slice(el.name.start,el.name.end)
      const attrs=el.attributes.map(a=>a.name?.name)
      let role=lookup.get(tag)
      const opening=src.slice(el.start,el.end)
      if(tag==='input'&&/type="(radio|checkbox)"/.test(opening))role='Choice'
      if(tag==='input'&&opening.includes('type="file"'))role='Upload'
      if(tag==='button'||tag==='Button'){
        const id=queue.shift()
        assert(id,file)
        role=/^\d$/.test(id)?'A0'+id:id
      }
      if(!role&&attrs.some(a=>/^on(Click|DoubleClick|KeyDown|ContextMenu|PointerDown|Drop|DragStart)$/.test(a)))role='Interaction'
      if(role)add(n,tag,role)
      if(attrs.includes('okText')){
        add(el,tag+'.confirm',name==='RecycleDialog'||opening.includes('startNewConfirm')?'A04':name==='TeamPage'?'A01/A04':'A01')
        add(el,tag+'.cancel','A02')
      }
      if(['LayerDrawer','LayerModal'].includes(tag)||attrs.includes('closable'))add(el,tag+'.close','A07')
      if(attrs.includes('allowClear'))add(el,tag+'.clear','A06')
      if(tag==='Pagination'||(tag==='Table'&&!opening.includes('pagination={false}')))add(el,tag+'.arrows','A09')
      if(attrs.includes('rowSelection'))add(el,tag+'.selection','Choice')
      if(attrs.includes('onRow'))add(el,tag+'.row','Interaction')
    },
    ObjectExpression(n){
      const keys=n.properties.map(p=>p.key?.name)
      if(keys.includes('key')&&keys.includes('label'))add(n,'item',keys.includes('danger')?'A05':keys.includes('children')?'Tab':'Option')
    }
  }).visit(program)
  assert.equal(queue.length,0,file)
}
console.log(rows.length,rows.filter(r=>/^[Bb]utton$/.test(r[2])).length)
writeFileSync('../prototype/component-lab/baseline.json','[\n'+rows.map(r=>'  '+JSON.stringify(r)).join(',\n')+'\n]\n')
