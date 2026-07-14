import { BrowserRouter, NavLink, Route, Routes } from 'react-router-dom'
import AuthBar from '@/auth/AuthBar'
import { AuthProvider } from '@/auth/AuthContext'
import BenchmarkPage from '@/pages/BenchmarkPage'
import ChatPage from '@/pages/ChatPage'
import IncentivePage from '@/pages/IncentivePage'
import NotFoundPage from '@/pages/NotFoundPage'
import RagExplorerPage from '@/pages/RagExplorerPage'
import StatusPage from '@/pages/StatusPage'
import './App.css'

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="app">
          <header className="app-header">
            <div className="header-brand">
              <span className="brand-mark" aria-hidden>
                LS
              </span>
              <div className="brand-text">
                <span className="brand-name">LoyaltySwitch</span>
                <span className="brand-tag">Edge-AI · Zero-PII</span>
              </div>
            </div>
            <nav className="header-nav" aria-label="Navigation principale">
              <NavLink to="/" end className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}>
                Incitation
              </NavLink>
              <NavLink
                to="/chat"
                className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
              >
                Chat AI
              </NavLink>
              <NavLink
                to="/rag"
                className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
              >
                RAG
              </NavLink>
              <NavLink
                to="/benchmark"
                className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
              >
                Benchmark
              </NavLink>
              <NavLink
                to="/status"
                className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
              >
                Statut
              </NavLink>
            </nav>
          </header>

          <AuthBar />

          <main className="app-main">
            <Routes>
              <Route path="/" element={<IncentivePage />} />
              <Route path="/chat" element={<ChatPage />} />
              <Route path="/rag" element={<RagExplorerPage />} />
              <Route path="/benchmark" element={<BenchmarkPage />} />
              <Route path="/status" element={<StatusPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </main>

          <footer className="app-footer">
            <span>LoyaltySwitch · Backend /api/v1 · AI /v1 · Zero-PII</span>
          </footer>
        </div>
      </BrowserRouter>
    </AuthProvider>
  )
}
