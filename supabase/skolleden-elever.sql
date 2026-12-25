-- Skolleden: elevkonton (smeknamn + lösenord, ingen e-post).
-- Körs efter skolleden.sql. Varje elev är en rad i klasser (koden används för elevens anpassade övningar).

create extension if not exists pgcrypto with schema extensions;

alter table public.klasser
  add column if not exists anvandarnamn text unique check (anvandarnamn ~ '^[a-z0-9._-]{3,30}$'),
  add column if not exists data jsonb check (data is null or pg_column_size(data) < 600000),
  add column if not exists rev int not null default 0,
  add column if not exists senast_inloggad timestamptz,
  add column if not exists data_uppdaterad timestamptz;

-- lösenord och inloggningar: bara funktionerna nedan når de här tabellerna
create table if not exists public.elev_losen (
  kod text primary key references public.klasser(kod) on delete cascade,
  hash text not null,
  fel int not null default 0,
  last_till timestamptz
);
create table if not exists public.elev_sessioner (
  token_hash text primary key,
  kod text not null references public.klasser(kod) on delete cascade,
  skapad timestamptz not null default now(),
  utgar timestamptz not null
);
alter table public.elev_losen enable row level security;
alter table public.elev_sessioner enable row level security;
revoke all on public.elev_losen, public.elev_sessioner from anon, authenticated;

-- läraren skapar ett elevkonto
create or replace function public.elev_skapa(p_kod text, p_namn text, p_anv text, p_losen text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.ar_godkand() then raise exception 'behorighet'; end if;
  if char_length(coalesce(p_losen, '')) < 6 then raise exception 'losen_kort'; end if;
  insert into public.klasser (kod, larare_id, namn, anvandarnamn)
  values (p_kod, auth.uid(), p_namn, lower(trim(p_anv)));
  insert into public.elev_losen (kod, hash) values (p_kod, crypt(p_losen, gen_salt('bf', 8)));
end $$;

-- läraren byter elevens lösenord (eleven loggas ut överallt)
create or replace function public.elev_nytt_losen(p_kod text, p_losen text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.ar_godkand() or not exists (select 1 from public.klasser where kod = p_kod and larare_id = auth.uid())
    then raise exception 'behorighet'; end if;
  if char_length(coalesce(p_losen, '')) < 6 then raise exception 'losen_kort'; end if;
  insert into public.elev_losen (kod, hash) values (p_kod, crypt(p_losen, gen_salt('bf', 8)))
  on conflict (kod) do update set hash = excluded.hash, fel = 0, last_till = null;
  delete from public.elev_sessioner where kod = p_kod;
end $$;

create or replace function public.elev_kod(p_token text) returns text
language sql stable security definer set search_path = public, extensions as $$
  select kod from public.elev_sessioner
  where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex') and utgar > now()
$$;

-- eleven loggar in
create or replace function public.elev_logga_in(p_anv text, p_losen text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare k public.klasser; l public.elev_losen; t text;
begin
  select * into k from public.klasser where anvandarnamn = lower(trim(coalesce(p_anv, '')));
  if not found or not exists (select 1 from public.larare where id = k.larare_id and godkand) then
    perform pg_sleep(0.4); return jsonb_build_object('fel', 'fel');
  end if;
  select * into l from public.elev_losen where kod = k.kod;
  if not found then return jsonb_build_object('fel', 'fel'); end if;
  if l.last_till is not null and l.last_till > now() then return jsonb_build_object('fel', 'last'); end if;
  if l.hash <> crypt(coalesce(p_losen, ''), l.hash) then
    update public.elev_losen
      set fel = case when fel + 1 >= 8 then 0 else fel + 1 end,
          last_till = case when fel + 1 >= 8 then now() + interval '15 minutes' else null end
      where kod = k.kod;
    perform pg_sleep(0.4);
    return jsonb_build_object('fel', 'fel');
  end if;
  update public.elev_losen set fel = 0, last_till = null where kod = k.kod;
  delete from public.elev_sessioner where utgar < now();
  t := encode(gen_random_bytes(32), 'hex');
  insert into public.elev_sessioner (token_hash, kod, utgar)
    values (encode(digest(t, 'sha256'), 'hex'), k.kod, now() + interval '90 days');
  update public.klasser set senast_inloggad = now() where kod = k.kod;
  return jsonb_build_object('token', t, 'kod', k.kod, 'namn', k.namn, 'data', k.data, 'rev', k.rev,
                            'klass', public.klass_data(k.kod));
end $$;

create or replace function public.elev_hamta(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v text;
begin
  v := public.elev_kod(p_token);
  if v is null then return jsonb_build_object('fel', 'session'); end if;
  return (select jsonb_build_object('kod', kod, 'namn', namn, 'data', data, 'rev', rev,
                                    'klass', public.klass_data(kod))
          from public.klasser where kod = v);
end $$;

create or replace function public.elev_spara(p_token text, p_data jsonb, p_rev int) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v text; r int;
begin
  v := public.elev_kod(p_token);
  if v is null then return jsonb_build_object('fel', 'session'); end if;
  update public.klasser set data = p_data, rev = rev + 1, data_uppdaterad = now()
    where kod = v and rev = coalesce(p_rev, 0) returning rev into r;
  if r is null then
    return (select jsonb_build_object('konflikt', true, 'data', data, 'rev', rev) from public.klasser where kod = v);
  end if;
  return jsonb_build_object('rev', r);
end $$;

create or replace function public.elev_logga_ut(p_token text) returns void
language sql security definer set search_path = public, extensions as $$
  delete from public.elev_sessioner where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex')
$$;

revoke all on function public.elev_skapa(text, text, text, text), public.elev_nytt_losen(text, text),
  public.elev_kod(text), public.elev_logga_in(text, text), public.elev_hamta(text),
  public.elev_spara(text, jsonb, int), public.elev_logga_ut(text) from public, anon, authenticated;
grant execute on function public.elev_skapa(text, text, text, text), public.elev_nytt_losen(text, text) to authenticated;
grant execute on function public.elev_logga_in(text, text), public.elev_hamta(text),
  public.elev_spara(text, jsonb, int), public.elev_logga_ut(text) to anon, authenticated;
