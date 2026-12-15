import test from 'node:test'
import assert from 'node:assert/strict'
import {betriebsstoff} from '../src/lib/betriebsstoffe.js'
const f={art:'Motoröl',bereich:'Servicefüllung',freigabe:'Beispiel',quelle:'Dokument A',menge:'5,5',einheit:'l'}
test('Betriebsstoff Dezimalmenge',()=>assert.equal(betriebsstoff(f).p_menge,5.5))
test('Unbekannte Menge bleibt null',()=>assert.deepEqual([betriebsstoff({...f,menge:''}).p_menge,betriebsstoff({...f,menge:''}).p_einheit],[null,null]))
test('Betriebsstoff Pflichtfelder und Grenzen',()=>{for(const patch of [{quelle:' '},{bereich:''},{freigabe:''},{art:'x'},{menge:'0'},{menge:'Infinity'},{einheit:'x'}])assert.throws(()=>betriebsstoff({...f,...patch}))})
