import { Link, Outlet } from 'react-router-dom'
import { ShieldCheck, Users, FileText } from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import { APP } from '@/config/app'

export function AuthLayout() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <aside className="relative hidden overflow-hidden bg-brand-900 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-emerald-400/10" />
        <div className="pointer-events-none absolute -bottom-32 -left-16 size-[28rem] rounded-full border-[40px] border-white/5" />
        <Link to="/" className="relative"><Logo light /></Link>
        <div className="relative max-w-md space-y-8">
          <h2 className="text-3xl font-semibold leading-tight">{APP.slogan}</h2>
          <ul className="space-y-4 text-brand-100">
            <li className="flex gap-3"><Users className="size-5 shrink-0 text-emerald-300" /> Organize grupos com amigos e família, com regras claras.</li>
            <li className="flex gap-3"><FileText className="size-5 shrink-0 text-emerald-300" /> Acompanhe contribuições, contemplações e prestação de contas.</li>
            <li className="flex gap-3"><ShieldCheck className="size-5 shrink-0 text-emerald-300" /> Histórico auditável: nada é apagado em silêncio.</li>
          </ul>
        </div>
        <p className="relative text-xs text-brand-200">Ferramenta de organização e registro. Não movimentamos dinheiro.</p>
      </aside>
      <main className="flex flex-col bg-white px-4 py-8 sm:px-8">
        <Link to="/" className="mb-10 lg:hidden"><Logo /></Link>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center pb-10">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
