-- 120: Name als Teil des Nachweises; keine bleibenden Testdaten
begin;
do $$ declare x text[]; i uuid; begin
  -- Nachname, Firma, Eingabe, passt?
  foreach x slice 1 in array array[['Müller-Lüdenscheidt', null, 'Mueller Lüdenscheidt', 'ja'], ['Müller-Lüdenscheidt', null, 'müller', 'nein'], ['von der Heide', null, 'Familie von der Heide', 'ja'], ['Dr. Çelik', null, 'celik', 'ja'], ['Groß', null, 'GROSS', 'ja'],
    ['Huber', null, 'Max Huber', 'ja'], ['Huber', null, 'Hub', 'nein'], ['Huber', null, 'Mueller Maier Schmidt Huber Bauer Wagner Fischer', 'nein'], ['Huber', null, '', 'nein'], ['Huber', null, '%', 'nein'],
    [null, 'Baugeschäft Hinterholzer GmbH & Co. KG', 'Hinterholzer', 'ja'], [null, 'Baugeschäft Hinterholzer GmbH & Co. KG', 'GmbH', 'nein'], ['Kern', 'Kern Haustechnik GmbH', 'Kern Haustechnik', 'ja'], [null, 'KFZ Service', 'Kfz-Service', 'ja'], [null, 'KFZ Service', 'Service', 'nein']] loop
    insert into kunde (typ, nachname, firmenname) values (case when x[2] is null then 'privat' else 'gewerbe' end::kundentyp, x[1], x[2]) returning id into i;
    if werkstatt_intern.portal_name_ok(i, x[3]) <> (x[4] = 'ja') then raise exception 'TEST: % / % mit „%“ sollte % ergeben', x[1], x[2], x[3], x[4]; end if;
  end loop;
end $$;
rollback;
