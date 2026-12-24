import test from 'node:test'
import assert from 'node:assert/strict'
import {retourenUebersicht,retourenBetrag,retourenFolge} from '../src/lib/retouren.js'
test('offene Beträge und Fristen ohne abgeschlossene Fälle',()=>assert.deepEqual(retourenUebersicht([{status:'offen',art:'altteilpfand',betrag:'12.30',frist:'2026-12-01'},{status:'versandt',betrag:2.1,frist:'2026-12-03'},{status:'gutgeschrieben',betrag:5,frist:'2026-11-01'}],'2026-12-03'),{offen:14.4,pfand:12.3,ueberfaellig:1,gutgeschrieben:5}))
test('Betragsprüfung',()=>{assert.equal(retourenBetrag('12,30'),12.3);assert.equal(retourenBetrag('1.234,56 €'),1234.56);assert.throws(()=>retourenBetrag('1,234'));for(const v of ['',0,-1,'1e2','1.234'])assert.throws(()=>retourenBetrag(v))})
test('Statusfolge ohne Wiederöffnung',()=>{assert.deepEqual(retourenFolge('offen'),['versandt','abgelehnt']);assert.deepEqual(retourenFolge('gutgeschrieben'),[])})
