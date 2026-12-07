-- =====================================================================
-- Médico Blindado — Guia de Ouro
-- Schema de Autenticação e Assinaturas (Supabase / PostgreSQL)
-- Execute este script no SQL Editor do seu projeto Supabase.
-- =====================================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  subscription_status text not null default 'free'
    check (subscription_status in ('free', 'active', 'past_due', 'cancelled')),
  plan text not null default 'free',
  mp_preapproval_id text,
  mp_payment_id text,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_sub_status on public.profiles (subscription_status);
create index if not exists idx_profiles_mp_preapproval on public.profiles (mp_preapproval_id);

-- Ativa Row Level Security (RLS)
alter table public.profiles enable row level security;

-- Usuário autenticado só pode LER o próprio perfil.
-- Alterações de assinatura (subscription_status / current_period_end)
-- são feitas EXCLUSIVAMENTE pelo backend (webhook Mercado Pago) via service_role.
drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

-- Cria automaticamente a linha em public.profiles ao cadastrar novo usuário
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Atualiza updated_at automaticamente
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute procedure public.set_updated_at();

-- =====================================================================
-- DICA PARA O PROPRIETÁRIO (liberar acesso VIP/cortesia em 1 comando):
-- Troque o e-mail abaixo e rode no SQL Editor do Supabase quando quiser
-- liberar PRO vitalício/anual para você ou convidados:
--
-- update public.profiles
-- set subscription_status = 'active',
--     plan = 'vip_cortesia',
--     current_period_end = now() + interval '10 years'
-- where email = 'seu@email.com';
-- =====================================================================
