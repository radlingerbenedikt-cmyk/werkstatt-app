import test from 'node:test'
import assert from 'node:assert/strict'
import {kooperation} from '../src/lib/kooperation.js'
test('Pauschale und gegenseitige Leistungen getrennt',()=>assert.deepEqual(kooperation('1700','forderung',[{text:'Material',betrag:'200.10',richtung:'verbindlichkeit'}]),{forderung:1700,verbindlichkeit:200.1,saldo:1499.9}))
test('Centgenau und umgekehrte Perspektive',()=>assert.deepEqual(kooperation('0.10','verbindlichkeit',[{text:'Leistung',betrag:'0.30',richtung:'forderung'}]),{forderung:0.3,verbindlichkeit:0.1,saldo:0.2}))
test('Ungültige Beträge und leere Positionen ablehnen',()=>{for(const v of ['','-1','1.001','Infinity','1e3'])assert.equal(kooperation(v,'forderung',[]),null);assert.equal(kooperation('1','forderung',[{text:'',betrag:'1',richtung:'forderung'}]),null)})
