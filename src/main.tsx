import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import HolidayRoutes from './games/HolidayRoutes'
import './index.css'

// HashRouter: GitHub Pages has no server-side routing, so each game's address is #/game-name.
// The games size themselves from <main>, which is the one scrolling area.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <main className="h-dvh overflow-y-auto overflow-x-hidden p-4 sm:p-6">
        <HolidayRoutes />
      </main>
    </HashRouter>
  </StrictMode>,
)
