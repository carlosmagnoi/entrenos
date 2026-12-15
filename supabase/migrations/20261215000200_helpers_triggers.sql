-- =====================================================================
-- EntreNós — Funções auxiliares, gatilhos de integridade, limites de plano
-- e trilha de auditoria.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Funções de autorização (SECURITY DEFINER para evitar recursão de RLS)
-- ---------------------------------------------------------------------
create or replace function private.is_superadmin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and platform_role = 'superadmin' and account_status = 'active'
  )
$$;

create or replace function private.is_active_account()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and account_status = 'active')
$$;

create or replace function private.is_group_admin(p_group_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.groups g
    where g.id = p_group_id and g.owner_id = auth.uid()
  ) or exists (
    select 1 from public.group_members m
    where m.group_id = p_group_id and m.user_id = auth.uid()
      and m.role = 'admin' and m.status = 'active'
  )
$$;

create or replace function private.is_group_member(p_group_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_group_admin(p_group_id) or exists (
    select 1 from public.group_members m
    where m.group_id = p_group_id and m.user_id = auth.uid()
      and m.status in ('active', 'suspended', 'left')
  )
$$;

create or replace function private.is_my_member(p_member_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members m where m.id = p_member_id and m.user_id = auth.uid())
$$;

-- Administra algum grupo em que o perfil informado participa?
create or replace function private.admin_shares_group_with(p_profile_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members m
    where m.user_id = p_profile_id and private.is_group_admin(m.group_id)
  )
$$;

create or replace function private.group_setting(p_group_id uuid, p_setting text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case p_setting
    when 'financial_summary' then g.show_financial_summary
    when 'payment_board' then g.show_payment_board
    else false end
  from public.groups g where g.id = p_group_id
$$;

-- Lança erro padronizado se o usuário não administra o grupo.
create or replace function private.assert_group_admin(p_group_id uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Autenticação necessária.' using errcode = '42501';
  end if;
  if not private.is_active_account() then
    raise exception 'Conta suspensa. Operação não permitida.' using errcode = '42501';
  end if;
  if not private.is_group_admin(p_group_id) then
    raise exception 'Apenas administradores do grupo podem realizar esta operação.' using errcode = '42501';
  end if;
end $$;

create or replace function private.assert_group_writable(p_group_id uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select 1 from public.groups where id = p_group_id and status = 'archived') then
    raise exception 'Grupo arquivado: reative o grupo para realizar alterações.' using errcode = '22023';
  end if;
end $$;

-- Contexto de auditoria definido por funções RPC (ação semântica + motivo)
create or replace function private.set_audit_context(p_action text, p_reason text default null)
returns void language sql volatile set search_path = '' as $$
  select set_config('entrenos.action', coalesce(p_action, ''), true),
         set_config('entrenos.reason', coalesce(p_reason, ''), true);
$$;

-- ---------------------------------------------------------------------
-- updated_at
-- ---------------------------------------------------------------------
create or replace function private.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger trg_profiles_touch       before update on public.profiles       for each row execute function private.touch_updated_at();
create trigger trg_subscriptions_touch  before update on public.subscriptions  for each row execute function private.touch_updated_at();
create trigger trg_plans_touch          before update on public.plans          for each row execute function private.touch_updated_at();
create trigger trg_groups_touch         before update on public.groups         for each row execute function private.touch_updated_at();
create trigger trg_members_touch        before update on public.group_members  for each row execute function private.touch_updated_at();
create trigger trg_contributions_touch  before update on public.contributions  for each row execute function private.touch_updated_at();
create trigger trg_contemplations_touch before update on public.contemplations for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------
-- Novo usuário: cria perfil e assinatura gratuita
-- ---------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    new.email
  )
  on conflict (id) do nothing;

  insert into public.subscriptions (user_id, plan_code, status, current_period_start)
  values (new.id, 'free', 'active', private.today_sp())
  on conflict (user_id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create or replace function private.handle_user_email_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end $$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function private.handle_user_email_change();

-- ---------------------------------------------------------------------
-- Limites de plano (aplicados no banco)
-- ---------------------------------------------------------------------
create or replace function private.account_limits(p_user_id uuid)
returns table (
  plan_code text, plan_name text,
  max_groups integer, max_participants integer,
  used_groups integer, used_participants integer
)
language sql stable security definer set search_path = '' as $$
  select p.code, p.name,
         coalesce(s.custom_max_groups, p.max_groups),
         coalesce(s.custom_max_participants, p.max_participants),
         (select count(*)::int from public.groups g where g.owner_id = p_user_id and g.status = 'active'),
         (select count(*)::int from public.group_members m
            join public.groups g on g.id = m.group_id
           where g.owner_id = p_user_id and g.status = 'active'
             and m.is_contributor and m.status in ('active', 'suspended'))
  from public.subscriptions s
  join public.plans p on p.code = s.plan_code
  where s.user_id = p_user_id
$$;

-- Versão exposta: o próprio usuário ou o superadmin
create or replace function public.get_account_limits(p_user_id uuid default null)
returns table (
  plan_code text, plan_name text,
  max_groups integer, max_participants integer,
  used_groups integer, used_participants integer
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := coalesce(p_user_id, auth.uid());
begin
  if v_user is distinct from auth.uid() and not private.is_superadmin() then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  return query select * from private.account_limits(v_user);
end $$;

create or replace function private.enforce_group_limits()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_limits record;
begin
  -- Só verifica ao criar grupo ou ao reativar um grupo arquivado
  if tg_op = 'UPDATE' and not (old.status = 'archived' and new.status = 'active') then
    return new;
  end if;
  select * into v_limits from private.account_limits(new.owner_id);
  if v_limits is null then
    raise exception 'Conta sem assinatura ativa.' using errcode = '23514';
  end if;
  if v_limits.max_groups is not null and v_limits.used_groups >= v_limits.max_groups then
    raise exception 'Limite de grupos do plano % atingido (%). Arquive um grupo ou altere o plano.',
      v_limits.plan_name, v_limits.max_groups using errcode = '23514';
  end if;
  return new;
end $$;

create trigger trg_groups_limits
  before insert or update of status on public.groups
  for each row execute function private.enforce_group_limits();

create or replace function private.enforce_member_limits()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_group public.groups;
  v_limits record;
  v_in_group integer;
begin
  if not new.is_contributor or new.status not in ('active', 'suspended') then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.is_contributor and old.status in ('active', 'suspended') then
    return new; -- já contabilizado
  end if;

  select * into v_group from public.groups where id = new.group_id;

  select count(*) into v_in_group from public.group_members
   where group_id = new.group_id and is_contributor and status in ('active', 'suspended')
     and id <> new.id;
  if v_in_group >= v_group.max_participants then
    raise exception 'O grupo já possui o número máximo de participantes (%).', v_group.max_participants
      using errcode = '23514';
  end if;

  select * into v_limits from private.account_limits(v_group.owner_id);
  if v_limits.max_participants is not null and v_limits.used_participants >= v_limits.max_participants then
    raise exception 'Limite de participantes do plano % atingido (%).', v_limits.plan_name, v_limits.max_participants
      using errcode = '23514';
  end if;
  return new;
end $$;

create trigger trg_members_limits
  before insert or update of status, is_contributor on public.group_members
  for each row execute function private.enforce_member_limits();

-- ---------------------------------------------------------------------
-- Integridade de grupos
-- ---------------------------------------------------------------------
create or replace function private.groups_before_write()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.owner_id := coalesce(auth.uid(), new.owner_id);
    if auth.uid() is not null and not private.is_active_account() then
      raise exception 'Conta suspensa. Não é possível criar grupos.' using errcode = '42501';
    end if;
  else
    if new.owner_id <> old.owner_id then
      raise exception 'O responsável pelo grupo não pode ser alterado por esta operação.' using errcode = '42501';
    end if;
    if new.status = 'archived' and old.status <> 'archived' then
      new.archived_at := now();
    elsif new.status = 'active' and old.status = 'archived' then
      new.archived_at := null;
    end if;
  end if;
  return new;
end $$;

create trigger trg_groups_before_write
  before insert or update on public.groups
  for each row execute function private.groups_before_write();

-- O criador do grupo vira administrador automaticamente
create or replace function private.groups_after_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
  v_email text;
begin
  select full_name, email into v_name, v_email from public.profiles where id = new.owner_id;
  insert into public.group_members (group_id, user_id, role, status, is_contributor, display_name, email, joined_at)
  values (new.id, new.owner_id, 'admin', 'active', false,
          coalesce(nullif(v_name, ''), 'Administrador'), v_email, private.today_sp());
  return new;
end $$;

create trigger trg_groups_after_insert
  after insert on public.groups
  for each row execute function private.groups_after_insert();

-- ---------------------------------------------------------------------
-- Integridade de participantes
-- ---------------------------------------------------------------------
create or replace function private.members_before_write()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
begin
  select owner_id into v_owner from public.groups where id = new.group_id;
  if tg_op = 'UPDATE' then
    if new.group_id <> old.group_id then
      raise exception 'Não é permitido mover participante entre grupos.' using errcode = '42501';
    end if;
    if old.user_id = v_owner and (new.role <> 'admin' or new.status <> 'active') then
      raise exception 'O responsável pelo grupo deve permanecer como administrador ativo.' using errcode = '42501';
    end if;
    if new.status in ('left', 'removed') and old.status not in ('left', 'removed') then
      new.left_at := coalesce(new.left_at, private.today_sp());
    end if;
  end if;
  new.email := nullif(lower(trim(new.email)), '');
  new.display_name := trim(new.display_name);
  return new;
end $$;

create trigger trg_members_before_write
  before insert or update on public.group_members
  for each row execute function private.members_before_write();

-- ---------------------------------------------------------------------
-- Contemplações: preenche responsável e valida participante
-- ---------------------------------------------------------------------
create or replace function private.contemplations_before_write()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.group_members where id = new.member_id and group_id = new.group_id) then
    raise exception 'O participante informado não pertence a este grupo.' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' then
    new.registered_by := auth.uid();
  else
    if new.group_id <> old.group_id then
      raise exception 'Não é permitido mover contemplação entre grupos.' using errcode = '42501';
    end if;
    if old.status = 'cancelled' then
      raise exception 'Contemplação cancelada não pode ser alterada. Registre uma nova.' using errcode = '42501';
    end if;
    if old.status = 'paid_out' and new.status <> 'paid_out' then
      raise exception 'Contemplação com valor entregue não pode voltar de situação. Registre um estorno no financeiro.' using errcode = '42501';
    end if;
  end if;
  new.updated_by := auth.uid();
  return new;
end $$;

create trigger trg_contemplations_before_write
  before insert or update on public.contemplations
  for each row execute function private.contemplations_before_write();

-- ---------------------------------------------------------------------
-- Imutabilidade do histórico financeiro e de auditoria
-- ---------------------------------------------------------------------
create or replace function private.prevent_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Registros de % são imutáveis. Utilize cancelamento ou lançamento de correção.', tg_table_name
    using errcode = '42501';
end $$;

create trigger trg_transactions_immutable before update or delete on public.transactions
  for each row execute function private.prevent_change();
create trigger trg_audit_immutable before update or delete on public.audit_logs
  for each row execute function private.prevent_change();
create trigger trg_rules_immutable before update or delete on public.group_rules
  for each row execute function private.prevent_change();
create trigger trg_payments_no_delete before delete on public.payments
  for each row execute function private.prevent_change();
create trigger trg_contributions_no_delete before delete on public.contributions
  for each row execute function private.prevent_change();
create trigger trg_contemplations_no_delete before delete on public.contemplations
  for each row execute function private.prevent_change();

-- Pagamento: só pode passar de confirmado para estornado, sem alterar valores
create or replace function private.payments_before_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status = 'reversed' then
    raise exception 'Pagamento estornado não pode ser alterado.' using errcode = '42501';
  end if;
  if new.amount <> old.amount or new.contribution_id <> old.contribution_id or new.paid_on <> old.paid_on
     or new.group_id <> old.group_id or new.member_id <> old.member_id then
    raise exception 'Valores de pagamento confirmados não podem ser editados. Estorne e registre novamente.'
      using errcode = '42501';
  end if;
  return new;
end $$;

create trigger trg_payments_before_update before update on public.payments
  for each row execute function private.payments_before_update();

-- ---------------------------------------------------------------------
-- Trilha de auditoria genérica
-- ---------------------------------------------------------------------
create or replace function private.audit_row()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_id uuid;
  v_group uuid;
  v_action text;
begin
  if tg_op in ('UPDATE', 'DELETE') then v_old := to_jsonb(old) - 'updated_at'; end if;
  if tg_op in ('INSERT', 'UPDATE') then v_new := to_jsonb(new) - 'updated_at'; end if;
  if tg_op = 'UPDATE' and v_old = v_new then
    return new;
  end if;

  -- Não registrar o token do convite na auditoria
  if tg_table_name = 'group_invitations' then
    v_old := v_old - 'token';
    v_new := v_new - 'token';
  end if;

  v_id := coalesce(v_new ->> 'id', v_old ->> 'id')::uuid;
  v_group := case
    when tg_table_name = 'groups' then v_id
    else coalesce(v_new ->> 'group_id', v_old ->> 'group_id')::uuid
  end;
  v_action := coalesce(
    nullif(current_setting('entrenos.action', true), ''),
    tg_table_name || '.' || lower(tg_op)
  );

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, group_id, reason, old_data, new_data)
  values (auth.uid(), v_action, tg_table_name, v_id, v_group,
          nullif(current_setting('entrenos.reason', true), ''), v_old, v_new);
  return coalesce(new, old);
end $$;

create trigger trg_audit_groups         after insert or update on public.groups            for each row execute function private.audit_row();
create trigger trg_audit_members        after insert or update on public.group_members     for each row execute function private.audit_row();
create trigger trg_audit_invitations    after insert or update on public.group_invitations for each row execute function private.audit_row();
create trigger trg_audit_rules          after insert on public.group_rules                 for each row execute function private.audit_row();
create trigger trg_audit_schedules      after insert on public.contribution_schedules      for each row execute function private.audit_row();
create trigger trg_audit_contributions  after insert or update on public.contributions     for each row execute function private.audit_row();
create trigger trg_audit_payments       after insert or update on public.payments          for each row execute function private.audit_row();
create trigger trg_audit_contemplations after insert or update on public.contemplations    for each row execute function private.audit_row();
create trigger trg_audit_transactions   after insert on public.transactions                for each row execute function private.audit_row();
create trigger trg_audit_documents      after insert on public.documents                   for each row execute function private.audit_row();
create trigger trg_audit_subscriptions  after insert or update on public.subscriptions     for each row execute function private.audit_row();
create trigger trg_audit_plans          after insert or update on public.plans             for each row execute function private.audit_row();
create trigger trg_audit_profiles_admin after update of platform_role, account_status on public.profiles
  for each row execute function private.audit_row();

-- ---------------------------------------------------------------------
-- Notificações automáticas (in-app)
-- ---------------------------------------------------------------------
create or replace function private.notify_group_members(
  p_group_id uuid, p_type text, p_title text, p_body text, p_link text, p_dedupe text default null
) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, group_id, type, title, body, link, dedupe_key)
  select distinct m.user_id, p_group_id, p_type, p_title, p_body, p_link,
         case when p_dedupe is null then null else p_dedupe end
  from public.group_members m
  where m.group_id = p_group_id and m.user_id is not null and m.status = 'active'
  on conflict do nothing;
end $$;

create or replace function private.contemplations_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
begin
  if new.status = 'contemplated' and (tg_op = 'INSERT' or old.status is distinct from 'contemplated') then
    select display_name into v_name from public.group_members where id = new.member_id;
    perform private.notify_group_members(
      new.group_id, 'contemplation.registered',
      'Nova contemplação registrada',
      v_name || ' foi registrado(a) como contemplado(a) em ' || to_char(new.contemplated_on, 'DD/MM/YYYY') || '.',
      '/app/grupos/' || new.group_id || '?aba=contemplacoes',
      'contemplation:' || new.id
    );
  end if;
  return new;
end $$;

create trigger trg_contemplations_notify
  after insert or update of status on public.contemplations
  for each row execute function private.contemplations_notify();

create or replace function private.payments_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
  v_comp date;
begin
  select m.user_id into v_user from public.group_members m where m.id = new.member_id;
  select c.competence into v_comp from public.contributions c where c.id = new.contribution_id;
  if v_user is null then return new; end if;
  if tg_op = 'INSERT' then
    insert into public.notifications (user_id, group_id, type, title, body, link)
    values (v_user, new.group_id, 'payment.confirmed', 'Pagamento confirmado',
            'Seu pagamento referente a ' || to_char(v_comp, 'MM/YYYY') || ' foi confirmado pelo administrador.',
            '/app/grupos/' || new.group_id);
  elsif new.status = 'reversed' and old.status = 'confirmed' then
    insert into public.notifications (user_id, group_id, type, title, body, link)
    values (v_user, new.group_id, 'payment.reversed', 'Pagamento estornado',
            'O registro do pagamento referente a ' || to_char(v_comp, 'MM/YYYY') || ' foi estornado. Motivo: ' || coalesce(new.reversal_reason, '-'),
            '/app/grupos/' || new.group_id);
  end if;
  return new;
end $$;

create trigger trg_payments_notify
  after insert or update of status on public.payments
  for each row execute function private.payments_notify();
