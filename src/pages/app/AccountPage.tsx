import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/ui/Misc'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Input } from '@/components/ui/Field'
import { LoadingState } from '@/components/feedback/States'
import { useAuth } from '@/contexts/AuthContext'
import { useAsync } from '@/hooks/useAsync'
import { useAction } from '@/hooks/useAction'
import { profileService } from '@/services/profile'
import { authService } from '@/services/auth'
import { subscriptionStatusLabel } from '@/domain/labels'
import { formatDateTime, formatPhone } from '@/lib/format'
import { resetSchema, validate, type FieldErrors } from '@/validations/schemas'

function Usage({ label, used, max }: { label: string; used: number; max: number | null }) {
  const pct = max ? Math.min(100, Math.round((used / max) * 100)) : 0
  return (
    <div>
      <div className="flex justify-between text-sm"><span className="text-slate-600">{label}</span><span className="tabular font-medium">{used} / {max ?? 'personalizado'}</span></div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${pct >= 90 ? 'bg-red-500' : 'bg-emerald-500'}`} style={{ width: `${max ? pct : 0}%` }} /></div>
    </div>
  )
}

export function AccountPage() {
  const { user, profile, refreshProfile } = useAuth()
  const limits = useAsync(() => profileService.limits(), [])
  const sub = useAsync(() => (user ? profileService.subscription(user.id) : Promise.resolve(null)), [user?.id])
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [pwd, setPwd] = useState({ password: '', confirm: '' })
  const [errors, setErrors] = useState<FieldErrors>({})
  const save = useAction()
  const pass = useAction()

  useEffect(() => { setName(profile?.full_name ?? ''); setPhone(profile?.phone ?? '') }, [profile])

  const saveProfile = async () => {
    if (name.trim().length < 3) { setErrors({ name: 'Informe seu nome completo.' }); return }
    setErrors({})
    const ok = await save.run(() => profileService.update(user!.id, { full_name: name.trim(), phone: phone.replace(/\D/g, '') || null }), 'Dados atualizados.')
    if (ok !== undefined) await refreshProfile()
  }
  const changePassword = async () => {
    const v = validate(resetSchema, pwd)
    if (!v.ok) { setErrors(v.errors); return }
    setErrors({})
    const ok = await pass.run(() => authService.updatePassword(v.data.password), 'Senha alterada.')
    if (ok !== undefined) setPwd({ password: '', confirm: '' })
  }

  return (
    <>
      <PageHeader title="Minha conta" description="Dados pessoais, segurança e plano." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Dados pessoais" />
          <CardBody className="space-y-4">
            <Input label="Nome completo" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} />
            <Input label="E-mail" value={user?.email ?? ''} disabled hint="O e-mail de acesso não pode ser alterado por aqui." />
            <Input label="Telefone" inputMode="tel" value={formatPhone(phone)} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} />
            <Button onClick={saveProfile} loading={save.pending}>Salvar</Button>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Plano" description="Cobrança recorrente ainda não disponível." />
          <CardBody className="space-y-5">
            {limits.loading ? <LoadingState /> : limits.data && (
              <>
                <div className="flex items-center gap-3">
                  <p className="text-xl font-semibold text-brand-900">{limits.data.plan_name}</p>
                  {sub.data && <Badge tone={sub.data.status === 'active' ? 'success' : 'warning'}>{subscriptionStatusLabel[sub.data.status]}</Badge>}
                </div>
                <Usage label="Grupos ativos" used={limits.data.used_groups} max={limits.data.max_groups} />
                <Usage label="Participantes (todos os seus grupos)" used={limits.data.used_participants} max={limits.data.max_participants} />
                <p className="text-xs text-slate-500">Os limites são aplicados pelo servidor. Para mudar de plano, entre em contato com o suporte. <Link to="/#planos" className="text-brand-700">Ver planos</Link></p>
              </>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Alterar senha" />
          <CardBody className="space-y-4">
            <Input label="Nova senha" type="password" autoComplete="new-password" value={pwd.password} onChange={(e) => setPwd({ ...pwd, password: e.target.value })} error={errors.password} />
            <Input label="Confirmar nova senha" type="password" autoComplete="new-password" value={pwd.confirm} onChange={(e) => setPwd({ ...pwd, confirm: e.target.value })} error={errors.confirm} />
            <Button variant="outline" onClick={changePassword} loading={pass.pending}>Alterar senha</Button>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Sessão" />
          <CardBody className="space-y-2 text-sm text-slate-600">
            <p>Conta criada em {formatDateTime(profile?.created_at)}</p>
            <p>Último acesso: {formatDateTime(user?.last_sign_in_at)}</p>
          </CardBody>
        </Card>
      </div>
    </>
  )
}
