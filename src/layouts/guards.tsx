import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { LoadingState } from '@/components/feedback/States'

/** Protege rotas autenticadas. A segurança real é aplicada no banco (RLS). */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <div className="min-h-dvh"><LoadingState label="Verificando sessão..." /></div>
  if (!user) return <Navigate to={`/entrar?voltar=${encodeURIComponent(location.pathname + location.search)}`} replace />
  return <>{children}</>
}

export function RequireSuperadmin({ children }: { children: ReactNode }) {
  const { isSuperadmin, loading } = useAuth()
  if (loading) return <LoadingState />
  if (!isSuperadmin) return <Navigate to="/app" replace />
  return <>{children}</>
}

export function RedirectIfAuthenticated({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <LoadingState />
  if (user) {
    const back = new URLSearchParams(location.search).get('voltar')
    return <Navigate to={back && back.startsWith('/') && !back.startsWith('//') ? back : '/app'} replace />
  }
  return <>{children}</>
}
