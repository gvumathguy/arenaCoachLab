import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/tokens.css'
import './styles/base.css'
import './styles/cards.css'
import './styles/glow.css'
import './styles/highlight.css'
import App from './App.tsx'
import { legacyAppHash } from './core/site/legacyLinks'

// An old live-app address served as this page (/app?page=settings): open the route it meant, before the router reads the address.
const legacy = legacyAppHash(location.search, location.hash)
if (legacy) history.replaceState(null, '', location.pathname + legacy)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
