import '@fontsource-variable/bricolage-grotesque/standard.css'
import '@fontsource-variable/doto/full.css'
import '@fontsource/sedgwick-ave-display'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { SmoothScrollProvider } from './components/SmoothScrollProvider.tsx'
import { shouldClearAnchorHashOnLoad } from './utils/scrollHeader.ts'
import './index.css'

if (typeof window !== 'undefined') {
  if ('scrollRestoration' in window.history) {
    window.history.scrollRestoration = 'manual'
  }
  if (shouldClearAnchorHashOnLoad(window.location.hash)) {
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${window.location.search}`,
    )
  }
  window.scrollTo(0, 0)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SmoothScrollProvider>
      <App />
    </SmoothScrollProvider>
  </StrictMode>,
)
