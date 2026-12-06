import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/doto'
import '@fontsource/sedgwick-ave-display'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { SmoothScrollProvider } from './components/SmoothScrollProvider.tsx'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SmoothScrollProvider>
      <App />
    </SmoothScrollProvider>
  </StrictMode>,
)
