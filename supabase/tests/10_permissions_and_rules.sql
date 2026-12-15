-- =====================================================================
-- Testes de permissões (RLS), isolamento entre grupos e regras de negócio.
-- Executado por scripts/db-test.sh em um PostgreSQL local com stub do Supabase.
-- Os usuários abaixo existem apenas neste banco de teste temporário.
-- =====================================================================
\set ON_ERROR_STOP 1

create schema tests;
grant usage on schema tests to authenticated;

create function tests.ok(p_cond boolean, p_msg text) returns void language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_msg; end if;
  raise notice 'ok - %', p_msg;
end $$;

-- Executa SQL e exige que falhe
create function tests.throws(p_sql text, p_msg text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    raise notice 'ok - % (erro esperado: %)', p_msg, sqlerrm;
    return;
  end;
  raise exception 'FALHOU: % (deveria ter falhado)', p_msg;
end $$;

create function tests.login(p_email text) returns void language plpgsql as $$
declare v uuid;
begin
  select id into v from auth.users where email = p_email;
  perform set_config('request.jwt.claims', json_build_object('sub', v, 'role', 'authenticated')::text, false);
end $$;

grant execute on all functions in schema tests to authenticated;

-- Usuários de teste
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'alice@teste.local', '{"full_name":"Alice Admin"}'),
  ('00000000-0000-0000-0000-00000000000b', 'bob@teste.local',   '{"full_name":"Bob Participante"}'),
  ('00000000-0000-0000-0000-00000000000c', 'carol@teste.local', '{"full_name":"Carol Outra"}'),
  ('00000000-0000-0000-0000-00000000000e', 'erin@teste.local',  '{"full_name":"Erin Super"}');
update public.profiles set platform_role = 'superadmin' where email = 'erin@teste.local';

select tests.ok((select count(*) from public.profiles) = 4, 'perfis criados automaticamente');
select tests.ok((select count(*) from public.subscriptions where plan_code = 'free') = 4, 'assinatura gratuita criada');

-- =====================================================================
-- Alice cria grupo e participantes
-- =====================================================================
select tests.login('alice@teste.local');
set role authenticated;

insert into public.groups (owner_id, name, description, max_participants, contribution_amount, periodicity,
                           due_day, start_date, duration_periods, contemplation_method)
values ('00000000-0000-0000-0000-00000000000a', 'Grupo da Família', 'Teste', 10, 100.00, 'monthly',
        10, '2026-10-01', 12, 'predefined_order');

select tests.ok((select count(*) from public.groups) = 1, 'alice vê o grupo criado');
select tests.ok((select count(*) from public.group_members where role = 'admin') = 1, 'criador vira administrador');

select tests.throws($$insert into public.groups (owner_id, name, max_participants, contribution_amount, start_date, duration_periods)
  values ('00000000-0000-0000-0000-00000000000a', 'Segundo grupo', 5, 50, '2026-10-01', 5)$$,
  'plano gratuito limita a 1 grupo');

insert into public.group_members (group_id, display_name, email, quota_number, joined_at)
select id, 'Bob Participante', 'bob@teste.local', 1, '2026-10-01' from public.groups;
insert into public.group_members (group_id, display_name, phone, quota_number, joined_at)
select id, 'Dona Maria (sem conta)', '11999990000', 2, '2026-10-01' from public.groups;

select tests.throws($$insert into public.group_members (group_id, display_name, quota_number)
  select id, 'Cota duplicada', 1 from public.groups$$, 'número de cota único no grupo');

select tests.throws($$update public.group_members set role = 'admin' where display_name = 'Bob Participante'$$,
  'role não é editável diretamente (privilégio de coluna)');

select * from public.generate_contributions((select id from public.groups));
select tests.ok((select count(*) from public.contribution_schedules) = 12, '12 competências geradas');
select tests.ok((select count(*) from public.contributions) = 24, '24 contribuições (2 participantes x 12)');
select tests.ok((select due_date from public.contribution_schedules where period_number = 5) = '2027-02-10', 'vencimento calculado (dia 10)');
select * from public.generate_contributions((select id from public.groups));
select tests.ok((select count(*) from public.contributions) = 24, 'geração é idempotente');

