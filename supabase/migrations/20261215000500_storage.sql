-- =====================================================================
-- EntreNós — Supabase Storage: bucket privado para documentos e comprovantes
-- Caminho dos arquivos: {group_id}/{uuid}-{nome-do-arquivo}
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 10485760,
        array['application/pdf', 'image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

-- Leitura: somente se o usuário puder ver o registro em public.documents (RLS aplicada)
create policy "documents_read" on storage.objects for select to authenticated
  using (
    bucket_id = 'documents'
    and exists (select 1 from public.documents d where d.storage_path = storage.objects.name)
  );

-- Envio: membros do grupo, dentro da pasta do próprio grupo
create policy "documents_upload" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'documents'
    and private.is_active_account()
    and private.is_group_member(((storage.foldername(name))[1])::uuid)
  );

-- Sem políticas de UPDATE/DELETE: arquivos enviados não podem ser substituídos
-- nem apagados pelos usuários (preservação do histórico).
