-- =====================================================================
--  Prüfung nach dem Einspielen der Migrationen (nur lesend)
--  Im Supabase-SQL-Editor komplett einfügen → Run.
--  Ergebnis: eine Tabelle mit OK / FEHLT und einem Hinweis je Zeile.
--  Ändert nichts an den Daten (nur eine temporäre Hilfsfunktion für diese Sitzung).
-- =====================================================================
create or replace function pg_temp.werkstatt_pruefen()
returns table (nr int, pruefung text, ergebnis text, hinweis text)
language plpgsql as $$
declare
  ok boolean; n int; m int; txt text;
begin
  -- 049
  nr := 1; pruefung := '049 Wareneingang → Auftrag';
  ok := to_regprocedure('public.wareneingang_zuordnen(uuid,uuid,numeric)') is not null;
  ergebnis := case when ok then 'OK' else 'FEHLT' end; hinweis := case when ok then '' else '049_wareneingang_auftrag.sql ausführen' end; return next;

  -- 050
  nr := 2; pruefung := '050 Öffentlicher Schlüssel (anon) ohne Tabellenzugriff';
  select count(*) into n from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm')
     and has_table_privilege('anon', c.oid, 'SELECT');
  ok := n = 0;
  ergebnis := case when ok then 'OK' else 'FEHLT' end; hinweis := case when ok then '' else n || ' Tabellen/Ansichten für anon lesbar → 050_api_schutz_2.sql ausführen' end; return next;

  nr := 3; pruefung := '050 Kundenportal und Online-Termin weiter erreichbar';
  ok := to_regprocedure('public.portal_lesen(uuid)') is not null and has_function_privilege('anon', 'public.portal_lesen(uuid)', 'EXECUTE')
        and to_regproc('public.termin_slots') is not null;
  ergebnis := case when ok then 'OK' else 'FEHLT' end; hinweis := case when ok then '' else 'Portal für anon gesperrt – 050 erneut ausführen' end; return next;

  -- 051
  nr := 4; pruefung := '051 Zeiterfassung offline doppelt-sicher';
  ok := exists (select 1 from pg_proc where proname = 'zeit_start' and pronamespace = 'public'::regnamespace and prosrc like '%p_zeit is not null%');
  ergebnis := case when ok then 'OK' else 'FEHLT' end; hinweis := case when ok then '' else '051_zeit_idempotent.sql ausführen' end; return next;

  -- 052
  nr := 5; pruefung := '052 Abgelaufene Freigabe-Links gesperrt';
  ok := exists (select 1 from pg_proc where proname = 'freigabe_frage' and pronamespace = 'public'::regnamespace and prosrc like '%gueltig_bis < now()%');
  ergebnis := case when ok then 'OK' else 'FEHLT' end; hinweis := case when ok then '' else '052_freigabe_frage_ablauf.sql ausführen' end; return next;

  -- 053
  nr := 6; pruefung := '053 Belegablage privat und begrenzt';
  if to_regclass('storage.buckets') is null then
    ergebnis := 'FEHLT'; hinweis := 'Kein Supabase-Storage gefunden';
  else
    execute $q$select count(*) from storage.buckets where id = 'belege' and not public and file_size_limit = 20971520
                 and 'application/pdf' = any(allowed_mime_types)$q$ into n;
    execute $q$select count(*) from storage.buckets where id in ('belege', 'sicherung') and public$q$ into m;
    ok := n = 1 and m = 0;
    ergebnis := case when ok then 'OK' else 'FEHLT' end;
    hinweis := case when m > 0 then 'Achtung: Bucket öffentlich! 053 ausführen' when not ok then '053_belege_speicher.sql ausführen' else '' end;
  end if;
  return next;

  -- 054
  nr := 7; pruefung := '054 Freischaltliste vorhanden';
  ok := to_regclass('public.mitarbeiter_zugang') is not null;
  ergebnis := case when ok then 'OK' else 'FEHLT' end; hinweis := case when ok then '' else '054_mitarbeiter_zugang.sql ausführen' end; return next;

  if ok then
    nr := 8; pruefung := '054 Freigeschaltete Konten';
    execute 'select count(*) from public.mitarbeiter_zugang' into n;
    m := 0;
    if to_regclass('auth.users') is not null then execute 'select count(*) from auth.users' into m; end if;
    ergebnis := case when n > 0 then 'OK' else 'FEHLT' end;
    hinweis := n || ' von ' || m || ' Konten freigeschaltet' || case when n = 0 then ' – Notfall-Befehl aus der README ausführen' else '' end;
    return next;

    nr := 9; pruefung := '054 Vorprüfung jeder API-Anfrage aktiv';
    ok := exists (select 1 from pg_roles where rolname = 'authenticator'
                   and array_to_string(rolconfig, ',') like '%pgrst.db_pre_request=werkstatt_intern.zugang_pruefen%');
    ergebnis := case when ok then 'OK' else 'FEHLT' end;
    hinweis := case when ok then '' else '065_schutzebenen.sql erneut ausführen; bleibt es FEHLT, Meldung „Vorprüfung konnte nicht aktiviert werden“ beachten' end;
    return next;

    nr := 10; pruefung := '054 Alle Tabellen nur für Freigeschaltete';
    select string_agg(c.relname, ', ') into txt from pg_class c
     where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and c.relname <> 'mitarbeiter_zugang'
       and not exists (select 1 from pg_policy p where p.polrelid = c.oid and p.polname = 'nur_mitarbeiter' and not p.polpermissive);
    ergebnis := case when txt is null then 'OK' else 'FEHLT' end;
    hinweis := coalesce('Ohne Regel: ' || txt || ' → select werkstatt_intern.nur_mitarbeiter_absichern();', '');
    return next;
  end if;

  -- 065 (steht am Ende der Liste)
  nr := 14; pruefung := '065 Zwei-Faktor und Chef-Rechte';
  ok := to_regclass('public.sicherheit') is not null and to_regprocedure('public.ist_chef()') is not null;
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then 'Einrichten: Einstellungen → Zugänge und Sicherheit' else '065_schutzebenen.sql ausführen' end;
  return next;

  -- 066
  nr := 15; pruefung := '066 Altteile und Einzelzuordnung';
  ok := to_regclass('public.v_retouren') is not null and to_regprocedure('public.zuordnung_verringern(uuid,numeric)') is not null;
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '066_altteile_einzelzuordnung.sql ausführen' end;
  return next;

  -- 067
  nr := 16; pruefung := '067 Datenschutz und Sitzungen';
  ok := to_regclass('public.loeschfrist') is not null and to_regprocedure('public.kunde_anonymisieren(uuid,text)') is not null
        and exists (select 1 from pg_policy where polname = 'audit_log_nur_chef')
        and exists (select 1 from pg_proc where proname = 'ist_mitarbeiter' and pronamespace = 'public'::regnamespace and prosrc like '%sitzung_gueltig%');
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '067_datenschutz.sql (erneut) ausführen – auch nach jedem erneuten Ausführen von 054 oder 065' end;
  return next;

  -- 068
  nr := 17; pruefung := '068 Impressum und Widerruf';
  ok := to_regclass('public.widerruf') is not null and to_regprocedure('public.widerruf_erklaeren(text,text,text,uuid)') is not null
        and not has_function_privilege('authenticated', to_regprocedure('public.bestaetigung_holen(text,uuid)'), 'EXECUTE');
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then 'Einrichten: Datenschutz → Impressum und Widerruf' else '068_impressum_widerruf.sql ausführen' end;
  return next;

  -- 069
  nr := 18; pruefung := '069 Alarm und Grenzen';
  ok := to_regclass('public.sicherheitsereignis') is not null
        and exists (select 1 from pg_proc where proname = 'nur_chef' and prosrc like '%anmeldung_frisch%')
        and exists (select 1 from pg_proc where proname = 'sitzung_gueltig' and prosrc like '%sitzung_gesperrt%');
  ergebnis := case when not ok then 'FEHLT' when exists (select 1 from pg_trigger where tgname = 'werkstatt_neue_sitzung') then 'OK' else 'HINWEIS' end;
  hinweis := case when not ok then '069_alarm_grenzen.sql (erneut) ausführen – auch nach jedem erneuten Ausführen von 054, 065 oder 067'
                  when ergebnis = 'HINWEIS' then 'Kein Alarm bei neuem Gerät (keine Rechte auf auth.sessions). Alles andere wirkt.' else '' end;
  return next;

  -- 070
  nr := 19; pruefung := '070 Eigene Kontoprüfung und Urheber';
  ok := to_regprocedure('public.trg_urheber()') is not null and not has_table_privilege('authenticated', 'public.meldung', 'DELETE')
        and exists (select 1 from pg_proc where proname = 'rechnung_festschreiben' and prosrc like '%nur_freigeschaltet%');
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '070_eigene_pruefung.sql (erneut) ausführen – auch nach jedem erneuten Ausführen einer älteren Migration' end;
  return next;

  -- 071
  nr := 20; pruefung := '071 Tickets und Neuigkeiten';
  ok := to_regclass('public.ticket') is not null and to_regprocedure('public.neues_zaehler()') is not null
        and not has_table_privilege('authenticated', 'public.uebersicht', 'SELECT') and not has_table_privilege('authenticated', 'public.ticket', 'DELETE');
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '071_tickets_neuigkeiten.sql (erneut) ausführen' end;
  return next;

  -- 072
  nr := 21; pruefung := '072 Löschrechte und Kontoalarm';
  ok := to_regprocedure('werkstatt_intern.trg_konto_alarm()') is not null and not has_table_privilege('authenticated', 'public.kunde', 'DELETE')
        and not has_table_privilege('authenticated', 'public.auftrag', 'DELETE');
  ergebnis := case when not ok then 'FEHLT' when (select count(*) from pg_trigger where tgname = 'werkstatt_konto_alarm') = 2 then 'OK' else 'HINWEIS' end;
  hinweis := case ergebnis when 'FEHLT' then '072_loeschrechte_kontoalarm.sql (erneut) ausführen – auch nach jedem erneuten Ausführen einer älteren Migration'
                  when 'HINWEIS' then 'Kein Alarm bei Kontoänderungen (keine Rechte auf auth). Alles andere wirkt.' else '' end;
  return next;

  -- 073
  nr := 22; pruefung := '073 Notsperre und Zugangszeiten';
  ok := to_regprocedure('werkstatt_intern.sperre(uuid)') is not null and exists (select 1 from pg_proc where proname = 'ist_mitarbeiter' and prosrc like '%werkstatt_intern.sperre%')
        and exists (select 1 from pg_proc where proname = 'zugang_pruefen' and prosrc like '%notsperre_aktiv%');
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '073_notsperre_zeiten.sql (erneut) ausführen – auch nach jedem erneuten Ausführen einer älteren Migration' end;
  return next;

  -- 074
  nr := 23; pruefung := '074 Überschreibschutz für alle Tabellen';
  ok := not exists (select 1 from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname <> 'mitarbeiter_zugang'
                      and not exists (select 1 from pg_trigger where tgrelid = c.oid and tgname = 'massenaenderung'));
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '074_ueberschreibschutz.sql (erneut) ausführen – auch nach jedem erneuten Ausführen einer älteren Migration' end;
  return next;

  -- 075
  nr := 24; pruefung := '075 Kundenlinks laufen ab';
  ok := exists (select 1 from pg_trigger where tgname = 'portal_ablauf') and exists (select 1 from pg_trigger where tgname = 'portal_verlaengern')
        and not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosrc ~ 'portal_token\s*=\s*p_token' and p.prosrc !~ 'portal_bis > now');
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '075_kundenlink_ablauf.sql (erneut) ausführen – auch nach jedem erneuten Ausführen einer älteren Migration' end;
  return next;

  -- 076
  nr := 25; pruefung := '076 Nachtsicherung';
  ok := to_regprocedure('public.sicherung_nacht(text, jsonb)') is not null and not has_function_privilege('authenticated', 'public.sicherung_nacht(text, jsonb)', 'EXECUTE')
        and exists (select 1 from pg_proc where proname = 'trg_audit' and prosrc like '%protokoll_kurz%');
  n := null;
  if ok then execute 'select ceil(extract(epoch from now() - max(satz_am)) / 86400) from werkstatt_intern.sicherung_lauf' into n; end if;
  ergebnis := case when not ok then 'FEHLT' when n <= 2 then 'OK' else 'HINWEIS' end;
  hinweis := case ergebnis when 'FEHLT' then '076_nachtsicherung.sql (erneut) ausführen – auch nach jedem erneuten Ausführen einer älteren Migration'
                  when 'HINWEIS' then 'In den letzten zwei Tagen ist keine Nachtsicherung fertig geworden. Einrichten: README, Abschnitt 9' else '' end;
  return next;

  -- 077
  nr := 26; pruefung := '077 Durchsicht und Zusatzangebote';
  ok := to_regclass('public.fahrzeugcheck') is not null and to_regclass('public.zusatzangebot') is not null
        and to_regprocedure('public.check_speichern(uuid,text,jsonb,jsonb)') is not null
        and exists (select 1 from pg_proc p where p.oid = to_regprocedure('werkstatt_intern.kunde_leeren(uuid)') and p.prosrc like '%kunde_zusatz_leeren%');
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '077_durchsicht.sql (erneut) ausführen – auch nach jedem erneuten Ausführen einer älteren Migration' end;
  return next;

  -- 078
  nr := 27; pruefung := '078 Nur gültige Zahlen und Daten';
  select count(*) into n from pg_class c join pg_attribute t on t.attrelid = c.oid
   where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and t.attnum > 0 and not t.attisdropped and t.attgenerated = ''
     and t.atttypid in ('numeric'::regtype, 'date'::regtype, 'timestamptz'::regtype, 'timestamp'::regtype)
     and not exists (select 1 from pg_constraint o where o.conrelid = c.oid and o.conname = 'werte_gueltig' and t.attnum = any(o.conkey));
  ok := n = 0 and to_regprocedure('werkstatt_intern.punkte_pruefen(jsonb)') is not null
        and exists (select 1 from pg_proc p where p.oid = to_regprocedure('public.check_speichern(uuid,text,jsonb,jsonb)') and p.prosrc like '%punkte_pruefen%');
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '078_gueltige_werte.sql (erneut) ausführen – auch nach jedem erneuten Ausführen einer älteren Migration' end;
  return next;

  -- 079
  nr := 28; pruefung := '079 Eingaben begrenzt';
  select count(*) into n from pg_class c join pg_attribute t on t.attrelid = c.oid
   where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname <> 'audit_log' and t.attnum > 0 and not t.attisdropped and t.attgenerated = ''
     and t.atttypid in ('text'::regtype, 'varchar'::regtype, 'date'::regtype, 'timestamptz'::regtype, 'timestamp'::regtype)
     and not exists (select 1 from pg_constraint o where o.conrelid = c.oid and o.conname = 'eingaben_gueltig' and t.attnum = any(o.conkey));
  ergebnis := case when n = 0 then 'OK' else 'FEHLT' end;
  hinweis := case when n = 0 then '' else '079_eingaben.sql (erneut) ausführen – auch nach jedem erneuten Ausführen einer älteren Migration' end;
  return next;

  -- 080
  nr := 29; pruefung := '080 Echtheit von Freigaben und Nachrichten';
  select count(*) into n from pg_trigger t where not t.tgisinternal and t.tgenabled <> 'D' and t.tgname in ('ab_echtheit', 'terminzeiten') and t.tgrelid in (to_regclass('public.freigabe'), to_regclass('public.nachricht'), to_regclass('public.firma'));
  ergebnis := case when n = 3 then 'OK' else 'FEHLT' end;
  hinweis := case when n = 3 then '' else '080_echtheit.sql (erneut) ausführen' end;
  return next;

  -- 081
  nr := 30; pruefung := '081 Abrechnung und Zahlungen geschützt';
  select count(*) into n from pg_trigger t where not t.tgisinternal and t.tgenabled <> 'D' and t.tgname in ('auftrag_abrechnung', 'auftragsposition_abrechnung', 'zahlung_plausibel') and t.tgrelid in (to_regclass('public.auftrag'), to_regclass('public.auftragsposition'), to_regclass('public.zahlung'));
  ergebnis := case when n = 3 then 'OK' else 'FEHLT' end;
  hinweis := case when n = 3 then '' else '081_abrechnung.sql (erneut) ausführen' end;
  return next;

  -- 082
  nr := 31; pruefung := '082 Echte Zeiten und Namen in Nachweisen';
  select count(*) into n from pg_trigger t where not t.tgisinternal and t.tgenabled <> 'D' and t.tgname = 'ac_nachweis';
  ergebnis := case when n = 14 then 'OK' else 'FEHLT' end;
  hinweis := case when n = 14 then '' else '082_nachweise.sql (erneut) ausführen' end;
  return next;

  -- 083
  nr := 32; pruefung := '083 Verknüpfungen mit Index, Zeiten nicht in der Zukunft';
  select count(*) into n from pg_constraint c join pg_class cl on cl.oid = c.conrelid
   where c.contype = 'f' and cl.relkind = 'r' and cl.relnamespace = 'public'::regnamespace
     and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1] and i.indpred is null);
  ergebnis := case when n = 0 and (select count(*) from pg_trigger where tgname = 'ac_zeit_nachweis' and tgenabled <> 'D') = 2 then 'OK' else 'FEHLT' end;
  hinweis := case when ergebnis = 'OK' then '' else '083_verfuegbarkeit.sql (erneut) ausführen' end;
  return next;

  -- 084
  nr := 33; pruefung := '084 Steuereinstellungen und Betragsgrenzen';
  select count(*) into n from pg_trigger t where not t.tgisinternal and t.tgenabled <> 'D' and t.tgname = 'ad_plausibel';
  ergebnis := case when n = 6 then 'OK' else 'FEHLT' end;
  hinweis := case when n = 6 then '' else '084_plausibel.sql (erneut) ausführen' end;
  return next;

  -- 085
  nr := 34; pruefung := '085 Kundendaten vollständig löschen';
  ok := exists (select 1 from pg_proc p where p.oid = to_regprocedure('werkstatt_intern.kunde_leeren(uuid)') and p.prosrc like '%kunde_rest_leeren%')
        and exists (select 1 from pg_proc p where p.oid = to_regprocedure('public.loeschfrist_ausfuehren(text)') and p.prosrc like '%schriftverkehr%');
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '085_vollstaendig_loeschen.sql (erneut) ausführen' end;
  return next;

  -- 086
  nr := 35; pruefung := '086 Nichts doppelt buchen';
  select count(*) into n from pg_trigger t where not t.tgisinternal and t.tgenabled <> 'D' and t.tgname in ('ab_einmalig', 'ab_nicht_doppelt');
  ergebnis := case when n = 5 then 'OK' else 'FEHLT' end;
  hinweis := case when n = 5 then '' else '086_nichts_doppelt.sql (erneut) ausführen' end;
  return next;

  -- 087
  nr := 36; pruefung := '087 Ganz oder gar nicht';
  ok := to_regprocedure('public.hu_abrechnen(jsonb,jsonb)') is not null and to_regprocedure('public.menge_plus(text,uuid)') is not null and to_regprocedure('public.auftrag_notiz(uuid,text)') is not null
    and to_regprocedure('public.pos_tauschen(text,uuid,uuid)') is not null and (select count(*) from pg_trigger where tgname = 'aa_pos_frei' and tgenabled <> 'D') = 3;
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '087_ganz_oder_gar_nicht.sql (erneut) ausführen' end;
  return next;

  -- 088
  nr := 37; pruefung := '088 In einem Zug';
  ok := to_regprocedure('public.wareneingang_anlegen(jsonb,jsonb,jsonb,uuid)') is not null and to_regprocedure('public.bestellung_anlegen(uuid,jsonb)') is not null
    and to_regprocedure('public.sammelrechnung_erstellen(uuid,date,date,text)') is not null;
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '088_in_einem_zug.sql (erneut) ausführen' end;
  return next;

  -- 089
  nr := 38; pruefung := '089 Server-Zugang (Nachtsicherung, Postfach)';
  ok := to_regprocedure('werkstatt_intern.zugang_pruefen()') is not null and has_schema_privilege('service_role', 'werkstatt_intern', 'usage')
    and has_function_privilege('service_role', 'werkstatt_intern.zugang_pruefen()', 'execute');
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '089_dienst_zugang.sql (erneut) ausführen' end;
  return next;

  -- 090
  nr := 39; pruefung := '090 Pflichtangaben und deutsche Zeit';
  ok := exists (select 1 from pg_trigger where tgname = 'ac_pflichtangaben' and tgenabled <> 'D')
    and (select count(*) from pg_proc, unnest(proconfig) c where oid in (to_regprocedure('public.rechnung_festschreiben(uuid)'), to_regprocedure('public.nummer_intern(text)')) and lower(c) = 'timezone=europe/berlin') = 2
    and exists (select 1 from pg_db_role_setting s, unnest(s.setconfig) c where s.setrole = 0 and s.setdatabase = (select oid from pg_database where datname = current_database()) and lower(c) = 'timezone=europe/berlin');
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '090_pflichtangaben_zeit.sql (erneut) ausführen' end;
  return next;

  -- 091
  nr := 40; pruefung := '091 Zuordnung und Grenzen';
  ok := (select count(*) from pg_trigger where tgname in ('ac_zuordnung', 'ad_grenzen', 'ad_fristen') and tgenabled <> 'D') >= 12
    and coalesce((select prosrc like '%telefon_kurz%' from pg_proc where oid = to_regprocedure('public.termin_uebernehmen(uuid,uuid)')), false);
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '091_zuordnung_grenzen.sql (erneut) ausführen' end;
  return next;

  -- 092
  nr := 41; pruefung := '092 Halterwechsel';
  ok := coalesce((select pg_get_indexdef(to_regclass('public.fahrzeug_fin_uidx')) like '%UNIQUE%aktiv%'), false)
    and (select count(*) from pg_trigger where tgname in ('ac_fin_frei', 'ac_passt_zum_auftrag') and tgenabled <> 'D') = 3;
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '092_halterwechsel.sql (erneut) ausführen' end;
  return next;

  -- 093
  nr := 42; pruefung := '093 Push nur an Mitarbeiter';
  ergebnis := case when to_regprocedure('public.push_empfaenger()') is not null and exists (select 1 from pg_trigger where tgname = 'push_abmelden') then 'OK' else 'FEHLT' end;
  hinweis := case when ergebnis = 'OK' then '' else '093_push_nur_mitarbeiter.sql einspielen' end;
  return next;

  -- 094
  nr := 43; pruefung := '094 Kein veralteter Stand';
  ok := (select count(*) from pg_trigger where tgname in ('ad_stand', 'zz_beleg_freigeben', 'zz_uhr_anhalten') and tgenabled <> 'D') = 6;
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '094_kein_veralteter_stand.sql (erneut) ausführen' end;
  return next;

  -- 095
  nr := 44; pruefung := '095 App-Fehler melden';
  ok := to_regclass('werkstatt_intern.app_fehler') is not null and to_regprocedure('public.fehler_liste()') is not null;
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '095_app_fehler.sql einspielen' end;
  return next;

  -- 096
  nr := 45; pruefung := '096 Rechte je Mitarbeiter';
  ok := (select count(*) from pg_trigger where tgname in ('aa_recht', 'aa_recht_feld') and tgenabled <> 'D'
          and tgrelid is distinct from to_regclass('public.werkstatt_mitarbeiter')) = 28   -- die kam erst mit 108 dazu
        and (select count(*) from pg_policies where policyname = 'recht' and schemaname = 'public') = 7
        and (to_regclass('storage.objects') is null or exists (select 1 from pg_policies where policyname = 'belege_recht'))
        and (select count(*) from pg_proc where (proname in ('rechnung_festschreiben', 'assistent_abfrage') and prosrc like '%recht_noetig%') or (proname in ('zugang_ich', 'zugang_liste') and prosrc like '%rechte%')) = 4;
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '096_rechte.sql (erneut) ausführen' end;
  return next;

  -- 097
  nr := 46; pruefung := '097 Autos der Woche';
  ok := (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'auftrag' and column_name in ('angebot', 'angebot_am', 'da_seit')) = 3
        and exists (select 1 from pg_constraint where conname = 'rechnung_versand_art_check' and pg_get_constraintdef(oid) like '%angebot''%');
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '097_autos_der_woche.sql (erneut) ausführen' end;
  return next;

  -- 098
  nr := 47; pruefung := '098 Stempeluhr';
  ok := to_regprocedure('public.stempel_liste()') is not null and exists (select 1 from pg_trigger where tgname = 'ab_stempel_eigen' and tgenabled <> 'D')
        and exists (select 1 from pg_indexes where indexname = 'auftrag_zeit_laeuft_uidx' and indexdef like '%erfasst_von%');
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '098_stempeluhr.sql (erneut) ausführen' end;
  return next;

  -- 099
  nr := 48; pruefung := '099 Speisekarte';
  ok := to_regprocedure('public.scan_buchen(uuid,uuid,text)') is not null and to_regprocedure('public.scan_zurueck(uuid)') is not null and to_regprocedure('public.scan_liste()') is not null
        and exists (select 1 from pg_indexes where indexname = 'paket_nr_uidx');
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '099_speisekarte.sql (erneut) ausführen' end;
  return next;

  -- 100
  nr := 49; pruefung := '100 Etikettenvorlagen';
  ok := to_regclass('public.etikett_vorlage') is not null and exists (select 1 from pg_indexes where indexname = 'etikett_vorlage_name_uidx')
        and not has_table_privilege('authenticated', to_regclass('public.etikett_vorlage'), 'DELETE') and not has_table_privilege('anon', to_regclass('public.etikett_vorlage'), 'SELECT');
  ok := coalesce(ok, false);
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '100_etikettvorlagen.sql (erneut) ausführen' end;
  return next;

  -- 101
  nr := 50; pruefung := '101 Fahrzeugschein';
  ok := to_regclass('public.fahrzeugschein') is not null
        and not has_table_privilege('authenticated', to_regclass('public.fahrzeugschein'), 'DELETE') and not has_table_privilege('anon', to_regclass('public.fahrzeugschein'), 'SELECT');
  ok := coalesce(ok, false);
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '101_fahrzeugschein.sql (erneut) ausführen' end;
  return next;

  -- 102 bis 106
  nr := 51; pruefung := '102–106 Push-Auslöser, Team, Chats, Zusammenführen';
  ok := to_regprocedure('public.dienst_key_ok(text)') is not null and to_regprocedure('public.team_liste()') is not null
        and to_regprocedure('public.portal_einwilligungen(uuid)') is not null and to_regprocedure('public.auftrag_zusammenfuehren(uuid,uuid)') is not null;
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '102 bis 106 der Reihe nach (erneut) ausführen' end;
  return next;

  -- 107
  nr := 52; pruefung := '107 Inhaber-Schutz und Notzugang';
  ok := to_regprocedure('public.notfall_code_nutzen(text)') is not null
        and exists (select 1 from pg_trigger where tgname = 'aa_inhaber_schutz' and tgenabled <> 'D')
        and exists (select 1 from pg_trigger where tgname = 'werkstatt_inhaber_schutz' and tgenabled <> 'D')
        and has_table_privilege(current_user, 'auth.mfa_factors', 'DELETE')
        and exists (select 1 from pg_proc where proname = 'zugang_pruefen' and prosrc like '%notfall_code_nutzen%');
  ok := coalesce(ok, false);
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '107_inhaber_notzugang.sql (erneut) ausführen, nach 054, 065, 073 und 096' end;
  return next;

  -- 108
  nr := 53; pruefung := '108 Werkstatt einrichten';
  ok := to_regclass('public.werkstatt_mitarbeiter') is not null and not coalesce(has_table_privilege('anon', to_regclass('public.werkstatt_mitarbeiter'), 'SELECT'), true)
        and exists (select 1 from pg_proc where proname = 'team_liste' and prosrc like '%werkstatt_mitarbeiter%');
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '108_werkstatt_einrichten.sql (erneut) ausführen, nach 104' end;
  return next;

  -- 109
  nr := 54; pruefung := '109 Positionen ordnen';
  ok := to_regprocedure('public.positionen_ordnen(text, uuid, uuid[])') is not null and not coalesce(has_function_privilege('anon', to_regprocedure('public.positionen_ordnen(text, uuid, uuid[])'), 'execute'), true);
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '109_positionen_ordnen.sql (erneut) ausführen' end;
  return next;
  nr := 55; pruefung := '110 Angebote im Kundenportal';
  ok := to_regclass('public.angebot') is not null and coalesce(has_function_privilege('anon', to_regprocedure('public.portal_angebote(uuid)'), 'execute'), false)
        and not coalesce(has_function_privilege('anon', to_regprocedure('public.angebot_ins_portal(uuid, integer)'), 'execute'), true) and not has_table_privilege('authenticated', to_regclass('public.angebot'), 'update');
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '110_portal_angebote.sql (erneut) ausführen' end;
  return next;
  nr := 56; pruefung := '111 Eigene Vorlagen für Rechte';
  ok := to_regprocedure('public.rechte_vorlagen()') is not null and not coalesce(has_function_privilege('anon', to_regprocedure('public.rechte_vorlage_setzen(text, text[])'), 'execute'), true);
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '111_rechte_vorlagen.sql (erneut) ausführen' end;
  return next;
  nr := 57; pruefung := '112 Menü und Seiten ordnen';
  ok := to_regprocedure('public.ordnung_lesen()') is not null and not coalesce(has_function_privilege('anon', to_regprocedure('public.ordnung_speichern(jsonb)'), 'execute'), true);
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '112_ordnung.sql (erneut) ausführen' end;
  return next;
  nr := 58; pruefung := '113 Stempeln auf eine Arbeit';
  ok := to_regprocedure('public.zeit_start_arbeit(uuid, timestamptz, uuid)') is not null and not coalesce(has_function_privilege('anon', to_regprocedure('public.zeit_start_arbeit(uuid, timestamptz, uuid)'), 'execute'), true);
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '113_zeit_je_arbeit.sql (erneut) ausführen' end;
  return next;
  nr := 59; pruefung := '114 Unmögliche Werte abweisen, Fehler berichtigen';
  ok := to_regprocedure('public.unbenutzt_loeschen(text, uuid)') is not null and not coalesce(has_function_privilege('anon', to_regprocedure('public.unbenutzt_loeschen(text, uuid)'), 'execute'), true)
        and exists (select 1 from pg_trigger where tgname = 'ad_moeglich' and tgrelid = to_regclass('public.firma') and tgenabled <> 'D');
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '114_plausibel_korrigieren.sql (erneut) ausführen' end;
  return next;
  nr := 60; pruefung := '115 Portal-Ansichten und Google Kalender';
  ok := coalesce(has_function_privilege('anon', to_regprocedure('public.portal_aussehen(uuid)'), 'execute'), false)
        and coalesce(has_function_privilege('anon', to_regprocedure('public.portal_nachrichten_stand(uuid)'), 'execute'), false)
        and not coalesce(has_function_privilege('authenticated', to_regprocedure('public.kalender_faellig(int)'), 'execute'), true)
        and coalesce(pg_get_functiondef(to_regprocedure('public.termin_frei(timestamptz, int, text, uuid)')) ~ 'kalender_gesperrt', false)
        and coalesce(pg_get_functiondef(to_regprocedure('public.termin_slots(uuid, date, int)')) ~ 'p_tage <= 0', false);
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '115_portal_kalender.sql (erneut) ausführen' end;
  return next;

  nr := 61; pruefung := '116 Endkontrolle und Terminerinnerung';
  ok := exists (select 1 from pg_trigger where tgname = 'ab_endkontrolle' and tgrelid = to_regclass('public.auftrag') and tgenabled <> 'D')
        and coalesce(has_function_privilege('service_role', to_regprocedure('public.termine_erinnern_holen(int)'), 'execute'), false)
        and not coalesce(has_function_privilege('authenticated', to_regprocedure('public.termine_erinnern_holen(int)'), 'execute'), true);
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '116_endkontrolle_erinnerung.sql (erneut) ausführen' end;
  return next;

  nr := 62; pruefung := '117 Team und Pflichten';
  ok := (select count(*) from pg_policies where schemaname = 'public' and tablename in ('arbeitszeit', 'mitarbeiter_soll', 'abwesenheit') and policyname in ('nur_eigene', 'nur_chef_schreibt', 'nur_chef_aendert')) = 9
        and coalesce(has_function_privilege('authenticated', to_regprocedure('public.arbeit_stempeln(text, timestamptz, int)'), 'execute'), false)
        and exists (select 1 from pg_trigger where tgname = 'ac_unterweisung' and tgrelid = to_regclass('public.unterweisung_teilnahme') and tgenabled <> 'D');
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '117_team_pflichten.sql (erneut) ausführen' end;
  return next;

  nr := 63; pruefung := '118 Kundenportal mit zweitem Nachweis';
  ok := coalesce(has_function_privilege('anon', to_regprocedure('public.portal_tor(uuid)'), 'execute'), false)
        and not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'portal\_%' and p.proname not in ('portal_tor', 'portal_anmelden')
              and pg_get_function_identity_arguments(p.oid) like '%p_token uuid%' and p.prosrc !~ 'werkstatt_intern\.portal_kunde\(p_token\)');
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '118_portal_nachweis.sql (erneut) ausführen' end;
  return next;

  nr := 64; pruefung := '119 Datenschutz: Fristen und Nachweise';
  ok := coalesce((select prosrc ~ 'arbeitszeiten' from pg_proc where oid = to_regprocedure('werkstatt_intern.faellig(text)')), false) and to_regprocedure('public.nachweise_liste()') is not null
        and exists (select 1 from pg_policies where tablename = 'mitarbeiter_nachweis' and policyname = 'nur_eigene' and permissive = 'RESTRICTIVE');
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '119_datenschutz_luecken.sql (erneut) ausführen' end;
  return next;

  nr := 65; pruefung := '120 Kundenportal: Nachweis mit Namen';
  ok := coalesce(has_function_privilege('anon', to_regprocedure('public.portal_anmelden(uuid, text, text, text, boolean, text)'), 'execute'), false)
        and to_regprocedure('public.portal_anmelden(uuid, text, text, text, boolean)') is null;
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '120_portal_name.sql (erneut) ausführen' end;
  return next;

  -- 055
  nr := 11; pruefung := '055 Rechte für angemeldete Benutzer';
  ok := to_regclass('public.firma') is not null and has_table_privilege('authenticated', 'public.firma', 'SELECT')
        and not has_table_privilege('authenticated', 'public.audit_log', 'TRUNCATE');
  ergebnis := case when ok then 'OK' else 'FEHLT' end;
  hinweis := case when ok then '' else '055_rechte_ausdruecklich.sql ausführen (sonst „permission denied“ in der App)' end;
  return next;

  -- Allgemein
  nr := 12; pruefung := 'Rechnungen: Hash-Kette (GoBD)';
  begin
    execute 'select count(*) from public.pruefe_hashkette()' into n;
    ergebnis := case when n = 0 then 'OK' else 'FEHLT' end;
    hinweis := case when n = 0 then '' else n || ' Auffälligkeiten – Einstellungen → Integritätsprüfung ansehen' end;
  exception when others then ergebnis := 'FEHLT'; hinweis := sqlerrm;
  end;
  return next;

  nr := 13; pruefung := 'Selbstregistrierung aus?';
  ergebnis := 'SELBST PRÜFEN';
  hinweis := 'Authentication → Sign In / Providers → Email: „Allow new users to sign up“ muss AUS sein (die App warnt sonst mit rotem Banner)';
  return next;
end $$;

select * from pg_temp.werkstatt_pruefen() order by nr;
