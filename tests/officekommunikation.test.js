import test from 'node:test';import assert from 'node:assert/strict';import {kommunikationsliste,notizVorlage,antwortEntwurf} from '../src/lib/officekommunikation.js';
test('Nur offene Kommunikationsvorgänge',()=>assert.equal(kommunikationsliste([{art:'anfrage',status:'offen'},{art:'frist',status:'offen'},{art:'rueckruf',status:'erledigt'}],'2026-12-04').length,1));
test('Fällige Rückrufe zuerst',()=>assert.deepEqual(kommunikationsliste([{art:'anfrage',status:'offen'},{art:'rueckruf',status:'offen',frist:'2026-12-04'}],'2026-12-04').map(r=>r.faellig),[true,false]));
test('Zukünftiger Rückruf nicht fällig',()=>assert.equal(kommunikationsliste([{art:'rueckruf',status:'offen',frist:'2026-12-05'}],'2026-12-04')[0].faellig,false));
test('Schlüsselvorlage ohne Zugangscode',()=>assert.match(notizVorlage('schluessel'),/Bestätigung/));
test('Unbekannte Art ohne Vorlage',()=>assert.equal(notizVorlage('unbekannt'),''));
test('Antwort ohne verbindliche Zusage',()=>assert.match(antwortEntwurf('anfrage'),/prüfen/));
test('Keine automatische Schlüsselantwort',()=>assert.equal(antwortEntwurf('schluessel'),''));