-- Convite para Bob
create temp table tmp_inv as
select token from public.create_invitation((select id from public.group_members where display_name = 'Bob Participante'));
grant select on tmp_inv to authenticated;

-- =====================================================================
-- Bob aceita convite e verifica isolamento
-- =====================================================================
reset role;
select tests.login('bob@teste.local');
set role authenticated;

select tests.ok((select count(*) from public.groups) = 0, 'bob não vê grupo antes de aceitar');
select tests.ok((select group_name from public.get_invitation((select token from tmp_inv))) = 'Grupo da Família', 'pré-visualização do convite');
select public.accept_invitation((select token from tmp_inv));
select tests.ok((select count(*) from public.groups) = 1, 'bob vê o grupo após aceitar');
select tests.throws($$select public.accept_invitation((select token from tmp_inv))$$, 'convite não pode ser reutilizado');

select tests.ok((select count(*) from public.group_members) = 1, 'bob vê apenas o próprio vínculo');
select tests.ok((select count(*) from public.group_directory((select id from public.groups))) = 3, 'diretório lista nomes do grupo');
select tests.ok((select count(*) from public.contributions) = 12, 'bob vê apenas as próprias contribuições');
select tests.ok((select count(*) from public.contributions_view) = 12, 'view respeita RLS');
select tests.ok((select count(*) from public.group_invitations) = 0, 'bob não vê convites');
select tests.ok((select count(*) from public.audit_logs) = 0, 'bob não vê auditoria');
select tests.ok((select count(*) from public.profiles) = 1, 'bob vê apenas o próprio perfil');

select tests.throws($$select public.confirm_payment((select id from public.contributions limit 1), 100, '2026-10-05')$$,
  'participante não confirma pagamento');
select tests.throws($$insert into public.payments (contribution_id, group_id, member_id, amount, paid_on)
  select id, group_id, member_id, 100, '2026-10-05' from public.contributions limit 1$$,
  'participante não insere pagamento diretamente');
select tests.throws($$select public.update_contribution_notes((select id from public.contributions limit 1), 'x')$$,
  'participante não edita contribuição');
select tests.throws($$insert into public.contemplations (group_id, member_id, expected_amount, method)
  select group_id, id, 1000, 'agreement' from public.group_members limit 1$$,
  'participante não registra contemplação');

update public.groups set contribution_amount = 1;  -- não deve afetar linhas (RLS)
reset role;
select tests.ok((select contribution_amount from public.groups) = 100, 'valor do grupo inalterado após tentativa do participante');

-- Bob envia comprovante (não confirma pagamento)
select tests.login('bob@teste.local');
set role authenticated;
insert into public.documents (group_id, member_id, contribution_id, kind, visibility, title, storage_path)
select c.group_id, c.member_id, c.id, 'receipt', 'admins', 'Comprovante outubro', c.group_id || '/comprovante-out.pdf'
from public.contributions c where c.competence = '2026-10-01';
select tests.ok((select status from public.contributions where competence = '2026-10-01') = 'pending',
  'envio de comprovante NÃO marca pagamento');
select tests.throws($$insert into public.documents (group_id, kind, visibility, title, storage_path)
  select id, 'rules', 'members', 'Doc', id || '/x.pdf' from public.groups$$, 'participante não publica documento do grupo');

-- =====================================================================
-- Carol (outro usuário) não acessa nada do grupo
-- =====================================================================
reset role;
select tests.login('carol@teste.local');
set role authenticated;
select tests.ok((select count(*) from public.groups) = 0, 'carol não vê grupos alheios');
select tests.ok((select count(*) from public.contributions) = 0, 'carol não vê contribuições alheias');
select tests.ok((select count(*) from public.contemplations) = 0, 'carol não vê contemplações alheias');
select tests.throws($$select * from public.group_directory('00000000-0000-0000-0000-000000000000'::uuid)$$, 'diretório negado');
create temp table tmp_carol_try as select 1;
reset role;
create temp table tmp_ids as
select (select id from public.groups) as gid,
       (select c.id from public.contributions c join public.group_members m on m.id = c.member_id
         where m.display_name = 'Bob Participante' and c.competence = '2026-10-01') as bob_oct,
       (select c.id from public.contributions c join public.group_members m on m.id = c.member_id
         where m.display_name = 'Bob Participante' and c.competence = '2026-11-01') as bob_nov,
       (select id from public.group_members where display_name = 'Bob Participante') as bob_member;
