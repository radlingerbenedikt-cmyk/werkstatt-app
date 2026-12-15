-- =====================================================================
--  053: Belegablage serverseitig begrenzen
--  Bisher prüfte nur der Browser „PDF/Bild bis 10 MB“. Ein angemeldeter
--  Benutzer konnte über die API beliebige Dateien beliebiger Größe an
--  beliebige Pfade im Bucket „belege“ legen (z. B. HTML, sehr große Dateien,
--  Pfade, die spätere Rechnungs-PDFs blockieren).
--   - Bucket: höchstens 20 MB, nur PDF, JPEG, PNG, WebP (Storage-API setzt das durch)
--   - Hochladen nur in die Ordner rechnungen/ und wareneingang/
--   - Buckets „belege“ und „sicherung“ bleiben privat
--  Nur in Supabase wirksam (Demo hat keinen Storage). Mehrfach ausführbar.
-- =====================================================================
do $$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then return; end if;

  update storage.buckets set public = false where id in ('belege', 'sicherung');

  if exists (select 1 from information_schema.columns where table_schema = 'storage' and table_name = 'buckets' and column_name = 'allowed_mime_types') then
    update storage.buckets
       set file_size_limit = 20 * 1024 * 1024,
           allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
     where id = 'belege';
  end if;

  drop policy if exists "belege_hochladen" on storage.objects;
  create policy "belege_hochladen" on storage.objects
    for insert to authenticated
    with check (
      bucket_id = 'belege'
      and split_part(name, '/', 1) in ('rechnungen', 'wareneingang')
      and name !~ '(^|/)\.\.?(/|$)'
      and length(name) <= 200
    );
end $$;
