# EntreNós

**Juntos fica mais fácil realizar.**

Plataforma SaaS para organizar, registrar e acompanhar grupos privados de contribuições periódicas entre amigos, familiares e conhecidos, com painel do administrador, painel do participante e painel do superadministrador.

> **Importante:** o EntreNós é uma ferramenta de **organização e registro**. Ele não recebe, guarda ou movimenta dinheiro, não atua como administradora de consórcios, não faz sorteios automáticos e não garante contemplações. O "saldo" exibido é calculado a partir dos registros e não representa saldo bancário. Antes de oferecer qualquer operação financeira regulada, faça validação jurídica.

---

## Sumário

1. [Tecnologias](#tecnologias)
2. [Como rodar localmente](#como-rodar-localmente)
3. [Configuração do Supabase (passo a passo)](#configuração-do-supabase-passo-a-passo)
4. [Publicação (Vercel ou Netlify)](#publicação-vercel-ou-netlify)
5. [Arquitetura](#arquitetura)
6. [Banco de dados](#banco-de-dados)
7. [Segurança e permissões](#segurança-e-permissões)
8. [Testes](#testes)
9. [Funcionalidades](#funcionalidades)
10. [Preparado para o futuro](#preparado-para-o-futuro)

---

## Tecnologias

| Camada | Tecnologia |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, React Router, Lucide Icons, Recharts |
| Validação | Zod |
| Relatórios | jsPDF + jspdf-autotable (PDF) e CSV nativo |
| Backend | Supabase: PostgreSQL, Auth, Row Level Security, Storage, funções RPC (PL/pgSQL) |
| Testes | Vitest (regras de negócio) e testes SQL de RLS (`scripts/db-test.sh`) |
| Publicação | Vercel (`vercel.json`) ou Netlify (`netlify.toml`) |

Não há servidor próprio: todas as regras sensíveis rodam **dentro do banco** (RLS + funções `SECURITY DEFINER`), então nenhuma chave privada é necessária no frontend.

## Como rodar localmente

Pré-requisitos: Node.js 20+ e um projeto Supabase (gratuito).

```bash
npm install
cp .env.example .env.local   # preencha com os dados do seu projeto Supabase
npm run dev                  # http://localhost:5173
```

Sem as variáveis configuradas, o app mostra a página pública e uma tela explicando a configuração.

| Variável | Onde encontrar |
| --- | --- |
| `VITE_SUPABASE_URL` | Supabase → Project Settings → API → Project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → API Keys → chave `publishable` (`sb_publishable_...`). Projetos antigos podem usar `VITE_SUPABASE_ANON_KEY` com a chave `anon`. Nunca use a `secret`/`service_role`. |
| `VITE_APP_URL` | URL pública do app (ex.: `https://entrenos.vercel.app`). Usada nos links de convite e e-mails |

> ⚠️ **Nunca** coloque a chave `service_role` em uma variável `VITE_*`: tudo que começa com `VITE_` vai para o navegador.

## Configuração do Supabase (passo a passo)

1. **Crie o projeto** em [supabase.com](https://supabase.com) (região São Paulo recomendada).
2. **Aplique as migrations**, em ordem, de `supabase/migrations/`:
   - Pela CLI: `npx supabase init` (cria `supabase/config.toml`, mantendo as migrations), `npx supabase link --project-ref SEU_REF` e `npx supabase db push`; **ou**
   - Pelo painel: SQL Editor → cole e execute cada arquivo na ordem do nome.
3. **Autenticação** (Authentication → URL Configuration):
   - *Site URL*: a URL pública do app (ex.: `https://entrenos.vercel.app`).
   - *Redirect URLs*: adicione `https://SEU-DOMINIO/auth/callback`, `https://SEU-DOMINIO/auth/redefinir-senha` e, para desenvolvimento, `http://localhost:5173/**`.
4. **Confirmação de e-mail** (Authentication → Providers → Email): mantenha *Confirm email* ativado. Para produção, configure um SMTP próprio (Authentication → SMTP Settings); o SMTP padrão do Supabase tem limite baixo de envios.
5. **Templates de e-mail** (opcional): traduza os textos em Authentication → Email Templates.
6. **Storage**: a migration `20261215000500_storage.sql` já cria o bucket privado `documents` (PDF/PNG/JPG/WEBP até 10 MB) e as políticas de acesso. Confira em Storage → Buckets.
7. **Superadministrador**: depois de criar sua conta pelo app, rode no SQL Editor:
   ```sql
   update public.profiles set platform_role = 'superadmin'
   where email = 'seu-email@exemplo.com';
   ```
   (Essa alteração só é possível pelo SQL Editor/`service_role`; usuários não conseguem promover a si mesmos.)
8. **Tipos (opcional)**: `npx supabase gen types typescript --project-id SEU_REF > src/types/supabase.ts` gera os tipos oficiais; o projeto já traz tipos escritos à mão em `src/types/database.ts`.

### Automações opcionais (pg_cron)

As funções abaixo já existem e podem ser agendadas em Database → Cron (extensão `pg_cron`):

```sql
select cron.schedule('marcar-atrasos', '0 4 * * *', $$select public.mark_overdue_contributions()$$);
select cron.schedule('lembretes-vencimento', '0 11 * * *', $$select public.generate_due_reminders(3)$$);
```

Elas geram apenas notificações **dentro do app**. Envio por e-mail/WhatsApp ainda não foi implementado (veja [Preparado para o futuro](#preparado-para-o-futuro)).

## Publicação (Vercel ou Netlify)

**Vercel:** importe o repositório, framework "Vite", adicione as 3 variáveis de ambiente e publique. O `vercel.json` já configura o fallback de rotas da SPA e cabeçalhos de segurança.

**Netlify:** importe o repositório; o `netlify.toml` já define build, publicação e redirecionamentos. Adicione as variáveis em Site settings → Environment variables.

**GitHub Pages:** o workflow `.github/workflows/deploy-pages.yml` publica automaticamente a cada push na `main`, em `https://SEU-USUARIO.github.io/entrenos/`.
1. Settings → Pages → *Source*: **GitHub Actions** (repositórios privados exigem plano pago do GitHub).
2. Settings → Secrets and variables → Actions → aba **Variables**: crie `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (chave pública `sb_publishable_...`; ou `VITE_SUPABASE_ANON_KEY` com a chave anon legada) e `VITE_APP_URL` (`https://SEU-USUARIO.github.io/entrenos`). Sem elas, o site mostra a página inicial e a tela de configuração.
3. No Supabase, use a URL do Pages como *Site URL* e adicione `https://SEU-USUARIO.github.io/entrenos/**` às *Redirect URLs*.
4. Actions → "Publicar no GitHub Pages" → *Run workflow* para republicar após mudar as variáveis.

Depois de publicar, atualize `VITE_APP_URL` e as URLs de redirecionamento no Supabase com o domínio final.

## Arquitetura

```
src/
├── components/        # Componentes reutilizáveis
│   ├── ui/            # Button, Card, StatCard, Field, MoneyInput, Modal, DataTable, Badge, Tabs...
│   ├── charts/        # Gráficos (Recharts) com a paleta da marca
│   ├── feedback/      # Toast, ConfirmDialog (com motivo), estados de carregamento/vazio/erro
│   └── brand/         # Logotipo
├── config/            # Configuração do app e leitura das variáveis de ambiente
├── contexts/          # AuthContext (sessão, perfil, superadmin, suspensão)
├── domain/            # Regras de negócio puras e testadas (finanças, calendário, relatórios, rótulos)
├── hooks/             # useAsync, useAction, useMyGroups, useQueryParam
├── layouts/           # Público, autenticação, app (menu lateral + navegação mobile), guardas de rota
├── lib/               # Cliente Supabase, formatação pt-BR, erros, exportação CSV/PDF
├── pages/             # Telas por módulo (public, auth, app, groups, participant, superadmin)
├── services/          # Acesso a dados (uma camada por módulo, sem lógica de UI)
├── types/             # Tipos das tabelas
└── validations/       # Schemas Zod dos formulários
supabase/
├── migrations/        # Esquema, gatilhos, RPCs, RLS e Storage
└── tests/             # Testes SQL de permissões e regras
```

Princípios:
- **O banco é a fonte da verdade.** Operações financeiras (confirmar pagamento, estornar, cancelar, registrar movimentação, gerar contribuições, aceitar convite) são funções RPC que validam permissão, valores e situação no servidor.
- **Nada é apagado em silêncio.** Pagamentos, movimentações, regras e auditoria são imutáveis; correções são feitas por estorno/cancelamento com motivo.
- **Frontend sem segredos.** Esconder botões é só conveniência; a autorização real está na RLS.

## Banco de dados

Tabelas (todas com UUID, `NUMERIC(14,2)` para dinheiro, chaves estrangeiras, restrições e índices):

| Tabela | Finalidade |
| --- | --- |
| `profiles` | Perfil 1:1 com `auth.users` (papel na plataforma, situação da conta) |
| `groups` | Grupos: valor, periodicidade, vencimento, duração, modalidade de contemplação, transparência |
| `group_members` | Participantes (podem existir sem conta), papel, cota, entrada/saída, situação |
| `group_invitations` | Convites por link exclusivo com validade |
| `group_rules` | Regras versionadas (cada alteração é uma nova versão) |
| `contribution_schedules` | Calendário de competências/vencimentos do grupo |
| `contributions` | Obrigação por participante e competência (pendente, pago, atrasado, cancelado) |
| `payments` | Confirmações explícitas de pagamento (confirmado/estornado) |
| `contemplations` | Contemplações previstas e registradas, método e responsável |
| `transactions` | Livro de movimentações imutável (contribuição, despesa, valor destinado, ajustes, estornos) |
| `notifications` | Notificações in-app |
| `documents` | Metadados de arquivos no Storage (comprovantes, regras, relatórios) |
| `audit_logs` | Trilha de auditoria: usuário, operação, data, registro, valores antes/depois, motivo |
| `subscriptions` | Assinatura da conta (plano, limites personalizados, campos para cobrança futura) |
| `plans` | Catálogo de planos (Gratuito, Básico, Profissional, Avançado) |

Datas de calendário são `date`; momentos são `timestamptz`. "Hoje" e "atrasado" são calculados no fuso **America/Sao_Paulo**.

## Segurança e permissões

- RLS habilitada em **todas** as tabelas; privilégios de tabela/coluna revogados e concedidos apenas no necessário (ex.: participantes não têm `UPDATE` em contribuições; `role` e `user_id` de membros não são editáveis diretamente).
- **Administrador do grupo**: dono ou membro com papel `admin`. Gerencia somente seus grupos.
- **Participante**: lê o próprio vínculo, as próprias contribuições e pagamentos, contemplações, regras e documentos públicos do grupo. Nomes dos demais vêm de `group_directory()` **sem e-mail/telefone**. Totais agregados e quadro de pagamentos só aparecem se o grupo autorizar.
- **Superadministrador** (`profiles.platform_role = 'superadmin'`): indicadores, usuários, grupos, planos, assinaturas e logs. Suspensões exigem motivo documentado e ficam na auditoria.
- **Limites de plano** aplicados por gatilhos no banco (grupos ativos e participantes por conta, e vagas por grupo).
- **Contas suspensas** não conseguem escrever (verificado no banco).
- Enviar comprovante **não** confirma pagamento; confirmação é ação explícita do administrador, auditada.
- Storage privado; leitura apenas por URL assinada (5 min) e somente se o usuário puder ver o registro em `documents`.
- CSV exportado neutraliza fórmulas (proteção contra *CSV injection*).

## Testes

```bash
npm run typecheck   # TypeScript
npm run lint        # oxlint
npm test            # Vitest: calendário, cálculos financeiros, formatação pt-BR, validações, CSV
npm run build       # build de produção

# Testes de banco (RLS, isolamento entre grupos e regras de negócio) em um PostgreSQL local:
PGHOST=/tmp PGPORT=5432 PGUSER=postgres npm run test:db
```

`scripts/db-test.sh` cria um banco temporário, aplica um *stub* mínimo do Supabase (`supabase/tests/00_supabase_stub.sql`, somente para testes) e as migrations, e executa `supabase/tests/10_permissions_and_rules.sql` (≈100 verificações: isolamento entre usuários, participante não confirma/edita pagamentos, limites de plano, imutabilidade, estornos, cálculos do resumo financeiro, convites, superadmin, suspensão, arquivamento).

## Funcionalidades

- **Página pública**: apresentação, como funciona, recursos, benefícios, planos (lidos do banco), perguntas frequentes.
- **Autenticação**: cadastro com confirmação de e-mail, login, recuperação e redefinição de senha, logout, sessão persistente, rotas protegidas e redirecionamento após login.
- **Dashboard do administrador**: grupos ativos, participantes, esperado, registrado, pendente, atrasado; gráficos de evolução, adimplência, distribuição por forma de pagamento e histórico mensal; próximos vencimentos e atividades recentes — tudo com dados reais.
- **Grupos**: criar, editar, arquivar/reativar, página individual com abas; pré-visualização do calendário.
- **Participantes**: cadastro (com ou sem conta), convite por link exclusivo (copiar ou abrir WhatsApp manualmente), acompanhamento de convites, cotas, entrada/saída, suspensão, co-administradores, histórico individual.
- **Contribuições**: geração automática pelo calendário (idempotente), filtros, confirmação de pagamento (inclusive parcial) com comprovante, estorno, cancelamento e correção de valor com motivo.
- **Contemplações**: calendário, histórico, registro conforme a modalidade do grupo, valor destinado vinculado ao financeiro.
- **Financeiro**: total esperado, confirmado, pendente, em atraso, despesas, valores destinados, ajustes e saldo calculado; movimentações com filtros por data, participante e tipo.
- **Relatórios**: resumo financeiro, participantes, histórico de contribuições, pagamentos, pendências, contemplações e movimentações, por grupo e período, em **PDF** e **CSV**.
- **Auditoria**: lista filtrável com detalhe campo a campo (antes/depois) e motivo.
- **Área do participante**: meus grupos, valor, próximo vencimento, situação, histórico de pagamentos, contemplações, regras e documentos, envio de comprovante, notificações.
- **Superadministrador**: indicadores, usuários (suspender/reativar), grupos, planos (editar limites), assinaturas (limites personalizados), logs.

## Preparado para o futuro

Implementado apenas o necessário para o MVP. Estrutura pronta para:

- **Lembretes e notificações automáticas**: `generate_due_reminders()` e `mark_overdue_contributions()` (agendáveis com pg_cron).
- **E-mail / WhatsApp**: a tabela `notifications` é a fila natural; um Edge Function pode ler notificações novas e enviá-las por um provedor (ainda não implementado — nenhuma integração é simulada).
- **Relatórios mensais automáticos**: a geração de relatórios é pura (`src/domain/reports.ts`) e pode ser reutilizada em um job.
- **Cobrança recorrente**: `subscriptions` já tem `billing_provider`, `billing_reference` e período; `plans.price_monthly` está pronto para um gateway.
