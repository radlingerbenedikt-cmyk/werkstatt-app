-- Operative Rückgabeverfolgung, keine Buchung oder Lagerbewegung.
create table if not exists retourenfall (
 id uuid primary key default gen_random_uuid(),
 lieferant text not null check (length(trim(lieferant)) between 1 and 200),
 referenz text not null check (length(trim(referenz)) between 1 and 300),
 art text not null check (art in ('retoure','altteilpfand')),
 betrag numeric(12,2) not null check (betrag > 0 and betrag < 1000000000),
 frist date not null,
 status text not null default 'offen' check (status in ('offen','versandt','gutgeschrieben','abgelehnt')),
 erstellt_am timestamptz not null default now()
);
alter table retourenfall enable row level security;
drop trigger if exists retourenfall_audit on retourenfall;
create trigger retourenfall_audit after insert or update on retourenfall for each row execute function trg_audit();
do $$ begin
 if exists(select 1 from pg_roles where rolname='authenticated') then
  drop policy if exists retourenfall_lesen on retourenfall;
  create policy retourenfall_lesen on retourenfall for select to authenticated using (true);
  drop policy if exists retourenfall_anlegen on retourenfall;
  create policy retourenfall_anlegen on retourenfall for insert to authenticated with check (status='offen');
  drop policy if exists retourenfall_status on retourenfall;
  create policy retourenfall_status on retourenfall for update to authenticated using (status in ('offen','versandt')) with check (status in ('versandt','gutgeschrieben','abgelehnt'));
  revoke all on retourenfall from authenticated;
  grant select, insert (lieferant,referenz,art,betrag,frist), update(status) on retourenfall to authenticated;
 end if;
 if exists(select 1 from pg_roles where rolname='anon') then revoke all on retourenfall from anon; end if;
end $$;
revoke all on retourenfall from public;
