import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from '@/contexts/AuthContext'
import { ToastProvider } from '@/components/feedback/Toast'
import { ConfirmProvider } from '@/components/feedback/ConfirmDialog'
import { LoadingState } from '@/components/feedback/States'
import { ErrorBoundary } from '@/components/feedback/ErrorBoundary'
import { PublicLayout } from '@/layouts/PublicLayout'
import { AuthLayout } from '@/layouts/AuthLayout'
import { AppLayout } from '@/layouts/AppLayout'
import { RedirectIfAuthenticated, RequireAuth, RequireSuperadmin } from '@/layouts/guards'
import { isSupabaseConfigured } from '@/config/env'
import { SetupRequiredPage } from '@/pages/public/SetupRequiredPage'
import { LandingPage } from '@/pages/public/LandingPage'
import { NotFoundPage } from '@/pages/public/NotFoundPage'

const named = <T extends Record<string, unknown>>(loader: () => Promise<T>, name: keyof T) =>
  lazy(async () => ({ default: (await loader())[name] as React.ComponentType }))

const TermsPage = named(() => import('@/pages/public/TermsPage'), 'TermsPage')
const LoginPage = named(() => import('@/pages/auth/LoginPage'), 'LoginPage')
const RegisterPage = named(() => import('@/pages/auth/RegisterPage'), 'RegisterPage')
const ForgotPasswordPage = named(() => import('@/pages/auth/ForgotPasswordPage'), 'ForgotPasswordPage')
const ResetPasswordPage = named(() => import('@/pages/auth/ResetPasswordPage'), 'ResetPasswordPage')
const AuthCallbackPage = named(() => import('@/pages/auth/AuthCallbackPage'), 'AuthCallbackPage')
const CheckEmailPage = named(() => import('@/pages/auth/CheckEmailPage'), 'CheckEmailPage')
const InvitePage = named(() => import('@/pages/participant/InvitePage'), 'InvitePage')
const DashboardPage = named(() => import('@/pages/app/DashboardPage'), 'DashboardPage')
const GroupsPage = named(() => import('@/pages/groups/GroupsPage'), 'GroupsPage')
const GroupFormPage = named(() => import('@/pages/groups/GroupFormPage'), 'GroupFormPage')
const GroupDetailPage = named(() => import('@/pages/groups/GroupDetailPage'), 'GroupDetailPage')
const ParticipationPage = named(() => import('@/pages/participant/ParticipationPage'), 'ParticipationPage')
const ReportsPage = named(() => import('@/pages/app/ReportsPage'), 'ReportsPage')
const NotificationsPage = named(() => import('@/pages/app/NotificationsPage'), 'NotificationsPage')
const AccountPage = named(() => import('@/pages/app/AccountPage'), 'AccountPage')
const SuperadminPage = named(() => import('@/pages/superadmin/SuperadminPage'), 'SuperadminPage')

/** Subpasta de publicação (ex.: /entrenos no GitHub Pages). */
const ROUTER_BASENAME = import.meta.env.BASE_URL.replace(/\/$/, '') || undefined

const page = (el: ReactNode) => <Suspense fallback={<LoadingState />}>{el}</Suspense>

export default function App() {
  if (!isSupabaseConfigured) {
    return (
      <BrowserRouter basename={ROUTER_BASENAME}>
        <AuthProvider>
          <Routes>
            <Route element={<PublicLayout />}>
              <Route index element={<LandingPage />} />
              <Route path="termos" element={page(<TermsPage />)} />
              <Route path="*" element={<SetupRequiredPage />} />
            </Route>
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    )
  }

  return (
    <ErrorBoundary>
      <BrowserRouter basename={ROUTER_BASENAME}>
        <ToastProvider>
          <ConfirmProvider>
            <AuthProvider>
              <Routes>
                <Route element={<PublicLayout />}>
                  <Route index element={<LandingPage />} />
                  <Route path="termos" element={page(<TermsPage />)} />
                </Route>

                <Route element={<AuthLayout />}>
                  <Route path="entrar" element={<RedirectIfAuthenticated>{page(<LoginPage />)}</RedirectIfAuthenticated>} />
                  <Route path="cadastro" element={<RedirectIfAuthenticated>{page(<RegisterPage />)}</RedirectIfAuthenticated>} />
                  <Route path="recuperar-senha" element={page(<ForgotPasswordPage />)} />
                  <Route path="confirme-seu-email" element={page(<CheckEmailPage />)} />
                  <Route path="auth/redefinir-senha" element={page(<ResetPasswordPage />)} />
                  <Route path="auth/callback" element={page(<AuthCallbackPage />)} />
                  <Route path="convite/:token" element={<RequireAuth>{page(<InvitePage />)}</RequireAuth>} />
                </Route>

                <Route path="app" element={<RequireAuth><AppLayout /></RequireAuth>}>
                  <Route index element={page(<DashboardPage />)} />
                  <Route path="grupos" element={page(<GroupsPage />)} />
                  <Route path="grupos/novo" element={page(<GroupFormPage />)} />
                  <Route path="grupos/:id" element={page(<GroupDetailPage />)} />
                  <Route path="grupos/:id/editar" element={page(<GroupFormPage />)} />
                  <Route path="participacao" element={page(<ParticipationPage />)} />
                  <Route path="relatorios" element={page(<ReportsPage />)} />
                  <Route path="notificacoes" element={page(<NotificationsPage />)} />
                  <Route path="conta" element={page(<AccountPage />)} />
                </Route>

                <Route path="superadmin" element={<RequireAuth><AppLayout /></RequireAuth>}>
                  <Route index element={<RequireSuperadmin>{page(<SuperadminPage />)}</RequireSuperadmin>} />
                </Route>

                <Route element={<PublicLayout />}>
                  <Route path="*" element={<NotFoundPage />} />
                </Route>
              </Routes>
            </AuthProvider>
          </ConfirmProvider>
        </ToastProvider>
      </BrowserRouter>
    </ErrorBoundary>
  )
}
