-- =====================================================================
--  Belegablage in Supabase Storage (nur in Supabase ausführen)
--  Rechnungs-PDFs und Lieferscheine: hochladen und lesen erlaubt,
--  überschreiben und löschen NICHT (GoBD: Unveränderbarkeit).
-- =====================================================================

insert into storage.buckets (id, name, public)
values ('belege', 'belege', false)
on conflict (id) do nothing;

create policy "belege_lesen" on storage.objects
  for select to authenticated using (bucket_id = 'belege');

create policy "belege_hochladen" on storage.objects
  for insert to authenticated with check (bucket_id = 'belege');

-- Bewusst KEINE update/delete-Policy → Belege sind nach dem Hochladen fix.
