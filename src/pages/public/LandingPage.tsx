import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import {
  ArrowRight, BellRing, CalendarCheck, Check, ChevronDown, ClipboardList, FileSpreadsheet, History, Lock,
  ShieldCheck, Sparkles, UserPlus, Users, Wallet,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { APP } from '@/config/app'
import { isSupabaseConfigured } from '@/config/env'
import { profileService } from '@/services/profile'
import type { Plan } from '@/types/database'
import { cn } from '@/lib/cn'

/** Planos exibidos caso o banco ainda não esteja configurado (mesmos dados da migration). */
const FALLBACK_PLANS: Plan[] = [
  { code: 'free', name: 'Gratuito', description: 'Para começar a organizar um grupo.', max_groups: 1, max_participants: 10, price_monthly: 0, features: ['1 grupo', 'Até 10 participantes', 'Funcionalidades básicas'], is_custom: false, is_active: true, sort_order: 1 },
  { code: 'basic', name: 'Básico', description: 'Para quem organiza alguns grupos.', max_groups: 3, max_participants: 50, price_monthly: 0, features: ['Até 3 grupos', 'Até 50 participantes', 'Relatórios em PDF e CSV'], is_custom: false, is_active: true, sort_order: 2 },
  { code: 'professional', name: 'Profissional', description: 'Para organizadores com vários grupos.', max_groups: 10, max_participants: 200, price_monthly: 0, features: ['Até 10 grupos', 'Até 200 participantes', 'Relatórios e auditoria completos'], is_custom: false, is_active: true, sort_order: 3 },
  { code: 'advanced', name: 'Avançado', description: 'Limites personalizados sob consulta.', max_groups: null, max_participants: null, price_monthly: 0, features: ['Limites personalizados', 'Atendimento dedicado'], is_custom: true, is_active: true, sort_order: 4 },
]

const steps = [
  { icon: <ClipboardList className="size-5" />, title: 'Crie o grupo', text: 'Defina valor, periodicidade, vencimentos, duração e as regras combinadas entre vocês.' },
  { icon: <UserPlus className="size-5" />, title: 'Convide os participantes', text: 'Cada pessoa recebe um link exclusivo e passa a acompanhar tudo pelo próprio painel.' },
  { icon: <CalendarCheck className="size-5" />, title: 'Registre e acompanhe', text: 'Confirme pagamentos, registre contemplações e compartilhe relatórios de prestação de contas.' },
]

const features = [
  { icon: <Users className="size-5" />, title: 'Gestão de grupos e participantes', text: 'Cadastro, convites por link, cotas, situação da participação e histórico individual.' },
  { icon: <Wallet className="size-5" />, title: 'Controle de contribuições', text: 'Obrigações geradas automaticamente pelo calendário, com status pendente, pago, atrasado ou cancelado.' },
  { icon: <Sparkles className="size-5" />, title: 'Contemplações registradas', text: 'Calendário e histórico de contemplados conforme as regras do grupo, com responsável pelo lançamento.' },
  { icon: <FileSpreadsheet className="size-5" />, title: 'Relatórios em PDF e CSV', text: 'Prestação de contas por grupo e período, pronta para compartilhar com os participantes.' },
  { icon: <History className="size-5" />, title: 'Auditoria completa', text: 'Toda alteração fica registrada com autor, data e valores anteriores e posteriores.' },
  { icon: <Lock className="size-5" />, title: 'Privacidade por padrão', text: 'Cada pessoa vê apenas o que tem permissão. Regras aplicadas diretamente no banco de dados.' },
]

const faqs = [
  { q: 'O EntreNós guarda ou movimenta o dinheiro do grupo?', a: 'Não. O EntreNós é uma ferramenta de organização e registro. Os pagamentos acontecem fora da plataforma, entre os participantes, e o administrador apenas registra e confirma as informações.' },
  { q: 'A plataforma faz sorteios ou garante contemplações?', a: 'Não. As contemplações são definidas pelas regras combinadas no grupo e apenas registradas na plataforma pelo administrador, com histórico de quem lançou cada informação.' },
  { q: 'Os participantes conseguem ver os dados uns dos outros?', a: 'Cada participante vê as próprias contribuições e as informações gerais que o grupo decidiu tornar transparentes, como contemplações e totais. Contatos e detalhes individuais ficam restritos aos administradores.' },
  { q: 'Enviar um comprovante já marca o pagamento como feito?', a: 'Não. O envio de comprovante apenas anexa o arquivo. A confirmação do pagamento é sempre uma ação explícita do administrador, registrada na auditoria.' },
  { q: 'É possível corrigir um lançamento?', a: 'Sim, por meio de estornos e lançamentos de correção rastreáveis. O histórico financeiro nunca é apagado silenciosamente.' },
  { q: 'Posso participar de um grupo e administrar outro?', a: 'Sim. Uma mesma conta pode participar de vários grupos e administrar alguns deles.' },
]

function priceLabel(p: Plan) {
  if (p.code === 'free') return 'Gratuito'
  if (p.is_custom) return 'Sob consulta'
  return Number(p.price_monthly) > 0
    ? `${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(p.price_monthly))}/mês`
    : 'Em breve'
}

export function LandingPage() {
  const [plans, setPlans] = useState<Plan[]>(FALLBACK_PLANS)
  const [openFaq, setOpenFaq] = useState<number | null>(0)

  useEffect(() => {
    if (!isSupabaseConfigured) return
    profileService.plans().then((p) => { if (p.length) setPlans(p) }).catch(() => undefined)
  }, [])

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[38rem] bg-gradient-to-b from-brand-50 to-white" />
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-14 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pt-24">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white px-3 py-1 text-xs font-medium text-brand-800">
              <ShieldCheck className="size-3.5 text-emerald-600" /> Transparência para grupos entre amigos e família
            </span>
            <h1 className="mt-6 text-4xl font-semibold leading-[1.1] tracking-tight text-brand-950 sm:text-5xl">
              {APP.slogan}
            </h1>
            <p className="mt-5 max-w-xl text-lg text-slate-600">
              Organize grupos privados de contribuições periódicas, acompanhe pagamentos, registre contemplações e
              compartilhe a prestação de contas com todos — em um só lugar.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link to="/cadastro"><Button size="lg" icon={<ArrowRight className="size-4" />} className="w-full flex-row-reverse sm:w-auto">Criar minha conta</Button></Link>
              <Link to="/entrar"><Button size="lg" variant="outline" className="w-full sm:w-auto">Entrar</Button></Link>
            </div>
            <p className="mt-4 text-xs text-slate-500">Plano gratuito disponível. Não movimentamos dinheiro: você registra, o grupo acompanha.</p>
          </div>

          {/* Ilustração do painel (exemplo ilustrativo) */}
          <div className="relative" aria-label="Ilustração do painel do EntreNós">
            <div className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-brand-800/5" />
            <div className="card space-y-4 p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500">Exemplo ilustrativo</p>
                  <p className="font-semibold text-slate-900">Grupo da Família</p>
                </div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">Em dia</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-brand-800 p-4 text-white">
                  <p className="text-xs text-brand-100">Registrado no mês</p>
                  <p className="tabular mt-1 text-xl font-semibold">R$ 4.500,00</p>
                </div>
                <div className="rounded-2xl bg-surface p-4">
                  <p className="text-xs text-slate-500">Adimplência</p>
                  <p className="tabular mt-1 text-xl font-semibold text-emerald-600">93%</p>
                </div>
              </div>
              <div className="flex h-24 items-end gap-2">
                {[40, 55, 48, 70, 62, 80, 76, 92].map((h, i) => (
                  <div key={i} className={cn('flex-1 rounded-t-md', i === 7 ? 'bg-emerald-500' : 'bg-brand-200')} style={{ height: `${h}%` }} />
                ))}
              </div>
              <ul className="divide-y divide-line text-sm">
                {[['Participante 1', 'Pago', 'text-emerald-700 bg-emerald-50'], ['Participante 2', 'Pendente', 'text-amber-700 bg-amber-50'], ['Participante 3', 'Pago', 'text-emerald-700 bg-emerald-50']].map(([n, s, c]) => (
                  <li key={n} className="flex items-center justify-between py-2.5">
                    <span className="text-slate-700">{n}</span>
                    <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', c)}>{s}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Como funciona */}
      <section id="como-funciona" className="scroll-mt-20 border-y border-line bg-surface py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-center text-3xl font-semibold tracking-tight text-brand-950">Como funciona</h2>
          <p className="mx-auto mt-3 max-w-2xl text-center text-slate-600">Três passos para tirar o grupo do caderno e da planilha.</p>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {steps.map((s, i) => (
              <div key={s.title} className="card p-6">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-xl bg-brand-800 text-white">{s.icon}</span>
                  <span className="text-sm font-medium text-slate-400">Passo {i + 1}</span>
                </div>
                <h3 className="mt-5 text-lg font-semibold text-slate-900">{s.title}</h3>
                <p className="mt-2 text-sm text-slate-600">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Recursos */}
      <section id="recursos" className="scroll-mt-20 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-3xl font-semibold tracking-tight text-brand-950">Tudo o que o grupo precisa para confiar</h2>
          <p className="mt-3 max-w-2xl text-slate-600">Painel para quem administra, painel para quem participa e um histórico que ninguém apaga.</p>
          <div className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title}>
                <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-700">{f.icon}</span>
                <h3 className="mt-4 font-semibold text-slate-900">{f.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Benefícios */}
      <section className="bg-brand-900 py-20 text-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:items-center">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight">Menos cobrança no grupo de mensagens. Mais clareza para todos.</h2>
            <p className="mt-4 text-brand-100">Quem organiza ganha tempo. Quem participa ganha tranquilidade para acompanhar cada valor registrado.</p>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2">
            {[
              ['Transparência', 'Todos acompanham contribuições e contemplações autorizadas.'],
              ['Organização', 'Calendário de vencimentos gerado automaticamente.'],
              ['Segurança', 'Permissões aplicadas no banco, não apenas na tela.'],
              ['Rastreabilidade', 'Correções por estorno, nunca por exclusão.'],
            ].map(([t, d]) => (
              <li key={t} className="rounded-2xl bg-white/5 p-5 ring-1 ring-white/10">
                <BellRing className="size-5 text-emerald-300" />
                <p className="mt-3 font-semibold">{t}</p>
                <p className="mt-1 text-sm text-brand-100">{d}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Planos */}
      <section id="planos" className="scroll-mt-20 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-center text-3xl font-semibold tracking-tight text-brand-950">Planos</h2>
          <p className="mx-auto mt-3 max-w-2xl text-center text-slate-600">Comece grátis. Os planos pagos estarão disponíveis em breve.</p>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {plans.filter((p) => p.is_active).map((p) => (
              <div key={p.code} className={cn('card flex flex-col p-6', p.code === 'free' && 'ring-2 ring-brand-700')}>
                <p className="font-semibold text-slate-900">{p.name}</p>
                <p className="mt-1 text-sm text-slate-500">{p.description}</p>
                <p className="mt-5 text-2xl font-semibold text-brand-900">{priceLabel(p)}</p>
                <ul className="mt-5 flex-1 space-y-2 text-sm text-slate-600">
                  {(Array.isArray(p.features) ? p.features : []).map((f) => (
                    <li key={f} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-emerald-600" />{f}</li>
                  ))}
                </ul>
                {p.code === 'free' ? (
                  <Link to="/cadastro" className="mt-6"><Button fullWidth>Criar minha conta</Button></Link>
                ) : (
                  <Button variant="outline" fullWidth className="mt-6" disabled title="Contratação disponível em breve">Disponível em breve</Button>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20 border-t border-line bg-surface py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <h2 className="text-center text-3xl font-semibold tracking-tight text-brand-950">Perguntas frequentes</h2>
          <div className="mt-10 space-y-3">
            {faqs.map((f, i) => (
              <div key={f.q} className="card">
                <button className="flex w-full items-center justify-between gap-4 p-5 text-left" onClick={() => setOpenFaq(openFaq === i ? null : i)} aria-expanded={openFaq === i}>
                  <span className="font-medium text-slate-900">{f.q}</span>
                  <ChevronDown className={cn('size-5 shrink-0 text-slate-400 transition-transform', openFaq === i && 'rotate-180')} />
                </button>
                {openFaq === i && <p className="px-5 pb-5 text-sm text-slate-600">{f.a}</p>}
              </div>
            ))}
          </div>
          <div className="mt-14 text-center">
            <Link to="/cadastro"><Button size="lg">Criar minha conta</Button></Link>
          </div>
        </div>
      </section>
    </>
  )
}
