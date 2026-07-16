import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from '@/auth/AuthContext'
import { ToastProvider } from '@/components/Toast'
import ProtectedRoute from '@/auth/ProtectedRoute'
import DashboardLayout from '@/layout/DashboardLayout'
import { PanelSkeleton } from '@/components/Skeleton'
import './App.css'

// Pages chargées à la demande (code-splitting par route) — le shell (layout,
// sidebar, header) reste eager, seul le contenu de page est lazy.
const AuditPage = lazy(() => import('@/pages/AuditPage'))
const BenchmarkPage = lazy(() => import('@/pages/BenchmarkPage'))
const ChatPage = lazy(() => import('@/pages/ChatPage'))
const DashboardPage = lazy(() => import('@/pages/DashboardPage'))
const EventsPage = lazy(() => import('@/pages/EventsPage'))
const IncentivesPage = lazy(() => import('@/pages/IncentivesPage'))
const LoginPage = lazy(() => import('@/pages/LoginPage'))
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'))
const RagExplorerPage = lazy(() => import('@/pages/RagExplorerPage'))
const SettingsPage = lazy(() => import('@/pages/SettingsPage'))

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Suspense fallback={<PanelSkeleton lines={6} />}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />

              <Route
                element={
                  <ProtectedRoute>
                    <DashboardLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<Navigate to="/dashboard" replace />} />
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="incentives" element={<IncentivesPage />} />
                <Route path="incentive" element={<Navigate to="/incentives?tab=generation" replace />} />
                <Route path="rules" element={<Navigate to="/incentives?tab=rules" replace />} />
                <Route path="chat" element={<ChatPage />} />
                <Route path="rag" element={<RagExplorerPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="guardrails" element={<Navigate to="/settings" replace />} />
                <Route path="events" element={<EventsPage />} />
                <Route path="benchmark" element={<BenchmarkPage />} />
                <Route path="status" element={<Navigate to="/" replace />} />
                <Route path="audit" element={<AuditPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Routes>
          </Suspense>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  )
}
