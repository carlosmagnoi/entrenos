import type { PostgrestError } from '@supabase/supabase-js'

/** Lança o erro do Supabase ou devolve os dados. */
export function unwrap<T>(result: { data: T | null; error: PostgrestError | null }): T {
  if (result.error) throw result.error
  return result.data as T
}

export function unwrapList<T>(result: { data: T[] | null; error: PostgrestError | null }): T[] {
  if (result.error) throw result.error
  return result.data ?? []
}
