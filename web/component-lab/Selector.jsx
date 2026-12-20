import React, { useRef, useState } from 'react'
import { Glass, SegmentedControl } from 'glisse'

// Keep selection controlled. Pointer movement only previews the destination.
export function Selector({ mode, labels, value, change, name }) {
  const track = useRef(null)
  const [position, setPosition] = useState(null)
  const drag = useRef(null)
  if (mode.startsWith('A')) return <SegmentedControl className="project-glass-segments" aria-label={name}
    items={labels.map((label,i)=>({value:String(i),label}))} value={String(value)} onValueChange={v=>change(Number(v))} />
  function commit(i) {
    track.current.querySelectorAll('button')[i].focus({preventScroll:true})
    if (i !== value) change(i)
  }
  function start(e) {
    if (!e.isPrimary || e.button !== 0) return
    const { left,width } = e.currentTarget.getBoundingClientRect()
    const step = (width-6)/labels.length
    const x = e.clientX-left-3
    const index = Math.max(0,Math.min(labels.length-1,Math.floor(x/step)))
    drag.current = { id:e.pointerId, step, x:e.clientX, index, left:left+3 }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e,finish) {
    const d=drag.current
    if (!d || d.id!==e.pointerId) return
    const raw = d.index===value ? value+(e.clientX-d.x)/d.step : (e.clientX-d.left)/d.step-.5
    const p=Math.max(0, Math.min(labels.length-1, raw))
    if (finish) {
      cancel()
      commit(Math.abs(e.clientX-d.x)<=3 ? d.index : Math.round(p))
    } else if (Math.abs(e.clientX-d.x)>3 || position!==null) setPosition(p)
  }
  function cancel(){ drag.current=null; setPosition(null) }
  return <div ref={track} role="radiogroup" aria-label={name} className={'track '+mode}
    style={{'--n':labels.length, '--pos':position??value}} data-drag={position!==null||undefined}
    onPointerDown={start} onPointerMove={e=>move(e,false)} onPointerUp={e=>move(e,true)}
    onLostPointerCapture={cancel} onPointerCancel={cancel}>
    {mode==='B'? <Glass className="marker" aria-hidden="true" data-glisse-refraction="off"/>:<span className="marker"/>}
    {labels.map((label,i)=><button key={i} role="radio" aria-checked={value===i} tabIndex={value===i?0:-1}
      onClick={e=>{if(!e.detail) commit(i)}} onKeyDown={e=>{
        const n=labels.length
        const next={ArrowLeft:(i+n-1)%n,ArrowRight:(i+1)%n,ArrowUp:(i+n-1)%n,ArrowDown:(i+1)%n,Home:0,End:n-1}[e.key]
        if(next!==undefined){e.preventDefault();commit(next)}
      }}>{label}</button>)}
  </div>
}
