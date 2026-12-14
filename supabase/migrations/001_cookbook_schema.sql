-- ============================================================================
-- Privates Familien-Kochbuch (Kockapp) – Supabase Schema & RLS Migration
-- Alle Tabellen tragen das Präfix `cookbook_`, um bestehende FamilyOS-Tabellen
-- nicht zu beeinflussen.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Familien-Whitelist (Ehepartner / erlaubte Google-OAuth-E-Mails)
create table if not exists public.cookbook_allowed_emails (
  email text primary key,
  display_name text,
  created_at timestamptz not null default now()
);

-- Tragt hier nach dem ersten Deployment eure beiden Google-E-Mail-Adressen ein:
-- insert into public.cookbook_allowed_emails (email, display_name)
-- values
--   ('deine.email@gmail.com', 'Du'),
--   ('frau.email@gmail.com', 'Frau')
-- on conflict (email) do nothing;

-- Hilfsfunktion für RLS:
-- 1. Erkennt automatisch bestehende FamilyOS-Nutzer aus `public.profiles` (role IN ('admin', 'member')),
--    sofern FamilyOS in derselben Supabase-Instanz läuft.
-- 2. Unterstützt zusätzlich `public.cookbook_allowed_emails` (inkl. @googlemail.com -> @gmail.com).
-- 3. Ist `profiles` nicht vorhanden und `cookbook_allowed_emails` leer, sind authentifizierte Nutzer zugelassen.
create or replace function public.cookbook_is_family_member()
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  normalized_jwt_email text;
  has_familyos_profile boolean := false;
begin
  if auth.role() <> 'authenticated' then
    return false;
  end if;

  if to_regclass('public.profiles') is not null then
    execute $q$
      select exists (
        select 1
        from public.profiles
        where id = auth.uid()
          and role in ('admin', 'member')
      )
    $q$
    into has_familyos_profile;

    if has_familyos_profile then
      return true;
    end if;
  end if;

  normalized_jwt_email := regexp_replace(
    lower(coalesce(auth.jwt() ->> 'email', '')),
    '@googlemail\.com$',
    '@gmail.com'
  );

  if exists (select 1 from public.cookbook_allowed_emails) then
    return exists (
      select 1
      from public.cookbook_allowed_emails
      where regexp_replace(lower(email), '@googlemail\.com$', '@gmail.com') = normalized_jwt_email
    );
  end if;

  return to_regclass('public.profiles') is null;
end;
$$;

-- 2. Rezepte-Haupttabelle
create table if not exists public.cookbook_recipes (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  image_url text,
  source_url text,
  source_name text,
  base_servings integer not null default 4 check (base_servings > 0),
  prep_time_min integer check (prep_time_min is null or prep_time_min >= 0),
  total_time_min integer check (total_time_min is null or total_time_min >= 0),
  is_thermomix boolean not null default false,
  category text not null default 'Hauptgericht',
  tags text[] not null default '{}',
  notes text,
  is_favorite boolean not null default false,
  is_kid_friendly boolean not null default false,
  cooked_count integer not null default 0 check (cooked_count >= 0),
  last_cooked_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Zutaten-Tabelle
create table if not exists public.cookbook_ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.cookbook_recipes(id) on delete cascade,
  sort_order integer not null default 0,
  group_name text,
  name text not null,
  normalized_name text not null,
  amount numeric,
  unit text,
  scaling_type text not null default 'linear'
    check (scaling_type in ('linear', 'discrete', 'spice', 'fixed', 'to_taste')),
  min_amount numeric,
  preparation_note text
);

-- 4. Zubereitungsschritte-Tabelle
create table if not exists public.cookbook_steps (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.cookbook_recipes(id) on delete cascade,
  step_number integer not null check (step_number > 0),
  title text,
  instruction text not null,
  tm_settings jsonb,
  timer_seconds integer check (timer_seconds is null or timer_seconds >= 0),
  ingredient_refs jsonb not null default '[]'::jsonb
);