grant select on tmp_ids to authenticated;
set role authenticated;
select tests.throws($$select public.confirm_payment((select bob_oct from tmp_ids), 100, '2026-10-05')$$, 'carol não confirma pagamento de outro grupo');
select tests.throws($$select public.group_financial_summary((select gid from tmp_ids))$$, 'carol não vê financeiro de outro grupo');
select tests.throws($$insert into public.group_members (group_id, display_name) select gid, 'Invasor' from tmp_ids$$, 'carol não adiciona participante');

-- =====================================================================
-- Alice registra pagamentos, estornos e movimentações
-- =====================================================================
reset role;
select tests.login('alice@teste.local');
set role authenticated;

select tests.throws($$select public.confirm_payment((select bob_oct from tmp_ids), 150, '2026-10-05')$$, 'valor acima do devido é recusado');
select tests.throws($$select public.confirm_payment((select bob_oct from tmp_ids), 100, '2099-01-01')$$, 'data futura é recusada');
select public.confirm_payment((select bob_oct from tmp_ids), 100, '2026-10-05', 'pix', 'Recebido via Pix');
select tests.ok((select status from public.contributions where id = (select bob_oct from tmp_ids)) = 'paid', 'contribuição quitada');
select tests.throws($$select public.confirm_payment((select bob_oct from tmp_ids), 1, '2026-10-05')$$, 'não paga contribuição já quitada');

-- pagamento parcial
select public.confirm_payment((select bob_nov from tmp_ids), 40, '2026-11-08', 'cash');
select tests.ok((select status from public.contributions where id = (select bob_nov from tmp_ids)) = 'pending', 'pagamento parcial mantém pendente');
select public.confirm_payment((select bob_nov from tmp_ids), 60, '2026-11-09', 'cash');
select tests.ok((select status from public.contributions where id = (select bob_nov from tmp_ids)) = 'paid', 'complemento quita a contribuição');

select tests.ok((select confirmed_total from public.group_financial_summary((select gid from tmp_ids))) = 200, 'total confirmado = 200');
select tests.ok((select balance from public.group_financial_summary((select gid from tmp_ids))) = 200, 'saldo calculado = 200');
select tests.ok((select expected_total from public.group_financial_summary((select gid from tmp_ids))) = 2400, 'total esperado = 2400');

-- Estorno
select tests.throws($$select public.reverse_payment((select id from public.payments where amount = 100), 'x')$$, 'estorno exige motivo');
select public.reverse_payment((select id from public.payments where amount = 100), 'Pix devolvido pelo banco');
select tests.ok((select status from public.contributions where id = (select bob_oct from tmp_ids)) = 'pending', 'estorno reabre a contribuição');
select tests.ok((select balance from public.group_financial_summary((select gid from tmp_ids))) = 100, 'saldo após estorno = 100');
select tests.ok((select confirmed_total from public.group_financial_summary((select gid from tmp_ids))) = 100, 'confirmado após estorno = 100');
select tests.ok((select count(*) from public.transactions where type = 'reversal') = 1, 'estorno gera lançamento de correção');
select tests.throws($$select public.reverse_payment((select id from public.payments where amount = 100), 'de novo estorno')$$, 'não estorna duas vezes');

-- Imutabilidade (também como superusuário do banco: gatilhos bloqueiam)
reset role;
select tests.throws($$update public.transactions set amount = 1$$, 'gatilho impede editar movimentação mesmo como postgres');
select tests.throws($$delete from public.audit_logs$$, 'gatilho impede apagar auditoria mesmo como postgres');
select tests.throws($$update public.payments set amount = 1 where status = 'confirmed'$$, 'gatilho impede alterar valor de pagamento');
set role authenticated;
select tests.throws($$update public.transactions set amount = 1$$, 'movimentações não podem ser editadas');
select tests.throws($$delete from public.transactions$$, 'movimentações não podem ser apagadas');
select tests.throws($$delete from public.audit_logs$$, 'auditoria não pode ser apagada');
select tests.throws($$delete from public.contributions$$, 'contribuições não podem ser apagadas');
select tests.throws($$update public.contributions set status = 'paid'$$, 'status não é editável diretamente');

