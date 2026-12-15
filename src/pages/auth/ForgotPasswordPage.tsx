import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { Notice } from '@/components/feedback/States'
import { authService } from '@/services/auth'
import { getErrorMessage } from '@/lib/errors'
import { forgotSchema, validate } from '@/validations/schemas'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string>()
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const v = validate(forgotSchema, { email })
    if (!v.ok) { setError(v.errors.email); return }
    setError(undefined); setLoading(true)
    try {
      await authService.requestPasswordReset(v.data.email)
      setSent(true)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Recuperar senha</h1>
      <p className="mt-1 text-sm text-slate-500">Informe seu e-mail para receber o link de redefinição.</p>
      {sent ? (
        <div className="mt-8"><Notice title="Verifique seu e-mail">Se existir uma conta com este e-mail, você receberá um link para criar uma nova senha.</Notice></div>
      ) : (
        <form onSubmit={onSubmit} className="mt-8 space-y-4" noValidate>
          <Input label="E-mail" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={error} required />
          <Button type="submit" fullWidth size="lg" loading={loading}>Enviar link</Button>
        </form>
      )}
      <p className="mt-8 text-center text-sm"><Link to="/entrar" className="font-medium text-brand-700">Voltar para o login</Link></p>
    </div>
  )
}
