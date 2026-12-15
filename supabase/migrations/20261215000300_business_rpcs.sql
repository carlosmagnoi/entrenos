-- =====================================================================
-- EntreNós — Regras de negócio executadas no banco (RPC)
-- Todas as operações sensíveis validam permissão no servidor.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Calendário: calcula competência e vencimento de um período
-- ---------------------------------------------------------------------
create or replace function private.period_dates(
  p_start date, p_periodicity public.periodicity, p_due_day integer, p_period integer,
  out competence date, out due_date date
) language plpgsql immutable set search_path = '' as $$
declare
  v_months integer;
  v_month_start date;
  v_last_day integer;
begin
  if p_periodicity in ('weekly', 'biweekly') then
    due_date := p_start + ((p_period - 1) * case when p_periodicity = 'weekly' then 7 else 14 end);
    competence := due_date;
    return;
  end if;
  v_months := case p_periodicity when 'monthly' then 1 when 'bimonthly' then 2 else 3 end;
  v_month_start := (date_trunc('month', p_start) + make_interval(months => (p_period - 1) * v_months))::date;
  v_last_day := extract(day from (v_month_start + interval '1 month' - interval '1 day'))::integer;
  competence := v_month_start;
  due_date := v_month_start + (least(p_due_day, v_last_day) - 1);
end $$;

-- ---------------------------------------------------------------------
-- Gera calendário e obrigações de contribuição (idempotente)
-- ---------------------------------------------------------------------
create or replace function public.generate_contributions(p_group_id uuid)
returns table (schedules_created integer, contributions_created integer)
language plpgsql security definer set search_path = '' as $$
declare
  g public.groups;
  v_sched integer := 0;
  v_contr integer := 0;
  i integer;
  d record;
begin
  perform private.assert_group_admin(p_group_id);
  perform private.assert_group_writable(p_group_id);
  select * into g from public.groups where id = p_group_id;
  perform private.set_audit_context('contributions.generate');

  for i in 1 .. g.duration_periods loop
    select * into d from private.period_dates(g.start_date, g.periodicity, g.due_day, i);
    insert into public.contribution_schedules (group_id, period_number, competence, due_date)
    values (g.id, i, d.competence, d.due_date)
    on conflict (group_id, period_number) do nothing;
    if found then v_sched := v_sched + 1; end if;
  end loop;

  insert into public.contributions (group_id, schedule_id, member_id, competence, expected_amount, due_date)
  select g.id, s.id, m.id, s.competence, g.contribution_amount, s.due_date
  from public.contribution_schedules s
  join public.group_members m on m.group_id = s.group_id
  where s.group_id = g.id
    and m.is_contributor and m.status = 'active'
    and s.due_date >= m.joined_at
  on conflict (schedule_id, member_id) do nothing;
  get diagnostics v_contr = row_count;

  return query select v_sched, v_contr;
end $$;

-- ---------------------------------------------------------------------
-- Pagamentos: confirmação explícita e auditada
-- ---------------------------------------------------------------------
create or replace function public.confirm_payment(
  p_contribution_id uuid,
  p_amount numeric,
  p_paid_on date,
  p_method public.payment_method default 'pix',
  p_notes text default null,
  p_receipt_document_id uuid default null
) returns public.payments
language plpgsql security definer set search_path = '' as $$
declare
  c public.contributions;
  p public.payments;
  v_paid numeric;