-- Indizes für schnelle Suche & Filterung
create index if not exists idx_cookbook_recipes_category on public.cookbook_recipes (category);
create index if not exists idx_cookbook_recipes_thermomix on public.cookbook_recipes (is_thermomix);
create index if not exists idx_cookbook_recipes_favorite on public.cookbook_recipes (is_favorite);
create index if not exists idx_cookbook_recipes_updated_at on public.cookbook_recipes (updated_at desc);
create index if not exists idx_cookbook_recipes_tags on public.cookbook_recipes using gin (tags);
create index if not exists idx_cookbook_ingredients_recipe on public.cookbook_ingredients (recipe_id, sort_order);
create index if not exists idx_cookbook_ingredients_normalized on public.cookbook_ingredients (normalized_name);
create index if not exists idx_cookbook_steps_recipe on public.cookbook_steps (recipe_id, step_number);

-- Trigger für automatisches `updated_at`
create or replace function public.cookbook_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_cookbook_recipes_updated_at on public.cookbook_recipes;
create trigger trg_cookbook_recipes_updated_at
  before update on public.cookbook_recipes
  for each row
  execute function public.cookbook_set_updated_at();

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

alter table public.cookbook_allowed_emails enable row level security;
alter table public.cookbook_recipes enable row level security;
alter table public.cookbook_ingredients enable row level security;
alter table public.cookbook_steps enable row level security;

-- Whitelist darf von Familienmitgliedern gelesen werden
drop policy if exists "cookbook_allowed_emails_select" on public.cookbook_allowed_emails;
create policy "cookbook_allowed_emails_select"
  on public.cookbook_allowed_emails
  for select
  using (public.cookbook_is_family_member());

-- Rezepte: gemeinsamer Vollzugriff für beide Ehepartner
drop policy if exists "cookbook_recipes_all" on public.cookbook_recipes;
create policy "cookbook_recipes_all"
  on public.cookbook_recipes
  for all
  using (public.cookbook_is_family_member())
  with check (public.cookbook_is_family_member());

-- Zutaten: gemeinsamer Vollzugriff für beide Ehepartner
drop policy if exists "cookbook_ingredients_all" on public.cookbook_ingredients;
create policy "cookbook_ingredients_all"
  on public.cookbook_ingredients
  for all
  using (public.cookbook_is_family_member())
  with check (public.cookbook_is_family_member());

-- Schritte: gemeinsamer Vollzugriff für beide Ehepartner
drop policy if exists "cookbook_steps_all" on public.cookbook_steps;
create policy "cookbook_steps_all"
  on public.cookbook_steps
  for all
  using (public.cookbook_is_family_member())
  with check (public.cookbook_is_family_member());

-- Explizite Rollen-Berechtigungen (Supabase hardened defaults)
revoke all on public.cookbook_allowed_emails, public.cookbook_recipes, public.cookbook_ingredients, public.cookbook_steps from anon;
grant select on public.cookbook_allowed_emails to authenticated;
grant select, insert, update, delete on public.cookbook_allowed_emails to service_role;
grant select, insert, update, delete on public.cookbook_recipes to authenticated, service_role;
grant select, insert, update, delete on public.cookbook_ingredients to authenticated, service_role;
grant select, insert, update, delete on public.cookbook_steps to authenticated, service_role;
grant execute on function public.cookbook_is_family_member() to authenticated, service_role;

-- ============================================================================
-- Supabase Storage Bucket `cookbook-images`
-- ============================================================================

insert into storage.buckets (id, name, public)
values ('cookbook-images', 'cookbook-images', true)
on conflict (id) do nothing;

drop policy if exists "cookbook_images_public_read" on storage.objects;
create policy "cookbook_images_public_read"
  on storage.objects
  for select
  using (bucket_id = 'cookbook-images');

drop policy if exists "cookbook_images_family_insert" on storage.objects;
create policy "cookbook_images_family_insert"
  on storage.objects
  for insert
  with check (bucket_id = 'cookbook-images' and public.cookbook_is_family_member());

drop policy if exists "cookbook_images_family_update" on storage.objects;
create policy "cookbook_images_family_update"
  on storage.objects
  for update
  using (bucket_id = 'cookbook-images' and public.cookbook_is_family_member());

drop policy if exists "cookbook_images_family_delete" on storage.objects;
create policy "cookbook_images_family_delete"
  on storage.objects
  for delete
  using (bucket_id = 'cookbook-images' and public.cookbook_is_family_member());
