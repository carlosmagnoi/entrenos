import { supabase } from '@/lib/supabase'
import { env } from '@/config/env'

export const authService = {
  async signUp(fullName: string, email: string, password: string) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: `${env.appUrl}/auth/callback`,
      },
    })
    if (error) throw error
    return data
  },
  async signIn(email: string, password: string) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
    return data
  },
  async requestPasswordReset(email: string) {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${env.appUrl}/auth/redefinir-senha`,
    })
    if (error) throw error
  },
  async updatePassword(password: string) {
    const { error } = await supabase.auth.updateUser({ password })
    if (error) throw error
  },
  async resendConfirmation(email: string) {
    const { error } = await supabase.auth.resend({
      type: 'signup', email, options: { emailRedirectTo: `${env.appUrl}/auth/callback` },
    })
    if (error) throw error
  },
}
