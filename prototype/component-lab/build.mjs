import { webImport } from './web-import.mjs'
const { build } = await webImport('vite')
import { mkdir, writeFile } from 'node:fs/promises'
import { desktopMotion } from './desktop-motion.mjs'

const desktop = process.argv.includes('--desktop')
const buttons = process.argv.includes('--buttons')
const picker = process.argv.includes('--picker')
if ([buttons, desktop, picker].filter(Boolean).length > 1) throw Error('Choose one lab at a time')

const result = await build({
  configFile: false,
  resolve: { dedupe: ['react', 'react-dom', 'glisse'] },
  plugins: desktop ? [desktopMotion()] : [],
  define: { __DESKTOP_LAB__: JSON.stringify(desktop) },
  build: {
    write: false,
    rollupOptions: { input: picker ? '../prototype/component-lab/picker.jsx' : buttons ? '../prototype/component-lab/buttons.jsx' : '../prototype/component-lab/main.jsx' },
    cssCodeSplit: false,
  },
})
const outputs = [result].flat().flatMap(r => r.output)
const js = outputs.filter(o => o.type === 'chunk')
if (js.length !== 1) throw Error('Expected one self-contained lab script')
const css = outputs.filter(o => o.fileName.endsWith('.css')).map(o=>o.source).join('\n')
const dir = '../artifacts/preview/component-lab'
await mkdir(dir,{recursive:true})
const page = picker ? 'picker' : buttons ? 'buttons' : desktop ? 'desktop' : 'index'
await writeFile(dir+'/'+page+'.html', `<!doctype html><html lang="zh-CN" data-theme="light"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>STLA-TDM · Component Lab</title><style>${css}</style><body><div id="root"></div><script type="module">${js[0].code.replaceAll(/<\/script/gi,'<\\/script')}</script></body></html>`)
