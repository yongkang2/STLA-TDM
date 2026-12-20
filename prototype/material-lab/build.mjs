// Build only the disposable, offline experiment. Never write to web or server.
import fs from 'node:fs'
import path from 'node:path'
import {build} from '../../web/node_modules/vite/dist/node/index.js'
import react from '../../web/node_modules/@vitejs/plugin-react/dist/index.js'
const here=import.meta.dirname, web=path.resolve(here,'../../web')
const glass=path.resolve(here,'../../artifacts/material-study/glisse')
const font=fs.readFileSync(web+'/public/fonts/EncodeSans.ttf').toString('base64')
await build({root:here,publicDir:false,configFile:false,resolve:{alias:{
  glisse: glass+'/dist/index.js',
  'react-dom':web+'/node_modules/react-dom',react:web+'/node_modules/react',
  'react-router':web+'/node_modules/react-router','antd':web+'/node_modules/antd',
  'study-controls':here+'/controls.jsx'
}},plugins:[{name:'study-only',enforce:'pre',transform(code,id){
  if(id.endsWith('/src/index.css'))return code.replace('/fonts/EncodeSans.ttf','data:font/ttf;base64,'+font)
  if(id.endsWith('/OverviewPage.tsx'))return code.replace('useState(() => new Date())','useState(() => new Date(2026,11,18))')
  if(id.endsWith('/LoginPage.tsx'))return code.replace('<form className="auth-form"', '<form autoComplete="off" className="auth-form"')
  if(id.endsWith('/AppProviders.tsx'))return code.replace('import { BrowserRouter }','import { MemoryRouter as BrowserRouter }').replace('<BrowserRouter>', '<BrowserRouter initialEntries={[window.study.route]}>')
  if(id.endsWith('/AppShell.tsx'))return 'import {Lens} from "study-controls"\n'+code.replace('className="topbar glass-surface">','className="topbar glass-surface"><Lens toolbar />')
  if(id.endsWith('/ResourcesPanel.tsx'))return 'import {Lens} from "study-controls"\n'+code.replace("aria-label={t('resources.selection')}>","aria-label={t('resources.selection')}><Lens />")
  if(id.endsWith('/ScopePage.tsx'))return 'import {Segments} from "study-controls"\n'+code.replace('<Segmented','<Segments original={Segmented}')
  if(id.endsWith('/SettingsDialog.tsx'))return 'import {Toggle} from "study-controls"\n'+code.replace('<Switch checked','<Toggle original={Switch} checked')
}},react()],define:{'process.env.NODE_ENV':'"production"'},
build:{outDir:'preview',emptyOutDir:true,lib:{entry:'workspace.jsx',name:'Study',formats:['iife'],fileName:()=> 'workspace.js',cssFileName:'workspace'},rolldownOptions:{output:{codeSplitting:false}},reportCompressedSize:false}})
fs.copyFileSync(glass+'/LICENSE',here+'/preview/Glisse-LICENSE.txt')
fs.copyFileSync(web+'/public/fonts/EncodeSans-OFL.txt',here+'/preview/EncodeSans-OFL.txt')
