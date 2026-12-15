import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { authService } from '@/services/auth'
import { getErrorMessage } from '@/lib/errors'
import { registerSchema, validate, type FieldErrors } from '@/validations/schemas'

export function RegisterPage() {
  const [form, setForm] = useState({ fullName: '', email: '', password: '', confirm: '', accept: false })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const set = (k: keyof typeof form) => (v: string | boolean) => setForm((f) => ({ ...f, [k]: v }))

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const v = validate(registerSchema, form)
    if (!v.ok) { setErrors(v.errors); return }
    setErrors({}); setFormError(null); setLoading(true)
    try {
      const back = params.get('voltar')
      if (back) sessionStorage.setItem('entrenos:after-confirm', back)
      const res = await authService.signUp(v.data.fullName, v.data.email, v.data.password)
      if (res.session) navigate(back ?? '/app', { replace: true })
      else navigate(`/confirme-seu-email?email=${encodeURIComponent(v.data.email)}`, { replace: true })
    } catch (err) {
      setFormError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Criar minha conta</h1>
      <p className="mt-1 text-sm text-slate-500">Comece grátis. Leva menos de um minuto.</p>
      <form onSubmit={onSubmit} className="mt-8 space-y-4" noValidate>
        <Input label="Nome completo" autoComplete="name" value={form.fullName} onChange={(e) => set('fullName')(e.target.value)} error={errors.fullName} required />
        <Input label="E-mail" type="email" autoComplete="email" value={form.email} onChange={(e) => set('email')(e.target.value)} error={errors.email} required />
        <Input label="Senha" type="password" autoComplete="new-password" value={form.password} onChange={(e) => set('password')(e.target.value)} error={errors.password} hint="Mínimo de 8 caracteres, com letras e números." required />
        <Input label="Confirmar senha" type="password" autoComplete="new-password" value={form.confirm} onChange={(e) => set('confirm')(e.target.value)} error={errors.confirm} required />
        <label className="flex items-start gap-3 text-sm text-slate-600">
          <input type="checkbox" className="mt-0.5 size-4 accent-brand-700" checked={form.accept} onChange={(e) => set('accept')(e.target.checked)} />
          <span>Li e concordo com os <Link to="/termos" target="_blank" className="font-medium text-brand-700">termos de uso e privacidade</Link>. Entendo que o EntreNós não movimenta dinheiro.</span>
        </label>
        {errors.accept && <p className="text-xs text-red-600">{errors.accept}</p>}
        {formError && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{formError}</p>}
        <Button type="submit" fullWidth size="lg" loading={loading}>Criar conta</Button>
      </form>
      <p className="mt-8 text-center text-sm text-slate-500">
        Já tem conta? <Link to="/entrar" className="font-medium text-brand-700 hover:text-brand-900">Entrar</Link>
      </p>
    </div>
  )
}
