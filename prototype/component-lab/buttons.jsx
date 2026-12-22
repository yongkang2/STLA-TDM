import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Button } from 'glisse'
import '../../web/src/app/glass.css'
import './buttons.css'

const samples = [
  ['P1', '明暗变化', 'Color only', '按下时底色加深，尺寸不变。', 'Darker fill, no resizing.'],
  ['P2', '玻璃按压', 'Glass press', '高光减弱，阴影向内收，尺寸不变。', 'Softer highlights and an inset shadow, no resizing.'],
  ['P3', '微下沉', 'Soft compression', '阴影减弱，轻微缩小至 98.5%。', 'A lighter shadow and a slight shrink to 98.5%.'],
]
const icons = [
  ['M4 16L16 4l4 4L8 20H4zM14 6l4 4', '编辑', 'Edit'],
  ['M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4', '下载', 'Download'],
  ['M20 10a8 8 0 1 0 0 5M20 4v6h-6', '刷新', 'Refresh'],
  ['M6 6l12 12M18 6L6 18', '关闭', 'Close'],
  ['M15 5l-7 7 7 7', '上一项', 'Previous'],
  ['M9 5l7 7-7 7', '下一项', 'Next'],
]

function Sample({ sample, en, report }) {
  const [id, zh, english, note, translation] = sample
  const t = (a, b) => en ? b : a
  const action = (label, props = {}) => (
    <Button {...props} onClick={() => report(id, label)}>{t(...label)}</Button>
  )
  return (
    <section data-preset={id} aria-labelledby={id}>
      <div className="heading">
        <span>{id}</span>
        <h2 id={id}>{t(zh, english)}</h2>
        {id === 'P2' && <small>{t('推荐', 'Suggested')}</small>}
      </div>
      <p>{t(note, translation)}</p>
      <div className="demo">
        <h3>{t('确认操作', 'Confirmation')}</h3>
        <div className="actions">
          {action(['取消', 'Cancel'])}
          {action(['确定', 'Confirm'], { variant: 'filled' })}
        </div>
      </div>
      <div className="group">
        <h3>{t('常用操作', 'Common actions')}</h3>
        <div className="actions">
          {action(['保存', 'Save'], { variant: 'filled', size: 'md' })}
          {action(['导出', 'Export'], { size: 'md' })}
          {action(['删除', 'Delete'], { size: 'md', variant: 'filled', destructive: true })}
        </div>
      </div>
      <div className="group">
        <h3>{t('工具与方向键', 'Tools and navigation')}</h3>
        <div className="actions tools">
          {icons.map(([path, a, b]) => (
            <Button key={b} size="md" aria-label={t(a,b)} title={t(a,b)}
              onClick={() => report(id, [a,b])}
              icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
                aria-hidden="true"><path d={path}/></svg>}/>
          ))}
        </div>
      </div>
    </section>
  )
}

export function Buttons() {
  const [en, setEn] = useState(false)
  const [hold, setHold] = useState(false)
  const [last, setLast] = useState(null)
  const t = (a,b) => en ? b : a
  const report = (id, label) => setLast(prev => ({ id, label, count: (prev?.count ?? 0) + 1 }))
  return (
    <>
      <header>
        <div className="wrap bar">
          <strong>STLA·TDM</strong>
          <span>Glisse　/　{t('固定按钮', 'Action buttons')}</span>
          <button onClick={() => {
            document.documentElement.lang = en ? 'zh-CN' : 'en'
            setEn(!en)
          }}>{en ? '中文' : 'EN'}</button>
        </div>
      </header>
      <main className="wrap">
        <div className="intro">
          <div>
            <h1>{t('按压手感对比', 'Compare press feedback')}</h1>
            <p>{t('依次按住「确定」再松开，感受三种反馈。也可以用 Tab 和空格键试按。',
              'Press and release Confirm in each panel, or use Tab and Space.')}</p>
          </div>
          <button className="compare" aria-pressed={hold} onClick={() => setHold(!hold)}>
            {hold ? t('恢复正常试按', 'Resume testing') : t('同时查看按下状态', 'Compare pressed states')}
          </button>
        </div>
        <div className="cards" inert={hold} data-hold={hold || undefined}>
          {samples.map(sample => <Sample key={sample[0]} sample={sample} en={en} report={report}/>)}
        </div>
        <footer>
          <span role="status">{hold ? t('按下状态已固定，点击上方按钮恢复。', 'Pressed preview locked. Resume above.')
            : last ? last.id+'　'+t(...last.label)+'　·　'+t('累计试按 ', 'Presses ')+last.count
            : t('等待试按', 'Ready to try')}</span>
          <span>{t('离线模拟，不会保存、下载或删除数据。', 'Offline simulation. No data is saved, downloaded or deleted.')}</span>
        </footer>
      </main>
    </>
  )
}

createRoot(document.getElementById('root')).render(<Buttons/>)
