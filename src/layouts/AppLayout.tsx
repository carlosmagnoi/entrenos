import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell, FileBarChart, Home, LogOut, Menu, Shield, UserCircle, Users, Wallet, X,
} from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import { Avatar } from '@/components/ui/Misc'
import { useAuth } from '@/contexts/AuthContext'
import { notificationService } from '@/services/notifications'
import { cn } from '@/lib/cn'
import { Notice } from '@/components/feedback/States'

interface NavItem { to: string; label: string; icon: ReactNode; end?: boolean; badge?: number }

function useUnreadCount() {
  const [count, setCount] = useState(0)
  const location = useLocation()
  useEffect(() => {
    let active = true
    notificationService.unreadCount().then((c) => { if (active) setCount(c) }).catch(() => undefined)
    return () => { active = false }
  }, [location.pathname])
  return count
}

export function AppLayout() {
  const { profile, user, isSuperadmin, isSuspended, signOut } = useAuth()
  const [drawer, setDrawer] = useState(false)
  const unread = useUnreadCount()
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => { setDrawer(false) }, [location.pathname])

  const nav: NavItem[] = [
    { to: '/app', label: 'Início', icon: <Home className="size-5" />, end: true },
    { to: '/app/grupos', label: 'Grupos', icon: <Users className="size-5" /> },
    { to: '/app/participacao', label: 'Minha participação', icon: <Wallet className="size-5" /> },
    { to: '/app/relatorios', label: 'Relatórios', icon: <FileBarChart className="size-5" /> },
    { to: '/app/notificacoes', label: 'Notificações', icon: <Bell className="size-5" />, badge: unread },
    { to: '/app/conta', label: 'Minha conta', icon: <UserCircle className="size-5" /> },
  ]
  if (isSuperadmin) nav.push({ to: '/superadmin', label: 'Plataforma', icon: <Shield className="size-5" /> })

  const name = profile?.full_name || user?.email || 'Usuário'

  const handleSignOut = async () => {
    await signOut()
    navigate('/entrar', { replace: true })
  }

  const navList = (
    <nav className="flex flex-col gap-1" aria-label="Navegação principal">
      {nav.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) => cn(
            'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
            isActive ? 'bg-brand-800 text-white' : 'text-slate-600 hover:bg-brand-50 hover:text-brand-900',
          )}
        >
          {item.icon}
          <span className="flex-1">{item.label}</span>
          {item.badge ? (
            <span className="tabular rounded-full bg-emerald-500 px-1.5 py-0.5 text-[11px] font-semibold text-white">{item.badge > 99 ? '99+' : item.badge}</span>
          ) : null}
        </NavLink>
      ))}
    </nav>
  )

  const userBox = (
    <div className="flex items-center gap-3 rounded-2xl border border-line p-3">
      <Avatar name={name} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-slate-900">{name}</p>
        <p className="truncate text-xs text-slate-500">{user?.email}</p>
      </div>
      <button onClick={handleSignOut} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Sair" title="Sair">
        <LogOut className="size-4" />
      </button>
    </div>
  )

  return (
    <div className="min-h-dvh lg:pl-72">
      {/* Menu lateral fixo (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 flex-col border-r border-line bg-white px-4 py-6 lg:flex">
        <Link to="/app" className="mb-8 px-2"><Logo /></Link>
        <div className="flex-1 overflow-y-auto">{navList}</div>
        {userBox}
      </aside>

      {/* Barra superior (mobile/tablet) */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-white/90 px-4 backdrop-blur lg:hidden">
        <button onClick={() => setDrawer(true)} className="-ml-2 rounded-lg p-2 text-slate-600" aria-label="Abrir menu">
          <Menu className="size-5" />
        </button>
        <Link to="/app"><Logo /></Link>
        <Link to="/app/notificacoes" className="relative -mr-2 rounded-lg p-2 text-slate-600" aria-label="Notificações">
          <Bell className="size-5" />
          {unread > 0 && <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-emerald-500" />}
        </Link>
      </header>

      {/* Menu compacto (mobile) */}
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-brand-950/40" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[min(20rem,85vw)] flex-col bg-white px-4 py-5 shadow-xl">
            <div className="mb-6 flex items-center justify-between px-2">
              <Logo />
              <button onClick={() => setDrawer(false)} className="rounded-lg p-2 text-slate-500" aria-label="Fechar menu"><X className="size-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto">{navList}</div>
            {userBox}
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl px-4 pb-24 pt-6 sm:px-6 lg:px-10 lg:pb-12 lg:pt-10">
        {isSuspended && (
          <div className="mb-6">
            <Notice tone="warning" title="Conta suspensa">
              Sua conta está suspensa pela administração da plataforma e não pode realizar alterações.
              {profile?.suspended_reason ? ` Motivo: ${profile.suspended_reason}` : ''}
            </Notice>
          </div>
        )}
        <Outlet />
      </main>

      {/* Navegação inferior (mobile) */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="Atalhos">
        {nav.slice(0, 4).map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end}
            className={({ isActive }) => cn('flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium', isActive ? 'text-brand-800' : 'text-slate-500')}>
            {item.icon}
            <span className="truncate">{item.label === 'Minha participação' ? 'Participação' : item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
