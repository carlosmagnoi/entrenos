import { z } from 'zod'

const email = z.string().trim().min(1, 'Informe o e-mail.').email('E-mail inválido.')
const password = z.string().min(8, 'A senha deve ter pelo menos 8 caracteres.')
  .regex(/[A-Za-z]/, 'A senha deve conter letras.').regex(/\d/, 'A senha deve conter números.')

export const loginSchema = z.object({ email, password: z.string().min(1, 'Informe a senha.') })

export const registerSchema = z.object({
  fullName: z.string().trim().min(3, 'Informe seu nome completo.').max(120),
  email,
  password,
  confirm: z.string(),
  accept: z.literal(true, { error: 'É necessário aceitar os termos.' }),
}).refine((d) => d.password === d.confirm, { path: ['confirm'], message: 'As senhas não conferem.' })

export const forgotSchema = z.object({ email })

export const resetSchema = z.object({ password, confirm: z.string() })
  .refine((d) => d.password === d.confirm, { path: ['confirm'], message: 'As senhas não conferem.' })

export const groupSchema = z.object({
  name: z.string().trim().min(3, 'Mínimo de 3 caracteres.').max(80, 'Máximo de 80 caracteres.'),
  description: z.string().trim().max(1000).optional().nullable(),
  max_participants: z.number({ error: 'Informe um número.' }).int().min(2, 'Mínimo de 2 participantes.').max(1000),
  contribution_amount: z.number().positive('Informe o valor da contribuição.').max(1_000_000_000),
  periodicity: z.enum(['weekly', 'biweekly', 'monthly', 'bimonthly', 'quarterly']),
  due_day: z.number().int().min(1, 'Entre 1 e 31.').max(31, 'Entre 1 e 31.'),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data de início.'),
  duration_periods: z.number({ error: 'Informe um número.' }).int().min(1, 'Mínimo de 1 período.').max(240, 'Máximo de 240 períodos.'),
  contemplation_method: z.enum(['draw_external', 'bid', 'predefined_order', 'agreement', 'other']),
  contemplation_notes: z.string().trim().max(2000).optional().nullable(),
  show_financial_summary: z.boolean(),
  show_payment_board: z.boolean(),
})

export const memberSchema = z.object({
  display_name: z.string().trim().min(2, 'Informe o nome.').max(120),
  email: z.union([z.literal(''), z.string().trim().email('E-mail inválido.')]).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  quota_number: z.number().int().positive('Use um número positivo.').nullable(),
  joined_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data de entrada.'),
  notes: z.string().trim().max(1000).optional().nullable(),
  is_contributor: z.boolean(),
})

export const paymentSchema = z.object({
  amount: z.number().positive('Informe o valor recebido.'),
  paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data do pagamento.'),
  method: z.enum(['pix', 'cash', 'transfer', 'boleto', 'card', 'other']),
  notes: z.string().max(1000).optional(),
})

export const contemplationSchema = z.object({
  member_id: z.string().uuid('Selecione o participante.'),
  period_number: z.number().int().positive().nullable(),
  scheduled_date: z.string().nullable(),
  contemplated_on: z.string().nullable(),
  expected_amount: z.number().min(0, 'Valor inválido.'),
  status: z.enum(['scheduled', 'contemplated', 'paid_out', 'cancelled']),
  method: z.enum(['draw_external', 'bid', 'predefined_order', 'agreement', 'other']),
  notes: z.string().max(2000).nullable(),
}).refine((d) => d.status !== 'contemplated' || Boolean(d.contemplated_on), {
  path: ['contemplated_on'], message: 'Informe a data da contemplação.',
})

export const transactionSchema = z.object({
  type: z.enum(['expense', 'payout', 'adjustment_in', 'adjustment_out']),
  amount: z.number().positive('Informe o valor.'),
  occurredOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data.'),
  description: z.string().trim().min(3, 'Descreva a movimentação.').max(300),
  contemplationId: z.string().nullable(),
}).refine((d) => d.type !== 'payout' || Boolean(d.contemplationId), {
  path: ['contemplationId'], message: 'Selecione a contemplação correspondente.',
})

export type FieldErrors = Record<string, string>

/** Valida e devolve erros por campo (primeira mensagem de cada campo). */
export function validate<T>(schema: z.ZodType<T>, data: unknown): { ok: true; data: T } | { ok: false; errors: FieldErrors } {
  const r = schema.safeParse(data)
  if (r.success) return { ok: true, data: r.data }
  const errors: FieldErrors = {}
  for (const issue of r.error.issues) {
    const key = issue.path.join('.') || '_'
    if (!errors[key]) errors[key] = issue.message
  }
  return { ok: false, errors }
}
