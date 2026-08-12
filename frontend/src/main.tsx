import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './missing-classes.css'
import App from './App'
import { registerShellServiceWorker } from '@/pwa/registerSw'

registerShellServiceWorker()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
