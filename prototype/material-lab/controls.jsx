import {useSyncExternalStore} from 'react'
import {Glass, SegmentedControl, Switch} from 'glisse'
const subscribe=fn=>{window.addEventListener('material',fn);return ()=>window.removeEventListener('material',fn)}
function useMaterial(){return useSyncExternalStore(subscribe,()=>window.study)}
export function Lens({toolbar}){
 const s=useMaterial()
 if(s.variant!=='C'||s.solid)return null
 const bend=s.bend&&(!toolbar||s.toolbar)
 return <Glass key={bend?'on':'off'} data-glisse-refraction={bend?'on':'off'} aria-hidden="true" className="study-lens" style={{
   borderRadius:'inherit','--lg-glass':'rgb(244 250 255 / var(--density))','--lg-blur':s.blur+'px',
   '--lg-glass-bend':s.bend/100,'--lg-glass-depth':s.depth/100,'--lg-glass-dispersion':s.prism/100,
   '--lg-rim-shine':s.light/100,'--lg-saturate':1.55
 }}/>
}
export function Segments({original:Original,...p}){
 const s=useMaterial()
 return s.variant==='C'&&!s.solid?<SegmentedControl className="study-segments" aria-label={p['aria-label']} items={p.options} value={p.value} onValueChange={p.onChange}/>:<Original {...p}/>
}
export function Toggle({original:Original,...p}){
 const s=useMaterial()
 return s.variant==='C'&&!s.solid?<Switch aria-labelledby={p['aria-labelledby']} checked={p.checked} onCheckedChange={p.onChange}/>:<Original {...p}/>
}
