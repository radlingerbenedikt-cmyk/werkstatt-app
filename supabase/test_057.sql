-- 057: Push-Abos nur mit HTTPS-Endpunkt
begin;
insert into push_abo (endpoint, p256dh, auth) values ('https://fcm.googleapis.com/fcm/send/abc', 'k', 'a');
insert into push_abo (endpoint, p256dh, auth) values ('https://web.push.apple.com/QXyz', 'k', 'a');
do $$
declare e text;
begin
  foreach e in array array['http://fcm.googleapis.com/x', 'https://user@evil.example/x', 'https://127.0.0.1:8080/x', 'file:///etc/passwd', 'https://x.example/' || repeat('a', 1001)] loop
    begin
      insert into push_abo (endpoint, p256dh, auth) values (e, 'k', 'a');
      raise exception 'TEST: Endpunkt erlaubt: %', left(e, 60);
    exception when check_violation then null;
    end;
  end loop;
end $$;
rollback;
