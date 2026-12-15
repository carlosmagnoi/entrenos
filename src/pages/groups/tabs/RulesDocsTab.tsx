import { useState } from 'react'
import { BookOpen, FileText, Upload } from 'lucide-react'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Input, Select, Textarea } from '@/components/ui/Field'
import { DataTable } from '@/components/ui/DataTable'
import { Modal } from '@/components/ui/Modal'
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/States'
import { useToast } from '@/components/feedback/Toast'
import { useAsync } from '@/hooks/useAsync'
import { useAction } from '@/hooks/useAction'
import { groupService } from '@/services/groups'
import { documentService, validateUpload } from '@/services/documents'
import { documentKindLabel } from '@/domain/labels'
import { formatDateTime } from '@/lib/format'
import { getErrorMessage } from '@/lib/errors'
import type { DocumentKind, DocumentRecord, DocumentVisibility, GroupRule } from '@/types/database'
import { useGroup } from '../GroupContext'

export function DocumentLink({ doc }: { doc: DocumentRecord }) {
  const toast = useToast()
  const [loading, setLoading] = useState(false)
  const open = async () => {
    setLoading(true)
    try {
      const url = await documentService.signedUrl(doc.storage_path)
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (e) {
      toast.error(getErrorMessage(e))
    } finally {
      setLoading(false)
    }
  }
  return (
    <button onClick={open} disabled={loading} className="truncate text-left font-medium text-brand-700 hover:text-brand-900 disabled:opacity-50">
      {doc.title}
    </button>
  )
}

export function RulesDocsTab() {
  const { group: g, isAdmin, readOnly } = useGroup()
  const rules = useAsync(() => groupService.rules(g.id), [g.id])
  const docs = useAsync(() => documentService.list(g.id), [g.id])
  const [editingRules, setEditingRules] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [showVersion, setShowVersion] = useState<GroupRule | null>(null)

  const current = rules.data?.[0]
  const canEdit = isAdmin && !readOnly

  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <Card>
        <CardHeader title="Regras do grupo" description={current ? `Versão ${current.version} · publicada em ${formatDateTime(current.created_at)}` : 'Nenhuma regra publicada'}
          action={canEdit && <Button variant="secondary" onClick={() => setEditingRules(true)}>{current ? 'Publicar nova versão' : 'Publicar regras'}</Button>} />
        <CardBody>
          {rules.loading ? <LoadingState /> : rules.error ? <ErrorState message={rules.error} onRetry={rules.reload} /> : !current ? (
            <EmptyState className="py-6" icon={<BookOpen className="size-6" />} title="Regras ainda não publicadas"
              description={canEdit ? 'Registre as regras combinadas: valores, prazos, atrasos, critérios de contemplação e saída de participantes.' : 'O administrador ainda não publicou as regras.'} />
          ) : (
            <article>
              <h3 className="text-lg font-semibold text-slate-900">{current.title}</h3>
              <div className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{current.content}</div>
              {rules.data!.length > 1 && (
                <div className="mt-6 border-t border-line pt-4">
                  <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">Versões anteriores</p>
                  <ul className="space-y-1 text-sm">
                    {rules.data!.slice(1).map((r) => (
                      <li key={r.id}><button className="text-brand-700 hover:text-brand-900" onClick={() => setShowVersion(r)}>
                        Versão {r.version} · {formatDateTime(r.created_at)}{r.change_note ? ` — ${r.change_note}` : ''}
                      </button></li>
                    ))}
                  </ul>
                </div>
              )}
            </article>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Documentos" description="Arquivos privados do grupo"
          action={canEdit && <Button variant="outline" icon={<Upload className="size-4" />} onClick={() => setUploading(true)}>Enviar</Button>} />
        {docs.loading ? <LoadingState /> : docs.error ? <ErrorState message={docs.error} onRetry={docs.reload} /> : (
          <DataTable
            rows={docs.data ?? []}
            rowKey={(d) => d.id}
            pageSize={8}
            empty={<EmptyState className="py-8" icon={<FileText className="size-6" />} title="Nenhum documento" />}
            columns={[
              { key: 't', header: 'Documento', cell: (d) => <div className="min-w-0"><DocumentLink doc={d} /><p className="text-xs text-slate-400">{formatDateTime(d.created_at)}</p></div> },
              { key: 'k', header: 'Tipo', cell: (d) => <Badge>{documentKindLabel[d.kind]}</Badge> },
              ...(isAdmin ? [{ key: 'v', header: 'Visível para', hideOnMobile: true, cell: (d: DocumentRecord) => d.visibility === 'members' ? 'Todos' : 'Administradores' }] : []),
            ]}
          />
        )}
      </Card>

      {editingRules && <RulesModal current={current ?? null} onClose={() => setEditingRules(false)} onSaved={async () => { setEditingRules(false); await rules.reload() }} />}
      {uploading && <UploadModal onClose={() => setUploading(false)} onSaved={async () => { setUploading(false); await docs.reload() }} />}
      {showVersion && (
        <Modal open onClose={() => setShowVersion(null)} title={`${showVersion.title} — versão ${showVersion.version}`} description={formatDateTime(showVersion.created_at)} size="lg">
          <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{showVersion.content}</div>
        </Modal>
      )}
    </div>
  )
}

function RulesModal({ current, onClose, onSaved }: { current: GroupRule | null; onClose: () => void; onSaved: () => void }) {
  const { group: g } = useGroup()
  const [title, setTitle] = useState(current?.title ?? `Regras do grupo ${g.name}`)
  const [content, setContent] = useState(current?.content ?? '')
  const [note, setNote] = useState('')
  const { run, pending } = useAction()
  const submit = async () => {
    const ok = await run(() => groupService.publishRules(g.id, title, content, note), 'Regras publicadas. Os participantes foram notificados.')
    if (ok) onSaved()
  }
  return (
    <Modal open onClose={onClose} size="lg" title={current ? 'Publicar nova versão das regras' : 'Publicar regras'}
      description="Versões anteriores ficam preservadas e acessíveis a todos os participantes."
      footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button loading={pending} onClick={submit} disabled={title.trim().length < 3 || content.trim().length < 1 || (Boolean(current) && note.trim().length < 3)}>Publicar</Button></>}>
      <div className="space-y-4">
        <Input label="Título" required value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
        <Textarea label="Conteúdo" required className="min-h-72" value={content} onChange={(e) => setContent(e.target.value)} maxLength={20000}
          placeholder={'1. Valor e vencimento\n2. Atrasos\n3. Critério de contemplação\n4. Saída de participantes\n5. Despesas'} />
        {current && <Input label="O que mudou?" required value={note} onChange={(e) => setNote(e.target.value)} hint="Registrado no histórico de auditoria." />}
      </div>
    </Modal>
  )
}

function UploadModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { group: g } = useGroup()
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<DocumentKind>('other')
  const [visibility, setVisibility] = useState<DocumentVisibility>('members')
  const [error, setError] = useState<string>()
  const { run, pending } = useAction()
  const submit = async () => {
    if (!file) { setError('Selecione um arquivo.'); return }
    const invalid = validateUpload(file)
    if (invalid) { setError(invalid); return }
    const ok = await run(() => documentService.upload({ groupId: g.id, file, title: title || file.name, kind, visibility }), 'Documento enviado.')
    if (ok) onSaved()
  }
  return (
    <Modal open onClose={onClose} title="Enviar documento" footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button loading={pending} onClick={submit}>Enviar</Button></>}>
      <div className="space-y-4">
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-line p-6 text-center text-sm text-slate-600 hover:bg-slate-50">
          <Upload className="size-6 text-slate-400" />
          <span>{file ? file.name : 'Clique para selecionar (PDF, PNG, JPG ou WEBP, até 10 MB)'}</span>
          <input type="file" className="sr-only" accept="application/pdf,image/png,image/jpeg,image/webp" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setError(undefined) }} />
        </label>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <Input label="Título" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Ata da reunião de outubro" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Tipo" value={kind} onChange={(e) => setKind(e.target.value as DocumentKind)}>
            {Object.entries(documentKindLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
          <Select label="Visível para" value={visibility} onChange={(e) => setVisibility(e.target.value as DocumentVisibility)}>
            <option value="members">Todos os participantes</option>
            <option value="admins">Somente administradores</option>
          </Select>
        </div>
      </div>
    </Modal>
  )
}