-- Cancelamento
select tests.throws($$select public.cancel_contribution((select bob_nov from tmp_ids), 'motivo qualquer')$$, 'não cancela contribuição com pagamento confirmado');
select public.cancel_contribution((select id from public.contributions where status = 'pending' and competence = '2027-09-01' limit 1), 'Acordo do grupo');
select tests.ok((select count(*) from public.contributions where status = 'cancelled') = 1, 'cancelamento registrado');
select tests.ok((select expected_total from public.group_financial_summary((select gid from tmp_ids))) = 2300, 'cancelada sai do total esperado');

-- Contemplação
insert into public.contemplations (group_id, member_id, period_number, scheduled_date, contemplated_on, expected_amount, status, method, notes)
select gid, bob_member, 1, '2026-10-20', '2026-10-20', 1200, 'contemplated', 'predefined_order', 'Ordem definida em reunião' from tmp_ids;
select tests.ok((select registered_by from public.contemplations) = '00000000-0000-0000-0000-00000000000a', 'responsável pelo lançamento registrado');
select public.register_transaction((select gid from tmp_ids), 'payout', 1200, '2026-10-21', 'Valor entregue ao contemplado',
  null, (select id from public.contemplations));
select tests.ok((select status from public.contemplations) = 'paid_out', 'contemplação marcada como valor entregue');
select public.register_transaction((select gid from tmp_ids), 'expense', 15.50, '2026-10-22', 'Tarifa bancária');
select tests.ok((select balance from public.group_financial_summary((select gid from tmp_ids))) = -1115.50, 'saldo com despesas e valores destinados');
select tests.ok((select expenses_total from public.group_financial_summary((select gid from tmp_ids))) = 15.50, 'total de despesas');
select public.reverse_transaction((select id from public.transactions where type = 'expense'), 'Lançada em duplicidade');
select tests.ok((select expenses_total from public.group_financial_summary((select gid from tmp_ids))) = 0, 'estorno de despesa');
select tests.throws($$select public.register_transaction((select gid from tmp_ids), 'contribution', 10, '2026-10-22', 'x x x')$$, 'contribuição manual não permitida');

-- Auditoria
select tests.ok((select count(*) from public.audit_logs where action = 'payment.confirm') >= 3, 'auditoria de confirmações');
select tests.ok((select count(*) from public.audit_logs where action = 'payment.reverse' and reason = 'Pix devolvido pelo banco') >= 1, 'auditoria de estorno com motivo');
select tests.ok((select count(*) from public.audit_logs where action = 'contribution.cancel') = 1, 'auditoria de cancelamento');
select tests.ok((select count(*) from public.audit_logs where entity_type = 'contemplations') >= 1, 'auditoria de contemplação');
select tests.ok((select count(*) from public.audit_logs where entity_type = 'group_invitations' and new_data ? 'token') = 0, 'token do convite não vai para auditoria');

-- Regras versionadas
select public.publish_group_rules((select gid from tmp_ids), 'Regras', 'Primeira versão');
select public.publish_group_rules((select gid from tmp_ids), 'Regras', 'Segunda versão', 'Ajuste de prazo');
select tests.ok((select max(version) from public.group_rules) = 2, 'regras versionadas');
reset role;
select tests.throws($$update public.group_rules set content = 'x'$$, 'regras publicadas são imutáveis');
set role authenticated;

-- Limite de participantes do plano gratuito (10 contribuintes): já há 2
insert into public.group_members (group_id, display_name)
select gid, 'Participante ' || g from tmp_ids, generate_series(1, 8) g;
select tests.throws($$insert into public.group_members (group_id, display_name) select gid, 'Excedente' from tmp_ids$$,
  'limite de participantes aplicado no banco');

