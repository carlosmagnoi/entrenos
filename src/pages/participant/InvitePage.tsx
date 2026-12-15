import { useNavigate, useParams } from 'react-router-dom'
import { CheckCircle2, MailOpen, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { ErrorState, LoadingState, Notice } from '@/components/feedback/States'
import { useAsync } from '@/hooks/useAsync'
import { useAction } from '@/hooks/useAction'
import { useAuth } from '@/contexts/AuthContext'
import { invitationService } from '@/services/members'
import { periodicityLabel } from '@/domain/labels'
import { formatCurrency, formatDateTime } from '@/lib/format'

export function InvitePage() {
  const { token = '' } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const preview = useAsync(() => invitationService.preview(token), [token])
  const { run, pending } = useAction()

  const accept = async () => {
    const groupId = await run(() => invitationService.accept(token), 'Convite aceito! Bem-vindo(a) ao grupo.')
    if (groupId) navigate(`/app/grupos/${groupId}`, { replace: true })
  }

  if (preview.loading) return <LoadingState label="Carregando convite..." />
  if (preview.error) return <ErrorState message={preview.error} onRetry={preview.reload} />
  const inv = preview.data
  if (!inv) {
    return (
      <div className="text-center">
        <XCircle className="mx-auto size-12 text-red-500" />
        <h1 className="mt-4 text-xl font-semibold text-slate-900">Convite inválido</h1>
        <p className="mt-2 text-sm text-slate-500">Confira o link recebido ou peça um novo ao administrador do grupo.</p>
      </div>
    )
  }
  const available = inv.status === 'pending'
  return (
    <div>
      <div className="grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-700"><MailOpen className="size-7" /></div>
      <h1 className="mt-6 text-2xl font-semibold tracking-tight text-slate-900">Convite para {inv.group_name}</h1>
      <p className="mt-2 text-sm text-slate-500">{inv.inviter_name ? `${inv.inviter_name} convidou você` : 'Você foi convidado(a)'} para acompanhar o grupo como <strong className="text-slate-700">{inv.member_name}</strong>.</p>
      {inv.group_description && <p className="mt-4 rounded-2xl bg-surface p-4 text-sm text-slate-600">{inv.group_description}</p>}
      <dl className="mt-6 grid grid-cols-2 gap-4 text-sm">
        <div><dt className="text-xs text-slate-500">Contribuição</dt><dd className="font-semibold">{formatCurrency(inv.contribution_amount)}</dd></div>
        <div><dt className="text-xs text-slate-500">Periodicidade</dt><dd className="font-semibold">{periodicityLabel[inv.periodicity]}</dd></div>
      </dl>
      <div className="mt-8 space-y-4">
        {available ? (
          <>
            <p className="text-xs text-slate-500">Você está conectado como {user?.email}. Válido até {formatDateTime(inv.expires_at)}.</p>
            <Button size="lg" fullWidth loading={pending} onClick={accept} icon={<CheckCircle2 className="size-5" />}>Aceitar convite</Button>
            <Notice>Ao aceitar, você terá acesso às suas contribuições e às informações gerais que o grupo autorizou. O EntreNós não movimenta dinheiro.</Notice>
          </>
        ) : (
          <Notice tone="warning" title="Convite indisponível">
            {inv.status === 'accepted' ? 'Este convite já foi utilizado.' : inv.status === 'expired' ? 'Este convite expirou. Peça um novo link ao administrador.' : 'Este convite foi revogado pelo administrador.'}
          </Notice>
        )}
      </div>
    </div>
  )
}
