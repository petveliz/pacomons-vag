-- Skolleden: databas för lärarpanelen.
-- Kör hela filen en gång i Supabase: SQL Editor -> New query -> klistra in -> Run.
-- Eleverna har inga konton. Här sparas bara lärare (namn, skola, e-post), klasser och övningsinställningar.

create table if not exists public.larare (
  id uuid primary key references auth.users(id) on delete cascade,
  epost text,
  namn text,
  skola text,
  godkand boolean not null default false,
  admin boolean not null default false,
  skapad timestamptz not null default now()
);

create table if not exists public.klasser (
  kod text primary key check (kod ~ '^[A-Z0-9]{6,12}$'),
  larare_id uuid not null default auth.uid() references public.larare(id) on delete cascade,
  namn text not null check (char_length(namn) between 1 and 60),
  skapad timestamptz not null default now()
);

create table if not exists public.installningar (
  klass_kod text not null references public.klasser(kod) on delete cascade,
  lektion text not null check (lektion ~ '^[a-z]{3,6}$'),
  dold boolean not null default false,
  ordning int,
  mynt_faktor numeric not null default 1 check (mynt_faktor between 0 and 5),
  xp_faktor numeric not null default 1 check (xp_faktor between 0 and 5),
  titel text check (titel is null or char_length(titel) <= 60),
  amne text check (amne is null or char_length(amne) <= 40),
  ikon text check (ikon is null or char_length(ikon) <= 16),
  innehall jsonb check (innehall is null or pg_column_size(innehall) < 300000),
  uppdaterad timestamptz not null default now(),
  primary key (klass_kod, lektion)
);

-- hjälpfunktioner för behörighet
create or replace function public.ar_godkand() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select godkand from public.larare where id = auth.uid()), false)
$$;
create or replace function public.ar_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select admin and godkand from public.larare where id = auth.uid()), false)
$$;

-- nytt konto -> ny lärare (inte godkänd)
create or replace function public.ny_larare() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.larare (id, epost, namn, skola)
  values (new.id, new.email,
          left(coalesce(new.raw_user_meta_data->>'namn', ''), 80),
          left(coalesce(new.raw_user_meta_data->>'skola', ''), 80))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists pa_ny_anvandare on auth.users;
create trigger pa_ny_anvandare after insert on auth.users
  for each row execute function public.ny_larare();

-- radskydd
alter table public.larare enable row level security;
alter table public.klasser enable row level security;
alter table public.installningar enable row level security;

drop policy if exists "se sig själv eller admin" on public.larare;
create policy "se sig själv eller admin" on public.larare for select to authenticated
  using (id = auth.uid() or public.ar_admin());
drop policy if exists "admin godkänner" on public.larare;
create policy "admin godkänner" on public.larare for update to authenticated
  using (public.ar_admin()) with check (public.ar_admin());

drop policy if exists "egna klasser" on public.klasser;
create policy "egna klasser" on public.klasser for all to authenticated
  using (larare_id = auth.uid() and public.ar_godkand())
  with check (larare_id = auth.uid() and public.ar_godkand());

drop policy if exists "egna klassers övningar" on public.installningar;
create policy "egna klassers övningar" on public.installningar for all to authenticated
  using (public.ar_godkand() and exists (select 1 from public.klasser k where k.kod = klass_kod and k.larare_id = auth.uid()))
  with check (public.ar_godkand() and exists (select 1 from public.klasser k where k.kod = klass_kod and k.larare_id = auth.uid()));

revoke all on public.larare, public.klasser, public.installningar from anon;
grant select, update on public.larare to authenticated;
grant select, insert, update, delete on public.klasser, public.installningar to authenticated;

-- eleverna: läs en klass med klasskoden (ingen inloggning, ingen lista över klasser)
create or replace function public.klass_data(p_kod text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'namn', k.namn,
    'lektioner', coalesce((
      select jsonb_agg(jsonb_build_object(
        'lektion', i.lektion, 'dold', i.dold, 'ordning', i.ordning,
        'mynt_faktor', i.mynt_faktor, 'xp_faktor', i.xp_faktor,
        'titel', i.titel, 'amne', i.amne, 'ikon', i.ikon, 'innehall', i.innehall))
      from public.installningar i where i.klass_kod = k.kod), '[]'::jsonb))
  from public.klasser k
  join public.larare l on l.id = k.larare_id
  where k.kod = upper(regexp_replace(coalesce(p_kod, ''), '[^A-Za-z0-9]', '', 'g'))
    and l.godkand
$$;
revoke all on function public.klass_data(text) from public;
grant execute on function public.klass_data(text) to anon, authenticated;

-- ============================================================
-- STEG 2: när du har skapat ditt eget konto i lärarpanelen,
-- byt e-postadressen nedan till din och kör bara den här raden:
--
-- update public.larare set godkand = true, admin = true where epost = 'din@epost.se';
-- ============================================================
