import { supabase } from '@/lib/supabase'
import { APP } from '@/config/app'
import type { DocumentKind, DocumentRecord, DocumentVisibility } from '@/types/database'
import { unwrap, unwrapList } from './base'

export interface UploadInput {
  groupId: string
  file: File
  title: string
  kind: DocumentKind
  visibility: DocumentVisibility
  memberId?: string | null
  contributionId?: string | null
}

function safeName(name: string): string {
  return name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9._-]+/g, '-').slice(-80)
}

export function validateUpload(file: File): string | null {
  if (!(APP.acceptedUploadTypes as readonly string[]).includes(file.type)) return 'Formato não permitido. Envie PDF, PNG, JPG ou WEBP.'
  if (file.size > APP.maxUploadBytes) return 'Arquivo maior que 10 MB.'
  return null
}

export const documentService = {
  async list(groupId: string): Promise<DocumentRecord[]> {
    return unwrapList(await supabase.from('documents').select('*').eq('group_id', groupId).order('created_at', { ascending: false }))
  },
  async listByContribution(contributionId: string): Promise<DocumentRecord[]> {
    return unwrapList(await supabase.from('documents').select('*').eq('contribution_id', contributionId).order('created_at', { ascending: false }))
  },
  /** Envia o arquivo ao Storage e registra os metadados. NÃO confirma pagamentos. */
  async upload(input: UploadInput): Promise<DocumentRecord> {
    const invalid = validateUpload(input.file)
    if (invalid) throw new Error(invalid)
    const path = `${input.groupId}/${crypto.randomUUID()}-${safeName(input.file.name)}`
    const { error: upErr } = await supabase.storage.from(APP.storageBucket).upload(path, input.file, {
      contentType: input.file.type, upsert: false,
    })
    if (upErr) throw upErr
    return unwrap(await supabase.from('documents').insert({
      group_id: input.groupId, title: input.title, kind: input.kind, visibility: input.visibility,
      member_id: input.memberId ?? null, contribution_id: input.contributionId ?? null,
      storage_path: path, mime_type: input.file.type, size_bytes: input.file.size,
    }).select('*').single())
  },
  async signedUrl(path: string): Promise<string> {
    const { data, error } = await supabase.storage.from(APP.storageBucket).createSignedUrl(path, 60 * 5)
    if (error) throw error
    return data.signedUrl
  },
}
