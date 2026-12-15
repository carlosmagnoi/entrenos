import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { Notice } from '@/components/feedback/States'
import { authService } from '@/services/auth'
import { getErrorMessage } from '@/lib/errors'
import { loginSchema, validate, type FieldErrors } from '@/validations/schemas'

export function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [params] = useSearchParams()
  const navigate = useNavigate()

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const v = validate(loginSchema, { email, password })
    if (!v.ok) { setErrors(v.errors); return }
    setErrors({}); setFormError(null); setLoading(true)
    try {
      await authService.signIn(v.data.email, v.data.password)
      const back = params.get('voltar')
      navigate(back && back.startsWith('/') && !back.startsWith('//') ? back : '/app', { replace: true })
    } catch (err) {
      setFormError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Entrar</h1>
      <p className="mt-1 text-sm text-slate-500">Acesse seus grupos e acompanhe as contribuições.</p>
      {params.get('senha') === 'atualizada' && <div className="mt-6"><Notice>Senha atualizada. Entre com a nova senha.</Notice></div>}
      <form onSubmit={onSubmit} className="mt-8 space-y-4" noValidate>
        <Input label="E-mail" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} required />
        <Input label="Senha" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} required />
        <div className="flex justify-end">
          <Link to="/recuperar-senha" className="text-sm font-medium text-brand-700 hover:text-brand-900">Esqueci minha senha</Link>
        </div>
        {formError && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{formError}</p>}
        <Button type="submit" fullWidth size="lg" loading={loading}>Entrar</Button>
      </form>
      <p className="mt-8 text-center text-sm text-slate-500">
        Ainda não tem conta? <Link to={`/cadastro${params.get('voltar') ? `?voltar=${encodeURIComponent(params.get('voltar')!)}` : ''}`} className="font-medium text-brand-700 hover:text-brand-900">Criar minha conta</Link>
      </p>
    </div>
  )
}
