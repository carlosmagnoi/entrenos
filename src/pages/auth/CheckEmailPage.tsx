import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { MailCheck } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { authService } from '@/services/auth'
import { useAction } from '@/hooks/useAction'

export function CheckEmailPage() {
  const [params] = useSearchParams()
  const email = params.get('email') ?? ''
  const { run, pending } = useAction()
  const [sent, setSent] = useState(false)
  return (
    <div className="text-center">
      <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-700"><MailCheck className="size-7" /></div>
      <h1 className="mt-6 text-2xl font-semibold tracking-tight text-slate-900">Confirme seu e-mail</h1>
      <p className="mt-2 text-sm text-slate-500">
        Enviamos um link de confirmação para <strong className="text-slate-700">{email || 'seu e-mail'}</strong>. Abra a mensagem e clique no link para ativar a conta.
      </p>
      {email && (
        <Button variant="outline" className="mt-8" loading={pending} disabled={sent}
          onClick={async () => { const ok = await run(() => authService.resendConfirmation(email), 'E-mail reenviado.'); if (ok !== undefined) setSent(true) }}>
          {sent ? 'E-mail reenviado' : 'Reenviar e-mail'}
        </Button>
      )}
      <p className="mt-8 text-sm text-slate-500"><Link to="/entrar" className="font-medium text-brand-700">Voltar para o login</Link></p>
    </div>
  )
}
