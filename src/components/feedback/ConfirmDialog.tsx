import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/Field'

interface ConfirmOptions {
  title: string
  message: ReactNode
  confirmLabel?: string
  danger?: boolean
  /** Exige que o usuário informe um motivo (registrado na auditoria). */
  requireReason?: boolean
  reasonLabel?: string
  minReasonLength?: number
}

type ConfirmResult = { confirmed: boolean; reason: string }
type ConfirmFn = (opts: ConfirmOptions) => Promise<ConfirmResult>

const ConfirmContext = createContext<ConfirmFn | null>(null)

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null)
  const [reason, setReason] = useState('')
  const resolver = useRef<((r: ConfirmResult) => void) | null>(null)

  const confirm = useCallback<ConfirmFn>((o) => {
    setOpts(o)
    setReason('')
    return new Promise((resolve) => { resolver.current = resolve })
  }, [])

  const close = (confirmed: boolean) => {
    resolver.current?.({ confirmed, reason: reason.trim() })
    resolver.current = null
    setOpts(null)
  }

  const min = opts?.minReasonLength ?? 5
  const reasonInvalid = Boolean(opts?.requireReason) && reason.trim().length < min

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal
        open={Boolean(opts)}
        onClose={() => close(false)}
        title={opts?.title ?? ''}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => close(false)}>Voltar</Button>
            <Button variant={opts?.danger ? 'danger' : 'primary'} disabled={reasonInvalid} onClick={() => close(true)}>
              {opts?.confirmLabel ?? 'Confirmar'}
            </Button>
          </>
        }
      >
        <div className="space-y-4 text-sm text-slate-600">
          <div>{opts?.message}</div>
          {opts?.requireReason && (
            <Textarea
              label={opts.reasonLabel ?? 'Motivo'}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              hint={`Obrigatório (mínimo de ${min} caracteres). Ficará registrado no histórico de auditoria.`}
            />
          )}
        </div>
      </Modal>
    </ConfirmContext.Provider>
  )
}

export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext)
  if (!ctx) throw new Error('useConfirm deve ser usado dentro de ConfirmProvider')
  return ctx
}
