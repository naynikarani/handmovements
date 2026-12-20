import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/aura.css'
import App from './App.tsx'

// Explicitly trigger and track editorial webfont loading so typography renders cleanly
if (typeof document !== 'undefined' && 'fonts' in document) {
  const root = document.documentElement
  root.dataset.fontsLoaded = 'loading'

  Promise.allSettled([
    document.fonts.load('400 1em "Cinzel Decorative"'),
    document.fonts.load('500 1em "Cinzel"'),
    document.fonts.load('italic 400 1em "Cormorant Garamond"'),
    document.fonts.load('400 1em "Cormorant Garamond"'),
    document.fonts.load('300 1em "Inter"'),
  ]).finally(() => {
    root.dataset.fontsLoaded = 'ready'
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