begin
  select * into c from public.contributions where id = p_contribution_id for update;
  if not found then
    raise exception 'Contribuição não encontrada.' using errcode = 'P0002';
  end if;
  perform private.assert_group_admin(c.group_id);
  perform private.assert_group_writable(c.group_id);

  if c.status = 'cancelled' then
    raise exception 'Contribuição cancelada não pode receber pagamento.' using errcode = '22023';
  end if;
  if c.status = 'paid' then
    raise exception 'Esta contribuição já está quitada.' using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Informe um valor maior que zero.' using errcode = '22023';
  end if;
  if p_paid_on is null or p_paid_on > private.today_sp() then
    raise exception 'A data do pagamento não pode estar no futuro.' using errcode = '22023';
  end if;
  select coalesce(sum(amount), 0) into v_paid from public.payments
   where contribution_id = c.id and status = 'confirmed';
  if v_paid + p_amount > c.expected_amount then
    raise exception 'O valor informado (%) excede o saldo em aberto da contribuição (%).',
      p_amount, c.expected_amount - v_paid using errcode = '22023';
  end if;
  if p_receipt_document_id is not null and not exists (
    select 1 from public.documents where id = p_receipt_document_id and group_id = c.group_id
  ) then
    raise exception 'Comprovante inválido para este grupo.' using errcode = '22023';
  end if;

  perform private.set_audit_context('payment.confirm', p_notes);

  insert into public.payments (contribution_id, group_id, member_id, amount, paid_on, method,
                               receipt_document_id, notes, confirmed_by)
  values (c.id, c.group_id, c.member_id, round(p_amount, 2), p_paid_on, p_method,
          p_receipt_document_id, nullif(trim(p_notes), ''), auth.uid())
  returning * into p;

  insert into public.transactions (group_id, member_id, contribution_id, payment_id, type, direction,
                                   amount, occurred_on, description, created_by)
  values (c.group_id, c.member_id, c.id, p.id, 'contribution', 'in', p.amount, p_paid_on,
          'Contribuição ' || to_char(c.competence, 'MM/YYYY'), auth.uid());

  if v_paid + p.amount >= c.expected_amount then
    update public.contributions set status = 'paid', paid_at = p_paid_on where id = c.id;
  end if;
  return p;
end $$;

create or replace function public.reverse_payment(p_payment_id uuid, p_reason text)
returns public.payments
language plpgsql security definer set search_path = '' as $$
declare
  p public.payments;
  t public.transactions;
  c public.contributions;
  v_paid numeric;
begin
  select * into p from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'Pagamento não encontrado.' using errcode = 'P0002';
  end if;
  perform private.assert_group_admin(p.group_id);
  perform private.assert_group_writable(p.group_id);
  if p.status = 'reversed' then
    raise exception 'Este pagamento já foi estornado.' using errcode = '22023';
  end if;
  if p_reason is null or char_length(trim(p_reason)) < 5 then
    raise exception 'Informe o motivo do estorno (mínimo de 5 caracteres).' using errcode = '22023';
  end if;

  perform private.set_audit_context('payment.reverse', p_reason);

  update public.payments
     set status = 'reversed', reversed_by = auth.uid(), reversed_at = now(), reversal_reason = trim(p_reason)
   where id = p.id
  returning * into p;

  select * into t from public.transactions where payment_id = p.id and type = 'contribution';
  if found then
    insert into public.transactions (group_id, member_id, contribution_id, payment_id, reverses_id, type,
                                     direction, amount, occurred_on, description, created_by)
    values (t.group_id, t.member_id, t.contribution_id, p.id, t.id, 'reversal', 'out', t.amount,
            private.today_sp(), 'Estorno: ' || trim(p_reason), auth.uid());
  end if;

  select * into c from public.contributions where id = p.contribution_id for update;
  select coalesce(sum(amount), 0) into v_paid from public.payments
   where contribution_id = c.id and status = 'confirmed';
  if c.status = 'paid' and v_paid < c.expected_amount then
    update public.contributions set status = 'pending', paid_at = null where id = c.id;
  end if;
  return p;
end $$;

-- ---------------------------------------------------------------------
-- Contribuições: cancelamento rastreável
-- ---------------------------------------------------------------------
create or replace function public.cancel_contribution(p_contribution_id uuid, p_reason text)
returns public.contributions
language plpgsql security definer set search_path = '' as $$
declare
  c public.contributions;
begin
  select * into c from public.contributions where id = p_contribution_id for update;
  if not found then
    raise exception 'Contribuição não encontrada.' using errcode = 'P0002';
  end if;
  perform private.assert_group_admin(c.group_id);
  perform private.assert_group_writable(c.group_id);
  if c.status = 'cancelled' then
    raise exception 'Contribuição já cancelada.' using errcode = '22023';
  end if;
  if exists (select 1 from public.payments where contribution_id = c.id and status = 'confirmed') then
    raise exception 'Há pagamentos confirmados nesta contribuição. Estorne-os antes de cancelar.' using errcode = '22023';
  end if;
  if p_reason is null or char_length(trim(p_reason)) < 5 then
    raise exception 'Informe o motivo do cancelamento (mínimo de 5 caracteres).' using errcode = '22023';
  end if;

  perform private.set_audit_context('contribution.cancel', p_reason);
  update public.contributions
     set status = 'cancelled', cancelled_reason = trim(p_reason), cancelled_by = auth.uid(), cancelled_at = now()
   where id = c.id
  returning * into c;
  return c;
