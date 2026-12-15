import { AlertTriangle, CheckCircle2, Clock, Gift, Receipt, Scale, Wallet } from 'lucide-react'
import { StatCard } from '@/components/ui/StatCard'
import { Notice } from '@/components/feedback/States'
import { formatCurrency } from '@/lib/format'
import type { FinancialSummary } from '@/types/database'

export function FinancialSummaryCards({ summary, detailed }: { summary: FinancialSummary; detailed?: boolean }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total esperado" value={formatCurrency(summary.expected_total)} hint={`${summary.contributions_count} contribuições`} icon={<Wallet className="size-5" />} />
        <StatCard label="Recebido e confirmado" value={formatCurrency(summary.confirmed_total)} hint={`${summary.paid_count} quitadas`} icon={<CheckCircle2 className="size-5" />} tone="success" />
        <StatCard label="Pendente" value={formatCurrency(summary.pending_total)} hint={`${summary.pending_count} a vencer`} icon={<Clock className="size-5" />} tone="warning" />
        <StatCard label="Em atraso" value={formatCurrency(summary.overdue_total)} hint={`${summary.overdue_count} vencidas`} icon={<AlertTriangle className="size-5" />} tone="danger" />
        {detailed && (
          <>
            <StatCard label="Despesas registradas" value={formatCurrency(summary.expenses_total)} icon={<Receipt className="size-5" />} tone="neutral" />
            <StatCard label="Destinado a contemplados" value={formatCurrency(summary.payouts_total)} icon={<Gift className="size-5" />} tone="info" />
            <StatCard label="Ajustes (líquido)" value={formatCurrency(summary.adjustments_net)} icon={<Scale className="size-5" />} tone="neutral" />
          </>
        )}
        <StatCard label="Saldo calculado dos registros" value={formatCurrency(summary.balance)} hint="Entradas confirmadas − saídas registradas" icon={<Scale className="size-5" />} tone="brand" />
      </div>
      <Notice>
        O saldo é calculado a partir dos registros feitos na plataforma e <strong>não representa dinheiro disponível em conta bancária</strong>. O EntreNós não guarda nem movimenta recursos.
      </Notice>
    </div>
  )
}
