import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { Notice } from '@/components/feedback/States'
import { authService } from '@/services/auth'
import { useAuth } from '@/contexts/AuthContext'
import { getErrorMessage } from '@/lib/errors'
import { resetSchema, validate, type FieldErrors } from '@/validations/schemas'

export function ResetPasswordPage() {
  const { session, loading: authLoading, signOut } = useAuth()
  const [form, setForm] = useState({ password: '', confirm: '' })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string>()
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const v = validate(resetSchema, form)
    if (!v.ok) { setErrors(v.errors); return }
    setErrors({}); setLoading(true)
    try {
      await authService.updatePassword(v.data.password)
      await signOut()
      navigate('/entrar?senha=atualizada', { replace: true })
    } catch (err) {
      setFormError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Criar nova senha</h1>
      {!authLoading && !session ? (
        <div className="mt-8"><Notice tone="warning" title="Link inválido ou expirado">Solicite um novo link de recuperação de senha.</Notice></div>
      ) : (
        <form onSubmit={onSubmit} className="mt-8 space-y-4" noValidate>
          <Input label="Nova senha" type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} error={errors.password} hint="Mínimo de 8 caracteres, com letras e números." required />
          <Input label="Confirmar nova senha" type="password" autoComplete="new-password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} error={errors.confirm} required />
          {formError && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{formError}</p>}
          <Button type="submit" fullWidth size="lg" loading={loading}>Salvar nova senha</Button>
        </form>
      )}
    </div>
  )
}
