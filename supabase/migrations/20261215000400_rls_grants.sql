-- =====================================================================
-- EntreNós — Row Level Security e privilégios
-- Regra geral: leitura via RLS; escrita financeira SOMENTE via RPC.
-- =====================================================================

-- Acesso ao schema privado (apenas funções auxiliares)
grant usage on schema private to authenticated, service_role;
revoke all on all functions in schema private from public, anon;
grant execute on function private.today_sp() to authenticated, service_role;
grant execute on function private.is_superadmin() to authenticated, service_role;
grant execute on function private.is_active_account() to authenticated, service_role;
grant execute on function private.is_group_admin(uuid) to authenticated, service_role;
grant execute on function private.is_group_member(uuid) to authenticated, service_role;
grant execute on function private.is_my_member(uuid) to authenticated, service_role;
grant execute on function private.admin_shares_group_with(uuid) to authenticated, service_role;
grant execute on function private.group_setting(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Habilitar RLS em todas as tabelas
-- ---------------------------------------------------------------------
alter table public.plans                  enable row level security;
alter table public.profiles               enable row level security;
alter table public.subscriptions          enable row level security;
alter table public.groups                 enable row level security;
alter table public.group_members          enable row level security;
alter table public.group_invitations      enable row level security;
alter table public.group_rules            enable row level security;
alter table public.contribution_schedules enable row level security;
alter table public.contributions          enable row level security;
alter table public.payments               enable row level security;
alter table public.contemplations         enable row level security;
alter table public.transactions           enable row level security;
alter table public.notifications          enable row level security;
alter table public.documents              enable row level security;
alter table public.audit_logs             enable row level security;

-- ---------------------------------------------------------------------
-- Privilégios de tabela (defesa em profundidade além da RLS)
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;

grant select on public.plans to anon, authenticated;
grant insert, update on public.plans to authenticated;              -- RLS: somente superadmin

grant select on public.profiles to authenticated;
grant update (full_name, phone, avatar_url) on public.profiles to authenticated;

grant select on public.subscriptions to authenticated;

grant select, insert on public.groups to authenticated;
grant update (name, description, status, max_participants, contribution_amount, periodicity, due_day,
              start_date, duration_periods, contemplation_method, contemplation_notes,
              show_financial_summary, show_payment_board) on public.groups to authenticated;

grant select on public.group_members to authenticated;
grant insert (group_id, display_name, email, phone, quota_number, joined_at, notes, is_contributor)
  on public.group_members to authenticated;
grant update (display_name, email, phone, quota_number, joined_at, notes, is_contributor)
  on public.group_members to authenticated;

grant select on public.group_invitations to authenticated;
grant select on public.group_rules to authenticated;
grant select on public.contribution_schedules to authenticated;
grant select on public.contributions to authenticated;
grant select on public.contributions_view to authenticated;
grant select on public.payments to authenticated;

grant select on public.contemplations to authenticated;
grant insert (group_id, member_id, period_number, scheduled_date, contemplated_on, expected_amount,
              status, method, notes)
  on public.contemplations to authenticated;
grant update (member_id, period_number, scheduled_date, contemplated_on, expected_amount,
              status, method, notes, cancelled_reason)
  on public.contemplations to authenticated;

grant select on public.transactions to authenticated;
grant select on public.notifications to authenticated;
grant select on public.documents to authenticated;
grant insert (group_id, member_id, contribution_id, kind, visibility, title, storage_path, mime_type, size_bytes)
  on public.documents to authenticated;
grant select on public.audit_logs to authenticated;

-- ---------------------------------------------------------------------
-- Políticas
-- ---------------------------------------------------------------------

-- plans: catálogo público; gestão pelo superadmin
create policy plans_select_public on public.plans for select to anon
  using (is_active);
create policy plans_select on public.plans for select to authenticated
  using (is_active or private.is_superadmin());
create policy plans_insert on public.plans for insert to authenticated
  with check (private.is_superadmin());
create policy plans_update on public.plans for update to authenticated
  using (private.is_superadmin()) with check (private.is_superadmin());

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or private.is_superadmin() or private.admin_shares_group_with(id));
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- subscriptions
create policy subscriptions_select on public.subscriptions for select to authenticated
  using (user_id = auth.uid() or private.is_superadmin());

-- groups
create policy groups_select on public.groups for select to authenticated
  using (owner_id = auth.uid() or private.is_group_member(id) or private.is_superadmin());
create policy groups_insert on public.groups for insert to authenticated
  with check (owner_id = auth.uid() and private.is_active_account());
create policy groups_update on public.groups for update to authenticated
  using (private.is_group_admin(id) and private.is_active_account())
  with check (private.is_group_admin(id));

-- group_members: administradores veem todos; participante vê apenas a si mesmo.
-- (Nomes dos demais ficam disponíveis via public.group_directory, sem dados de contato.)
create policy members_select on public.group_members for select to authenticated
  using (user_id = auth.uid() or private.is_group_admin(group_id) or private.is_superadmin());
create policy members_insert on public.group_members for insert to authenticated
  with check (private.is_group_admin(group_id) and private.is_active_account()
              and exists (select 1 from public.groups g where g.id = group_id and g.status = 'active'));
create policy members_update on public.group_members for update to authenticated
  using (private.is_group_admin(group_id) and private.is_active_account())
  with check (private.is_group_admin(group_id));

