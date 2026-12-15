-- =====================================================================
-- EntreNós — Esquema principal
-- Plataforma de ORGANIZAÇÃO e REGISTRO de grupos privados de contribuições.
-- A plataforma não custodia nem movimenta dinheiro: todos os valores aqui
-- são registros informados pelos administradores dos grupos.
-- =====================================================================

create schema if not exists private;
comment on schema private is 'Funções internas (não expostas pela API REST).';

-- ---------------------------------------------------------------------
-- Tipos enumerados
-- ---------------------------------------------------------------------
create type public.platform_role       as enum ('user', 'superadmin');
create type public.account_status      as enum ('active', 'suspended');
create type public.group_status        as enum ('active', 'archived');
create type public.member_role         as enum ('admin', 'participant');
create type public.member_status       as enum ('active', 'suspended', 'left', 'removed');
create type public.invitation_status   as enum ('pending', 'accepted', 'revoked', 'expired');
create type public.periodicity         as enum ('weekly', 'biweekly', 'monthly', 'bimonthly', 'quarterly');
create type public.contribution_status as enum ('pending', 'paid', 'overdue', 'cancelled');
create type public.payment_status      as enum ('confirmed', 'reversed');
create type public.payment_method      as enum ('pix', 'cash', 'transfer', 'boleto', 'card', 'other');
create type public.contemplation_method as enum ('draw_external', 'bid', 'predefined_order', 'agreement', 'other');
create type public.contemplation_status as enum ('scheduled', 'contemplated', 'paid_out', 'cancelled');
create type public.transaction_type    as enum ('contribution', 'expense', 'payout', 'adjustment_in', 'adjustment_out', 'reversal');
create type public.transaction_direction as enum ('in', 'out');
create type public.document_kind       as enum ('receipt', 'rules', 'report', 'other');
create type public.document_visibility as enum ('admins', 'members');
create type public.subscription_status as enum ('active', 'trialing', 'past_due', 'cancelled');

-- ---------------------------------------------------------------------
-- Utilitários de data (America/Sao_Paulo)
-- ---------------------------------------------------------------------
create or replace function private.today_sp()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

