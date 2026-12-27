-- =====================================================================
--  111: Eigene Vorlagen für Rechte („Aushilfe“, „Azubi 3. Jahr“)
--    Nur eine Ausfüllhilfe für Chefs. Rechte bekommt ein Konto weiter allein über zugang_rechte (096).
--    Ändert ein Chef eine Vorlage, bleiben die Rechte der Konten, wie sie sind. Benötigt 110. Mehrfach ausführbar.
-- =====================================================================
alter table sicherheit add column if not exists rechte_vorlagen jsonb not null default '{}';
alter table sicherheit drop constraint if exists sicherheit_vorlagen_check;
alter table sicherheit add constraint sicherheit_vorlagen_check check (jsonb_typeof(rechte_vorlagen) = 'object' and octet_length(rechte_vorlagen::text) <= 20000);

create or replace function public.rechte_vorlagen() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform werkstatt_intern.nur_chef();
  return (select rechte_vorlagen from sicherheit where id = 1);
end $$;

/* p_rechte null: Vorlage löschen */
create or replace function public.rechte_vorlage_setzen(p_name text, p_rechte text[]) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare n text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')); neu text[]; v jsonb;
begin
  perform werkstatt_intern.nur_chef();
  if length(n) not between 2 and 30 or n ~ '[<>[:cntrl:]]' then raise exception 'Der Name braucht 2 bis 30 Zeichen.'; end if;
  select rechte_vorlagen into v from sicherheit where id = 1 for update;
  if p_rechte is null then v := v - n;
  else
    if not p_rechte <@ werkstatt_intern.alle_rechte() then raise exception 'Unbekanntes Recht.'; end if;
    if 'bank' = any(p_rechte) then p_rechte := p_rechte || 'rechnungen'::text; end if;
    select coalesce(array_agg(a.r order by a.nr), '{}') into neu from unnest(werkstatt_intern.alle_rechte()) with ordinality a(r, nr) where a.r = any(p_rechte);
    if not v ? n and (select count(*) from jsonb_object_keys(v)) >= 20 then raise exception 'Höchstens 20 eigene Vorlagen.'; end if;
    v := v || jsonb_build_object(n, to_jsonb(neu));
  end if;
  update sicherheit set rechte_vorlagen = v where id = 1 and rechte_vorlagen is distinct from v;
  return v;
end $$;

revoke all on function public.rechte_vorlagen(), public.rechte_vorlage_setzen(text, text[]) from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  revoke all on function public.rechte_vorlagen(), public.rechte_vorlage_setzen(text, text[]) from anon, service_role;
  grant execute on function public.rechte_vorlagen(), public.rechte_vorlage_setzen(text, text[]) to authenticated;
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
