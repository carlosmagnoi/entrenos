export function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight text-brand-950">Termos de uso e privacidade</h1>
      <p className="mt-2 text-sm text-amber-700">Rascunho operacional — revisar com assessoria jurídica antes da publicação.</p>
      <div className="mt-8 space-y-6 text-sm leading-relaxed text-slate-700">
        <section>
          <h2 className="mb-2 text-lg font-semibold text-slate-900">1. Natureza do serviço</h2>
          <p>O EntreNós é uma ferramenta de organização e registro de informações de grupos privados de contribuições. A plataforma não recebe, guarda, transfere ou administra recursos financeiros, não atua como administradora de consórcios e não promete ou garante contemplações.</p>
        </section>
        <section>
          <h2 className="mb-2 text-lg font-semibold text-slate-900">2. Responsabilidades</h2>
          <p>Os administradores de cada grupo são responsáveis pelas regras combinadas e pela veracidade dos registros. Valores e saldos exibidos são calculados a partir desses registros e não representam saldo bancário.</p>
        </section>
        <section>
          <h2 className="mb-2 text-lg font-semibold text-slate-900">3. Dados pessoais</h2>
          <p>Coletamos nome, e-mail e, opcionalmente, telefone para identificação dos participantes. Dados de contato ficam visíveis apenas aos administradores do grupo. Comprovantes enviados ficam em armazenamento privado com acesso restrito.</p>
        </section>
        <section>
          <h2 className="mb-2 text-lg font-semibold text-slate-900">4. Suspensão de contas</h2>
          <p>Contas podem ser suspensas pela administração da plataforma em caso de: (a) uso para atividade ilegal ou para captação de recursos de terceiros sem autorização; (b) violação destes termos; (c) solicitação de autoridade competente. Toda suspensão registra motivo e responsável na trilha de auditoria.</p>
        </section>
        <section>
          <h2 className="mb-2 text-lg font-semibold text-slate-900">5. Histórico</h2>
          <p>Para garantir a transparência entre os participantes, registros financeiros não são apagados; correções são feitas por meio de cancelamentos e estornos rastreáveis.</p>
        </section>
      </div>
    </div>
  )
}