-- Co-administrador (Bob) pode adicionar participante; limites contam no plano do dono
select public.set_member_role((select bob_member from tmp_ids), 'admin');
reset role;
select tests.login('bob@teste.local');
set role authenticated;
select public.set_member_status((select id from public.group_members where display_name = 'Participante 8'), 'removed', 'Cadastro duplicado');
insert into public.group_members (group_id, display_name) select gid, 'Adicionado pelo co-admin' from tmp_ids;
select tests.ok((select count(*) from public.group_members where display_name = 'Adicionado pelo co-admin') = 1, 'co-administrador adiciona participante');
select tests.throws($$select public.set_member_role((select bob_member from tmp_ids), 'participant')$$, 'somente o dono altera administradores');
reset role;
select tests.login('alice@teste.local');
set role authenticated;
select public.set_member_role((select bob_member from tmp_ids), 'participant');

-- Saída de participante cancela contribuições futuras
select public.set_member_status((select id from public.group_members where display_name = 'Dona Maria (sem conta)'), 'left', 'Saiu do grupo por mudança');
select tests.ok((select count(*) from public.contributions c join public.group_members m on m.id = c.member_id
  where m.display_name = 'Dona Maria (sem conta)' and c.status <> 'cancelled' and c.due_date > private.today_sp()) = 0,
  'contribuições futuras canceladas na saída');

-- =====================================================================
-- Bob vê transparência permitida e notificações
-- =====================================================================
reset role;
select tests.login('bob@teste.local');
set role authenticated;
select tests.ok((select count(*) from public.contemplations) = 1, 'participante vê contemplações do grupo');
select tests.ok((select count(*) from public.notifications where type = 'contemplation.registered') = 1, 'notificação de contemplação');
select tests.ok((select count(*) from public.notifications where type = 'payment.confirmed') = 3, 'notificações de pagamento confirmado');
select tests.ok((select balance from public.group_financial_summary((select id from public.groups))) is not null, 'resumo financeiro agregado visível (permitido)');
select tests.throws($$select * from public.group_payment_board((select id from public.groups))$$, 'quadro de pagamentos bloqueado por padrão');
select tests.ok((select count(*) from public.transactions where type = 'expense') = 0, 'participante não vê despesas detalhadas');
select tests.ok(public.mark_notifications_read() >= 1, 'marca notificações como lidas');
select tests.throws($$select * from public.admin_platform_stats()$$, 'participante não acessa painel da plataforma');

-- =====================================================================
-- Superadmin
-- =====================================================================
reset role;
select tests.login('erin@teste.local');
set role authenticated;
select tests.ok((select users_total from public.admin_platform_stats()) = 4, 'superadmin vê indicadores');
select tests.ok((select count(*) from public.admin_list_groups()) = 1, 'superadmin lista grupos');
select tests.throws($$select public.admin_set_account_status('00000000-0000-0000-0000-00000000000c', 'suspended', 'curto')$$, 'suspensão exige motivo documentado');
select public.admin_set_account_status('00000000-0000-0000-0000-00000000000c', 'suspended', 'Violação dos termos de uso, item 4.2');
select public.admin_update_subscription('00000000-0000-0000-0000-00000000000a', 'basic', 'active', null, null, 'Upgrade manual');

reset role;
select tests.login('carol@teste.local');
set role authenticated;
select tests.throws($$insert into public.groups (owner_id, name, max_participants, contribution_amount, start_date, duration_periods)
  values ('00000000-0000-0000-0000-00000000000c', 'Grupo da Carol', 5, 50, '2026-10-01', 5)$$, 'conta suspensa não cria grupo');

reset role;
select tests.login('alice@teste.local');
set role authenticated;
insert into public.groups (owner_id, name, max_participants, contribution_amount, start_date, duration_periods)
values ('00000000-0000-0000-0000-00000000000a', 'Segundo grupo', 5, 50, '2026-10-01', 5);
select tests.ok((select count(*) from public.groups) = 2, 'plano básico permite mais grupos');
select tests.throws($$update public.groups set owner_id = '00000000-0000-0000-0000-00000000000b'$$, 'dono do grupo não é editável');

-- Arquivamento bloqueia alterações financeiras
update public.groups set status = 'archived' where name = 'Grupo da Família';
select tests.throws($$select public.confirm_payment((select bob_oct from tmp_ids), 100, '2026-10-05')$$, 'grupo arquivado não recebe lançamentos');
select tests.ok((select archived_at from public.groups where name = 'Grupo da Família') is not null, 'data de arquivamento registrada');

reset role;
select tests.ok(true, 'TODOS OS TESTES SQL PASSARAM');
