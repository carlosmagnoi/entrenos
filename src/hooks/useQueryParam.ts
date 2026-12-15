import { useSearchParams } from 'react-router-dom'

export function useQueryParam(name: string, fallback: string): [string, (v: string) => void] {
  const [params, setParams] = useSearchParams()
  const value = params.get(name) ?? fallback
  const set = (v: string) => {
    const next = new URLSearchParams(params)
    if (v === fallback) next.delete(name)
    else next.set(name, v)
    setParams(next, { replace: true })
  }
  return [value, set]
}