-- ---------------------------------------------------------------------
-- plans — catálogo de planos (dado de referência, não fictício)
-- ---------------------------------------------------------------------
create table public.plans (
  code              text primary key check (code ~ '^[a-z0-9_]+$'),
  name              text not null,
  description       text,
  max_groups        integer check (max_groups is null or max_groups >= 0),        -- null = personalizado
  max_participants  integer check (max_participants is null or max_participants >= 0),
  price_monthly     numeric(12,2) not null default 0 check (price_monthly >= 0),
  features          jsonb not null default '[]'::jsonb,
  is_custom         boolean not null default false,
  is_active         boolean not null default true,
  sort_order        integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- profiles — 1:1 com auth.users
-- ---------------------------------------------------------------------
create table public.profiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  full_name        text not null default '' check (char_length(full_name) <= 120),
  email            text,
  phone            text check (phone is null or char_length(phone) <= 30),
  avatar_url       text,
  platform_role    public.platform_role not null default 'user',
  account_status   public.account_status not null default 'active',
  suspended_reason text,
  suspended_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index profiles_email_idx on public.profiles (lower(email));

-- ---------------------------------------------------------------------
-- subscriptions — uma assinatura por conta (cobrança real NÃO implementada)
-- ---------------------------------------------------------------------
create table public.subscriptions (
  id                      uuid primary key default gen_random_uuid(),
  user_id                 uuid not null unique references public.profiles (id) on delete cascade,
  plan_code               text not null references public.plans (code),
  status                  public.subscription_status not null default 'active',
  custom_max_groups       integer check (custom_max_groups is null or custom_max_groups >= 0),
  custom_max_participants integer check (custom_max_participants is null or custom_max_participants >= 0),
  current_period_start    date,
  current_period_end      date,
  billing_provider        text,          -- preparado para integração futura (ex.: gateway)
  billing_reference       text,
  notes                   text,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);
create index subscriptions_plan_idx on public.subscriptions (plan_code);

-- ---------------------------------------------------------------------
-- groups
-- ---------------------------------------------------------------------
create table public.groups (
  id                     uuid primary key default gen_random_uuid(),
  owner_id               uuid not null references public.profiles (id) on delete restrict,
  name                   text not null check (char_length(name) between 3 and 80),
  description            text check (description is null or char_length(description) <= 1000),
  status                 public.group_status not null default 'active',
  max_participants       integer not null check (max_participants between 2 and 1000),
  contribution_amount    numeric(14,2) not null check (contribution_amount > 0),
  periodicity            public.periodicity not null default 'monthly',
  due_day                integer not null default 10 check (due_day between 1 and 31),
  start_date             date not null,
  duration_periods       integer not null check (duration_periods between 1 and 240),
  contemplation_method   public.contemplation_method not null default 'predefined_order',
  contemplation_notes    text check (contemplation_notes is null or char_length(contemplation_notes) <= 2000),
  show_financial_summary boolean not null default true,   -- participantes veem totais agregados
  show_payment_board     boolean not null default false,  -- participantes veem situação (pago/pendente) dos demais
  archived_at            timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index groups_owner_idx on public.groups (owner_id);
create index groups_status_idx on public.groups (status);

-- ---------------------------------------------------------------------
-- group_members — participantes do grupo (podem existir sem conta vinculada)
-- ---------------------------------------------------------------------
create table public.group_members (
  id              uuid primary key default gen_random_uuid(),
  group_id        uuid not null references public.groups (id) on delete restrict,
  user_id         uuid references public.profiles (id) on delete set null,
  role            public.member_role not null default 'participant',
  status          public.member_status not null default 'active',
  is_contributor  boolean not null default true,
  display_name    text not null check (char_length(display_name) between 2 and 120),
  email           text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone           text check (phone is null or char_length(phone) <= 30),
  quota_number    integer check (quota_number is null or quota_number > 0),
  joined_at       date not null default private.today_sp(),
  left_at         date,
  notes           text check (notes is null or char_length(notes) <= 1000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create unique index group_members_user_unique on public.group_members (group_id, user_id) where user_id is not null;
create unique index group_members_quota_unique on public.group_members (group_id, quota_number)
  where quota_number is not null and status in ('active', 'suspended');
create index group_members_group_idx on public.group_members (group_id, status);
create index group_members_user_idx on public.group_members (user_id);

-- ---------------------------------------------------------------------
-- group_invitations — convite por link exclusivo
-- ---------------------------------------------------------------------
create table public.group_invitations (
  id           uuid primary key default gen_random_uuid(),
  group_id     uuid not null references public.groups (id) on delete restrict,
  member_id    uuid not null references public.group_members (id) on delete restrict,
  token        text not null unique,
  email        text,
  status       public.invitation_status not null default 'pending',
  invited_by   uuid references public.profiles (id) on delete set null,
  expires_at   timestamptz not null default now() + interval '14 days',
  accepted_at  timestamptz,
  accepted_by  uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index group_invitations_group_idx on public.group_invitations (group_id, status);
create index group_invitations_member_idx on public.group_invitations (member_id);

-- ---------------------------------------------------------------------
-- group_rules — regras versionadas (nunca sobrescritas)
-- ---------------------------------------------------------------------
create table public.group_rules (
  id          uuid primary key default gen_random_uuid(),
  group_id    uuid not null references public.groups (id) on delete restrict,
  version     integer not null,
  title       text not null check (char_length(title) between 3 and 120),
  content     text not null check (char_length(content) between 1 and 20000),
  change_note text,
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (group_id, version)
);

-- ---------------------------------------------------------------------
-- contribution_schedules — calendário de competências do grupo
-- ---------------------------------------------------------------------
create table public.contribution_schedules (
  id            uuid primary key default gen_random_uuid(),
  group_id      uuid not null references public.groups (id) on delete restrict,
  period_number integer not null check (period_number > 0),
  competence    date not null,
  due_date      date not null,
  created_at    timestamptz not null default now(),
  unique (group_id, period_number)
);
create index contribution_schedules_due_idx on public.contribution_schedules (group_id, due_date);

-- ---------------------------------------------------------------------
-- contributions — obrigação de contribuição por participante e competência
-- ---------------------------------------------------------------------
create table public.contributions (
  id               uuid primary key default gen_random_uuid(),
  group_id         uuid not null references public.groups (id) on delete restrict,
  schedule_id      uuid not null references public.contribution_schedules (id) on delete restrict,
  member_id        uuid not null references public.group_members (id) on delete restrict,
  competence       date not null,
  expected_amount  numeric(14,2) not null check (expected_amount > 0),
  due_date         date not null,
  paid_at          date,
  status           public.contribution_status not null default 'pending',
  notes            text check (notes is null or char_length(notes) <= 1000),
  cancelled_reason text,
  cancelled_by     uuid references public.profiles (id) on delete set null,
  cancelled_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (schedule_id, member_id)
);
create index contributions_group_due_idx on public.contributions (group_id, due_date);
create index contributions_member_idx on public.contributions (member_id, due_date);
create index contributions_status_idx on public.contributions (group_id, status);

-- ---------------------------------------------------------------------
-- documents — metadados de arquivos no Supabase Storage (bucket "documents")
-- ---------------------------------------------------------------------
create table public.documents (
  id              uuid primary key default gen_random_uuid(),
  group_id        uuid not null references public.groups (id) on delete restrict,
  uploaded_by     uuid references public.profiles (id) on delete set null,
  member_id       uuid references public.group_members (id) on delete restrict,
  contribution_id uuid references public.contributions (id) on delete restrict,
  kind            public.document_kind not null default 'other',
  visibility      public.document_visibility not null default 'admins',
  title           text not null check (char_length(title) between 1 and 160),
  storage_path    text not null unique,
  mime_type       text,
  size_bytes      bigint check (size_bytes is null or size_bytes >= 0),
  created_at      timestamptz not null default now()
);
create index documents_group_idx on public.documents (group_id, kind);
create index documents_contribution_idx on public.documents (contribution_id);

-- ---------------------------------------------------------------------
-- payments — confirmações de pagamento (ação explícita do administrador)
-- ---------------------------------------------------------------------
create table public.payments (
  id               uuid primary key default gen_random_uuid(),
  contribution_id  uuid not null references public.contributions (id) on delete restrict,
  group_id         uuid not null references public.groups (id) on delete restrict,
  member_id        uuid not null references public.group_members (id) on delete restrict,
  amount           numeric(14,2) not null check (amount > 0),
  paid_on          date not null,
  method           public.payment_method not null default 'pix',
  receipt_document_id uuid references public.documents (id) on delete restrict,
  status           public.payment_status not null default 'confirmed',
  notes            text check (notes is null or char_length(notes) <= 1000),
  confirmed_by     uuid references public.profiles (id) on delete set null,
  confirmed_at     timestamptz not null default now(),
  reversed_by      uuid references public.profiles (id) on delete set null,
  reversed_at      timestamptz,
  reversal_reason  text,
  created_at       timestamptz not null default now()
);
create index payments_contribution_idx on public.payments (contribution_id);
create index payments_group_idx on public.payments (group_id, paid_on);
create index payments_member_idx on public.payments (member_id);

-- ---------------------------------------------------------------------
-- contemplations — registro de contemplações (sem sorteio automático)
-- ---------------------------------------------------------------------
create table public.contemplations (
  id               uuid primary key default gen_random_uuid(),
  group_id         uuid not null references public.groups (id) on delete restrict,
  member_id        uuid not null references public.group_members (id) on delete restrict,
  period_number    integer check (period_number is null or period_number > 0),
  scheduled_date   date,
  contemplated_on  date,
  expected_amount  numeric(14,2) not null check (expected_amount >= 0),
  status           public.contemplation_status not null default 'scheduled',
  method           public.contemplation_method not null,
  notes            text check (notes is null or char_length(notes) <= 2000),
  cancelled_reason text,
  registered_by    uuid references public.profiles (id) on delete set null,
  updated_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (status <> 'contemplated' or contemplated_on is not null),
  check (status <> 'cancelled' or cancelled_reason is not null)
);
create index contemplations_group_idx on public.contemplations (group_id, scheduled_date);
create index contemplations_member_idx on public.contemplations (member_id);

-- ---------------------------------------------------------------------
-- transactions — livro de movimentações registradas (imutável)
-- Saldo calculado = soma(in) - soma(out). NÃO representa saldo bancário.
-- ---------------------------------------------------------------------
create table public.transactions (
  id               uuid primary key default gen_random_uuid(),
  group_id         uuid not null references public.groups (id) on delete restrict,
  member_id        uuid references public.group_members (id) on delete restrict,
  contribution_id  uuid references public.contributions (id) on delete restrict,
  payment_id       uuid references public.payments (id) on delete restrict,
  contemplation_id uuid references public.contemplations (id) on delete restrict,
  reverses_id      uuid unique references public.transactions (id) on delete restrict,
  type             public.transaction_type not null,
  direction        public.transaction_direction not null,
  amount           numeric(14,2) not null check (amount > 0),
  occurred_on      date not null,
  description      text not null check (char_length(description) between 1 and 300),
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  check (
    (type in ('contribution', 'adjustment_in') and direction = 'in') or
    (type in ('expense', 'payout', 'adjustment_out') and direction = 'out') or
    (type = 'reversal' and reverses_id is not null)
  )
);
create index transactions_group_date_idx on public.transactions (group_id, occurred_on desc);
create index transactions_member_idx on public.transactions (member_id);
create index transactions_type_idx on public.transactions (group_id, type);

-- ---------------------------------------------------------------------
-- notifications — notificações internas (in-app)
-- ---------------------------------------------------------------------
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  group_id   uuid references public.groups (id) on delete cascade,
  type       text not null,
  title      text not null,
  body       text,
  link       text,
  dedupe_key text,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, read_at, created_at desc);
create unique index notifications_dedupe_idx on public.notifications (user_id, dedupe_key) where dedupe_key is not null;

-- ---------------------------------------------------------------------
-- audit_logs — trilha de auditoria (somente inserção)
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid,                  -- sem FK: o histórico sobrevive à remoção do usuário
  action      text not null,
  entity_type text not null,
  entity_id   uuid,
  group_id    uuid,
  reason      text,
  old_data    jsonb,
  new_data    jsonb,
  created_at  timestamptz not null default now()
);
create index audit_logs_group_idx on public.audit_logs (group_id, created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);
create index audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);
create index audit_logs_created_idx on public.audit_logs (created_at desc);

-- ---------------------------------------------------------------------
-- Planos iniciais (dado de referência da plataforma)
-- ---------------------------------------------------------------------
insert into public.plans (code, name, description, max_groups, max_participants, price_monthly, features, is_custom, sort_order) values
  ('free',         'Gratuito',     'Para começar a organizar um grupo.',          1,    10,  0, '["1 grupo","Até 10 participantes","Funcionalidades básicas"]', false, 1),
  ('basic',        'Básico',       'Para quem organiza alguns grupos.',           3,    50,  0, '["Até 3 grupos","Até 50 participantes","Relatórios em PDF e CSV"]', false, 2),
  ('professional', 'Profissional', 'Para organizadores com vários grupos.',       10,   200, 0, '["Até 10 grupos","Até 200 participantes","Relatórios e auditoria completos"]', false, 3),
  ('advanced',     'Avançado',     'Limites personalizados sob consulta.',        null, null, 0, '["Limites personalizados","Atendimento dedicado"]', true, 4);
