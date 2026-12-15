import { useCallback, useState } from 'react'
import { useToast } from '@/components/feedback/Toast'
import { getErrorMessage } from '@/lib/errors'

/** Executa uma ação (mutação) mostrando mensagens de sucesso/erro. */
export function useAction() {
  const toast = useToast()
  const [pending, setPending] = useState(false)

  const run = useCallback(async <T,>(fn: () => Promise<T>, successMessage?: string): Promise<T | undefined> => {
    setPending(true)
    try {
      const r = await fn()
      if (successMessage) toast.success(successMessage)
      return r
    } catch (e) {
      toast.error(getErrorMessage(e))
      return undefined
    } finally {
      setPending(false)
    }
  }, [toast])

  return { run, pending }
}
