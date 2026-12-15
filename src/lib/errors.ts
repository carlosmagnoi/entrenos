/** Converte erros do Supabase/rede em mensagens amigáveis em português. */
export function getErrorMessage(error: unknown): string {
  if (!error) return 'Ocorreu um erro inesperado.'
  if (typeof error === 'string') return error
  const e = error as { message?: string; code?: string; status?: number; name?: string }
  const msg = e.message ?? ''

  if (e.name === 'TypeError' && /fetch/i.test(msg)) return 'Falha de conexão. Verifique sua internet e tente novamente.'
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return 'Falha de conexão. Verifique sua internet e tente novamente.'
  if (/Invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.'
  if (/Email not confirmed/i.test(msg)) return 'Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.'
  if (/User already registered/i.test(msg)) return 'Já existe uma conta com este e-mail.'
  if (/Password should be at least/i.test(msg)) return 'A senha deve ter pelo menos 8 caracteres.'
  if (/rate limit/i.test(msg)) return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.'
  if (/JWT expired/i.test(msg)) return 'Sua sessão expirou. Entre novamente.'
  if (e.code === '23505' || /duplicate key/i.test(msg)) {
    if (/quota/i.test(msg)) return 'Este número de cota já está em uso no grupo.'
    if (/user_unique/i.test(msg)) return 'Este usuário já participa do grupo.'
    return 'Registro duplicado.'
  }
  if (e.code === '42501' && /row-level security|permission denied/i.test(msg)) {
    return 'Você não tem permissão para realizar esta operação.'
  }
  if (e.code === '23514' && /check constraint/i.test(msg)) return 'Algum valor informado não é válido.'
  return msg || 'Ocorreu um erro inesperado.'
}
