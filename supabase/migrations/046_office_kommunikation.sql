alter table office_vorgang drop constraint if exists office_vorgang_art_check;
alter table office_vorgang add constraint office_vorgang_art_check check(art in ('frist','vertrag','ausgabe','zahlung','abgleich','klassifizierung','anfrage','gespraech','rueckruf','empfang','schluessel'));
alter table office_vorgang drop constraint if exists office_rueckruf_frist;
alter table office_vorgang add constraint office_rueckruf_frist check(art<>'rueckruf' or frist is not null);