end $$;

-- Atualiza o valor previsto de uma contribuição ainda sem pagamento
create or replace function public.update_contribution_amount(p_contribution_id uuid, p_amount numeric, p_reason text)
returns public.contributions
language plpgsql security definer set search_path = '' as $$
declare
  c public.contributions;
begin
  select * into c from public.contributions where id = p_contribution_id for update;
  if not found then
    raise exception 'Contribuição não encontrada.' using errcode = 'P0002';
  end if;
  perform private.assert_group_admin(c.group_id);
  perform private.assert_group_writable(c.group_id);
  if c.status in ('paid', 'cancelled') then
    raise exception 'Somente contribuições em aberto podem ter o valor alterado.' using errcode = '22023';
  end if;
  if exists (select 1 from public.payments where contribution_id = c.id and status = 'confirmed') then
    raise exception 'Há pagamentos confirmados nesta contribuição. Estorne-os antes de alterar o valor.' using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Informe um valor maior que zero.' using errcode = '22023';
  end if;
  if p_reason is null or char_length(trim(p_reason)) < 5 then
    raise exception 'Informe o motivo da alteração (mínimo de 5 caracteres).' using errcode = '22023';
  end if;
  perform private.set_audit_context('contribution.amount_change', p_reason);
  update public.contributions set expected_amount = round(p_amount, 2) where id = c.id returning * into c;
  return c;
end $$;

-- Atualiza observações (sem efeito financeiro)
create or replace function public.update_contribution_notes(p_contribution_id uuid, p_notes text)
returns public.contributions
language plpgsql security definer set search_path = '' as $$
declare
  c public.contributions;
begin
  select * into c from public.contributions where id = p_contribution_id;
  if not found then
    raise exception 'Contribuição não encontrada.' using errcode = 'P0002';
  end if;
  perform private.assert_group_admin(c.group_id);
  perform private.set_audit_context('contribution.notes');
  update public.contributions set notes = nullif(trim(p_notes), '') where id = c.id returning * into c;
  return c;
end $$;

-- Marca como "atrasado" as pendências vencidas (preparado para agendamento via pg_cron)
create or replace function public.mark_overdue_contributions()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  if auth.uid() is not null and not private.is_superadmin() then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  perform private.set_audit_context('contribution.mark_overdue');
  update public.contributions set status = 'overdue'
   where status = 'pending' and due_date < private.today_sp();
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- ---------------------------------------------------------------------
-- Participantes: mudança de situação
-- ---------------------------------------------------------------------
create or replace function public.set_member_status(
  p_member_id uuid, p_status public.member_status, p_reason text,
  p_cancel_future boolean default true
) returns public.group_members
language plpgsql security definer set search_path = '' as $$
declare
  m public.group_members;
begin
  select * into m from public.group_members where id = p_member_id for update;
  if not found then
    raise exception 'Participante não encontrado.' using errcode = 'P0002';
  end if;
  perform private.assert_group_admin(m.group_id);
  perform private.assert_group_writable(m.group_id);
  if p_reason is null or char_length(trim(p_reason)) < 5 then
    raise exception 'Informe o motivo (mínimo de 5 caracteres).' using errcode = '22023';
  end if;
  perform private.set_audit_context('member.status_' || p_status::text, p_reason);

  update public.group_members set status = p_status,
         left_at = case when p_status in ('left', 'removed') then private.today_sp() else null end
   where id = m.id returning * into m;

  if p_status in ('left', 'removed') and p_cancel_future then
    update public.contributions c
       set status = 'cancelled', cancelled_reason = 'Saída do participante: ' || trim(p_reason),
           cancelled_by = auth.uid(), cancelled_at = now()
     where c.member_id = m.id and c.status in ('pending', 'overdue') and c.due_date > private.today_sp()
       and not exists (select 1 from public.payments p where p.contribution_id = c.id and p.status = 'confirmed');
  end if;
  return m;
end $$;

create or replace function public.set_member_role(p_member_id uuid, p_role public.member_role)
returns public.group_members
language plpgsql security definer set search_path = '' as $$
declare
  m public.group_members;
  v_owner uuid;
