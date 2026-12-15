-- =====================================================================
--  052: Fragen zu einer Freigabe nur über einen gültigen Link
--  freigabe_frage prüfte das Ablaufdatum des Links nicht: Über einen alten,
--  abgelaufenen Freigabe-Link konnte man weiter Nachrichten schreiben.
--  Mehrfach ausführbar.
-- =====================================================================
create or replace function freigabe_frage(p_token uuid, p_name text, p_text text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare fr freigabe; a auftrag;
begin
  select * into fr from freigabe where token = p_token;
  if not found then raise exception 'Link ungültig'; end if;
  if fr.gueltig_bis < now() then raise exception 'Der Link ist abgelaufen. Bitte rufen Sie uns an.'; end if;
  if coalesce(trim(p_text), '') = '' then raise exception 'Bitte eine Frage eingeben.'; end if;
  select * into a from auftrag where id = fr.auftrag_id;
  if (select count(*) from nachricht where kunde_id = a.kunde_id and von = 'kunde' and erstellt_am > now() - interval '1 hour') >= 20 then
    raise exception 'Zu viele Nachrichten – bitte rufen Sie uns an.';
  end if;
  insert into nachricht (kanal, kunde_id, auftrag_id, von, autor, text)
  values ('kunde', a.kunde_id, a.id, 'kunde', left(coalesce(nullif(trim(p_name), ''), 'Kunde'), 100), 'Frage zur Freigabe „' || fr.text || '“: ' || left(trim(p_text), 2000));
  return true;
end $$;
