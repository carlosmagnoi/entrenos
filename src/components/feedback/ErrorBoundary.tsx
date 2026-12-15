import { Component, type ErrorInfo, type ReactNode } from 'react'

interface State { error: Error | null }

/** Captura erros inesperados de renderização e oferece recarregar a página. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[EntreNós] Erro inesperado', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="grid min-h-dvh place-items-center p-6 text-center">
        <div className="max-w-md">
          <h1 className="text-xl font-semibold text-slate-900">Algo deu errado</h1>
          <p className="mt-2 text-sm text-slate-500">Ocorreu um erro inesperado nesta tela. Recarregue a página para continuar.</p>
          <button className="mt-6 rounded-xl bg-brand-800 px-4 py-2.5 text-sm font-medium text-white" onClick={() => window.location.reload()}>
            Recarregar
          </button>
        </div>
      </div>
    )
  }
}