begin
  select * into m from public.group_members where id = p_member_id for update;
  if not found then
    raise exception 'Participante não encontrado.' using errcode = 'P0002';
  end if;
  select owner_id into v_owner from public.groups where id = m.group_id;
  if v_owner is distinct from auth.uid() then
    raise exception 'Somente o responsável pelo grupo pode alterar administradores.' using errcode = '42501';
  end if;
  if p_role = 'admin' and m.user_id is null then
    raise exception 'Somente participantes com conta vinculada podem ser administradores.' using errcode = '22023';
  end if;
  perform private.set_audit_context('member.role_' || p_role::text);
  update public.group_members set role = p_role where id = m.id returning * into m;
  return m;
end $$;

-- ---------------------------------------------------------------------
-- Convites por link exclusivo
-- ---------------------------------------------------------------------
create or replace function public.create_invitation(p_member_id uuid, p_email text default null, p_days integer default 14)
returns public.group_invitations
language plpgsql security definer set search_path = '' as $$
declare
  m public.group_members;
  inv public.group_invitations;
begin
  select * into m from public.group_members where id = p_member_id;
  if not found then
    raise exception 'Participante não encontrado.' using errcode = 'P0002';
  end if;
  perform private.assert_group_admin(m.group_id);
  perform private.assert_group_writable(m.group_id);
  if m.user_id is not null then
    raise exception 'Este participante já possui conta vinculada.' using errcode = '22023';
  end if;
  if m.status <> 'active' then
    raise exception 'Somente participantes ativos podem ser convidados.' using errcode = '22023';
  end if;
  if p_days is null or p_days not between 1 and 60 then
    raise exception 'Validade do convite deve ficar entre 1 e 60 dias.' using errcode = '22023';
  end if;

  perform private.set_audit_context('invitation.create');
  -- Revoga convites pendentes anteriores do mesmo participante
  update public.group_invitations set status = 'revoked'
   where member_id = m.id and status = 'pending';

  insert into public.group_invitations (group_id, member_id, token, email, invited_by, expires_at)
  values (m.group_id, m.id,
          replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
          coalesce(nullif(lower(trim(p_email)), ''), m.email), auth.uid(),
          now() + make_interval(days => p_days))
  returning * into inv;
  return inv;
end $$;

