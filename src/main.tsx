import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { registerServiceWorker } from './lib/serviceWorker'
import './style.css'

if (import.meta.env.PROD) registerServiceWorker()

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
