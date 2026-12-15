import test from 'node:test'
import assert from 'node:assert/strict'
import { dezimal, pruefeDiktat } from '../src/lib/diktat-pruefung.js'
const basis = {bezeichnung:'Öl',einheit:'L',menge:'1,5',preis:'12,50'}
test('Dezimalwerte strikt prüfen',()=>{assert.equal(dezimal('1,5'),1.5); for(const v of ['',null,'1x','-1','Infinity','1e3']) assert.equal(dezimal(v),null)})
test('Menge und Preis nicht stillschweigend ersetzen',()=>{assert.deepEqual(pruefeDiktat(basis).fehler,[]); assert.equal(pruefeDiktat({...basis,menge:0,preis:''}).fehler.length,2)})
test('Nullpreis und Artikel ausdrücklich bestätigen',()=>{const p={...basis,preis:0,artikel:{id:1}}; assert.equal(pruefeDiktat(p).fehler.length,2);assert.deepEqual(pruefeDiktat({...p,nullpreis:true,artikelBestaetigt:true}).fehler,[])})