create or replace function public.revoke_invitation(p_invitation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  inv public.group_invitations;
begin
  select * into inv from public.group_invitations where id = p_invitation_id;
  if not found then
    raise exception 'Convite não encontrado.' using errcode = 'P0002';
  end if;
  perform private.assert_group_admin(inv.group_id);
  if inv.status <> 'pending' then
    raise exception 'Somente convites pendentes podem ser revogados.' using errcode = '22023';
  end if;
  perform private.set_audit_context('invitation.revoke');
  update public.group_invitations set status = 'revoked' where id = inv.id;
end $$;

-- Pré-visualização do convite (nome do grupo e do participante), sem dados sensíveis
create or replace function public.get_invitation(p_token text)
returns table (
  invitation_id uuid, group_id uuid, group_name text, group_description text,
  member_name text, inviter_name text, status public.invitation_status,
  expires_at timestamptz, contribution_amount numeric, periodicity public.periodicity
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Entre na sua conta para visualizar o convite.' using errcode = '42501';
  end if;
  return query
  select i.id, g.id, g.name, g.description, m.display_name, p.full_name,
         case when i.status = 'pending' and i.expires_at < now() then 'expired'::public.invitation_status else i.status end,
         i.expires_at, g.contribution_amount, g.periodicity
  from public.group_invitations i
  join public.groups g on g.id = i.group_id
  join public.group_members m on m.id = i.member_id
  left join public.profiles p on p.id = i.invited_by
  where i.token = p_token;
end $$;

create or replace function public.accept_invitation(p_token text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  inv public.group_invitations;
  m public.group_members;
  v_name text;
begin
  if auth.uid() is null then
    raise exception 'Entre na sua conta para aceitar o convite.' using errcode = '42501';
  end if;
  if not private.is_active_account() then
    raise exception 'Conta suspensa.' using errcode = '42501';
  end if;
  select * into inv from public.group_invitations where token = p_token for update;
  if not found then
    raise exception 'Convite inválido.' using errcode = 'P0002';
  end if;
  if inv.status <> 'pending' then
    raise exception 'Este convite não está mais disponível.' using errcode = '22023';
  end if;
  if inv.expires_at < now() then
    update public.group_invitations set status = 'expired' where id = inv.id;
    raise exception 'Este convite expirou. Solicite um novo link ao administrador.' using errcode = '22023';
  end if;
  if exists (select 1 from public.group_members where group_id = inv.group_id and user_id = auth.uid()) then
    raise exception 'Você já faz parte deste grupo.' using errcode = '22023';
  end if;
  select * into m from public.group_members where id = inv.member_id for update;
  if m.user_id is not null then
    raise exception 'Esta vaga já foi vinculada a outra conta.' using errcode = '22023';
  end if;

  perform private.set_audit_context('invitation.accept');
  update public.group_members set user_id = auth.uid() where id = m.id;
  update public.group_invitations
     set status = 'accepted', accepted_at = now(), accepted_by = auth.uid()
   where id = inv.id;

  select full_name into v_name from public.profiles where id = auth.uid();
  insert into public.notifications (user_id, group_id, type, title, body, link)
  select distinct a.user_id, inv.group_id, 'invitation.accepted', 'Convite aceito',
         coalesce(nullif(v_name, ''), 'Um participante') || ' aceitou o convite para a vaga de ' || m.display_name || '.',
         '/app/grupos/' || inv.group_id || '?aba=participantes'
  from public.group_members a
  where a.group_id = inv.group_id and a.role = 'admin' and a.status = 'active' and a.user_id is not null;

  return inv.group_id;
end $$;

-- ---------------------------------------------------------------------
-- Regras do grupo (nova versão a cada alteração)
-- ---------------------------------------------------------------------
create or replace function public.publish_group_rules(p_group_id uuid, p_title text, p_content text, p_change_note text default null)
returns public.group_rules
language plpgsql security definer set search_path = '' as $$
declare
  r public.group_rules;
  v_version integer;
begin
  perform private.assert_group_admin(p_group_id);
  perform private.assert_group_writable(p_group_id);
  select coalesce(max(version), 0) + 1 into v_version from public.group_rules where group_id = p_group_id;
  perform private.set_audit_context(case when v_version = 1 then 'rules.create' else 'rules.update' end, p_change_note);
  insert into public.group_rules (group_id, version, title, content, change_note, created_by)
  values (p_group_id, v_version, trim(p_title), p_content, nullif(trim(p_change_note), ''), auth.uid())
  returning * into r;

  perform private.notify_group_members(p_group_id, 'rules.updated', 'Regras do grupo atualizadas',
    'Foi publicada a versão ' || v_version || ' das regras do grupo.', '/app/grupos/' || p_group_id || '?aba=regras');
  return r;
end $$;

-- ---------------------------------------------------------------------
-- Movimentações manuais (despesas, valores destinados, ajustes)
-- ---------------------------------------------------------------------
create or replace function public.register_transaction(
  p_group_id uuid,
  p_type public.transaction_type,
  p_amount numeric,
  p_occurred_on date,
  p_description text,
  p_member_id uuid default null,
  p_contemplation_id uuid default null
) returns public.transactions
language plpgsql security definer set search_path = '' as $$
declare
  t public.transactions;
  v_dir public.transaction_direction;
begin
  perform private.assert_group_admin(p_group_id);
  perform private.assert_group_writable(p_group_id);
  if p_type not in ('expense', 'payout', 'adjustment_in', 'adjustment_out') then
    raise exception 'Tipo de movimentação não permitido nesta operação.' using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Informe um valor maior que zero.' using errcode = '22023';
  end if;
  if p_occurred_on is null or p_occurred_on > private.today_sp() then
    raise exception 'A data da movimentação não pode estar no futuro.' using errcode = '22023';
  end if;
  if p_description is null or char_length(trim(p_description)) < 3 then
    raise exception 'Descreva a movimentação.' using errcode = '22023';
  end if;
  if p_member_id is not null and not exists (
    select 1 from public.group_members where id = p_member_id and group_id = p_group_id) then
    raise exception 'Participante inválido para este grupo.' using errcode = '22023';
  end if;
  if p_contemplation_id is not null and not exists (
    select 1 from public.contemplations where id = p_contemplation_id and group_id = p_group_id) then
    raise exception 'Contemplação inválida para este grupo.' using errcode = '22023';
  end if;
  if p_type = 'payout' and p_contemplation_id is null then
    raise exception 'Valores destinados devem estar vinculados a uma contemplação.' using errcode = '22023';
  end if;

  v_dir := case when p_type = 'adjustment_in' then 'in' else 'out' end;
  perform private.set_audit_context('transaction.' || p_type::text, p_description);

  insert into public.transactions (group_id, member_id, contemplation_id, type, direction, amount,
                                   occurred_on, description, created_by)
  values (p_group_id,
          coalesce(p_member_id, (select member_id from public.contemplations where id = p_contemplation_id)),
          p_contemplation_id, p_type, v_dir, round(p_amount, 2), p_occurred_on, trim(p_description), auth.uid())
  returning * into t;

  if p_type = 'payout' then
    update public.contemplations set status = 'paid_out'
     where id = p_contemplation_id and status in ('scheduled', 'contemplated');
  end if;
  return t;
end $$;

create or replace function public.reverse_transaction(p_transaction_id uuid, p_reason text)
returns public.transactions
language plpgsql security definer set search_path = '' as $$
declare
  t public.transactions;
  r public.transactions;
begin
  select * into t from public.transactions where id = p_transaction_id;
  if not found then
    raise exception 'Movimentação não encontrada.' using errcode = 'P0002';
  end if;
  perform private.assert_group_admin(t.group_id);
  perform private.assert_group_writable(t.group_id);
  if t.type = 'reversal' then
    raise exception 'Um estorno não pode ser estornado.' using errcode = '22023';
  end if;
  if t.type = 'contribution' then
    raise exception 'Para estornar uma contribuição, estorne o pagamento correspondente.' using errcode = '22023';
  end if;
  if exists (select 1 from public.transactions where reverses_id = t.id) then
    raise exception 'Esta movimentação já foi estornada.' using errcode = '22023';
  end if;
  if p_reason is null or char_length(trim(p_reason)) < 5 then
    raise exception 'Informe o motivo do estorno (mínimo de 5 caracteres).' using errcode = '22023';
  end if;
  perform private.set_audit_context('transaction.reverse', p_reason);
  insert into public.transactions (group_id, member_id, contemplation_id, reverses_id, type, direction,
                                   amount, occurred_on, description, created_by)
  values (t.group_id, t.member_id, t.contemplation_id, t.id, 'reversal',
          case when t.direction = 'in' then 'out'::public.transaction_direction else 'in'::public.transaction_direction end,
          t.amount, private.today_sp(), 'Estorno: ' || trim(p_reason), auth.uid())
  returning * into r;
  return r;
end $$;

-- ---------------------------------------------------------------------
-- Visão com situação efetiva (atrasado calculado pela data de hoje em SP)
-- ---------------------------------------------------------------------
create or replace view public.contributions_view
with (security_invoker = true) as
select
  c.*,
  case when c.status in ('pending', 'overdue') and c.due_date < private.today_sp() then 'overdue'
       when c.status = 'overdue' then 'pending'
       else c.status::text end as effective_status,
  coalesce((select sum(p.amount) from public.payments p
             where p.contribution_id = c.id and p.status = 'confirmed'), 0)::numeric(14,2) as paid_amount,
  m.display_name as member_name,
  s.period_number
from public.contributions c
join public.group_members m on m.id = c.member_id
join public.contribution_schedules s on s.id = c.schedule_id;

-- ---------------------------------------------------------------------
-- Resumo financeiro calculado a partir dos registros
-- (NÃO representa dinheiro disponível em conta bancária)
-- ---------------------------------------------------------------------
create or replace function public.group_financial_summary(p_group_id uuid)
returns table (
  expected_total numeric, confirmed_total numeric, pending_total numeric, overdue_total numeric,
  expenses_total numeric, payouts_total numeric, adjustments_net numeric, reversals_net numeric,
  balance numeric, contributors integer, contributions_count integer, paid_count integer,
  pending_count integer, overdue_count integer
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (private.is_group_admin(p_group_id) or private.is_superadmin()
          or (private.is_group_member(p_group_id) and private.group_setting(p_group_id, 'financial_summary'))) then
    raise exception 'Acesso ao resumo financeiro não autorizado.' using errcode = '42501';
  end if;
  return query
  with c as (
    select cc.id, cc.expected_amount, cc.status, cc.due_date,
           coalesce((select sum(p.amount) from public.payments p
                      where p.contribution_id = cc.id and p.status = 'confirmed'), 0) as paid
    from public.contributions cc
    where cc.group_id = p_group_id and cc.status <> 'cancelled'
  ), t as (
    select tt.type, tt.direction, tt.amount, tt.reverses_id,
           (select r.type from public.transactions r where r.id = tt.reverses_id) as reversed_type
    from public.transactions tt where tt.group_id = p_group_id
  )
  select
    coalesce((select sum(expected_amount) from c), 0)::numeric,
    coalesce((select sum(paid) from c), 0)::numeric,
    coalesce((select sum(expected_amount - paid) from c where status <> 'paid' and due_date >= private.today_sp()), 0)::numeric,
    coalesce((select sum(expected_amount - paid) from c where status <> 'paid' and due_date < private.today_sp()), 0)::numeric,
    coalesce((select sum(case when type = 'expense' then amount
                              when type = 'reversal' and reversed_type = 'expense' then -amount else 0 end) from t), 0)::numeric,
    coalesce((select sum(case when type = 'payout' then amount
                              when type = 'reversal' and reversed_type = 'payout' then -amount else 0 end) from t), 0)::numeric,
    coalesce((select sum(case when type = 'adjustment_in' then amount when type = 'adjustment_out' then -amount
                              when type = 'reversal' and reversed_type = 'adjustment_in' then -amount
                              when type = 'reversal' and reversed_type = 'adjustment_out' then amount else 0 end) from t), 0)::numeric,
    coalesce((select sum(case when type = 'reversal' and reversed_type = 'contribution' then -amount else 0 end) from t), 0)::numeric,
    coalesce((select sum(case when direction = 'in' then amount else -amount end) from t), 0)::numeric,
    (select count(*)::int from public.group_members m
      where m.group_id = p_group_id and m.is_contributor and m.status in ('active', 'suspended')),
    (select count(*)::int from c),
    (select count(*)::int from c where status = 'paid'),
    (select count(*)::int from c where status <> 'paid' and due_date >= private.today_sp()),
    (select count(*)::int from c where status <> 'paid' and due_date < private.today_sp());
end $$;

-- ---------------------------------------------------------------------
-- Diretório do grupo: nomes visíveis aos participantes (sem e-mail/telefone)
-- ---------------------------------------------------------------------
create or replace function public.group_directory(p_group_id uuid)
returns table (
  member_id uuid, display_name text, role public.member_role, status public.member_status,
  quota_number integer, is_contributor boolean, is_me boolean, joined_at date
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (private.is_group_member(p_group_id) or private.is_superadmin()) then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  return query
  select m.id, m.display_name, m.role, m.status, m.quota_number, m.is_contributor,
         m.user_id is not distinct from auth.uid() and m.user_id is not null, m.joined_at
  from public.group_members m
  where m.group_id = p_group_id and m.status <> 'removed'
  order by m.quota_number nulls last, m.display_name;
end $$;

-- Quadro de adimplência para transparência (somente se o grupo autorizar)
create or replace function public.group_payment_board(p_group_id uuid)
returns table (member_id uuid, display_name text, period_number integer, competence date, effective_status text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (private.is_group_admin(p_group_id) or private.is_superadmin()
          or (private.is_group_member(p_group_id) and private.group_setting(p_group_id, 'payment_board'))) then
    raise exception 'O grupo não autorizou a exibição do quadro de pagamentos.' using errcode = '42501';
  end if;
  return query
  select m.id, m.display_name, s.period_number, c.competence,
         case when c.status in ('pending', 'overdue') and c.due_date < private.today_sp() then 'overdue'
              when c.status = 'overdue' then 'pending'
              else c.status::text end
  from public.contributions c
  join public.group_members m on m.id = c.member_id
  join public.contribution_schedules s on s.id = c.schedule_id
  where c.group_id = p_group_id and c.status <> 'cancelled'
  order by s.period_number, m.display_name;
end $$;

-- ---------------------------------------------------------------------
-- Lembretes de vencimento (preparado para agendamento via pg_cron/Edge Function)
-- Gera notificações in-app; integrações de e-mail/WhatsApp ainda não existem.
-- ---------------------------------------------------------------------
create or replace function public.generate_due_reminders(p_days_ahead integer default 3)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  if auth.uid() is not null and not private.is_superadmin() then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  insert into public.notifications (user_id, group_id, type, title, body, link, dedupe_key)
  select m.user_id, c.group_id,
         case when c.due_date < private.today_sp() then 'contribution.overdue' else 'contribution.due_soon' end,
         case when c.due_date < private.today_sp() then 'Contribuição em atraso' else 'Vencimento próximo' end,
         g.name || ': contribuição de ' || to_char(c.competence, 'MM/YYYY') || ' com vencimento em ' || to_char(c.due_date, 'DD/MM/YYYY') || '.',
         '/app/grupos/' || c.group_id,
         'due:' || c.id || ':' || case when c.due_date < private.today_sp() then 'overdue' else 'soon' end
  from public.contributions c
  join public.group_members m on m.id = c.member_id and m.user_id is not null and m.status = 'active'
  join public.groups g on g.id = c.group_id and g.status = 'active'
  where c.status in ('pending', 'overdue')
    and c.due_date <= private.today_sp() + p_days_ahead
  on conflict do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- ---------------------------------------------------------------------
-- Notificações: marcar como lidas
-- ---------------------------------------------------------------------
create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  update public.notifications set read_at = now()
   where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids));
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- ---------------------------------------------------------------------
-- Superadministração
-- ---------------------------------------------------------------------
create or replace function private.assert_superadmin()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_superadmin() then
    raise exception 'Acesso restrito ao superadministrador da plataforma.' using errcode = '42501';
  end if;
end $$;

create or replace function public.admin_set_account_status(p_user_id uuid, p_status public.account_status, p_reason text)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  pr public.profiles;
begin
  perform private.assert_superadmin();
  if p_user_id = auth.uid() then
    raise exception 'Você não pode alterar a situação da sua própria conta.' using errcode = '22023';
  end if;
  if p_reason is null or char_length(trim(p_reason)) < 10 then
    raise exception 'Informe o motivo conforme as regras de suspensão (mínimo de 10 caracteres).' using errcode = '22023';
  end if;
  perform private.set_audit_context('account.' || p_status::text, p_reason);
  update public.profiles
     set account_status = p_status,
         suspended_reason = case when p_status = 'suspended' then trim(p_reason) else null end,
         suspended_at = case when p_status = 'suspended' then now() else null end
   where id = p_user_id
  returning * into pr;
  if not found then
    raise exception 'Usuário não encontrado.' using errcode = 'P0002';
  end if;
  return pr;
end $$;

create or replace function public.admin_update_subscription(
  p_user_id uuid, p_plan_code text, p_status public.subscription_status,
  p_custom_max_groups integer default null, p_custom_max_participants integer default null,
  p_notes text default null
) returns public.subscriptions
language plpgsql security definer set search_path = '' as $$
declare
  s public.subscriptions;
begin
  perform private.assert_superadmin();
  perform private.set_audit_context('subscription.update', p_notes);
  update public.subscriptions
     set plan_code = p_plan_code, status = p_status,
         custom_max_groups = p_custom_max_groups, custom_max_participants = p_custom_max_participants,
         notes = nullif(trim(p_notes), '')
   where user_id = p_user_id
  returning * into s;
  if not found then
    raise exception 'Assinatura não encontrada.' using errcode = 'P0002';
  end if;
  return s;
end $$;

create or replace function public.admin_platform_stats()
returns table (
  users_total integer, users_suspended integer, groups_active integer, groups_archived integer,
  members_total integer, contributions_total integer, payments_confirmed integer,
  new_users_30d integer, subscriptions_by_plan jsonb
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.assert_superadmin();
  return query select
    (select count(*)::int from public.profiles),
    (select count(*)::int from public.profiles where account_status = 'suspended'),
    (select count(*)::int from public.groups where status = 'active'),
    (select count(*)::int from public.groups where status = 'archived'),
    (select count(*)::int from public.group_members where is_contributor and status in ('active', 'suspended')),
    (select count(*)::int from public.contributions),
    (select count(*)::int from public.payments where status = 'confirmed'),
    (select count(*)::int from public.profiles where created_at > now() - interval '30 days'),
    (select coalesce(jsonb_object_agg(plan_code, n), '{}'::jsonb)
       from (select plan_code, count(*) as n from public.subscriptions group by plan_code) x);
end $$;

-- Lista de grupos para o superadministrador (com contagem de participantes)
create or replace function public.admin_list_groups()
returns table (
  id uuid, name text, status public.group_status, owner_id uuid, owner_name text, owner_email text,
  participants integer, contribution_amount numeric, periodicity public.periodicity, created_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.assert_superadmin();
  return query
  select g.id, g.name, g.status, g.owner_id, p.full_name, p.email,
         (select count(*)::int from public.group_members m
           where m.group_id = g.id and m.is_contributor and m.status in ('active', 'suspended')),
         g.contribution_amount, g.periodicity, g.created_at
  from public.groups g join public.profiles p on p.id = g.owner_id
  order by g.created_at desc;
end $$;