-- group_invitations: apenas administradores (aceite via RPC)
create policy invitations_select on public.group_invitations for select to authenticated
  using (private.is_group_admin(group_id) or private.is_superadmin());

-- group_rules: participantes leem
create policy rules_select on public.group_rules for select to authenticated
  using (private.is_group_member(group_id) or private.is_superadmin());

-- contribution_schedules: participantes leem o calendário
create policy schedules_select on public.contribution_schedules for select to authenticated
  using (private.is_group_member(group_id) or private.is_superadmin());

-- contributions: admin vê todas do grupo; participante vê apenas as suas
create policy contributions_select on public.contributions for select to authenticated
  using (private.is_group_admin(group_id) or private.is_my_member(member_id) or private.is_superadmin());

-- payments: admin vê todos do grupo; participante vê apenas os seus
create policy payments_select on public.payments for select to authenticated
  using (private.is_group_admin(group_id) or private.is_my_member(member_id) or private.is_superadmin());

-- contemplations: transparência — todos os membros do grupo leem
create policy contemplations_select on public.contemplations for select to authenticated
  using (private.is_group_member(group_id) or private.is_superadmin());
create policy contemplations_insert on public.contemplations for insert to authenticated
  with check (private.is_group_admin(group_id) and private.is_active_account()
              and exists (select 1 from public.groups g where g.id = group_id and g.status = 'active'));
create policy contemplations_update on public.contemplations for update to authenticated
  using (private.is_group_admin(group_id) and private.is_active_account())
  with check (private.is_group_admin(group_id));

-- transactions: admin vê todas; participante vê as vinculadas a ele
create policy transactions_select on public.transactions for select to authenticated
  using (private.is_group_admin(group_id) or private.is_my_member(member_id) or private.is_superadmin());

-- notifications: somente as próprias
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = auth.uid());

-- documents
create policy documents_select on public.documents for select to authenticated
  using (
    private.is_group_admin(group_id)
    or private.is_superadmin()
    or (private.is_group_member(group_id) and visibility = 'members')
    or uploaded_by = auth.uid()
    or (member_id is not null and private.is_my_member(member_id))
  );
create policy documents_insert_admin on public.documents for insert to authenticated
  with check (private.is_group_admin(group_id) and private.is_active_account()
              and storage_path like group_id::text || '/%');
-- participante pode enviar comprovante da própria contribuição (não confirma pagamento)
create policy documents_insert_member_receipt on public.documents for insert to authenticated
  with check (
    private.is_active_account()
    and kind = 'receipt' and visibility = 'admins'
    and member_id is not null and private.is_my_member(member_id)
    and storage_path like group_id::text || '/%'
    and (contribution_id is null or exists (
      select 1 from public.contributions c where c.id = contribution_id and c.member_id = documents.member_id))
    and exists (select 1 from public.group_members m where m.id = member_id and m.group_id = documents.group_id)
  );

-- audit_logs: admin do grupo ou superadmin
create policy audit_select on public.audit_logs for select to authenticated
  using (private.is_superadmin() or (group_id is not null and private.is_group_admin(group_id)));

-- Preenche uploaded_by automaticamente
create or replace function private.documents_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.uploaded_by := auth.uid();
  return new;
end $$;
create trigger trg_documents_before_insert before insert on public.documents
  for each row execute function private.documents_before_insert();

-- ---------------------------------------------------------------------
-- Funções RPC: execução apenas por usuários autenticados
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
grant execute on function public.get_account_limits(uuid) to authenticated;
grant execute on function public.generate_contributions(uuid) to authenticated;
grant execute on function public.confirm_payment(uuid, numeric, date, public.payment_method, text, uuid) to authenticated;
grant execute on function public.reverse_payment(uuid, text) to authenticated;
grant execute on function public.cancel_contribution(uuid, text) to authenticated;
grant execute on function public.update_contribution_amount(uuid, numeric, text) to authenticated;
grant execute on function public.update_contribution_notes(uuid, text) to authenticated;
grant execute on function public.mark_overdue_contributions() to authenticated, service_role;
grant execute on function public.set_member_status(uuid, public.member_status, text, boolean) to authenticated;
grant execute on function public.set_member_role(uuid, public.member_role) to authenticated;
grant execute on function public.create_invitation(uuid, text, integer) to authenticated;
grant execute on function public.revoke_invitation(uuid) to authenticated;
grant execute on function public.get_invitation(text) to authenticated;
grant execute on function public.accept_invitation(text) to authenticated;
grant execute on function public.publish_group_rules(uuid, text, text, text) to authenticated;
grant execute on function public.register_transaction(uuid, public.transaction_type, numeric, date, text, uuid, uuid) to authenticated;
grant execute on function public.reverse_transaction(uuid, text) to authenticated;
grant execute on function public.group_financial_summary(uuid) to authenticated;
grant execute on function public.group_directory(uuid) to authenticated;
grant execute on function public.group_payment_board(uuid) to authenticated;
grant execute on function public.generate_due_reminders(integer) to authenticated, service_role;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;
grant execute on function public.admin_set_account_status(uuid, public.account_status, text) to authenticated;
grant execute on function public.admin_update_subscription(uuid, text, public.subscription_status, integer, integer, text) to authenticated;
grant execute on function public.admin_platform_stats() to authenticated;
grant execute on function public.admin_list_groups() to authenticated;
