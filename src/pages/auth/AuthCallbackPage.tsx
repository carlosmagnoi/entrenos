import { useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { LoadingState, Notice } from '@/components/feedback/States'

/** Destino do link de confirmação de e-mail. O SDK troca o código pela sessão automaticamente. */
export function AuthCallbackPage() {
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  const params = new URLSearchParams(window.location.search)
  const errorDescription = params.get('error_description')

  useEffect(() => {
    if (!loading && user) {
      const back = sessionStorage.getItem('entrenos:after-confirm')
      sessionStorage.removeItem('entrenos:after-confirm')
      navigate(back && back.startsWith('/') ? back : '/app', { replace: true })
    }
  }, [loading, user, navigate])

  if (errorDescription) {
    return (
      <div className="space-y-6">
        <Notice tone="warning" title="Não foi possível confirmar">{errorDescription}</Notice>
        <Link to="/entrar" className="text-sm font-medium text-brand-700">Voltar para o login</Link>
      </div>
    )
  }
  if (!loading && !user) {
    return (
      <div className="space-y-6">
        <Notice title="E-mail confirmado">Sua conta está pronta. Entre para continuar.</Notice>
        <Link to="/entrar" className="text-sm font-medium text-brand-700">Ir para o login</Link>
      </div>
    )
  }
  return <LoadingState label="Confirmando sua conta..." />
}
