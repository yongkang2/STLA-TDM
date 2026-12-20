import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App.tsx'
import { AppProviders } from './app/AppProviders.tsx'
import { RecoveryGate } from './features/recovery/RecoveryGate.tsx'
import './index.css'
import './app/controls.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProviders>
      <RecoveryGate>
        <App />
      </RecoveryGate>
    </AppProviders>
  </StrictMode>,
)
