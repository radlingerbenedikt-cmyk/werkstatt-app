-- Belegablage: Bucket-Grenzen und erlaubte Ordner
begin;
do $$ begin
  if (select public from storage.buckets where id = 'belege') then raise exception 'TEST: Bucket belege öffentlich'; end if;
  if (select file_size_limit from storage.buckets where id = 'belege') is distinct from 20971520 then raise exception 'TEST: keine Größengrenze'; end if;
  if (select not ('application/pdf' = any(allowed_mime_types)) or 'text/html' = any(allowed_mime_types) from storage.buckets where id = 'belege') then
    raise exception 'TEST: Dateitypen falsch';
  end if;
end $$;

-- Freigeschaltetes Testkonto (Migration 054)
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'werkstatt-test@example.org') on conflict do nothing;
insert into mitarbeiter_zugang (user_id, email) values ('00000000-0000-0000-0000-0000000000a1', 'werkstatt-test@example.org') on conflict do nothing;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
insert into storage.objects (bucket_id, name) values ('belege', 'rechnungen/2026/RE-2026-0001.pdf');
insert into storage.objects (bucket_id, name) values ('belege', 'wareneingang/abc-123456789012.jpg');
do $$
declare pfad text;
begin
  foreach pfad in array array['index.html', 'rechnungen/../x.pdf', 'fremd/a.pdf', '../rechnungen/a.pdf', 'rechnungen/' || repeat('x', 250)] loop
    begin
      insert into storage.objects (bucket_id, name) values ('belege', pfad);
      raise exception 'TEST: Pfad erlaubt: %', pfad;
    exception when insufficient_privilege then null;
    end;
  end loop;
  begin
    insert into storage.objects (bucket_id, name) values ('sicherung', 'rechnungen/x.pdf');
    raise exception 'TEST: Upload in sicherung erlaubt';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
rollback;
