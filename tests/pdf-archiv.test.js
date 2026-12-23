import test from 'node:test'
import assert from 'node:assert/strict'
import { archivOriginal } from '../src/lib/pdf-archiv.js'
const h='a'.repeat(64), r={pdf_pfad:'a.pdf',pdf_sha256:h}, bytes=new Uint8Array([1,2])
test('Archivoriginal wird nur bei passendem Hash geliefert', async()=>{assert.equal(await archivOriginal(r,async()=>bytes,async()=>h),bytes);await assert.rejects(archivOriginal(r,async()=>bytes,async()=> 'b'.repeat(64)),/Prüfsumme/)})
test('Archivfehler und unvollständige Metadaten verhindern Ersatz',async()=>{await assert.rejects(archivOriginal(r,async()=>null,async()=>h),/nicht abrufbar/);await assert.rejects(archivOriginal({pdf_pfad:'a'},async()=>bytes,async()=>h),/Metadaten/)})
test('Noch nicht archivierte Rechnung liefert null',async()=>{assert.equal(await archivOriginal({},()=>{throw Error('unerwartet')},()=>h),null)})

import { archivStatus } from '../src/lib/pdf-archiv.js'
test('Metadaten werden nicht als geprüfter Hash ausgegeben',()=>assert.equal(archivStatus(r),'Metadaten vorhanden – ungeprüft'))
test('Fehlende und defekte Metadaten unterscheiden',()=>{assert.equal(archivStatus({}),'Noch nicht abgelegt');assert.equal(archivStatus({pdf_sha256:h}),'Metadaten fehlerhaft');assert.equal(archivStatus({pdf_pfad:' ',pdf_sha256:h}),'Metadaten fehlerhaft')})
test('Ungültiger Pfad löst keinen Abruf aus',async()=>{await assert.rejects(archivOriginal({pdf_pfad:' ',pdf_sha256:h},()=>assert.fail('Abruf'),()=>h),/Metadaten/)})
test('Ablegen: nach Abbruch weitermachen, fremdes PDF nie übernehmen', async () => {
  const { archivAblegen } = await import('../src/lib/pdf-archiv.js')
  const lauf = async (da) => { const v = []; await archivAblegen({ pfad: 'p', bytes: 'A', hash: async (x) => 'h' + x, hochladen: async () => da === undefined, laden: async () => { if (da === null) throw new Error('weg'); return da }, vermerken: async (w) => v.push(w) }); return v }
  assert.deepEqual(await lauf(undefined), [{ pdf_pfad: 'p', pdf_sha256: 'hA' }])
  assert.deepEqual(await lauf('A'), [{ pdf_pfad: 'p', pdf_sha256: 'hA' }])
  await assert.rejects(lauf('B'), /anderes PDF/); await assert.rejects(lauf(null), /Internet prüfen/)
})
