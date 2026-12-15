import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import { Button } from '@/components/ui/Button'
import { useAuth } from '@/contexts/AuthContext'
import { APP } from '@/config/app'

const links = [
  { href: `${import.meta.env.BASE_URL}#como-funciona`, label: 'Como funciona' },
  { href: `${import.meta.env.BASE_URL}#recursos`, label: 'Recursos' },
  { href: `${import.meta.env.BASE_URL}#planos`, label: 'Planos' },
  { href: `${import.meta.env.BASE_URL}#faq`, label: 'Dúvidas' },
]

export function PublicLayout() {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <header className="sticky top-0 z-40 border-b border-line/70 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" aria-label="EntreNós — início"><Logo /></Link>
          <nav className="hidden items-center gap-7 text-sm text-slate-600 md:flex">
            {links.map((l) => <a key={l.href} href={l.href} className="hover:text-brand-800">{l.label}</a>)}
          </nav>
          <div className="hidden items-center gap-2 md:flex">
            {user ? (
              <Link to="/app"><Button>Acessar painel</Button></Link>
            ) : (
              <>
                <Link to="/entrar"><Button variant="ghost">Entrar</Button></Link>
                <Link to="/cadastro"><Button>Criar minha conta</Button></Link>
              </>
            )}
          </div>
          <button className="rounded-lg p-2 text-slate-600 md:hidden" onClick={() => setOpen(!open)} aria-label="Abrir menu" aria-expanded={open}>
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
        {open && (
          <div className="border-t border-line bg-white px-4 pb-4 md:hidden">
            <nav className="flex flex-col py-2 text-sm">
              {links.map((l) => <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="py-2.5 text-slate-700">{l.label}</a>)}
            </nav>
            <div className="grid gap-2">
              {user ? <Link to="/app"><Button fullWidth>Acessar painel</Button></Link> : (
                <>
                  <Link to="/cadastro"><Button fullWidth>Criar minha conta</Button></Link>
                  <Link to="/entrar"><Button variant="outline" fullWidth>Entrar</Button></Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>
      <main className="flex-1"><Outlet /></main>
      <footer className="border-t border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm text-slate-500 sm:px-6 md:grid-cols-[1.5fr_1fr_1fr]">
          <div className="space-y-3">
            <Logo />
            <p className="max-w-sm">{APP.slogan} Ferramenta de organização e registro de grupos privados de contribuições.</p>
            <p className="max-w-sm text-xs">
              O EntreNós não recebe, guarda ou movimenta dinheiro, não é administradora de consórcios e não garante contemplações.
            </p>
          </div>
          <div className="space-y-2">
            <p className="font-medium text-slate-800">Produto</p>
            {links.map((l) => <a key={l.href} href={l.href} className="block hover:text-brand-800">{l.label}</a>)}
          </div>
          <div className="space-y-2">
            <p className="font-medium text-slate-800">Conta</p>
            <NavLink to="/entrar" className="block hover:text-brand-800">Entrar</NavLink>
            <NavLink to="/cadastro" className="block hover:text-brand-800">Criar conta</NavLink>
            <NavLink to="/termos" className="block hover:text-brand-800">Termos e privacidade</NavLink>
          </div>
        </div>
        <div className="border-t border-line py-5 text-center text-xs text-slate-400">© {new Date().getFullYear()} EntreNós</div>
      </footer>
    </div>
  )
}
