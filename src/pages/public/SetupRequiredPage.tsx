import { Settings } from 'lucide-react'

/** Exibida quando as variáveis do Supabase não foram configuradas. */
export function SetupRequiredPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-20">
      <div className="card p-8">
        <div className="grid size-12 place-items-center rounded-2xl bg-amber-50 text-amber-600"><Settings className="size-6" /></div>
        <h1 className="mt-5 text-2xl font-semibold text-slate-900">Configuração necessária</h1>
        <p className="mt-2 text-sm text-slate-600">
          O EntreNós ainda não está conectado ao Supabase. Para habilitar cadastro, login e o painel:
        </p>
        <ol className="mt-5 list-decimal space-y-2 pl-5 text-sm text-slate-700">
          <li>Crie um projeto em supabase.com e aplique as migrations da pasta <code className="rounded bg-slate-100 px-1">supabase/migrations</code>.</li>
          <li>Copie <code className="rounded bg-slate-100 px-1">.env.example</code> para <code className="rounded bg-slate-100 px-1">.env.local</code>.</li>
          <li>Preencha <code className="rounded bg-slate-100 px-1">VITE_SUPABASE_URL</code> e <code className="rounded bg-slate-100 px-1">VITE_SUPABASE_PUBLISHABLE_KEY</code> (chave pública <code className="rounded bg-slate-100 px-1">sb_publishable_...</code>; a antiga <code className="rounded bg-slate-100 px-1">VITE_SUPABASE_ANON_KEY</code> também funciona).</li>
          <li>Reinicie o servidor de desenvolvimento.</li>
        </ol>
        <p className="mt-5 text-xs text-slate-500">Nunca use a chave service_role no frontend. Veja o README para o passo a passo completo.</p>
      </div>
    </div>
  )
}
